import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export async function GET() {
  try {
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const supabaseServiceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

    if (!supabaseUrl || !supabaseServiceRoleKey) {
      return NextResponse.json({ ok: false, error: 'Configuración de servidor incompleta.' }, { status: 500 });
    }

    const supabaseAdmin = createClient(supabaseUrl, supabaseServiceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false }
    });

    const { data: conn, error: connErr } = await supabaseAdmin
      .from('shop_connections')
      .select('id, shop_domain, api_version, status, last_connected_at')
      .limit(1)
      .maybeSingle();

    if (connErr) {
      return NextResponse.json({
        ok: true,
        migrated: false,
        message: 'Tablas shop_* pendientes de migración.',
        connection: null,
        kpis: null
      });
    }

    const [ordersRes, variantsRes, prodReqsRes, inboxRes, outboxRes, errorsRes] = await Promise.all([
      supabaseAdmin
        .from('shop_orders')
        .select('id, order_number, customer_snapshot, shipping_address_snapshot, operational_status, financial_status, fulfillment_status, total_amount, placed_at, updated_at')
        .order('placed_at', { ascending: false })
        .limit(1000),
      supabaseAdmin.from('shop_variant_mapping').select('mapping_status'),
      supabaseAdmin.from('shop_production_requirements').select('net_quantity, status').eq('status', 'pending'),
      supabaseAdmin.from('shop_inbox').select('status', { count: 'exact', head: true }).in('status', ['pending', 'retry']),
      supabaseAdmin.from('shop_outbox').select('status', { count: 'exact', head: true }).in('status', ['pending', 'retry']),
      supabaseAdmin
        .from('shop_errors')
        .select('id, domain, message, created_at')
        .eq('resolved', false)
        .order('created_at', { ascending: false })
        .limit(10)
    ]);

    const orders = ordersRes.data || [];
    const variants = variantsRes.data || [];
    const prodReqs = prodReqsRes.data || [];
    const recentErrors = errorsRes.data || [];

    const now = new Date();
    const todayStr = now.toLocaleDateString('en-CA', { timeZone: 'America/Bogota' });
    const yesterdayDate = new Date(now.getTime() - 24 * 60 * 60 * 1000);
    const yesterdayStr = yesterdayDate.toLocaleDateString('en-CA', { timeZone: 'America/Bogota' });

    const seriesMap = new Map<string, { date: string; label: string; count: number; revenue: number }>();
    for (let d = 6; d >= 0; d--) {
      const dt = new Date(now.getTime() - d * 24 * 60 * 60 * 1000);
      const iso = dt.toLocaleDateString('en-CA', { timeZone: 'America/Bogota' });
      const label = dt.toLocaleDateString('es-CO', { timeZone: 'America/Bogota', weekday: 'short', day: 'numeric' });
      seriesMap.set(iso, { date: iso, label, count: 0, revenue: 0 });
    }

    let todayOrders = 0;
    let todayRevenue = 0;
    let yesterdayOrders = 0;
    let yesterdayRevenue = 0;
    let paidAmount = 0;
    let pendingAmount = 0;
    let paidCount = 0;
    let pendingPaymentCount = 0;
    let unfulfilledCount = 0;
    let lastOrderSyncedAt: string | null = null;
    const cityMap = new Map<string, { city: string; province: string; count: number; revenue: number }>();

    const stageCounts: Record<string, number> = {
      new: 0,
      sourcing: 0,
      allocated: 0,
      picking: 0,
      packing: 0,
      ready_to_ship: 0,
      shipped: 0,
      delivered: 0,
      cancelled: 0,
      exception: 0
    };

    orders.forEach(o => {
      const st = o.operational_status || 'new';
      stageCounts[st] = (stageCounts[st] || 0) + 1;

      if (!lastOrderSyncedAt || (o.updated_at && o.updated_at > lastOrderSyncedAt)) {
        lastOrderSyncedAt = o.updated_at;
      }

      const amt = Number(o.total_amount || 0);
      const placedStr = new Date(o.placed_at).toLocaleDateString('en-CA', { timeZone: 'America/Bogota' });
      const fin = (o.financial_status || '').toUpperCase();
      const log = (o.fulfillment_status || 'UNFULFILLED').toUpperCase();

      if (placedStr === todayStr) {
        todayOrders++;
        todayRevenue += amt;
      } else if (placedStr === yesterdayStr) {
        yesterdayOrders++;
        yesterdayRevenue += amt;
      }

      const dayBucket = seriesMap.get(placedStr);
      if (dayBucket) {
        dayBucket.count++;
        dayBucket.revenue += amt;
      }

      if (fin === 'PAID' || fin === 'PARTIALLY_PAID') {
        paidAmount += amt;
        paidCount++;
      } else if (fin === 'PENDING' || fin === 'AUTHORIZED') {
        pendingAmount += amt;
        pendingPaymentCount++;
      }

      if (st !== 'cancelled' && log !== 'FULFILLED') {
        unfulfilledCount++;
      }

      if (st !== 'cancelled') {
        const rawCity = (o.shipping_address_snapshot?.city || '').trim();
        const rawProv = (o.shipping_address_snapshot?.province || '').trim();
        if (rawCity || rawProv) {
          const key = `${rawCity.toLowerCase()}|${rawProv.toLowerCase()}`;
          const existing = cityMap.get(key) || {
            city: rawCity || rawProv,
            province: rawProv || rawCity,
            count: 0,
            revenue: 0
          };
          existing.count += 1;
          existing.revenue += amt;
          cityMap.set(key, existing);
        }
      }
    });

    const mappedVariants = variants.filter(v => v.mapping_status === 'mapped').length;
    const pendingVariants = variants.filter(v => v.mapping_status === 'pending').length;
    const ambiguousVariants = variants.filter(v => v.mapping_status === 'ambiguous').length;
    const productionPendingUnits = prodReqs.reduce((acc, r) => acc + Number(r.net_quantity || 0), 0);

    return NextResponse.json({
      ok: true,
      migrated: true,
      connection: conn || null,
      lastOrderSyncedAt,
      recentErrors,
      recentOrders: orders.slice(0, 50).map(o => ({
        id: o.id,
        order_number: o.order_number,
        customer_name:
          o.customer_snapshot?.name ||
          [o.customer_snapshot?.firstName, o.customer_snapshot?.lastName].filter(Boolean).join(' ') ||
          'Cliente Shopify',
        operational_status: o.operational_status,
        financial_status: o.financial_status,
        fulfillment_status: o.fulfillment_status,
        total_amount: o.total_amount,
        placed_at: o.placed_at
      })),
      geoSummary: Array.from(cityMap.values())
        .sort((a, b) => b.count - a.count || b.revenue - a.revenue)
        .slice(0, 20),
      kpis: {
        totalOrders: orders.length,
        todayOrders,
        todayRevenue,
        yesterdayOrders,
        yesterdayRevenue,
        paidAmount,
        pendingAmount,
        paidCount,
        pendingPaymentCount,
        unfulfilledCount,
        newPending: stageCounts.new + stageCounts.sourcing,
        allocated: stageCounts.allocated,
        picking: stageCounts.picking,
        packing: stageCounts.packing,
        readyToShip: stageCounts.ready_to_ship,
        shipped: stageCounts.shipped,
        delivered: stageCounts.delivered,
        cancelled: stageCounts.cancelled,
        exceptions: stageCounts.exception,
        mappedVariants,
        pendingVariants,
        ambiguousVariants,
        productionPendingUnits,
        inboxPending: inboxRes.count || 0,
        outboxPending: outboxRes.count || 0,
        unresolvedErrors: recentErrors.length,
        stageCounts,
        dailySeries: Array.from(seriesMap.values())
      }
    });
  } catch (err: any) {
    return NextResponse.json({ ok: false, error: err.message || 'Error interno' }, { status: 500 });
  }
}
