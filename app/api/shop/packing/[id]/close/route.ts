import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id: shopOrderId } = await context.params;
    const { allowPartial = false, weightKg = null, packageCount = 1 } = await req.json().catch(() => ({}));

    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const supabaseServiceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!supabaseUrl || !supabaseServiceRoleKey) {
      return NextResponse.json({ ok: false, error: 'Configuración de servidor incompleta.' }, { status: 500 });
    }

    const supabaseAdmin = createClient(supabaseUrl, supabaseServiceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false }
    });

    const { data: items } = await supabaseAdmin
      .from('shop_order_items')
      .select('quantity')
      .eq('shop_order_id', shopOrderId);

    const requiredQty = (items || []).reduce((acc, i) => acc + Number(i.quantity || 0), 0);

    const { data: session } = await supabaseAdmin
      .from('shop_packing_sessions')
      .select('id')
      .eq('shop_order_id', shopOrderId)
      .eq('status', 'open')
      .maybeSingle();

    if (!session) {
      return NextResponse.json({ ok: false, error: 'No hay sesión de packing abierta.' }, { status: 400 });
    }

    const { count: scannedValid } = await supabaseAdmin
      .from('shop_scan_events')
      .select('id', { count: 'exact', head: true })
      .eq('session_id', session.id)
      .eq('is_valid', true);

    if ((scannedValid || 0) < requiredQty && !allowPartial) {
      return NextResponse.json(
        { ok: false, error: `Faltan prendas por escanear (${scannedValid || 0}/${requiredQty}).` },
        { status: 400 }
      );
    }

    const nextSessionStatus = (scannedValid || 0) < requiredQty ? 'partial_authorized' : 'closed';
    await supabaseAdmin
      .from('shop_packing_sessions')
      .update({
        status: nextSessionStatus,
        package_count: packageCount,
        weight_kg: weightKg,
        closed_at: new Date().toISOString()
      })
      .eq('id', session.id);

    await supabaseAdmin
      .from('shop_orders')
      .update({ operational_status: 'ready_to_ship', updated_at: new Date().toISOString() })
      .eq('id', shopOrderId);

    return NextResponse.json({ ok: true, status: nextSessionStatus, scannedValid: scannedValid || 0, requiredQty });
  } catch (err: any) {
    return NextResponse.json({ ok: false, error: err.message || 'Error cerrando packing' }, { status: 500 });
  }
}
