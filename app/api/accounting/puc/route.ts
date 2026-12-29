import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase';

export async function GET(req: NextRequest) {
  const companyId = req.nextUrl.searchParams.get('company_id');
  if (!companyId) {
    return NextResponse.json({ error: 'company_id es requerido' }, { status: 400 });
  }

  const { data, error } = await supabaseAdmin
    .from('chart_of_accounts')
    .select('*')
    .eq('company_id', companyId)
    .order('code', { ascending: true });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
  return NextResponse.json({ accounts: data || [] });
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { company_id, code, name, level, nature, account_type, is_movement, requires_third_party, requires_cost_center, niif_category } = body;

    if (!company_id || !code || !name || !nature || !account_type) {
      return NextResponse.json({ error: 'Faltan campos obligatorios de la cuenta contable.' }, { status: 400 });
    }

    const { data, error } = await supabaseAdmin
      .from('chart_of_accounts')
      .insert({
        company_id,
        code: String(code).trim(),
        name: String(name).trim(),
        level: Number(level || 4),
        nature,
        account_type,
        is_movement: Boolean(is_movement),
        requires_third_party: Boolean(requires_third_party),
        requires_cost_center: Boolean(requires_cost_center),
        niif_category: niif_category || null,
      })
      .select()
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    return NextResponse.json({ account: data }, { status: 201 });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Error interno';
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
