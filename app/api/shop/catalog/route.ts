import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { shopifyGraphQL } from '@/lib/shopify-client';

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

    const [{ data: mappings, error }, { data: products }, { data: colors }, { data: sizes }] = await Promise.all([
      supabaseAdmin.from('shop_variant_mapping').select('*').order('updated_at', { ascending: false }).limit(500),
      supabaseAdmin.from('products').select('id, nombre_producto, codigo_referencia'),
      supabaseAdmin.from('colors').select('id, nombre_color, name'),
      supabaseAdmin.from('sizes').select('id, codigo_talla')
    ]);

    if (error) {
      return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
    }

    const prodMap = new Map((products || []).map(p => [p.id, p]));
    const colorMap = new Map((colors || []).map(c => [c.id, c]));
    const sizeMap = new Map((sizes || []).map(s => [s.id, s]));

    const enriched = (mappings || []).map(m => ({
      ...m,
      erp_product: m.erp_product_id ? prodMap.get(m.erp_product_id) || null : null,
      erp_color: m.erp_color_id ? colorMap.get(m.erp_color_id) || null : null,
      erp_size: m.erp_size_id ? sizeMap.get(m.erp_size_id) || null : null
    }));

    return NextResponse.json({ ok: true, items: enriched });
  } catch (err: any) {
    return NextResponse.json({ ok: false, error: err.message || 'Error interno' }, { status: 500 });
  }
}
