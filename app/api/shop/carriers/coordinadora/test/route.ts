import { NextResponse } from 'next/server';
import { getCoordinadoraAccessToken, getCoordinadoraConfig } from '@/lib/coordinadora-client';

export async function POST(req: Request) {
  try {
    const body = await req.json().catch(() => ({}));
    const requestedEnv = body?.env as string | undefined;
    const config = getCoordinadoraConfig(requestedEnv);
    const token = await getCoordinadoraAccessToken(requestedEnv, true);

    return NextResponse.json({
      ok: true,
      env: config.env,
      baseUrl: config.baseUrl,
      authUrl: config.authUrl,
      tokenType: token.tokenType,
      expiresInSec: token.expiresInSec,
      connectedAt: new Date().toISOString(),
    });
  } catch (err: any) {
    return NextResponse.json(
      { ok: false, error: err.message || 'Error probando conexión con Coordinadora' },
      { status: 500 }
    );
  }
}
