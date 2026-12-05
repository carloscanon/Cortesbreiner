import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';

export async function POST(req: Request) {
  try {
    const { action, orderIds, actor = 'SuperAdministrador' } = await req.json();
    if (!Array.isArray(orderIds) || orderIds.length === 0) {
      return NextResponse.json({ ok: false, error: 'Selecciona al menos un pedido.' }, { status: 400 });
    }

    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const supabaseServiceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!supabaseUrl || !supabaseServiceRoleKey) {
      return NextResponse.json({ ok: false, error: 'Configuración de servidor incompleta.' }, { status: 500 });
    }

    const supabaseAdmin = createClient(supabaseUrl, supabaseServiceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false }
    });

    if (action === 'print_batch') {
      const { data: batch, error: bErr } = await supabaseAdmin
        .from('shop_print_batches')
        .insert({
          printed_by: actor,
          status: 'succeeded',
          total_orders: orderIds.length,
          confirmed_at: new Date().toISOString()
        })
        .select('id')
        .single();

      if (bErr || !batch) {
        return NextResponse.json({ ok: false, error: bErr?.message || 'Error creando lote de impresión' }, { status: 500 });
      }

      await supabaseAdmin.from('shop_print_items').insert(
        orderIds.map((oid: string) => ({
          batch_id: batch.id,
          shop_order_id: oid,
          result: 'printed'
        }))
      );

      await supabaseAdmin.from('shop_audit').insert(
        orderIds.map((oid: string) => ({
          actor,
          origin: 'shop/orders/bulk',
          action: 'PRINT_BATCH',
          shop_order_id: oid,
          details: { batch_id: batch.id }
        }))
      );

      return NextResponse.json({ ok: true, batchId: batch.id, count: orderIds.length });
    }

    if (action === 'mark_picking' || action === 'mark_packing') {
      const nextStatus = action === 'mark_picking' ? 'picking' : 'packing';
      const { error } = await supabaseAdmin
        .from('shop_orders')
        .update({ operational_status: nextStatus, updated_at: new Date().toISOString() })
        .in('id', orderIds);

      if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 });

      await supabaseAdmin.from('shop_audit').insert(
        orderIds.map((oid: string) => ({
          actor,
          origin: 'shop/orders/bulk',
          action: action.toUpperCase(),
          shop_order_id: oid,
          details: { nextStatus }
        }))
      );

      return NextResponse.json({ ok: true, count: orderIds.length, nextStatus });
    }

    return NextResponse.json({ ok: false, error: 'Acción masiva no soportada.' }, { status: 400 });
  } catch (err: any) {
    return NextResponse.json({ ok: false, error: err.message || 'Error en acción masiva' }, { status: 500 });
  }
}
