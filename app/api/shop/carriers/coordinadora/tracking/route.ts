import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { resolveCoordinadoraEnv, trackCoordinadoraGuides } from '@/lib/coordinadora-client';
import { resolveAndCacheOrderContacts } from '@/lib/shopify-order-address';

function getAdminClient() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseServiceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!supabaseUrl || !supabaseServiceRoleKey) return null;
  return createClient(supabaseUrl, supabaseServiceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}

export async function POST(req: Request) {
  try {
    const body = await req.json().catch(() => ({}));
    const rawGuias = Array.isArray(body?.guias)
      ? body.guias
      : typeof body?.guia === 'string'
      ? [body.guia]
      : [];

    const guias = rawGuias
      .map((g: any) => String(g || '').split('.')[0].trim())
      .filter(Boolean);

    if (guias.length === 0) {
      return NextResponse.json(
        { ok: false, error: 'Debes enviar al menos un número de guía válido.' },
        { status: 400 }
      );
    }

    const primaryEnv = resolveCoordinadoraEnv(body?.env);
    const fallbackEnv = primaryEnv === 'test' ? 'prod' : 'test';

    let result = await trackCoordinadoraGuides(guias, primaryEnv);
    let resolvedEnv = primaryEnv;

    const foundPrimary = Array.isArray(result?.data?.guias_consultadas)
      ? result.data.guias_consultadas.length
      : 0;

    if (foundPrimary === 0) {
      try {
        const fbResult = await trackCoordinadoraGuides(guias, fallbackEnv);
        const foundFallback = Array.isArray(fbResult?.data?.guias_consultadas)
          ? fbResult.data.guias_consultadas.length
          : 0;
        if (foundFallback > 0) {
          result = fbResult;
          resolvedEnv = fallbackEnv;
        }
      } catch {
        // Keep primary result if fallback fails
      }
    }

    // Enriquecer guias_consultadas con destinatario y celular desde shop_audit / shop_orders
    const consulted: any[] = Array.isArray(result?.data?.guias_consultadas)
      ? result.data.guias_consultadas
      : [];
    const supabaseAdmin = getAdminClient();
    if (consulted.length > 0 && supabaseAdmin) {
      const trackingNums = consulted.map((g) => String(g.guia)).filter(Boolean);
      const refs = [...new Set(consulted.map((g) => String(g.referencia || '').trim()).filter(Boolean))];

      const [{ data: auditRows }, { data: orderRows }] = await Promise.all([
        supabaseAdmin
          .from('shop_audit')
          .select('correlation_id, details, shop_order_id')
          .eq('action', 'COORDINADORA_GUIDE_CREATED')
          .in('correlation_id', trackingNums),
        refs.length > 0
          ? supabaseAdmin
              .from('shop_orders')
              .select('id, order_number, external_order_gid, customer_snapshot, shipping_address_snapshot')
              .in('order_number', refs)
          : Promise.resolve({ data: [] as any[] }),
      ]);

      const contactByOrderId = await resolveAndCacheOrderContacts(supabaseAdmin, orderRows || []);
      const auditByTn: Record<string, any> = {};
      for (const a of auditRows || []) {
        if (a.correlation_id && !auditByTn[a.correlation_id]) auditByTn[a.correlation_id] = a;
      }
      const orderByRef: Record<string, any> = {};
      for (const o of orderRows || []) {
        if (o.order_number) orderByRef[o.order_number] = o;
      }

      for (const g of consulted) {
        const a = auditByTn[String(g.guia)];
        const o = g.referencia ? orderByRef[String(g.referencia).trim()] : null;
        const contact = o ? contactByOrderId[o.id] : null;

        g.destinatario = contact?.name || a?.details?.destinatario || null;
        g.celular = a?.details?.celular || contact?.phone || null;
        g.direccion = a?.details?.direccion || contact?.address || null;
        if (!g.destino && contact?.city) g.destino = contact.city;
      }
    }

    return NextResponse.json({ ok: true, guias, resolvedEnv, data: result });
  } catch (err: any) {
    return NextResponse.json(
      { ok: false, error: err.message || 'Error consultando rastreo en Coordinadora', details: err.payload || null },
      { status: err.status || 500 }
    );
  }
}
