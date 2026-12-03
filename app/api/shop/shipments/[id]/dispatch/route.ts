import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id: shipmentId } = await context.params;
    const { dispatchedBy = 'SuperAdministrador' } = await req.json().catch(() => ({}));

    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const supabaseServiceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!supabaseUrl || !supabaseServiceRoleKey) {
      return NextResponse.json({ ok: false, error: 'Configuración de servidor incompleta.' }, { status: 500 });
    }

    const supabaseAdmin = createClient(supabaseUrl, supabaseServiceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false }
    });

    const { data: shipment, error: shErr } = await supabaseAdmin
      .from('shop_shipments')
      .select('*')
      .eq('id', shipmentId)
      .single();

    if (shErr || !shipment) {
      return NextResponse.json({ ok: false, error: 'Envío no encontrado.' }, { status: 404 });
    }

    const nowIso = new Date().toISOString();
    await supabaseAdmin
      .from('shop_shipments')
      .update({ status: 'dispatched', dispatched_by: dispatchedBy, dispatched_at: nowIso, updated_at: nowIso })
      .eq('id', shipmentId);

    await supabaseAdmin
      .from('shop_orders')
      .update({ operational_status: 'shipped', updated_at: nowIso })
      .eq('id', shipment.shop_order_id);

    await supabaseAdmin.from('shop_outbox').upsert({
      idempotency_key: `fulfill_${shipmentId}`,
      operation: 'SHOPIFY_FULFILLMENT_CREATE',
      reference_id: shipment.shop_order_id,
      payload: {
        shipment_id: shipmentId,
        tracking_number: shipment.tracking_number,
        carrier_code: shipment.carrier_code,
        tracking_url: shipment.tracking_url
      },
      status: 'pending'
    }, { onConflict: 'idempotency_key', ignoreDuplicates: true });

    return NextResponse.json({ ok: true, shipmentId, dispatchedAt: nowIso });
  } catch (err: any) {
    return NextResponse.json({ ok: false, error: err.message || 'Error al despachar' }, { status: 500 });
  }
}
