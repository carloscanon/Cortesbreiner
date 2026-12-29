import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase';

const MODULE_TABLE_MAP: Record<string, string> = {
  receivables: 'accounts_receivable',
  payables: 'accounts_payable',
  treasury: 'bank_accounts',
  taxes: 'tax_rates',
  exogenous: 'exogenous_reports',
  assets: 'fixed_assets',
  budgets: 'budgets',
  closures: 'accounting_period_closures',
};

export async function GET(req: NextRequest) {
  const companyId = req.nextUrl.searchParams.get('company_id');
  const moduleKey = req.nextUrl.searchParams.get('module') || '';

  if (!companyId) {
    return NextResponse.json({ error: 'company_id es requerido' }, { status: 400 });
  }

  const table = MODULE_TABLE_MAP[moduleKey];
  if (!table) {
    return NextResponse.json({ records: [], table: null });
  }

  const { data, error } = await supabaseAdmin
    .from(table)
    .select('*')
    .eq('company_id', companyId)
    .limit(50);

  if (error) {
    return NextResponse.json({ error: error.message, records: [] }, { status: 500 });
  }

  return NextResponse.json({ records: data || [], table });
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { module: moduleKey, company_id, payload } = body;

    if (!company_id || !moduleKey || !payload) {
      return NextResponse.json({ error: 'company_id, module y payload son obligatorios' }, { status: 400 });
    }

    const table = MODULE_TABLE_MAP[moduleKey];
    if (!table) {
      return NextResponse.json({ error: `Módulo no soportado: ${moduleKey}` }, { status: 400 });
    }

    const { data, error } = await supabaseAdmin
      .from(table)
      .insert({ company_id, ...payload })
      .select()
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    return NextResponse.json({ record: data }, { status: 201 });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Error interno';
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
