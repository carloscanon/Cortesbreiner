import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';

export async function POST(req: Request) {
  try {
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const supabaseServiceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!supabaseUrl || !supabaseServiceRoleKey) {
      return NextResponse.json({ ok: false, error: 'Configuración de servidor incompleta.' }, { status: 500 });
    }

    const supabaseAdmin = createClient(supabaseUrl, supabaseServiceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false }
    });

    const body = await req.json();
    const id = body?.id || null;
    const payload = body?.payload;

    if (!payload || !payload.nombre) {
      return NextResponse.json({ ok: false, error: 'Datos de lista de precios incompletos.' }, { status: 400 });
    }

    let targetListId = id;
    if (id) {
      const { error } = await supabaseAdmin
        .from('pos_price_lists')
        .update(payload)
        .eq('id', id);
      if (error) {
        return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
      }
    } else {
      const { data: inserted, error } = await supabaseAdmin
        .from('pos_price_lists')
        .insert([payload])
        .select()
        .single();
      if (error) {
        return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
      }
      targetListId = inserted?.id || null;
    }

    return NextResponse.json({ ok: true, id: targetListId });
  } catch (err: any) {
    return NextResponse.json({ ok: false, error: err.message || 'Error interno' }, { status: 500 });
  }
}
