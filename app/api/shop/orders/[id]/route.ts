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

    const [prodsRes, colsRes, sizesRes, whRes, allWhRes, scansRes] = await Promise.all([
      erpProductIds.length > 0 ? supabaseAdmin.from('products').select('id, nombre_producto, codigo_referencia, imagen_url').in('id', erpProductIds) : Promise.resolve({ data: [] }),
      erpColorIds.length > 0 ? supabaseAdmin.from('colors').select('id, nombre_color, hex_color').in('id', erpColorIds) : Promise.resolve({ data: [] }),
      erpSizeIds.length > 0 ? supabaseAdmin.from('sizes').select('id, codigo_talla').in('id', erpSizeIds) : Promise.resolve({ data: [] }),
      whIds.length > 0 ? supabaseAdmin.from('warehouses').select('id, nombre_bodega').in('id', whIds) : Promise.resolve({ data: [] }),
      supabaseAdmin.from('warehouses').select('id, nombre_bodega').order('nombre_bodega', { ascending: true }),
      packIds.length > 0 ? supabaseAdmin.from('shop_scan_events').select('*').in('session_id', packIds).order('scanned_at', { ascending: false }).limit(100) : Promise.resolve({ data: [] })
    ]);

    const mappingMap = new Map((mappingsRes.data || []).map((m: any) => [m.variant_gid, m]));
    const prodMap = new Map((prodsRes.data || []).map((p: any) => [p.id, p]));
    const colMap = new Map((colsRes.data || []).map((c: any) => [c.id, c]));
    const sizeMap = new Map((sizesRes.data || []).map((s: any) => [s.id, s]));
    const whMap = new Map((whRes.data || []).map((w: any) => [w.id, w]));
    const allWhMap = new Map((allWhRes.data || []).map((w: any) => [w.id, w.nombre_bodega || w.id]));
    const defaultPrincipalWh =
      (allWhRes.data || []).find((w: any) => String(w.nombre_bodega || '').toLowerCase().includes('101')) ||
      (allWhRes.data || [])[0] ||
      null;

    // Consultar disponibilidad real en individual_garments por bodega usando palabras clave de ERP o del título Shopify
    const GENERIC_WORDS = new Set(['body', 'premium', 'top', 'blusa', 'camisa', 'pantalon', 'vestido', 'falda', 'short', 'conjunto', 'negro', 'blanco', 'cafe', 'verde', 'militar', 'azul', 'oscuro', 'vinotinto', 'rojo', 'lila', 'crema', 'camel', 'beige', 'gris', 'rosa', 'palo', 'bebe', 'amarillo', 'durazno', 'terracota', 'oliva', 'sm', 'lxl']);
    const extractKeywords = (text: string) =>
      String(text || '')
        .toLowerCase()
        .replace(/[()\/\-_]/g, ' ')
        .split(/\s+/)
        .filter((w) => w.length >= 3 && !GENERIC_WORDS.has(w));

    const allKeywords = Array.from(
      new Set(
        (order.shop_order_items || []).flatMap((item: any) => {
          const m = item.variant_gid ? mappingMap.get(item.variant_gid) : null;
          const erpProd = m?.erp_product_id ? prodMap.get(m.erp_product_id) : null;
          return [...extractKeywords(erpProd?.nombre_producto || ''), ...extractKeywords(item.title || '')];
        })
      )
    );

    let garmentsList: any[] = [];
    if (allKeywords.length > 0) {
      const orFilter = allKeywords.slice(0, 12).map((kw) => `reference_name.ilike.%${kw}%`).join(',');
      const { data: gData } = await supabaseAdmin
        .from('individual_garments')
        .select('id, reference_name, color_name, size_code, warehouse_id, status')
        .eq('status', 'Aprobada')
        .not('warehouse_id', 'is', null)
        .or(orFilter)
        .limit(10000);
      garmentsList = gData || [];
    }

    const normSize = (s: string) => String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '');

    const enrichedItems = (order.shop_order_items || []).map((item: any) => {
      const m = item.variant_gid ? mappingMap.get(item.variant_gid) : null;
      const erpProd = m?.erp_product_id ? prodMap.get(m.erp_product_id) || null : null;
      const erpCol = m?.erp_color_id ? colMap.get(m.erp_color_id) || null : null;
      const erpSize = m?.erp_size_id ? sizeMap.get(m.erp_size_id) || null : null;

      const itemKeywords = Array.from(
        new Set([...extractKeywords(erpProd?.nombre_producto || ''), ...extractKeywords(item.title || '')])
      );
      const targetSize = normSize(erpSize?.codigo_talla || item.variant_title || '');

      // Correlacionar stock real por bodega
      const stockMap: Record<string, number> = {};
      if (itemKeywords.length > 0) {
        for (const g of garmentsList) {
          const gRef = String(g.reference_name || '').toLowerCase();
          const matchesKeyword = itemKeywords.some((kw) => gRef.split(/[\s\-_]+/).includes(kw));
          if (!matchesKeyword) continue;
          if (targetSize && g.size_code && normSize(g.size_code) !== targetSize) continue;
          if (g.warehouse_id) {
            stockMap[g.warehouse_id] = (stockMap[g.warehouse_id] || 0) + 1;
          }
        }
      }
      const stockByWarehouse = Object.entries(stockMap)
        .map(([warehouse_id, available]) => ({
          warehouse_id,
          warehouse_name: allWhMap.get(warehouse_id) || warehouse_id,
          available
        }))
        .sort((a, b) => b.available - a.available);

      // Asegurar que Bodega 101 Principal siempre esté presente y seleccionable
      if (defaultPrincipalWh && !stockByWarehouse.some((sw) => sw.warehouse_id === defaultPrincipalWh.id)) {
        stockByWarehouse.unshift({
          warehouse_id: defaultPrincipalWh.id,
          warehouse_name: defaultPrincipalWh.nombre_bodega || 'Bodega 101 Principal',
          available: 0
        });
      }

      const itemAllocs = (allocationsRes.data || [])
        .filter((a: any) => a.shop_order_item_id === item.id)
        .map((a: any) => ({ ...a, warehouse_name: a.warehouse_id ? (whMap.get(a.warehouse_id)?.nombre_bodega || allWhMap.get(a.warehouse_id) || null) : null }));

      return {
        ...item,
        mapping: m || null,
        erp_product: erpProd,
        erp_color: erpCol,
        erp_size: erpSize,
        default_warehouse_id: defaultPrincipalWh?.id || null,
        default_warehouse_name: defaultPrincipalWh?.nombre_bodega || 'Bodega 101 Principal',
        stock_by_warehouse: stockByWarehouse,
        allocations: itemAllocs
      };
    });

    return NextResponse.json({
      ok: true,
      order: { ...order, shop_order_items: enrichedItems },
      warehouses: allWhRes.data || [],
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

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id: shopOrderId } = await context.params;
    const { warehouseId, itemId, actor = 'Operador Packing' } = await req.json();

    if (!warehouseId) {
      return NextResponse.json({ ok: false, error: 'warehouseId es requerido.' }, { status: 400 });
    }

    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const supabaseServiceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!supabaseUrl || !supabaseServiceRoleKey) {
      return NextResponse.json({ ok: false, error: 'Configuración de servidor incompleta.' }, { status: 500 });
    }

    const supabaseAdmin = createClient(supabaseUrl, supabaseServiceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false }
    });

    const { data: wh } = await supabaseAdmin
      .from('warehouses')
      .select('id, nombre_bodega')
      .eq('id', warehouseId)
      .maybeSingle();

    let targetItemIds: string[] = [];
    if (itemId) {
      targetItemIds = [itemId];
    } else {
      const { data: items } = await supabaseAdmin
        .from('shop_order_items')
        .select('id, quantity')
        .eq('shop_order_id', shopOrderId);
      targetItemIds = (items || []).map((i: any) => i.id);
    }

    if (targetItemIds.length === 0) {
      return NextResponse.json({ ok: false, error: 'El pedido no tiene ítems para asignar bodega.' }, { status: 400 });
    }

    for (const idItem of targetItemIds) {
      const { data: existingAlloc } = await supabaseAdmin
        .from('shop_allocations')
        .select('id')
        .eq('shop_order_item_id', idItem)
        .limit(1)
        .maybeSingle();

      if (existingAlloc) {
        await supabaseAdmin
          .from('shop_allocations')
          .update({ warehouse_id: warehouseId, source_type: 'warehouse' })
          .eq('id', existingAlloc.id);
      } else {
        const { data: itemRow } = await supabaseAdmin
          .from('shop_order_items')
          .select('quantity')
          .eq('id', idItem)
          .single();
        await supabaseAdmin.from('shop_allocations').insert({
          shop_order_item_id: idItem,
          warehouse_id: warehouseId,
          source_type: 'warehouse',
          quantity: itemRow?.quantity || 1,
          status: 'reserved'
        });
      }
    }

    await supabaseAdmin.from('shop_audit').insert({
      shop_order_id: shopOrderId,
      action: 'warehouse_changed',
      actor,
      details: { warehouse_id: warehouseId, warehouse_name: wh?.nombre_bodega || warehouseId, item_id: itemId || 'all' }
    });

    return NextResponse.json({ ok: true, warehouse_id: warehouseId, warehouse_name: wh?.nombre_bodega || warehouseId });
  } catch (err: any) {
    return NextResponse.json({ ok: false, error: err.message || 'Error cambiando bodega del pedido' }, { status: 500 });
  }
}
