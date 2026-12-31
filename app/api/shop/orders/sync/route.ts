import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { getShopifyConfig, shopifyGraphQL } from '@/lib/shopify-client';

export async function POST(req: Request) {
  try {
    let mode: 'new' | 'full' | '90d' = 'new';
    try {
      const body = await req.json();
      if (body?.mode === 'full') mode = 'full';
      else if (body?.mode === '90d') mode = '90d';
    } catch {}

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

    let shopifyQueryFilter: string | undefined = undefined;
    if (mode === 'new') {
      const { data: latestOrder } = await supabaseAdmin
        .from('shop_orders')
        .select('placed_at')
        .order('placed_at', { ascending: false })
        .limit(1)
        .maybeSingle();
      if (latestOrder?.placed_at) {
        shopifyQueryFilter = `created_at:>'${latestOrder.placed_at}'`;
      }
    }

    const { data: gqlData } = await shopifyGraphQL<{
      orders: {
        edges: Array<{
          node: {
            id: string;
            legacyResourceId: string;
            name: string;
            test: boolean;
            createdAt: string;
            updatedAt: string;
            cancelledAt: string | null;
            displayFinancialStatus: string;
            displayFulfillmentStatus: string;
            currencyCode: string;
            subtotalPriceSet: { shopMoney: { amount: string } };
            totalDiscountsSet: { shopMoney: { amount: string } };
            totalTaxSet: { shopMoney: { amount: string } };
            totalShippingPriceSet: { shopMoney: { amount: string } };
            totalPriceSet: { shopMoney: { amount: string } };
            customer: { id: string; firstName: string | null; lastName: string | null; email: string | null } | null;
            shippingAddress: { city: string | null; province: string | null; country: string | null } | null;
            lineItems: {
              edges: Array<{
                node: {
                  id: string;
                  title: string;
                  variantTitle: string | null;
                  sku: string | null;
                  quantity: number;
                  variant: { id: string } | null;
                  originalUnitPriceSet: { shopMoney: { amount: string } };
                  totalDiscountSet: { shopMoney: { amount: string } };
                };
              }>;
            };
          };
        }>;
      };
    }>(`
      query SyncOrders($query: String) {
        orders(first: 50, sortKey: UPDATED_AT, reverse: true, query: $query) {
          edges {
            node {
              id
              legacyResourceId
              name
              test
              createdAt
              updatedAt
              cancelledAt
              displayFinancialStatus
              displayFulfillmentStatus
              currencyCode
              subtotalPriceSet { shopMoney { amount } }
              totalDiscountsSet { shopMoney { amount } }
              totalTaxSet { shopMoney { amount } }
              totalShippingPriceSet { shopMoney { amount } }
              totalPriceSet { shopMoney { amount } }
              customer { id firstName lastName email phone }
              shippingAddress { name address1 address2 city province country phone }
              lineItems(first: 50) {
                edges {
                  node {
                    id
                    title
                    variantTitle
                    sku
                    quantity
                    variant { id }
                    originalUnitPriceSet { shopMoney { amount } }
                    totalDiscountSet { shopMoney { amount } }
                  }
                }
              }
            }
          }
        }
      }
    `,
    shopifyQueryFilter ? { query: shopifyQueryFilter } : undefined
    );

    let syncedCount = 0;
    const nowIso = new Date().toISOString();

    for (const edge of gqlData.orders.edges) {
      const o = edge.node;
      const opStatus = o.cancelledAt ? 'cancelled' : 'new';

      const { data: savedOrder, error: ordErr } = await supabaseAdmin
        .from('shop_orders')
        .upsert(
          {
            connection_id: conn?.id || null,
            external_order_id: o.legacyResourceId || o.id,
            external_order_gid: o.id,
            order_number: o.name,
            is_test: Boolean(o.test),
            financial_status: o.displayFinancialStatus,
            fulfillment_status: o.displayFulfillmentStatus,
            operational_status: opStatus,
            currency: o.currencyCode || 'COP',
            subtotal_amount: Number(o.subtotalPriceSet?.shopMoney?.amount || 0),
            discount_amount: Number(o.totalDiscountsSet?.shopMoney?.amount || 0),
            tax_amount: Number(o.totalTaxSet?.shopMoney?.amount || 0),
            shipping_amount: Number(o.totalShippingPriceSet?.shopMoney?.amount || 0),
            total_amount: Number(o.totalPriceSet?.shopMoney?.amount || 0),
            customer_snapshot: o.customer || {},
            shipping_address_snapshot: o.shippingAddress || {},
            external_updated_at: o.updatedAt,
            placed_at: o.createdAt,
            updated_at: nowIso
          },
          { onConflict: 'external_order_id' }
        )
        .select('id')
        .single();

      if (ordErr || !savedOrder) {
        return NextResponse.json({ ok: false, error: ordErr?.message || 'Error guardando pedido' }, { status: 500 });
      }

      const lineRows = o.lineItems.edges.map(le => {
        const li = le.node;
        const unitPrice = Number(li.originalUnitPriceSet?.shopMoney?.amount || 0);
        const disc = Number(li.totalDiscountSet?.shopMoney?.amount || 0);
        return {
          shop_order_id: savedOrder.id,
          external_line_id: li.id,
          variant_gid: li.variant?.id || null,
          sku: li.sku || null,
          title: li.title,
          variant_title: li.variantTitle || null,
          quantity: li.quantity,
          unit_price: unitPrice,
          discount_amount: disc,
          tax_amount: 0,
          total_amount: Math.max(0, unitPrice * li.quantity - disc)
        };
      });

      if (lineRows.length > 0) {
        const { error: lineErr } = await supabaseAdmin
          .from('shop_order_items')
          .upsert(lineRows, { onConflict: 'shop_order_id,external_line_id' });
        if (lineErr) {
          return NextResponse.json({ ok: false, error: lineErr.message }, { status: 500 });
        }
      }

      syncedCount++;
    }

    return NextResponse.json({ ok: true, syncedCount });
  } catch (err: any) {
    return NextResponse.json({ ok: false, error: err.message || 'Error sincronizando pedidos' }, { status: 500 });
  }
}
