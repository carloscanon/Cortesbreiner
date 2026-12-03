import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';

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

    const [{ data: settings }, { data: warehouses }] = await Promise.all([
      supabaseAdmin.from('shop_settings').select('*').limit(1).maybeSingle(),
      supabaseAdmin.from('warehouses').select('id, nombre_bodega').eq('estado', 'activo')
    ]);

    return NextResponse.json({ ok: true, settings: settings || null, warehouses: warehouses || [] });
  } catch (err: any) {
    return NextResponse.json({ ok: false, error: err.message || 'Error interno' }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const supabaseServiceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!supabaseUrl || !supabaseServiceRoleKey) {
      return NextResponse.json({ ok: false, error: 'Configuración de servidor incompleta.' }, { status: 500 });
    }

    const supabaseAdmin = createClient(supabaseUrl, supabaseServiceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false }
    });

    const { data: existing } = await supabaseAdmin.from('shop_settings').select('id').limit(1).maybeSingle();
    const payload = {
      portal_enabled: Boolean(body.portal_enabled),
      primary_warehouse_id: body.primary_warehouse_id || null,
      safety_stock_default: Number(body.safety_stock_default || 0),
      allow_oversell: Boolean(body.allow_oversell),
      allow_partial_dispatch: Boolean(body.allow_partial_dispatch),
      auto_production_enabled: Boolean(body.auto_production_enabled),
      production_cutoff_time: body.production_cutoff_time || '17:00',
      sync_prices_enabled: Boolean(body.sync_prices_enabled),
      updated_by: body.updated_by || 'SuperAdministrador',
      updated_at: new Date().toISOString()
    };

    if (existing?.id) {
      const { error } = await supabaseAdmin.from('shop_settings').update(payload).eq('id', existing.id);
      if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
    } else {
      const { error } = await supabaseAdmin.from('shop_settings').insert(payload);
      if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
    }

    return NextResponse.json({ ok: true });
  } catch (err: any) {
    return NextResponse.json({ ok: false, error: err.message || 'Error guardando reglas' }, { status: 500 });
  }
}
