import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { resolveCoordinadoraEnv, trackCoordinadoraGuides } from '@/lib/coordinadora-client';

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
    const supabaseAdmin = getAdminClient();
    if (!supabaseAdmin) {
      return NextResponse.json({ ok: false, error: 'Configuración de servidor incompleta.' }, { status: 500 });
    }

    const body = await req.json().catch(() => ({}));
    const env = resolveCoordinadoraEnv(body?.env || 'prod');
    const actor = String(body?.actor || 'SuperAdmin');

    let candidates: string[] = [];
    if (Array.isArray(body?.guias) && body.guias.length > 0) {
      candidates = body.guias
        .map((g: any) => String(g || '').split('.')[0].trim())
        .filter((g: string) => /^\d{8,15}$/.test(g));
    } else if (body?.from && body?.to) {
      const start = BigInt(String(body.from).split('.')[0].trim());
      const end = BigInt(String(body.to).split('.')[0].trim());
      if (end < start) {
        return NextResponse.json({ ok: false, error: 'La guía final debe ser mayor o igual a la inicial.' }, { status: 400 });
      }
      const count = Number(end - start + BigInt(1));
      if (count > 100) {
        return NextResponse.json({ ok: false, error: 'Máximo 100 guías por importación.' }, { status: 400 });
      }
      for (let i = 0; i < count; i++) {
        candidates.push((start + BigInt(i)).toString());
      }
    }

    candidates = [...new Set(candidates)];
    if (candidates.length === 0) {
      return NextResponse.json(
        { ok: false, error: 'Ingresa al menos una guía válida o un rango Desde/Hasta.' },
        { status: 400 }
      );
    }

    const trackingRes = await trackCoordinadoraGuides(candidates, env);
    const foundGuides: any[] = Array.isArray(trackingRes?.data?.guias_consultadas)
      ? trackingRes.data.guias_consultadas
      : [];
    const notFoundCount = Array.isArray(trackingRes?.data?.guias_incorrectas)
      ? trackingRes.data.guias_incorrectas.length
      : candidates.length - foundGuides.length;

    if (foundGuides.length === 0) {
      return NextResponse.json({
        ok: true,
        importedCount: 0,
        skippedCount: 0,
        notFoundCount,
        imported: [],
        message: `No se encontraron guías válidas en ${env.toUpperCase()} para ese rango/lista.`,
      });
    }

    const foundNumbers = foundGuides.map((g) => String(g.guia));
    const { data: existingAudit } = await supabaseAdmin
      .from('shop_audit')
      .select('correlation_id')
      .eq('action', 'COORDINADORA_GUIDE_CREATED')
      .in('correlation_id', foundNumbers);

    const existingSet = new Set((existingAudit || []).map((r) => String(r.correlation_id)));

    // Buscar pedidos vinculados por referencia (#BRxxxx)
    const refs = [...new Set(foundGuides.map((g) => String(g.referencia || '').trim()).filter(Boolean))];
    const orderByRef: Record<string, any> = {};
    if (refs.length > 0) {
      const { data: orders } = await supabaseAdmin
        .from('shop_orders')
        .select('id, order_number, customer_snapshot, shipping_address_snapshot')
        .in('order_number', refs);
      for (const o of orders || []) {
        if (o.order_number) orderByRef[o.order_number] = o;
      }
    }

    const imported: string[] = [];
    let skippedCount = 0;

    for (const g of foundGuides) {
      const tn = String(g.guia);
      if (existingSet.has(tn)) {
        skippedCount++;
        continue;
      }

      const ref = String(g.referencia || '').trim() || null;
      const matchedOrder = ref ? orderByRef[ref] || null : null;
      const shopOrderId = matchedOrder?.id || null;
      const snapName = `${matchedOrder?.customer_snapshot?.firstName || ''} ${matchedOrder?.customer_snapshot?.lastName || ''}`.trim();
      const customerName =
        snapName ||
        matchedOrder?.shipping_address_snapshot?.name ||
        g.destino ||
        null;
      const customerPhone =
        matchedOrder?.shipping_address_snapshot?.phone ||
        matchedOrder?.customer_snapshot?.phone ||
        null;
      const isDelivered = Number(g.id_estado_actual) === 8;
      const status = isDelivered ? 'delivered' : 'label_created';

      await supabaseAdmin.from('shop_audit').insert({
        actor,
        origin: 'api/shop/carriers/coordinadora/import',
        action: 'COORDINADORA_GUIDE_CREATED',
        shop_order_id: shopOrderId,
        correlation_id: tn,
        details: {
          tracking_number: tn,
          env,
          order_number: ref,
          destinatario: customerName,
          celular: customerPhone,
          destino: g.destino || null,
          origen: g.origen || null,
          estado_actual: g.estado_actual || null,
          status,
          imported: true,
        },
      });

      if (shopOrderId) {
        const { data: existingShip } = await supabaseAdmin
          .from('shop_shipments')
          .select('id')
          .eq('tracking_number', tn)
          .limit(1)
          .maybeSingle();

        if (!existingShip) {
          const nowIso = new Date().toISOString();
          await supabaseAdmin.from('shop_shipments').insert({
            shop_order_id: shopOrderId,
            carrier_code: 'COORDINADORA',
            tracking_number: tn,
            status,
            created_at: nowIso,
            updated_at: nowIso,
          });
        }
      }

      imported.push(tn);
    }

    return NextResponse.json({
      ok: true,
      importedCount: imported.length,
      skippedCount,
      notFoundCount,
      imported,
      message: `✓ ${imported.length} guía(s) importada(s) a BD${skippedCount > 0 ? ` · ${skippedCount} ya existían` : ''}${notFoundCount > 0 ? ` · ${notFoundCount} no encontradas en ${env.toUpperCase()}` : ''}.`,
    });
  } catch (err: any) {
    return NextResponse.json(
      { ok: false, error: err.message || 'Error importando guías desde Coordinadora' },
      { status: err.status || 500 }
    );
  }
}
