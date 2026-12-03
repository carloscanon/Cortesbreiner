// Server-only Shopify Client Credentials + GraphQL Admin API client (INT-004..INT-010, INT-028)

interface CachedToken {
  accessToken: string;
  expiresAt: number;
  scope?: string;
}

let tokenCache: CachedToken | null = null;
let inflightTokenPromise: Promise<CachedToken> | null = null;

export function getShopifyConfig() {
  const shopDomain = process.env.SHOPIFY_SHOP_DOMAIN?.trim();
  const clientId = process.env.SHOPIFY_CLIENT_ID?.trim();
  const clientSecret = process.env.SHOPIFY_CLIENT_SECRET?.trim();
  const apiVersion = process.env.SHOPIFY_API_VERSION?.trim() || '2025-10';

  if (!shopDomain || !clientId || !clientSecret) {
    throw new Error('Faltan credenciales Shopify en variables de entorno del servidor.');
  }

  return { shopDomain, clientId, clientSecret, apiVersion };
}

export async function getShopifyAccessToken(forceRefresh = false): Promise<CachedToken> {
  const now = Date.now();
  if (!forceRefresh && tokenCache && tokenCache.scope && tokenCache.expiresAt > now + 60_000) {
    return tokenCache;
  }

  if (inflightTokenPromise) {
    return inflightTokenPromise;
  }

  inflightTokenPromise = (async () => {
    const { shopDomain, clientId, clientSecret } = getShopifyConfig();
    const res = await fetch(`https://${shopDomain}/admin/oauth/access_token`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        grant_type: 'client_credentials',
        client_id: clientId,
        client_secret: clientSecret
      })
    });

    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.access_token) {
      throw new Error(
        data.error_description || data.error || `Error OAuth Shopify (${res.status})`
      );
    }

    const expiresInSec = Number(data.expires_in) || 86400;
    tokenCache = {
      accessToken: data.access_token,
      expiresAt: Date.now() + expiresInSec * 1000,
      scope: data.scope
    };
    return tokenCache;
  })();

  try {
    return await inflightTokenPromise;
  } finally {
    inflightTokenPromise = null;
  }
}

export async function shopifyGraphQL<T = any>(
  query: string,
  variables?: Record<string, any>
): Promise<{ data: T; extensions?: any; scope?: string }> {
  const { shopDomain, apiVersion } = getShopifyConfig();

  const execute = async (forceRefresh: boolean) => {
    const token = await getShopifyAccessToken(forceRefresh);
    const res = await fetch(`https://${shopDomain}/admin/api/${apiVersion}/graphql.json`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Shopify-Access-Token': token.accessToken
      },
      body: JSON.stringify({ query, variables })
    });
    return { res, scope: token.scope };
  };

  let { res, scope } = await execute(false);
  if (res.status === 401) {
    ({ res, scope } = await execute(true));
  }

  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(`Shopify GraphQL HTTP ${res.status}: ${JSON.stringify(json.errors || json)}`);
  }
  if (json.errors && Array.isArray(json.errors) && json.errors.length > 0) {
    throw new Error(`Shopify GraphQL errors: ${json.errors.map((e: any) => e.message).join('; ')}`);
  }

  return { data: json.data as T, extensions: json.extensions, scope };
}
