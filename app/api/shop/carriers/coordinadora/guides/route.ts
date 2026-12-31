import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { createCoordinadoraGuide, resolveCoordinadoraEnv } from '@/lib/coordinadora-client';
import { resolveAndCacheOrderContacts } from '@/lib/shopify-order-address';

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
    const isToday = searchParams.get('today') === 'true' || searchParams.get('days') === '1';
    const limit = Math.min(200, Math.max(1, Number(searchParams.get('limit') || (isToday ? 100 : 10))));
    const days = Math.min(90, Math.max(1, Number(searchParams.get('days') || 7)));

    // Inicio del día actual en hora Colombia (America/Bogota, UTC-5)
    const bogotaDate = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'America/Bogota',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date());
    const sinceIso = isToday
      ? new Date(`${bogotaDate}T00:00:00-05:00`).toISOString()
      : new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString();

    const [{ data: createdRows, error: cErr }, { data: cancelledRows }, { data: shipments }] = await Promise.all([
      supabaseAdmin
        .from('shop_audit')
        .select('id, actor, shop_order_id, correlation_id, details, created_at')
        .eq('action', 'COORDINADORA_GUIDE_CREATED')
        .gte('created_at', sinceIso)
        .order('created_at', { ascending: false })
        .limit(limit),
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
        .limit(limit),
    ]);

    if (cErr) {
      return NextResponse.json({ ok: false, error: cErr.message }, { status: 500 });
    }

    const cancelledSet = new Set<string>();
    for (const c of cancelledRows || []) {
      if (c.correlation_id) cancelledSet.add(String(c.correlation_id));
      const arr = c.details?.guias;
      if (Array.isArray(arr)) arr.forEach((g: any) => cancelledSet.add(String(g)));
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
        shopOrderId: s.shop_order_id,
        orderNumber: (s as any).shop_orders?.order_number || null,
        destinatario: null,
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
        shopOrderId: r.shop_order_id || existing?.shopOrderId || null,
        orderNumber: r.details?.order_number || existing?.orderNumber || null,
        destinatario: r.details?.destinatario || null,
        celular: r.details?.celular || null,
        direccion: r.details?.direccion || null,
        ciudad: r.details?.destino || r.details?.ciudad || null,
        createdAt: r.created_at,
      });
    }

    const guides = [...byTracking.values()]
      .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)))
      .slice(0, limit);

    // Enriquecer con nombre, celular, dirección y ciudad real desde shop_orders / Shopify
    const orderIds = [...new Set(guides.map((g) => g.shopOrderId).filter(Boolean))];
    if (orderIds.length > 0) {
      const { data: orderRows } = await supabaseAdmin
        .from('shop_orders')
        .select('id, order_number, external_order_gid, customer_snapshot, shipping_address_snapshot')
        .in('id', orderIds);

      const contactByOrderId = await resolveAndCacheOrderContacts(supabaseAdmin, orderRows || []);
      const orderNumMap: Record<string, string> = {};
      for (const o of orderRows || []) {
        if (o.order_number) orderNumMap[o.id] = o.order_number;
      }

      for (const g of guides) {
        const contact = g.shopOrderId ? contactByOrderId[g.shopOrderId] : null;
        if (!contact) continue;
        if (contact.name) g.destinatario = contact.name;
        if (contact.phone) g.celular = contact.phone;
        if (contact.address) g.direccion = contact.address;
        if (contact.city) g.ciudad = contact.city;
        if (!g.orderNumber && g.shopOrderId && orderNumMap[g.shopOrderId]) {
          g.orderNumber = orderNumMap[g.shopOrderId];
        }
      }
    }

    return NextResponse.json({
      ok: true,
      today: isToday,
      bogotaDate,
      days,
      limit,
      total: guides.length,
      guides,
    });
  } catch (err: any) {
    return NextResponse.json({ ok: false, error: err.message || 'Error consultando guías' }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const { env, shopOrderId, shipmentId, guidePayload, actor = 'Operador Despachos' } = body || {};

    if (!guidePayload || typeof guidePayload !== 'object') {
      return NextResponse.json({ ok: false, error: 'guidePayload es requerido.' }, { status: 400 });
    }

    const result = await createCoordinadoraGuide(guidePayload, env);
    const trackingNumber =
      result?.codigo_remision ||
      result?.data?.codigo_remision ||
      result?.guia ||
      result?.data?.guia ||
      null;

    const supabaseAdmin = getAdminClient();
    const resolvedEnv = resolveCoordinadoraEnv(env);
    if (trackingNumber && supabaseAdmin) {
      const nowIso = new Date().toISOString();

      let orderNumber: string | null = null;
      if (shopOrderId) {
        const { data: ord } = await supabaseAdmin
          .from('shop_orders')
          .select('order_number')
          .eq('id', shopOrderId)
          .maybeSingle();
        orderNumber = ord?.order_number || null;
      }

      if (shipmentId) {
        await supabaseAdmin
          .from('shop_shipments')
          .update({
            carrier_code: 'COORDINADORA',
            tracking_number: String(trackingNumber),
            status: 'label_created',
            updated_at: nowIso,
          })
          .eq('id', shipmentId);
      } else if (shopOrderId) {
        await supabaseAdmin.from('shop_shipments').insert({
          shop_order_id: shopOrderId,
          carrier_code: 'COORDINADORA',
          tracking_number: String(trackingNumber),
          status: 'label_created',
          created_at: nowIso,
          updated_at: nowIso,
        });
      }

      await supabaseAdmin.from('shop_audit').insert({
        actor,
        origin: 'api/shop/carriers/coordinadora/guides',
        action: 'COORDINADORA_GUIDE_CREATED',
        shop_order_id: shopOrderId || null,
        correlation_id: String(trackingNumber),
        details: {
          tracking_number: String(trackingNumber),
          env: resolvedEnv,
          id_proceso: guidePayload.idProceso || null,
          order_number: orderNumber,
          destinatario: guidePayload.datosDestinatario?.nombreDestinatario || null,
          celular: guidePayload.datosDestinatario?.celularDestinatario || null,
          direccion: guidePayload.datosDestinatario?.direccionDestinatario || null,
          ciudad_dest: guidePayload.datosDestinatario?.codigoCiudadDestinatario || null,
          valoracion: guidePayload.valoracion || null,
          status: 'label_created',
        },
      });
    }

    return NextResponse.json({ ok: true, trackingNumber, data: result });
  } catch (err: any) {
    return NextResponse.json(
      { ok: false, error: err.message || 'Error creando guía en Coordinadora', details: err.payload || null },
      { status: err.status || 500 }
    );
  }
}
