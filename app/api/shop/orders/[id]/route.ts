import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id: shopOrderId } = await context.params;
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const supabaseServiceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!supabaseUrl || !supabaseServiceRoleKey) {
      return NextResponse.json({ ok: false, error: 'Configuración de servidor incompleta.' }, { status: 500 });
    }

    const supabaseAdmin = createClient(supabaseUrl, supabaseServiceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false }
    });

    const { data: order, error: ordErr } = await supabaseAdmin
      .from('shop_orders')
      .select('*, shop_order_items(*)')
      .eq('id', shopOrderId)
      .single();

    if (ordErr || !order) {
      return NextResponse.json({ ok: false, error: 'Pedido no encontrado.' }, { status: 404 });
    }

    const itemIds = (order.shop_order_items || []).map((i: any) => i.id);
    const variantGids = (order.shop_order_items || []).map((i: any) => i.variant_gid).filter(Boolean);

    const [
      mappingsRes,
      allocationsRes,
      transfersRes,
      productionRes,
      pickingRes,
      packingRes,
      shipmentsRes,
      auditRes
    ] = await Promise.all([
      variantGids.length > 0
        ? supabaseAdmin.from('shop_variant_mapping').select('*').in('variant_gid', variantGids)
        : Promise.resolve({ data: [] }),
      itemIds.length > 0
        ? supabaseAdmin.from('shop_allocations').select('*').in('shop_order_item_id', itemIds)
        : Promise.resolve({ data: [] }),
      itemIds.length > 0
        ? supabaseAdmin.from('shop_transfer_links').select('*').in('shop_order_item_id', itemIds)
        : Promise.resolve({ data: [] }),
      itemIds.length > 0
        ? supabaseAdmin.from('shop_production_links').select('*').in('shop_order_item_id', itemIds)
        : Promise.resolve({ data: [] }),
      supabaseAdmin.from('shop_picking_sessions').select('*').eq('shop_order_id', shopOrderId).order('created_at', { ascending: false }),
      supabaseAdmin.from('shop_packing_sessions').select('*').eq('shop_order_id', shopOrderId).order('created_at', { ascending: false }),
      supabaseAdmin.from('shop_shipments').select('*').eq('shop_order_id', shopOrderId).order('created_at', { ascending: false }),
      supabaseAdmin.from('shop_audit').select('*').eq('shop_order_id', shopOrderId).order('created_at', { ascending: false }).limit(50)
    ]);

    const erpProductIds = (mappingsRes.data || []).map((m: any) => m.erp_product_id).filter(Boolean);
    const erpColorIds = (mappingsRes.data || []).map((m: any) => m.erp_color_id).filter(Boolean);
    const erpSizeIds = (mappingsRes.data || []).map((m: any) => m.erp_size_id).filter(Boolean);
    const whIds = (allocationsRes.data || []).map((a: any) => a.warehouse_id).filter(Boolean);
    const packIds = (packingRes.data || []).map((p: any) => p.id);

    const [prodsRes, colsRes, sizesRes, whRes, scansRes] = await Promise.all([
      erpProductIds.length > 0 ? supabaseAdmin.from('products').select('id, nombre_producto, codigo_referencia, imagen_url').in('id', erpProductIds) : Promise.resolve({ data: [] }),
      erpColorIds.length > 0 ? supabaseAdmin.from('colors').select('id, nombre_color, hex_color').in('id', erpColorIds) : Promise.resolve({ data: [] }),
      erpSizeIds.length > 0 ? supabaseAdmin.from('sizes').select('id, codigo_talla').in('id', erpSizeIds) : Promise.resolve({ data: [] }),
      whIds.length > 0 ? supabaseAdmin.from('warehouses').select('id, nombre_bodega').in('id', whIds) : Promise.resolve({ data: [] }),
      packIds.length > 0 ? supabaseAdmin.from('shop_scan_events').select('*').in('session_id', packIds).order('scanned_at', { ascending: false }).limit(100) : Promise.resolve({ data: [] })
    ]);

    const mappingMap = new Map((mappingsRes.data || []).map((m: any) => [m.variant_gid, m]));
    const prodMap = new Map((prodsRes.data || []).map((p: any) => [p.id, p]));
    const colMap = new Map((colsRes.data || []).map((c: any) => [c.id, c]));
    const sizeMap = new Map((sizesRes.data || []).map((s: any) => [s.id, s]));
    const whMap = new Map((whRes.data || []).map((w: any) => [w.id, w]));

    const enrichedItems = (order.shop_order_items || []).map((item: any) => {
      const m = item.variant_gid ? mappingMap.get(item.variant_gid) : null;
      return {
        ...item,
        mapping: m || null,
        erp_product: m?.erp_product_id ? prodMap.get(m.erp_product_id) || null : null,
        erp_color: m?.erp_color_id ? colMap.get(m.erp_color_id) || null : null,
        erp_size: m?.erp_size_id ? sizeMap.get(m.erp_size_id) || null : null,
        allocations: (allocationsRes.data || [])
          .filter((a: any) => a.shop_order_item_id === item.id)
          .map((a: any) => ({ ...a, warehouse_name: a.warehouse_id ? whMap.get(a.warehouse_id)?.nombre_bodega || null : null }))
      };
    });

    return NextResponse.json({
      ok: true,
      order: { ...order, shop_order_items: enrichedItems },
      transfers: transfersRes.data || [],
      production: productionRes.data || [],
      pickingSessions: pickingRes.data || [],
      packingSessions: packingRes.data || [],
      scanEvents: scansRes.data || [],
      shipments: shipmentsRes.data || [],
      audit: auditRes.data || []
    });
  } catch (err: any) {
    return NextResponse.json({ ok: false, error: err.message || 'Error cargando Order 360°' }, { status: 500 });
  }
}
