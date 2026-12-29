import { NextRequest, NextResponse } from 'next/server';
import { AccountingEngine } from '@/lib/accounting/accounting-engine';

export async function GET(req: NextRequest) {
  const companyId = req.nextUrl.searchParams.get('company_id');
  const startDate = req.nextUrl.searchParams.get('start_date') || `${new Date().getFullYear()}-01-01`;
  const endDate = req.nextUrl.searchParams.get('end_date') || new Date().toISOString().slice(0, 10);

  if (!companyId) {
    return NextResponse.json({ error: 'company_id es requerido' }, { status: 400 });
  }

  try {
    const rows = await AccountingEngine.getTrialBalance(companyId, startDate, endDate);
    return NextResponse.json({ rows, startDate, endDate });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Error generando balance de prueba';
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
