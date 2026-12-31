import { shopifyGraphQL } from '@/lib/shopify-client';

export interface ResolvedOrderContact {
  name: string | null;
  phone: string | null;
  address: string | null;
  city: string | null;
}

export async function resolveAndCacheOrderContacts(
  supabaseAdmin: any,
  orderRows: any[]
): Promise<Record<string, ResolvedOrderContact>> {
  const result: Record<string, ResolvedOrderContact> = {};
  if (!orderRows || orderRows.length === 0) return result;

  const missingOrders: any[] = [];

  for (const o of orderRows) {
    const snapName = `${o.customer_snapshot?.firstName || ''} ${o.customer_snapshot?.lastName || ''}`.trim();
    const addr = o.shipping_address_snapshot || {};
    const addrLine = [addr.address1, addr.address2].filter(Boolean).join(' ').trim() || null;
    const phone = addr.phone || o.customer_snapshot?.phone || null;
    const city = addr.city ? `${addr.city}${addr.province ? ` (${addr.province})` : ''}` : null;

    result[o.id] = {
      name: snapName || addr.name || null,
      phone,
      address: addrLine,
      city,
    };

    if ((!addrLine || !phone) && o.external_order_gid) {
      missingOrders.push(o);
    }
  }

  // Consultar Shopify para pedidos que no tengan address1 o phone cacheados (máx 15 por llamada)
  await Promise.all(
    missingOrders.slice(0, 15).map(async (o) => {
      try {
        const { data } = await shopifyGraphQL<{
          order: {
            phone?: string | null;
            customer?: {
              firstName?: string | null;
              lastName?: string | null;
              phone?: string | null;
              defaultAddress?: { address1?: string | null; city?: string | null; phone?: string | null } | null;
            } | null;
            shippingAddress?: {
              name?: string | null;
              address1?: string | null;
              address2?: string | null;
              city?: string | null;
              province?: string | null;
              country?: string | null;
              phone?: string | null;
            } | null;
          } | null;
        }>(
          `query OrderContact($id: ID!) {
            order(id: $id) {
              phone
              customer {
                firstName
                lastName
                phone
                defaultAddress { address1 city phone }
              }
              shippingAddress {
                name
                address1
                address2
                city
                province
                country
                phone
              }
            }
          }`,
          { id: o.external_order_gid }
        );

        const ord = data?.order;
        if (!ord) return;

        const sa = ord.shippingAddress || {};
        const da = ord.customer?.defaultAddress || {};
        const mergedSnap = {
          ...(o.shipping_address_snapshot || {}),
          ...(sa.name ? { name: sa.name } : {}),
          ...(sa.address1 ? { address1: sa.address1 } : da.address1 ? { address1: da.address1 } : {}),
          ...(sa.address2 ? { address2: sa.address2 } : {}),
          ...(sa.city ? { city: sa.city } : da.city ? { city: da.city } : {}),
          ...(sa.province ? { province: sa.province } : {}),
          ...(sa.phone ? { phone: sa.phone } : ord.phone ? { phone: ord.phone } : da.phone ? { phone: da.phone } : {}),
        };

        const fullName =
          `${ord.customer?.firstName || ''} ${ord.customer?.lastName || ''}`.trim() ||
          sa.name ||
          result[o.id]?.name ||
          null;
        const address =
          [mergedSnap.address1, mergedSnap.address2].filter(Boolean).join(' ').trim() ||
          result[o.id]?.address ||
          null;
        const phone = mergedSnap.phone || ord.customer?.phone || result[o.id]?.phone || null;
        const city = mergedSnap.city
          ? `${mergedSnap.city}${mergedSnap.province ? ` (${mergedSnap.province})` : ''}`
          : result[o.id]?.city || null;

        result[o.id] = { name: fullName, phone, address, city };

        // Cachear en shop_orders para futuras consultas sin llamar a Shopify
        await supabaseAdmin
          .from('shop_orders')
          .update({ shipping_address_snapshot: mergedSnap })
          .eq('id', o.id);
      } catch {
        // Ignorar fallos puntuales de Shopify
      }
    })
  );

  return result;
}
