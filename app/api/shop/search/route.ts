import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';

export async function GET(req: Request) {
  try {
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const supabaseServiceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!supabaseUrl || !supabaseServiceRoleKey) {
      return NextResponse.json({ ok: false, error: 'Configuración de servidor incompleta.' }, { status: 500 });
    }

    const { searchParams } = new URL(req.url);
    const q = (searchParams.get('q') || '').trim();
    if (!q || q.length < 2) {
      return NextResponse.json({ ok: true, results: { orders: [], products: [], variants: [] } });
    }

    const supabaseAdmin = createClient(supabaseUrl, supabaseServiceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false }
    });

    const cleanQ = q.replace(/,/g, ' ');

    const [ordersRes, productsRes, variantsRes] = await Promise.all([
      supabaseAdmin
        .from('shop_orders')
        .select('id, order_number, total_amount, currency, financial_status, fulfillment_status, operational_status, customer_snapshot, placed_at')
        .or(`order_number.ilike.%${cleanQ}%,customer_snapshot->>firstName.ilike.%${cleanQ}%,customer_snapshot->>lastName.ilike.%${cleanQ}%,customer_snapshot->>email.ilike.%${cleanQ}%`)
        .order('placed_at', { ascending: false })
        .limit(8),
      supabaseAdmin
        .from('products')
        .select('id, nombre_producto, codigo_referencia, precio, imagen_url')
        .or(`nombre_producto.ilike.%${cleanQ}%,codigo_referencia.ilike.%${cleanQ}%`)
        .limit(8),
      supabaseAdmin
        .from('shop_variant_mapping')
        .select('id, shopify_sku, shopify_barcode, mapping_status, erp_product_id')
        .or(`shopify_sku.ilike.%${cleanQ}%,shopify_barcode.ilike.%${cleanQ}%`)
        .limit(8)
    ]);

    return NextResponse.json({
      ok: true,
      results: {
        orders: ordersRes.data || [],
        products: productsRes.data || [],
        variants: variantsRes.data || []
      }
    });
  } catch (err: any) {
    return NextResponse.json({ ok: false, error: err.message || 'Error en búsqueda global' }, { status: 500 });
  }
}
