import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase';

export async function GET(req: NextRequest) {
  const companyId = req.nextUrl.searchParams.get('company_id');
  const search = (req.nextUrl.searchParams.get('search') || '').trim();

  if (!companyId) {
    return NextResponse.json({ ok: false, error: 'company_id es requerido' }, { status: 400 });
  }

  let tpQuery = supabaseAdmin
    .from('third_parties')
    .select('id, legal_name, document_number, document_type')
    .eq('company_id', companyId)
    .order('legal_name', { ascending: true })
    .limit(50);

  if (search) {
    tpQuery = tpQuery.or(`legal_name.ilike.%${search}%,document_number.ilike.%${search}%`);
  }

  let posQuery = supabaseAdmin
    .from('pos_sales')
    .select('client_name, client_document')
    .not('client_document', 'is', null)
    .neq('client_document', '')
    .order('created_at', { ascending: false })
    .limit(100);

  if (search) {
    posQuery = posQuery.or(`client_name.ilike.%${search}%,client_document.ilike.%${search}%`);
  }

  const [{ data: tps, error: tpErr }, { data: posRows }] = await Promise.all([tpQuery, posQuery]);
  if (tpErr) {
    return NextResponse.json({ ok: false, error: tpErr.message }, { status: 500 });
  }

  const seenDocs = new Set<string>();
  const results: {
    id: string | null;
    legal_name: string;
    document_number: string;
    source: 'third_parties' | 'pos_sales';
  }[] = [];

  for (const tp of tps || []) {
    const doc = String(tp.document_number || '').trim();
    if (doc) seenDocs.add(doc);
    results.push({
      id: tp.id,
      legal_name: tp.legal_name,
      document_number: doc,
      source: 'third_parties',
    });
  }

  for (const p of posRows || []) {
    const doc = String(p.client_document || '').trim();
    const name = String(p.client_name || '').trim();
    if (!doc || !name || seenDocs.has(doc)) continue;
    seenDocs.add(doc);
    results.push({
      id: null,
      legal_name: name,
      document_number: doc,
      source: 'pos_sales',
    });
  }

  return NextResponse.json({ ok: true, thirdParties: results.slice(0, 60) });
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const company_id = String(body?.company_id || '').trim();
    const legal_name = String(body?.legal_name || '').trim();
    const document_number = String(body?.document_number || '').trim();
    const document_type = String(body?.document_type || (document_number.length >= 9 ? 'NIT' : 'CC')).trim();

    if (!company_id || !legal_name || !document_number) {
      return NextResponse.json(
        { ok: false, error: 'company_id, legal_name y document_number son obligatorios.' },
        { status: 400 }
      );
    }

    const { data: existing } = await supabaseAdmin
      .from('third_parties')
      .select('id, legal_name, document_number')
      .eq('company_id', company_id)
      .eq('document_number', document_number)
      .limit(1)
      .maybeSingle();

    if (existing) {
      return NextResponse.json({ ok: true, thirdParty: existing });
    }

    const { data, error } = await supabaseAdmin
      .from('third_parties')
      .insert({
        company_id,
        legal_name,
        document_number,
        document_type,
      })
      .select('id, legal_name, document_number')
      .single();

    if (error) {
      return NextResponse.json({ ok: false, error: error.message }, { status: 400 });
    }

    return NextResponse.json({ ok: true, thirdParty: data }, { status: 201 });
  } catch (err: any) {
    return NextResponse.json({ ok: false, error: err?.message || 'Error registrando tercero' }, { status: 500 });
  }
}
