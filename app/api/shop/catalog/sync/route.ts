import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { getShopifyConfig, shopifyGraphQL } from '@/lib/shopify-client';

export async function POST() {
  try {
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const supabaseServiceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!supabaseUrl || !supabaseServiceRoleKey) {
      return NextResponse.json({ ok: false, error: 'Configuración de servidor incompleta.' }, { status: 500 });
    }

    const supabaseAdmin = createClient(supabaseUrl, supabaseServiceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false }
    });

    const { shopDomain } = getShopifyConfig();
    const { data: conn } = await supabaseAdmin
      .from('shop_connections')
      .select('id')
      .eq('shop_domain', shopDomain)
      .maybeSingle();

    const [{ data: products }, { data: colors }, { data: sizes }] = await Promise.all([
      supabaseAdmin.from('products').select('id, nombre_producto, codigo_referencia'),
      supabaseAdmin.from('colors').select('id, nombre_color, name'),
      supabaseAdmin.from('sizes').select('id, codigo_talla')
    ]);

    const { data: gqlData } = await shopifyGraphQL<{
      products: {
        edges: Array<{
          node: {
            id: string;
            title: string;
            variants: {
              edges: Array<{
                node: {
                  id: string;
                  title: string;
                  sku: string | null;
                  barcode: string | null;
                  inventoryItem: { id: string } | null;
                  selectedOptions: Array<{ name: string; value: string }>;
                };
              }>;
            };
          };
        }>;
      };
    }>(`
      query SyncCatalog {
        products(first: 50) {
          edges {
            node {
              id
              title
              variants(first: 100) {
                edges {
                  node {
                    id
                    title
                    sku
                    barcode
                    inventoryItem { id }
                    selectedOptions { name value }
                  }
                }
              }
            }
          }
        }
      }
    `);

    const upserts: any[] = [];
    const nowIso = new Date().toISOString();

    for (const pEdge of gqlData.products.edges) {
      const prod = pEdge.node;
      for (const vEdge of prod.variants.edges) {
        const v = vEdge.node;
        const skuClean = (v.sku || '').trim().toUpperCase();
        const titleClean = prod.title.trim().toUpperCase();

        const matchedProds = (products || []).filter(ep => {
          const ref = (ep.codigo_referencia || '').trim().toUpperCase();
          const name = (ep.nombre_producto || '').trim().toUpperCase();
          return (skuClean && ref && (skuClean === ref || skuClean.startsWith(ref))) ||
                 (name && titleClean === name);
        });

        const optText = v.selectedOptions.map(o => o.value.trim().toUpperCase()).join(' ');
        const matchedSize = (sizes || []).find(s => {
          const sz = (s.codigo_talla || '').trim().toUpperCase();
          return sz && v.selectedOptions.some(o => o.value.trim().toUpperCase() === sz);
        });
        const matchedColor = (colors || []).find(c => {
          const cn1 = (c.nombre_color || '').trim().toUpperCase();
          const cn2 = ((c as any).name || '').trim().toUpperCase();
          return (cn1 && optText.includes(cn1)) || (cn2 && optText.includes(cn2));
        });

        let mappingStatus: 'mapped' | 'pending' | 'ambiguous' = 'pending';
        let erpProductId: string | null = null;
        if (matchedProds.length === 1) {
          erpProductId = matchedProds[0].id;
          mappingStatus = 'mapped';
        } else if (matchedProds.length > 1) {
          mappingStatus = 'ambiguous';
        }

        upserts.push({
          connection_id: conn?.id || null,
          product_gid: prod.id,
          variant_gid: v.id,
          inventory_item_gid: v.inventoryItem?.id || null,
          shopify_sku: v.sku || null,
          shopify_barcode: v.barcode || null,
          erp_product_id: erpProductId,
          erp_color_id: matchedColor?.id || null,
          erp_size_id: matchedSize?.id || null,
          mapping_status: mappingStatus,
          is_active: true,
          updated_at: nowIso
        });
      }
    }

    if (upserts.length > 0) {
      const { error: upErr } = await supabaseAdmin
        .from('shop_variant_mapping')
        .upsert(upserts, { onConflict: 'variant_gid' });
      if (upErr) {
        return NextResponse.json({ ok: false, error: upErr.message }, { status: 500 });
      }
    }

    return NextResponse.json({
      ok: true,
      totalSynced: upserts.length,
      mapped: upserts.filter(u => u.mapping_status === 'mapped').length,
      pending: upserts.filter(u => u.mapping_status === 'pending').length,
      ambiguous: upserts.filter(u => u.mapping_status === 'ambiguous').length
    });
  } catch (err: any) {
    return NextResponse.json({ ok: false, error: err.message || 'Error sincronizando catálogo' }, { status: 500 });
  }
}
