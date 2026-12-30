import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';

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

    // 1. ENVIAR A PRODUCCIÓN (cuando no hay stock en ninguna bodega)
    if (action === 'send_to_production') {
      await supabaseAdmin.from('shop_production_requirements').insert({
        shop_order_id: shopOrderId,
        shop_order_item_id: item.id,
        erp_product_id: mapping?.erp_product_id || null,
        erp_color_id: mapping?.erp_color_id || null,
        erp_size_id: mapping?.erp_size_id || null,
        net_quantity: Number(quantity || item.quantity || 1),
        status: 'pending',
        notes: `Sin stock en bodegas para ${item.title} (${order.order_number})`,
      });

      await supabaseAdmin
        .from('shop_orders')
        .update({ operational_status: 'sourcing' })
        .eq('id', shopOrderId);

      await supabaseAdmin.from('shop_audit').insert({
        shop_order_id: shopOrderId,
        action: 'sent_to_production',
        actor,
        details: { item_id: item.id, title: item.title, quantity: Number(quantity || item.quantity || 1) },
      });

      return NextResponse.json({
        ok: true,
        message: `Ítem "${item.title}" enviado a producción (estado: En Abastecimiento / Por Hacer).`,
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

      // Buscar prendas físicas disponibles (Aprobada) en la bodega origen
      const GENERIC = new Set(['body', 'premium', 'top', 'blusa', 'negro', 'blanco', 'cafe', 'verde', 'militar', 'azul', 'oscuro', 'vinotinto', 'sm', 'lxl']);
      const keywords = String(item.title || '')
        .toLowerCase()
        .replace(/[()\/\-_]/g, ' ')
        .split(/\s+/)
        .filter((w) => w.length >= 3 && !GENERIC.has(w));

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
            notes: `Apartado para pedido online ${order.order_number}`,
          })
          .in('id', toReserve.map((g) => g.id));
      }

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
          if (mapping?.erp_product_id) {
            await supabaseAdmin.from('finished_goods_transfer_items').insert({
              transfer_id: newTransfer.id,
              product_id: mapping.erp_product_id,
              color_id: mapping.erp_color_id || null,
              size_id: mapping.erp_size_id || null,
              cantidad: qtyNeeded,
              barcodes: reservedBarcodes,
            });
          }
          await supabaseAdmin.from('shop_transfer_links').insert({
            shop_order_item_id: item.id,
            transfer_id: newTransfer.id,
            status: 'pending',
          });
        }
      }

      // Actualizar/crear reserva en shop_allocations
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
        reservedCount: toReserve.length,
        transferId,
        message: transferId
          ? `✓ ${toReserve.length} prenda(s) apartada(s) y traslado creado en estado Pendiente para aprobación.`
          : `✓ ${toReserve.length} prenda(s) apartada(s) en Bodega Online (bloqueadas para POS).`,
      });
    }

    return NextResponse.json({ ok: false, error: 'Acción no soportada.' }, { status: 400 });
  } catch (err: any) {
    return NextResponse.json({ ok: false, error: err.message || 'Error ejecutando acción logística' }, { status: 500 });
  }
}
