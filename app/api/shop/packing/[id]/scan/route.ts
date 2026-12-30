import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id: shopOrderId } = await context.params;
    const { barcode, operatorName = 'Operador' } = await req.json();

    if (!barcode) {
      return NextResponse.json({ ok: false, error: 'Código de barras requerido.' }, { status: 400 });
    }

    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const supabaseServiceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!supabaseUrl || !supabaseServiceRoleKey) {
      return NextResponse.json({ ok: false, error: 'Configuración de servidor incompleta.' }, { status: 500 });
    }

    const supabaseAdmin = createClient(supabaseUrl, supabaseServiceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false }
    });

    const { data: garment } = await supabaseAdmin
      .from('individual_garments')
      .select('id, barcode, reference_name, color_name, size_code, status, warehouse_id, store_id')
      .eq('barcode', String(barcode).trim())
      .maybeSingle();

    let garmentWarehouseName: string | null = null;
    if (garment?.warehouse_id) {
      const { data: wh } = await supabaseAdmin
        .from('warehouses')
        .select('nombre_bodega')
        .eq('id', garment.warehouse_id)
        .maybeSingle();
      garmentWarehouseName = wh?.nombre_bodega || garment.warehouse_id;
    }

    let { data: session } = await supabaseAdmin
      .from('shop_packing_sessions')
      .select('id, status')
      .eq('shop_order_id', shopOrderId)
      .eq('status', 'open')
      .maybeSingle();

    if (!session) {
      const { data: created, error: sessErr } = await supabaseAdmin
        .from('shop_packing_sessions')
        .insert({ shop_order_id: shopOrderId, operator_name: operatorName, status: 'open' })
        .select('id, status')
        .single();
      if (sessErr) return NextResponse.json({ ok: false, error: sessErr.message }, { status: 500 });
      session = created;
    }

    const isValid = Boolean(garment && garment.status === 'Aprobada');
    const errorReason = !garment ? 'Código no encontrado' : (garment.status !== 'Aprobada' ? `Estado inválido: ${garment.status}` : null);

    await supabaseAdmin.from('shop_scan_events').insert({
      session_type: 'packing',
      session_id: session.id,
      barcode: String(barcode).trim(),
      garment_id: garment?.id || null,
      is_valid: isValid,
      error_reason: errorReason,
      scanned_by: operatorName
    });

    if (!isValid) {
      return NextResponse.json({ ok: false, error: errorReason, sessionId: session.id }, { status: 400 });
    }

    return NextResponse.json({
      ok: true,
      sessionId: session.id,
      garment: { ...garment, warehouse_name: garmentWarehouseName }
    });
  } catch (err: any) {
    return NextResponse.json({ ok: false, error: err.message || 'Error en escaneo' }, { status: 500 });
  }
}
