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

    const { data } = await supabaseAdmin.from('shop_settings').select('id, rules_json').limit(1).maybeSingle();
    const prefs = (data?.rules_json as any)?.ui_preferences || {};
    return NextResponse.json({ ok: true, preferences: prefs });
  } catch (err: any) {
    return NextResponse.json({ ok: false, error: err.message || 'Error cargando preferencias' }, { status: 500 });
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

    const { data: existing } = await supabaseAdmin.from('shop_settings').select('id, rules_json').limit(1).maybeSingle();
    const prevRules = (existing?.rules_json && typeof existing.rules_json === 'object') ? existing.rules_json : {};
    const prevUi = (prevRules as any).ui_preferences || {};
    const nextRules = {
      ...prevRules,
      ui_preferences: {
        ...prevUi,
        ...(body.preferences || {})
      }
    };

    if (existing?.id) {
      await supabaseAdmin.from('shop_settings').update({ rules_json: nextRules, updated_at: new Date().toISOString() }).eq('id', existing.id);
    } else {
      await supabaseAdmin.from('shop_settings').insert({ rules_json: nextRules });
    }

    return NextResponse.json({ ok: true, preferences: nextRules.ui_preferences });
  } catch (err: any) {
    return NextResponse.json({ ok: false, error: err.message || 'Error guardando preferencias' }, { status: 500 });
  }
}
