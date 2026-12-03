import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';

export async function POST(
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

    const { data: settings } = await supabaseAdmin
      .from('shop_settings')
      .select('primary_warehouse_id, safety_stock_default')
      .limit(1)
      .maybeSingle();

    const primaryWhId = settings?.primary_warehouse_id || null;
    const safetyStock = Number(settings?.safety_stock_default || 0);
    const todayStr = new Date().toISOString().slice(0, 10);

    let allocatedTotal = 0;
    let shortageTotal = 0;
    let blockedLines = 0;

    for (const item of order.shop_order_items || []) {
      if (!item.variant_gid) {
        blockedLines++;
        await supabaseAdmin.from('shop_order_items').update({ sourcing_status: 'blocked_sku' }).eq('id', item.id);
        continue;
      }

      const { data: mapping } = await supabaseAdmin
        .from('shop_variant_mapping')
        .select('*')
        .eq('variant_gid', item.variant_gid)
        .maybeSingle();

      if (!mapping || mapping.mapping_status !== 'mapped' || !mapping.erp_product_id) {
        blockedLines++;
        await supabaseAdmin.from('shop_order_items').update({ sourcing_status: 'blocked_sku' }).eq('id', item.id);
        continue;
      }

      let stockQuery = supabaseAdmin
        .from('finished_goods_stock')
        .select('id, warehouse_id, cantidad_disponible')
        .eq('product_id', mapping.erp_product_id)
        .gt('cantidad_disponible', safetyStock);

      if (mapping.erp_color_id) stockQuery = stockQuery.eq('color_id', mapping.erp_color_id);
      if (mapping.erp_size_id) stockQuery = stockQuery.eq('size_id', mapping.erp_size_id);

      const { data: stockRows } = await stockQuery;
      const sortedStock = [...(stockRows || [])].sort((a, b) => {
        if (primaryWhId && a.warehouse_id === primaryWhId) return -1;
        if (primaryWhId && b.warehouse_id === primaryWhId) return 1;
        return Number(b.cantidad_disponible) - Number(a.cantidad_disponible);
      });

      let remaining = Number(item.quantity);
      for (const st of sortedStock) {
        if (remaining <= 0) break;
        const usable = Math.max(0, Number(st.cantidad_disponible) - safetyStock);
        if (usable <= 0) continue;

        const take = Math.min(remaining, usable);
        await supabaseAdmin.from('shop_allocations').insert({
          shop_order_item_id: item.id,
          source_type: primaryWhId && st.warehouse_id === primaryWhId ? 'warehouse' : 'store',
          warehouse_id: st.warehouse_id,
          quantity: take,
          status: 'reserved'
        });

        remaining -= take;
        allocatedTotal += take;
      }

      if (remaining > 0) {
        shortageTotal += remaining;
        const consKey = `${todayStr}__${mapping.erp_product_id}__${mapping.erp_color_id || 'any'}__${mapping.erp_size_id || 'any'}`;
        const { data: existingReq } = await supabaseAdmin
          .from('shop_production_requirements')
          .select('id, net_quantity')
          .eq('consolidation_key', consKey)
          .maybeSingle();

        if (existingReq) {
          await supabaseAdmin
            .from('shop_production_requirements')
            .update({ net_quantity: Number(existingReq.net_quantity) + remaining, updated_at: new Date().toISOString() })
            .eq('id', existingReq.id);
        } else {
          await supabaseAdmin.from('shop_production_requirements').insert({
            consolidation_key: consKey,
            cutoff_date: todayStr,
            erp_product_id: mapping.erp_product_id,
            erp_color_id: mapping.erp_color_id,
            erp_size_id: mapping.erp_size_id,
            sku: item.sku || mapping.shopify_sku,
            net_quantity: remaining,
            status: 'pending'
          });
        }
      }

      const lineStatus = remaining === 0 ? 'allocated' : (remaining < item.quantity ? 'partial' : 'shortage');
      await supabaseAdmin.from('shop_order_items').update({ sourcing_status: lineStatus }).eq('id', item.id);
    }

    const nextOrderStatus = blockedLines > 0 ? 'exception' : (shortageTotal === 0 ? 'allocated' : 'sourcing');
    await supabaseAdmin
      .from('shop_orders')
      .update({ operational_status: nextOrderStatus, updated_at: new Date().toISOString() })
      .eq('id', shopOrderId);

    await supabaseAdmin.from('shop_audit').insert({
      actor: 'sourcing-engine',
      origin: 'api/shop/orders/allocate',
      action: 'ALLOCATE_ORDER',
      shop_order_id: shopOrderId,
      details: { allocatedTotal, shortageTotal, blockedLines, nextOrderStatus }
    });

    return NextResponse.json({ ok: true, allocatedTotal, shortageTotal, blockedLines, operational_status: nextOrderStatus });
  } catch (err: any) {
    return NextResponse.json({ ok: false, error: err.message || 'Error en abastecimiento' }, { status: 500 });
  }
}
