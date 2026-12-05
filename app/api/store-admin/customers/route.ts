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

    const { data, error } = await supabaseAdmin
      .from('siigo_customers')
      .select('id, identification, name, email, phone')
      .order('name', { ascending: true })
      .limit(2000);

    if (error) {
      return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
    }

    return NextResponse.json({ ok: true, customers: data || [] });
  } catch (err: any) {
    return NextResponse.json({ ok: false, error: err.message || 'Error interno' }, { status: 500 });
  }
}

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
    const id = body?.id;
    const identification = String(body?.identification || '').trim();
    const name = String(body?.name || '').trim();
    const email = String(body?.email || '').trim() || null;
    const phone = String(body?.phone || '').trim() || null;

    if (!identification || !name) {
      return NextResponse.json({ ok: false, error: 'Documento y nombre son obligatorios.' }, { status: 400 });
    }

    const payload: any = { identification, name, email, phone };

    if (id) {
      const { error } = await supabaseAdmin
        .from('siigo_customers')
        .update(payload)
        .eq('id', id);
      if (error) {
        return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
      }
    } else {
      const { error } = await supabaseAdmin
        .from('siigo_customers')
        .upsert(payload, { onConflict: 'identification' });
      if (error) {
        return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
      }
    }

    // Sync client_name in pos_sales where client_document matches
    await supabaseAdmin
      .from('pos_sales')
      .update({ client_name: name })
      .eq('client_document', identification);

    return NextResponse.json({ ok: true });
  } catch (err: any) {
    return NextResponse.json({ ok: false, error: err.message || 'Error interno' }, { status: 500 });
  }
}
