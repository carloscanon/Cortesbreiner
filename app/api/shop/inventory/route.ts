import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';

export async function GET() {
  try {
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const supabaseServiceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!supabaseUrl || !supabaseServiceRoleKey) {
      return NextResponse.json({ ok: false, error: 'Configuración de servidor incompleta.' }, { status: 500 });
    }

    const supabaseAdmin = createClient(supabaseUrl, supabaseServiceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false }
    });

    const [{ data: stock, error: stockErr }, { data: allocations }] = await Promise.all([
      supabaseAdmin
        .from('finished_goods_stock')
        .select('id, warehouse_id, product_id, color_id, size_id, cantidad_disponible, cantidad_reservada, cantidad_en_transito, cantidad_reproceso, warehouses(id, nombre_bodega), products(id, nombre_producto, codigo_referencia), colors(id, nombre_color), sizes(id, codigo_talla)')
        .gt('cantidad_disponible', 0)
        .limit(500),
      supabaseAdmin
        .from('shop_allocations')
        .select('warehouse_id, quantity, status')
        .in('status', ['reserved', 'in_transfer', 'picked'])
    ]);

    if (stockErr) {
      return NextResponse.json({ ok: false, error: stockErr.message }, { status: 500 });
    }

    const shopReservedByWh = new Map<string, number>();
    (allocations || []).forEach(a => {
      if (a.warehouse_id) {
        shopReservedByWh.set(a.warehouse_id, (shopReservedByWh.get(a.warehouse_id) || 0) + Number(a.quantity || 0));
      }
    });

    const items = (stock || []).map((s: any) => ({
      id: s.id,
      warehouse: s.warehouses?.nombre_bodega || '—',
      warehouse_id: s.warehouse_id,
      product: s.products?.nombre_producto || '—',
      sku: s.products?.codigo_referencia || '—',
      color: s.colors?.nombre_color || '—',
      size: s.sizes?.codigo_talla || '—',
      available: Number(s.cantidad_disponible || 0),
      erp_reserved: Number(s.cantidad_reservada || 0),
      in_transit: Number(s.cantidad_en_transito || 0),
      quality_blocked: Number(s.cantidad_reproceso || 0),
      shop_reserved: shopReservedByWh.get(s.warehouse_id) || 0
    }));

    return NextResponse.json({ ok: true, items });
  } catch (err: any) {
    return NextResponse.json({ ok: false, error: err.message || 'Error interno' }, { status: 500 });
  }
}
