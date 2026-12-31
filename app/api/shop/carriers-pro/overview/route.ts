import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { resolveAndCacheOrderContacts } from '@/lib/shopify-order-address';
import { interpolatePositionByStage, resolveDaneGeo } from '@/lib/colombia-dane-geo';

function getAdminClient() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseServiceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!supabaseUrl || !supabaseServiceRoleKey) return null;
  return createClient(supabaseUrl, supabaseServiceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}

export async function GET(req: Request) {
  try {
    const supabaseAdmin = getAdminClient();
    if (!supabaseAdmin) {
      return NextResponse.json({ ok: false, error: 'Configuración de servidor incompleta.' }, { status: 500 });
    }

    const { searchParams } = new URL(req.url);
    const search = (searchParams.get('search') || '').trim().toLowerCase();
    const statusFilter = (searchParams.get('status') || 'all').trim().toLowerCase();
    const corridor = (searchParams.get('corridor') || 'all').trim().toLowerCase();
    const days = Math.min(90, Math.max(1, Number(searchParams.get('days') || 7)));
    const page = Math.max(1, Number(searchParams.get('page') || 1));
    const pageSize = Math.min(50, Math.max(5, Number(searchParams.get('pageSize') || 10)));

    const bogotaDate = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'America/Bogota',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date());
    const todayStartIso = new Date(`${bogotaDate}T00:00:00-05:00`).toISOString();
    const sinceIso =
      days === 1 ? todayStartIso : new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString();

    const [{ data: createdRows, error: cErr }, { data: cancelledRows }, { data: shipments }] = await Promise.all([
      supabaseAdmin
        .from('shop_audit')
        .select('id, actor, shop_order_id, correlation_id, details, created_at')
        .eq('action', 'COORDINADORA_GUIDE_CREATED')
        .gte('created_at', sinceIso)
        .order('created_at', { ascending: false })
        .limit(300),
      supabaseAdmin
        .from('shop_audit')
        .select('correlation_id, details, created_at')
        .eq('action', 'COORDINADORA_GUIDE_CANCELLED')
        .gte('created_at', sinceIso),
      supabaseAdmin
        .from('shop_shipments')
        .select('id, shop_order_id, carrier_code, tracking_number, status, created_at, shop_orders(order_number)')
        .eq('carrier_code', 'COORDINADORA')
        .gte('created_at', sinceIso)
        .order('created_at', { ascending: false })
        .limit(300),
    ]);

    if (cErr) {
      return NextResponse.json({ ok: false, error: cErr.message }, { status: 500 });
    }

    const cancelledSet = new Set<string>();
    for (const c of cancelledRows || []) {
      if (c.correlation_id) cancelledSet.add(String(c.correlation_id));
      if (Array.isArray(c.details?.guias)) {
        c.details.guias.forEach((g: any) => cancelledSet.add(String(g)));
      }
    }

    const byTracking = new Map<string, any>();
    for (const s of shipments || []) {
      if (!s.tracking_number) continue;
      const tn = String(s.tracking_number);
      byTracking.set(tn, {
        trackingNumber: tn,
        env: 'prod',
        idProceso: null,
        status: cancelledSet.has(tn) ? 'cancelled' : s.status,
        estadoActual: null,
        shopOrderId: s.shop_order_id,
        orderNumber: (s as any).shop_orders?.order_number || null,
        destinatario: null,
        celular: null,
        direccion: null,
        ciudad: null,
        origen: 'BOGOTA(CUN)',
        createdAt: s.created_at,
      });
    }

    for (const r of createdRows || []) {
      const tn = String(r.correlation_id || r.details?.tracking_number || '');
      if (!tn) continue;
      const existing = byTracking.get(tn);
      byTracking.set(tn, {
        trackingNumber: tn,
        env: r.details?.env || existing?.env || 'test',
        idProceso: r.details?.id_proceso || existing?.idProceso || null,
        status: cancelledSet.has(tn) ? 'cancelled' : existing?.status || r.details?.status || 'label_created',
        estadoActual: r.details?.estado_actual || null,
        shopOrderId: r.shop_order_id || existing?.shopOrderId || null,
        orderNumber: r.details?.order_number || existing?.orderNumber || null,
        destinatario: r.details?.destinatario || null,
        celular: r.details?.celular || null,
        direccion: r.details?.direccion || null,
        ciudad: r.details?.destino || r.details?.ciudad_dest || null,
        origen: r.details?.origen || 'BOGOTA(CUN)',
        createdAt: r.created_at,
      });
    }

    let allGuides = [...byTracking.values()].sort((a, b) =>
      String(b.createdAt).localeCompare(String(a.createdAt))
    );

    // Enriquecer con shop_orders
    const orderIds = [...new Set(allGuides.map((g) => g.shopOrderId).filter(Boolean))];
    if (orderIds.length > 0) {
      const { data: orderRows } = await supabaseAdmin
        .from('shop_orders')
        .select('id, order_number, external_order_gid, customer_snapshot, shipping_address_snapshot')
        .in('id', orderIds);
      const contactMap = await resolveAndCacheOrderContacts(supabaseAdmin, orderRows || []);
      for (const g of allGuides) {
        const c = g.shopOrderId ? contactMap[g.shopOrderId] : null;
        if (!c) continue;
        if (c.name) g.destinatario = c.name;
        if (c.phone) g.celular = c.phone;
        if (c.address) g.direccion = c.address;
        if (c.city) g.ciudad = c.city;
      }
    }

    // Añadir coordenadas reales (DANE) y progreso
    allGuides = allGuides.map((g) => {
      const originGeo = resolveDaneGeo(g.origen);
      const destGeo = resolveDaneGeo(g.ciudad);
      const sameCity = Math.abs(originGeo.lat - destGeo.lat) < 0.002 && Math.abs(originGeo.lng - destGeo.lng) < 0.002;
      const effDestLat = sameCity ? destGeo.lat + 0.055 : destGeo.lat;
      const effDestLng = sameCity ? destGeo.lng - 0.045 : destGeo.lng;
      const currentPos = interpolatePositionByStage(originGeo, destGeo, g.estadoActual || g.status);

      return {
        ...g,
        origin_lat: originGeo.lat,
        origin_lng: originGeo.lng,
        dest_lat: effDestLat,
        dest_lng: effDestLng,
        current_lat: currentPos.lat,
        current_lng: currentPos.lng,
        progress: currentPos.progress,
      };
    });

    // KPIs reales
    const todayGuides = allGuides.filter((g) => String(g.createdAt) >= todayStartIso);
    const kpis = {
      totalToday: todayGuides.length,
      inTransit: allGuides.filter((g) => {
        const st = String(g.estadoActual || g.status || '').toLowerCase();
        return !st.includes('entreg') && g.status !== 'cancelled' && (st.includes('recog') || st.includes('transp') || st.includes('terminal') || st.includes('distribu') || st === 'dispatched' || st === 'in_transit');
      }).length,
      delivered: allGuides.filter((g) => {
        const st = String(g.estadoActual || g.status || '').toLowerCase();
        return st.includes('entreg') || g.status === 'delivered';
      }).length,
      cancelled: allGuides.filter((g) => g.status === 'cancelled').length,
      totalPeriod: allGuides.length,
    };

    // Filtros operativos
    let filtered = allGuides;
    if (search) {
      filtered = filtered.filter((g) =>
        [g.trackingNumber, g.orderNumber, g.destinatario, g.celular, g.ciudad]
          .filter(Boolean)
          .some((v) => String(v).toLowerCase().includes(search))
      );
    }
    if (statusFilter !== 'all') {
      filtered = filtered.filter((g) => {
        const st = String(g.estadoActual || g.status || '').toLowerCase();
        if (statusFilter === 'cancelled') return g.status === 'cancelled';
        if (statusFilter === 'delivered') return st.includes('entreg') || g.status === 'delivered';
        if (statusFilter === 'in_transit') return !st.includes('entreg') && g.status !== 'cancelled';
        return g.status === statusFilter;
      });
    }
    if (corridor !== 'all') {
      filtered = filtered.filter((g) => {
        const c = String(g.ciudad || '').toUpperCase();
        if (corridor === 'bogota-soacha') return c.includes('SOACHA') || c.includes('BOGOT');
        if (corridor === 'bogota-sopo') return c.includes('SOPO') || c.includes('CHIA') || c.includes('ZIPA');
        if (corridor === 'nacional') return !c.includes('BOGOT') && !c.includes('SOACHA') && !c.includes('SOPO');
        return true;
      });
    }

    const totalFiltered = filtered.length;
    const totalPages = Math.max(1, Math.ceil(totalFiltered / pageSize));
    const safePage = Math.min(page, totalPages);
    const paged = filtered.slice((safePage - 1) * pageSize, safePage * pageSize);

    return NextResponse.json({
      ok: true,
      bogotaDate,
      kpis,
      pagination: { page: safePage, pageSize, total: totalFiltered, totalPages },
      guides: paged,
      mapGuides: filtered.slice(0, 25),
    });
  } catch (err: any) {
    return NextResponse.json({ ok: false, error: err.message || 'Error cargando overview' }, { status: 500 });
  }
}
