import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase';

export async function GET() {
  try {
    const { data: warehouses, error } = await supabaseAdmin
      .from('warehouses')
      .select('id, nombre_bodega, name, created_at')
      .order('nombre_bodega', { ascending: true });

    if (error) {
      return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
    }

    const enriched = await Promise.all(
      (warehouses || []).map(async (w: any) => {
        const { count } = await supabaseAdmin
          .from('individual_garments')
          .select('*', { count: 'exact', head: true })
          .eq('warehouse_id', w.id);
        return {
          id: w.id,
          name: w.nombre_bodega || w.name || w.id,
          garment_count: count || 0,
          created_at: w.created_at,
        };
      })
    );

    return NextResponse.json({ ok: true, warehouses: enriched });
  } catch (err: any) {
    return NextResponse.json({ ok: false, error: err.message || 'Error cargando bodegas' }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const { warehouseId } = await req.json();
    if (!warehouseId) {
      return NextResponse.json({ ok: false, error: 'warehouseId es requerido.' }, { status: 400 });
    }

    // 1. Eliminar todas las prendas individuales de esa bodega
    const { count: deletedGarments, error: gErr } = await supabaseAdmin
      .from('individual_garments')
      .delete({ count: 'exact' })
      .eq('warehouse_id', warehouseId);

    if (gErr) {
      return NextResponse.json({ ok: false, error: `Error eliminando prendas: ${gErr.message}` }, { status: 500 });
    }

    // 2. Limpiar referencias y llaves foráneas en tablas dependientes
    const { data: auditSessions } = await supabaseAdmin
      .from('audit_sessions')
      .select('id')
      .eq('location_id', warehouseId);
    const auditIds = (auditSessions || []).map((a: any) => a.id);
    if (auditIds.length > 0) {
      await supabaseAdmin.from('audit_counts').delete().in('session_id', auditIds);
      await supabaseAdmin.from('audit_discrepancies').delete().in('session_id', auditIds);
      await supabaseAdmin.from('audit_sessions').delete().in('id', auditIds);
    }

    await supabaseAdmin.from('warehouse_observations').delete().eq('warehouse_id', warehouseId);
    await supabaseAdmin.from('finished_goods_transfers').update({ origin_warehouse_id: null }).eq('origin_warehouse_id', warehouseId);
    await supabaseAdmin.from('finished_goods_transfers').update({ destination_warehouse_id: null }).eq('destination_warehouse_id', warehouseId);
    await supabaseAdmin.from('shop_allocations').delete().eq('warehouse_id', warehouseId);
    await supabaseAdmin.from('inventory').delete().eq('warehouse_id', warehouseId);

    // 3. Eliminar la bodega
    const { error: wErr } = await supabaseAdmin
      .from('warehouses')
      .delete()
      .eq('id', warehouseId);

    if (wErr) {
      return NextResponse.json({ ok: false, error: `Error eliminando bodega: ${wErr.message}` }, { status: 500 });
    }

    return NextResponse.json({
      ok: true,
      deletedGarments: deletedGarments || 0,
    });
  } catch (err: any) {
    return NextResponse.json({ ok: false, error: err.message || 'Error eliminando bodega' }, { status: 500 });
  }
}
