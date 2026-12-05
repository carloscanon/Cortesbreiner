import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { normalizeGeoLocation } from '@/lib/colombia-divipola';

export async function GET(req: Request) {
  try {
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const supabaseServiceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!supabaseUrl || !supabaseServiceRoleKey) {
      return NextResponse.json({ ok: false, error: 'Configuración de servidor incompleta.' }, { status: 500 });
    }

    const supabaseAdmin = createClient(supabaseUrl, supabaseServiceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false }
    });

    const { searchParams } = new URL(req.url);
    const search = (searchParams.get('search') || '').trim().toLowerCase();

    const { data: orders, error } = await supabaseAdmin
      .from('shop_orders')
      .select('id, order_number, placed_at, total_amount, operational_status, financial_status, customer_id, customer_snapshot, shipping_address_snapshot')
      .order('placed_at', { ascending: false })
      .limit(2000);

    if (error) {
      return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
    }

    const custMap = new Map<string, any>();

    for (const o of orders || []) {
      const snap = o.customer_snapshot || {};
      const addr = o.shipping_address_snapshot || {};
      const name =
        snap.name ||
        [snap.firstName, snap.lastName].filter(Boolean).join(' ').trim() ||
        'Cliente Shopify';
      const email = (snap.email || '').trim();
      const key = email.toLowerCase() || o.customer_id || name.toLowerCase();

      const geo = normalizeGeoLocation(addr.city, addr.province);
      const amt = Number(o.total_amount || 0);
      const isCancelled = o.operational_status === 'cancelled';
      const fin = (o.financial_status || '').toUpperCase();
      const isPaid = fin === 'PAID' || fin === 'PARTIALLY_PAID';

      const existing = custMap.get(key) || {
        key,
        name,
        email: email || 'Sin correo',
        city: geo.city,
        department: geo.department,
        ordersCount: 0,
        totalSpent: 0,
        paidAmount: 0,
        lastOrderAt: o.placed_at,
        lastOrderNumber: o.order_number
      };

      if (!isCancelled) {
        existing.ordersCount += 1;
        existing.totalSpent += amt;
        if (isPaid) existing.paidAmount += amt;
      }

      if (o.placed_at && (!existing.lastOrderAt || o.placed_at > existing.lastOrderAt)) {
        existing.lastOrderAt = o.placed_at;
        existing.lastOrderNumber = o.order_number;
      }

      custMap.set(key, existing);
    }

    let customers = Array.from(custMap.values()).sort((a, b) => b.totalSpent - a.totalSpent);

    if (search) {
      customers = customers.filter(
        c =>
          c.name.toLowerCase().includes(search) ||
          c.email.toLowerCase().includes(search) ||
          c.city.toLowerCase().includes(search) ||
          c.department.toLowerCase().includes(search)
      );
    }

    const totalCustomers = customers.length;
    const repeatCustomers = customers.filter(c => c.ordersCount > 1).length;
    const totalRevenue = customers.reduce((acc, c) => acc + c.totalSpent, 0);
    const avgLtv = totalCustomers > 0 ? Math.round(totalRevenue / totalCustomers) : 0;

    return NextResponse.json({
      ok: true,
      kpis: {
        totalCustomers,
        repeatCustomers,
        totalRevenue,
        avgLtv
      },
      customers
    });
  } catch (err: any) {
    return NextResponse.json({ ok: false, error: err.message || 'Error interno' }, { status: 500 });
  }
}
