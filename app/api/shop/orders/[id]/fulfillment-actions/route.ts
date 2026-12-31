import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';

const GENERIC_WORDS = new Set([
  'body', 'premium', 'top', 'blusa', 'negro', 'blanco', 'cafe',
  'verde', 'militar', 'azul', 'oscuro', 'vinotinto', 'sm', 'lxl'
]);

async function reserveItemAndLinkTransfer(
  supabaseAdmin: any,
  params: {
    shopOrderId: string;
    orderNumber: string;
    item: any;
    mapping: any;
    warehouseId: string;
    destOnlineWhId: string;
    qtyNeeded: number;
    transferId: string | null;
  }
) {
  const { shopOrderId, orderNumber, item, mapping, warehouseId, destOnlineWhId, qtyNeeded, transferId } = params;

  const keywords = String(item.title || '')
    .toLowerCase()
    .replace(/[()\/\-_]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 3 && !GENERIC_WORDS.has(w));

  let candidates: any[] = [];
  if (keywords.length > 0) {
    const orFilter = keywords.slice(0, 5).map((k) => `reference_name.ilike.%${k}%`).join(',');
    const { data: gs } = await supabaseAdmin
      .from('individual_garments')
      .select('id, barcode, reference_name, size_code, status')
      .eq('warehouse_id', warehouseId)
      .eq('status', 'Aprobada')
      .or(orFilter)
      .limit(qtyNeeded * 3);
    candidates = gs || [];
  }

  const toReserve = candidates.slice(0, qtyNeeded);
  const reservedBarcodes = toReserve.map((g) => g.barcode).filter(Boolean);

  if (toReserve.length > 0) {
    const isSameWh = warehouseId === destOnlineWhId;
    await supabaseAdmin
      .from('individual_garments')
      .update({
        status: isSameWh ? 'reservado_online' : 'en_transito',
        store_id: null,
        notes: `Apartado para pedido online ${orderNumber}`,
      })
      .in('id', toReserve.map((g) => g.id));
  }

  if (transferId) {
    if (mapping?.erp_product_id) {
      await supabaseAdmin.from('finished_goods_transfer_items').insert({
        transfer_id: transferId,
        product_id: mapping.erp_product_id,
        color_id: mapping.erp_color_id || null,
        size_id: mapping.erp_size_id || null,
        cantidad: qtyNeeded,
        barcodes: reservedBarcodes,
      });
    }
    await supabaseAdmin.from('shop_transfer_links').insert({
      shop_order_item_id: item.id,
      transfer_id: transferId,
      status: 'pending',
    });
  }

  const { data: existingAlloc } = await supabaseAdmin
    .from('shop_allocations')
    .select('id')
    .eq('shop_order_item_id', item.id)
    .limit(1)
    .maybeSingle();

  if (existingAlloc) {
    await supabaseAdmin
      .from('shop_allocations')
      .update({ warehouse_id: warehouseId, source_type: 'warehouse', status: 'reserved', quantity: qtyNeeded })
      .eq('id', existingAlloc.id);
  } else {
    await supabaseAdmin.from('shop_allocations').insert({
      shop_order_item_id: item.id,
      warehouse_id: warehouseId,
      source_type: 'warehouse',
      status: 'reserved',
      quantity: qtyNeeded,
    });
  }

  return { reservedCount: toReserve.length, reservedBarcodes };
}

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id: shopOrderId } = await context.params;
    const { action, itemId, warehouseId, quantity = 1, actor = 'Operador Alistamiento' } = await req.json();

    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const supabaseServiceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!supabaseUrl || !supabaseServiceRoleKey) {
      return NextResponse.json({ ok: false, error: 'Configuración de servidor incompleta.' }, { status: 500 });
    }

    const supabaseAdmin = createClient(supabaseUrl, supabaseServiceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false }
    });

    const { data: order } = await supabaseAdmin
      .from('shop_orders')
      .select('id, order_number, operational_status')
      .eq('id', shopOrderId)
      .single();

    if (!order) {
      return NextResponse.json({ ok: false, error: 'Pedido no encontrado.' }, { status: 404 });
    }

    // 0. TRASLADO GENERAL (todo el pedido concentrado en una única bodega origen)
    if (action === 'reserve_and_transfer_all') {
      if (!warehouseId) {
        return NextResponse.json({ ok: false, error: 'warehouseId es requerido para el traslado general.' }, { status: 400 });
      }

      const { data: orderItems } = await supabaseAdmin
        .from('shop_order_items')
        .select('*')
        .eq('shop_order_id', shopOrderId);

      if (!orderItems || orderItems.length === 0) {
        return NextResponse.json({ ok: false, error: 'El pedido no tiene ítems para trasladar.' }, { status: 400 });
      }

      const { data: onlineWh } = await supabaseAdmin
        .from('warehouses')
        .select('id, nombre_bodega')
        .ilike('nombre_bodega', '%online%')
        .limit(1)
        .maybeSingle();

      const destOnlineWhId = onlineWh?.id || warehouseId;

      let transferId: string | null = null;
      let transferConsecutive: number | null = null;
      if (warehouseId !== destOnlineWhId) {
        const { data: newTransfer, error: tErr } = await supabaseAdmin
          .from('finished_goods_transfers')
          .insert({
            warehouse_orig_id: warehouseId,
            warehouse_dest_id: destOnlineWhId,
            estado: 'Pendiente',
            usuario: actor,
            observaciones: `Solicitud Online Pedido ${order.order_number} · Traslado General (${orderItems.length} refs)`,
          })
          .select('id, consecutive')
          .single();

        if (tErr || !newTransfer) {
          return NextResponse.json({ ok: false, error: tErr?.message || 'No se pudo crear el traslado general.' }, { status: 500 });
        }
        transferId = newTransfer.id;
        transferConsecutive = newTransfer.consecutive ?? null;
      }

      const variantGids = [...new Set(orderItems.map((i: any) => i.variant_gid).filter(Boolean))];
      const mappingByGid: Record<string, any> = {};
      if (variantGids.length > 0) {
        const { data: mappings } = await supabaseAdmin
          .from('shop_variant_mapping')
          .select('*')
          .in('variant_gid', variantGids);
        for (const m of mappings || []) mappingByGid[m.variant_gid] = m;
      }

      let totalReserved = 0;
      const allBarcodes: string[] = [];
      for (const orderItem of orderItems) {
        const res = await reserveItemAndLinkTransfer(supabaseAdmin, {
          shopOrderId,
          orderNumber: order.order_number,
          item: orderItem,
          mapping: orderItem.variant_gid ? mappingByGid[orderItem.variant_gid] || null : null,
          warehouseId,
          destOnlineWhId,
          qtyNeeded: Number(orderItem.quantity || 1),
          transferId,
        });
        totalReserved += res.reservedCount;
        allBarcodes.push(...res.reservedBarcodes);
      }

      await supabaseAdmin.from('shop_audit').insert({
        shop_order_id: shopOrderId,
        action: 'reserved_and_transfer_all_created',
        actor,
        details: {
          warehouse_orig_id: warehouseId,
          warehouse_dest_id: destOnlineWhId,
          items_count: orderItems.length,
          reserved_barcodes: allBarcodes,
          transfer_id: transferId,
        },
      });

      const refLabel = transferConsecutive ? `#${transferConsecutive}` : '';
      return NextResponse.json({
        ok: true,
        reservedCount: totalReserved,
        transferId,
        message: transferId
          ? `✓ Traslado general ${refLabel} creado para ${orderItems.length} referencias (${totalReserved} prenda(s) apartada(s)).`
          : `✓ ${totalReserved} prenda(s) de ${orderItems.length} referencias apartada(s) en Bodega Online.`,
      });
    }

    const { data: item } = await supabaseAdmin
      .from('shop_order_items')
      .select('*')
      .eq('id', itemId)
      .single();

    if (!item) {
      return NextResponse.json({ ok: false, error: 'Ítem del pedido no encontrado.' }, { status: 404 });
    }

    const { data: mapping } = item.variant_gid
      ? await supabaseAdmin.from('shop_variant_mapping').select('*').eq('variant_gid', item.variant_gid).maybeSingle()
      : { data: null };

    // 1. ENVIAR A PRODUCCIÓN / CONFECCIONAR (cuando no hay stock en ninguna bodega)
    if (action === 'send_to_production') {
      const qtyReq = Number(quantity || item.quantity || 1);
      const { data: existingReq } = await supabaseAdmin
        .from('shop_production_requirements')
        .select('id')
        .eq('shop_order_item_id', item.id)
        .eq('status', 'pending')
        .limit(1)
        .maybeSingle();

      if (existingReq) {
        await supabaseAdmin
          .from('shop_production_requirements')
          .update({
            net_quantity: qtyReq,
            notes: `Sin stock en bodegas para ${item.title} (${order.order_number})`,
          })
          .eq('id', existingReq.id);
      } else {
        await supabaseAdmin.from('shop_production_requirements').insert({
          shop_order_id: shopOrderId,
          shop_order_item_id: item.id,
          erp_product_id: mapping?.erp_product_id || null,
          erp_color_id: mapping?.erp_color_id || null,
          erp_size_id: mapping?.erp_size_id || null,
          net_quantity: qtyReq,
          status: 'pending',
          notes: `Sin stock en bodegas para ${item.title} (${order.order_number})`,
        });
      }

      await supabaseAdmin
        .from('shop_orders')
        .update({ operational_status: 'sourcing' })
        .eq('id', shopOrderId);

      await supabaseAdmin.from('shop_audit').insert({
        shop_order_id: shopOrderId,
        action: 'sent_to_production',
        actor,
        details: { item_id: item.id, title: item.title, quantity: qtyReq },
      });

      return NextResponse.json({
        ok: true,
        message: `✓ Ítem "${item.title}" (${qtyReq} uds) enviado a confeccionar (estado: Por Hacer).`,
      });
    }

    // 2. APARTAR PRENDA Y CREAR TRASLADO DESDE BODEGA ORIGEN A BODEGA ONLINE
    if (action === 'reserve_and_transfer') {
      if (!warehouseId) {
        return NextResponse.json({ ok: false, error: 'warehouseId es requerido para apartar y trasladar.' }, { status: 400 });
      }

      const { data: onlineWh } = await supabaseAdmin
        .from('warehouses')
        .select('id, nombre_bodega')
        .ilike('nombre_bodega', '%online%')
        .limit(1)
        .maybeSingle();

      const destOnlineWhId = onlineWh?.id || warehouseId;
      const qtyNeeded = Number(quantity || item.quantity || 1);

      let transferId: string | null = null;
      if (warehouseId !== destOnlineWhId) {
        const { data: newTransfer, error: tErr } = await supabaseAdmin
          .from('finished_goods_transfers')
          .insert({
            warehouse_orig_id: warehouseId,
            warehouse_dest_id: destOnlineWhId,
            estado: 'Pendiente',
            usuario: actor,
            observaciones: `Solicitud Online Pedido ${order.order_number} · ${item.title}`,
          })
          .select('id, consecutive')
          .single();

        if (!tErr && newTransfer) {
          transferId = newTransfer.id;
        }
      }

      const { reservedCount, reservedBarcodes } = await reserveItemAndLinkTransfer(supabaseAdmin, {
        shopOrderId,
        orderNumber: order.order_number,
        item,
        mapping,
        warehouseId,
        destOnlineWhId,
        qtyNeeded,
        transferId,
      });

      await supabaseAdmin.from('shop_audit').insert({
        shop_order_id: shopOrderId,
        action: 'reserved_and_transfer_created',
        actor,
        details: {
          item_id: item.id,
          warehouse_orig_id: warehouseId,
          warehouse_dest_id: destOnlineWhId,
          reserved_barcodes: reservedBarcodes,
          transfer_id: transferId,
        },
      });

      return NextResponse.json({
        ok: true,
        reservedCount,
        transferId,
        message: transferId
          ? `✓ ${reservedCount} prenda(s) apartada(s) y traslado creado en estado Pendiente para aprobación.`
          : `✓ ${reservedCount} prenda(s) apartada(s) en Bodega Online (bloqueadas para POS).`,
      });
    }

    return NextResponse.json({ ok: false, error: 'Acción no soportada.' }, { status: 400 });
  } catch (err: any) {
    return NextResponse.json({ ok: false, error: err.message || 'Error ejecutando acción logística' }, { status: 500 });
  }
}
