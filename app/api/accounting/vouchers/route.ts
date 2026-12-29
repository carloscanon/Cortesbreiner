import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase';
import { AccountingEngine } from '@/lib/accounting/accounting-engine';

export async function GET(req: NextRequest) {
  const companyId = req.nextUrl.searchParams.get('company_id');
  if (!companyId) {
    return NextResponse.json({ error: 'company_id es requerido' }, { status: 400 });
  }

  const { data, error } = await supabaseAdmin
    .from('journal_vouchers')
    .select(`
      *,
      document_types(code, name, category),
      third_parties(legal_name, document_number),
      journal_voucher_lines(
        id, line_number, description, debit, credit, tax_base,
        chart_of_accounts(code, name)
      )
    `)
    .eq('company_id', companyId)
    .order('accounting_date', { ascending: false })
    .order('created_at', { ascending: false })
    .limit(100);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
  return NextResponse.json({ vouchers: data || [] });
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const result = await AccountingEngine.createVoucher(body);
    return NextResponse.json(result, { status: 201 });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Error al registrar comprobante';
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}
