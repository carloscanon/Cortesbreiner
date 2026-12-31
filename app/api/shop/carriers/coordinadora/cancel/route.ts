import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { cancelCoordinadoraGuides } from '@/lib/coordinadora-client';

export async function PUT(req: Request) {
  try {
    const body = await req.json();
    const { env, idProceso, usuario, guias } = body || {};

    if (!idProceso || !usuario || !Array.isArray(guias) || guias.length === 0) {
      return NextResponse.json(
        { ok: false, error: 'idProceso (número), usuario y guias (arreglo) son requeridos.' },
        { status: 400 }
      );
    }

    const result = await cancelCoordinadoraGuides(
      { idProceso: Number(idProceso), usuario: String(usuario), guias },
      env
    );

    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const supabaseServiceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (supabaseUrl && supabaseServiceRoleKey) {
      const supabaseAdmin = createClient(supabaseUrl, supabaseServiceRoleKey, {
        auth: { autoRefreshToken: false, persistSession: false },
      });
      await supabaseAdmin
        .from('shop_shipments')
        .update({ status: 'cancelled', updated_at: new Date().toISOString() })
        .in('tracking_number', guias.map(String));

      await supabaseAdmin.from('shop_audit').insert({
        actor: String(usuario),
        origin: 'api/shop/carriers/coordinadora/cancel',
        action: 'COORDINADORA_GUIDE_CANCELLED',
        shop_order_id: null,
        correlation_id: String(guias[0]),
        details: {
          id_proceso: Number(idProceso),
          guias: guias.map(String),
          env: env || 'test',
        },
      });
    }

    return NextResponse.json({ ok: true, data: result });
  } catch (err: any) {
    return NextResponse.json(
      { ok: false, error: err.message || 'Error anulando guías en Coordinadora', details: err.payload || null },
      { status: err.status || 500 }
    );
  }
}
