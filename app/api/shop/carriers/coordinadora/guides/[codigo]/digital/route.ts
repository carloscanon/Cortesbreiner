import { NextResponse } from 'next/server';
import {
  getCoordinadoraDigitalGuide,
  getCoordinadoraDeliveryEvidence,
} from '@/lib/coordinadora-client';

export async function GET(
  req: Request,
  context: { params: Promise<{ codigo: string }> }
) {
  try {
    const { codigo: rawCodigo } = await context.params;
    const codigo = rawCodigo.split('.')[0].trim();
    const { searchParams } = new URL(req.url);
    const tipo = searchParams.get('tipo') === 'jpg' ? 'jpg' : 'pdf';
    const mode = searchParams.get('mode') || 'digital';
    const env = searchParams.get('env');

    if (mode === 'evidence') {
      const data = await getCoordinadoraDeliveryEvidence(codigo, env);
      return NextResponse.json({ ok: true, data });
    }

    const data = await getCoordinadoraDigitalGuide(codigo, tipo, env);
    return NextResponse.json({ ok: true, tipo, data });
  } catch (err: any) {
    return NextResponse.json(
      { ok: false, error: err.message || 'Error consultando guía en Coordinadora', details: err.payload || null },
      { status: err.status || 500 }
    );
  }
}
