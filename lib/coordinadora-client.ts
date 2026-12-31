// Server-only Coordinadora Mercantil OAuth 2.0 + Guías API v3.2.0 client

export type CoordinadoraEnv = 'test' | 'prod';

interface CachedToken {
  accessToken: string;
  expiresAt: number;
  expiresInSec: number;
  tokenType: string;
}

const tokenCache: Partial<Record<CoordinadoraEnv, CachedToken>> = {};
const inflightToken: Partial<Record<CoordinadoraEnv, Promise<CachedToken>>> = {};

export function resolveCoordinadoraEnv(overrideEnv?: string | null): CoordinadoraEnv {
  const raw = (overrideEnv || process.env.COORDINADORA_ENV || 'test').trim().toLowerCase();
  return raw === 'prod' || raw === 'production' ? 'prod' : 'test';
}

export function getCoordinadoraConfig(overrideEnv?: string | null) {
  const env = resolveCoordinadoraEnv(overrideEnv);
  const isProd = env === 'prod';

  const consumerKey = (
    isProd ? process.env.COORDINADORA_PROD_CONSUMER_KEY : process.env.COORDINADORA_TEST_CONSUMER_KEY
  )?.trim();
  const consumerSecret = (
    isProd ? process.env.COORDINADORA_PROD_CONSUMER_SECRET : process.env.COORDINADORA_TEST_CONSUMER_SECRET
  )?.trim();

  if (!consumerKey || !consumerSecret) {
    throw new Error(`Faltan credenciales de Coordinadora (${env.toUpperCase()}) en variables de entorno.`);
  }

  const host = isProd ? 'https://api.coordinadora.tech' : 'https://api-test.coordinadora.tech';
  return {
    env,
    host,
    authUrl: `${host}/oauth/token`,
    baseUrl: `${host}/suite`,
    consumerKey,
    consumerSecret,
  };
}

export async function getCoordinadoraAccessToken(
  overrideEnv?: string | null,
  forceRefresh = false
): Promise<CachedToken> {
  const { env, authUrl, consumerKey, consumerSecret } = getCoordinadoraConfig(overrideEnv);
  const now = Date.now();

  const cached = tokenCache[env];
  if (!forceRefresh && cached && cached.expiresAt > now + 60_000) {
    return cached;
  }

  if (inflightToken[env]) {
    return inflightToken[env]!;
  }

  inflightToken[env] = (async () => {
    const basicAuth = Buffer.from(`${consumerKey}:${consumerSecret}`).toString('base64');
    const res = await fetch(authUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        Authorization: `Basic ${basicAuth}`,
      },
      body: 'grant_type=client_credentials',
    });

    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.access_token) {
      throw new Error(
        data.error_description || data.error || data.message || `Error OAuth Coordinadora (${res.status})`
      );
    }

    const expiresInSec = Number(data.expires_in) || 3599;
    const entry: CachedToken = {
      accessToken: data.access_token,
      expiresAt: Date.now() + expiresInSec * 1000,
      expiresInSec,
      tokenType: data.token_type || 'Bearer',
    };
    tokenCache[env] = entry;
    return entry;
  })();

  try {
    return await inflightToken[env]!;
  } finally {
    delete inflightToken[env];
  }
}

export async function coordinadoraRequest<T = any>(
  path: string,
  options: {
    method?: 'GET' | 'POST' | 'PUT' | 'DELETE';
    body?: any;
    env?: string | null;
    useRootHost?: boolean;
  } = {}
): Promise<T> {
  const { method = 'GET', body, env: overrideEnv, useRootHost = false } = options;
  const { baseUrl, host } = getCoordinadoraConfig(overrideEnv);
  const root = useRootHost ? host : baseUrl;
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;

  const execute = async (forceRefresh: boolean) => {
    const token = await getCoordinadoraAccessToken(overrideEnv, forceRefresh);
    const res = await fetch(`${root}${normalizedPath}`, {
      method,
      headers: {
        Authorization: `Bearer ${token.accessToken}`,
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    const text = await res.text();
    let json: any = null;
    try {
      json = text ? JSON.parse(text) : {};
    } catch {
      json = { raw: text };
    }
    return { res, json };
  };

  let { res, json } = await execute(false);
  if (res.status === 401) {
    ({ res, json } = await execute(true));
  }

  if (!res.ok) {
    const errMsg =
      json?.message ||
      json?.error_description ||
      json?.error ||
      json?.raw ||
      `Error Coordinadora (${res.status})`;
    const err: any = new Error(errMsg);
    err.status = res.status;
    err.payload = json;
    throw err;
  }

  return json as T;
}

export async function createCoordinadoraGuide(payload: Record<string, any>, env?: string | null) {
  return coordinadoraRequest('/guias', { method: 'POST', body: payload, env });
}

export async function getCoordinadoraDigitalGuide(
  codigoRemision: string,
  tipo: 'pdf' | 'jpg' = 'pdf',
  env?: string | null
) {
  return coordinadoraRequest(`/guias/digitales/${encodeURIComponent(codigoRemision)}?tipo=${tipo}`, {
    method: 'GET',
    env,
  });
}

export async function getCoordinadoraDeliveryEvidence(codigoRemision: string, env?: string | null) {
  return coordinadoraRequest(`/guias/evidencia/${encodeURIComponent(codigoRemision)}`, {
    method: 'GET',
    env,
  });
}

export async function getCoordinadoraAccessPins(guias: string[], env?: string | null) {
  return coordinadoraRequest('/pines-acceso', { method: 'POST', body: { guias }, env });
}

export async function cancelCoordinadoraGuides(payload: Record<string, any>, env?: string | null) {
  return coordinadoraRequest('/guias/anulacion-masiva', { method: 'PUT', body: payload, env });
}

export async function trackCoordinadoraGuides(guias: string[], env?: string | null) {
  return coordinadoraRequest('/clientes-tracking/mio', {
    method: 'POST',
    body: { guias },
    env,
    useRootHost: true,
  });
}
