import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { getShopifyConfig, shopifyGraphQL } from '@/lib/shopify-client';

export async function POST() {
  try {
    const { shopDomain, apiVersion } = getShopifyConfig();

    const { data, scope } = await shopifyGraphQL<{
      shop: {
        id: string;
        name: string;
        myshopifyDomain: string;
        currencyCode: string;
        primaryDomain: { url: string };
      };
    }>(`
      query BrainerShopHealth {
        shop {
          id
          name
          myshopifyDomain
          currencyCode
          primaryDomain {
            url
          }
        }
      }
    `);

    const scopesArray = scope ? scope.split(',').map(s => s.trim()).filter(Boolean) : [];
    const nowIso = new Date().toISOString();

    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const supabaseServiceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    let persisted = false;

    if (supabaseUrl && supabaseServiceRoleKey) {
      const supabaseAdmin = createClient(supabaseUrl, supabaseServiceRoleKey, {
        auth: { autoRefreshToken: false, persistSession: false }
      });

      const { error } = await supabaseAdmin
        .from('shop_connections')
        .upsert(
          {
            shop_domain: shopDomain,
            secret_ref: 'env:SHOPIFY_CLIENT_SECRET',
            api_version: apiVersion,
            status: 'connected',
            scopes: scopesArray,
            last_connected_at: nowIso,
            updated_at: nowIso
          },
          { onConflict: 'shop_domain' }
        );

      if (!error) persisted = true;
    }

    return NextResponse.json({
      ok: true,
      persisted,
      shop: data.shop,
      scopes: scopesArray,
      apiVersion,
      connectedAt: nowIso
    });
  } catch (err: any) {
    return NextResponse.json(
      { ok: false, error: err.message || 'Error probando conexión con Shopify' },
      { status: 500 }
    );
  }
}
