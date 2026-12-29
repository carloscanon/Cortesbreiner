import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase';
import { calculateDianDV } from '@/lib/accounting/nit-utils';
import { COLOMBIA_BASE_PUC } from '@/lib/accounting/colombia-puc-templates';

export async function GET() {
  try {
    const { data, error } = await supabaseAdmin
      .from('companies')
      .select('*, company_tax_profiles(*), company_settings(*)')
      .order('created_at', { ascending: false });

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }
    return NextResponse.json({ companies: data || [] });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Error interno';
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const {
      razon_social,
      nombre_comercial,
      nit,
      tipo_persona = 'juridica',
      tipo_societario = 'SAS',
      ciudad,
      departamento,
      ciiu_principal,
      email,
      telefono,
      regimen_tributario = 'ordinario',
      grupo_niif = 'grupo_2',
      responsable_iva = true,
      agente_retenedor_renta = true,
      responsable_ica = true,
      cargar_puc_base = true,
      user_id,
    } = body;

    if (!razon_social || !nit) {
      return NextResponse.json({ error: 'Razón social y NIT son obligatorios.' }, { status: 400 });
    }

    const cleanNit = String(nit).replace(/\D/g, '');
    const dv = calculateDianDV(cleanNit);

    // 1. Crear empresa
    const { data: company, error: compErr } = await supabaseAdmin
      .from('companies')
      .insert({
        razon_social,
        nombre_comercial: nombre_comercial || razon_social,
        nit: cleanNit,
        dv,
        tipo_persona,
        tipo_societario,
        ciudad,
        departamento,
        ciiu_principal,
        email,
        telefono,
        created_by: user_id || null,
      })
      .select()
      .single();

    if (compErr || !company) {
      return NextResponse.json({ error: compErr?.message || 'No se pudo crear la empresa' }, { status: 400 });
    }

    // 2. Perfil tributario y configuración contable
    await supabaseAdmin.from('company_tax_profiles').insert({
      company_id: company.id,
      regimen_tributario,
      grupo_niif,
      responsable_iva,
      agente_retenedor_renta,
      responsable_ica,
    });

    await supabaseAdmin.from('company_settings').insert({
      company_id: company.id,
      metodo_inventario: 'permanente',
      metodo_costeo: 'promedio_ponderado',
    });

    if (user_id) {
      await supabaseAdmin.from('company_users').insert({
        company_id: company.id,
        user_id,
        role_code: 'company_admin',
      });
    }

    // 3. Sucursal principal
    await supabaseAdmin.from('company_branches').insert({
      company_id: company.id,
      codigo: '001',
      nombre: 'Sede Principal',
      ciudad,
      departamento,
      es_principal: true,
    });

    // 4. Año fiscal actual y 13 períodos
    const currentYear = new Date().getFullYear();
    const { data: fiscalYear } = await supabaseAdmin
      .from('fiscal_years')
      .insert({
        company_id: company.id,
        year: currentYear,
        start_date: `${currentYear}-01-01`,
        end_date: `${currentYear}-12-31`,
      })
      .select()
      .single();

    if (fiscalYear) {
      const monthNames = [
        'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
        'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre', 'Cierre Anual'
      ];
      const periods = monthNames.map((name, idx) => {
        const m = idx + 1;
        const start = m <= 12 ? `${currentYear}-${String(m).padStart(2, '0')}-01` : `${currentYear}-12-31`;
        const lastDay = m <= 12 ? new Date(currentYear, m, 0).getDate() : 31;
        const end = m <= 12 ? `${currentYear}-${String(m).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}` : `${currentYear}-12-31`;
        return {
          company_id: company.id,
          fiscal_year_id: fiscalYear.id,
          year: currentYear,
          month: m,
          name: `${name} ${currentYear}`,
          start_date: start,
          end_date: end,
          status: 'open',
        };
      });
      await supabaseAdmin.from('accounting_periods').insert(periods);
    }

    // 5. Tipos de comprobante base
    const docTypes = [
      { company_id: company.id, code: 'AP', name: 'Comprobante de Apertura', category: 'apertura', prefix: 'AP' },
      { company_id: company.id, code: 'CI', name: 'Comprobante de Ingreso', category: 'ingreso', prefix: 'CI' },
      { company_id: company.id, code: 'CE', name: 'Comprobante de Egreso', category: 'egreso', prefix: 'CE' },
      { company_id: company.id, code: 'CD', name: 'Comprobante de Diario', category: 'diario', prefix: 'CD' },
      { company_id: company.id, code: 'CA', name: 'Comprobante de Ajuste', category: 'ajuste', prefix: 'CA' },
      { company_id: company.id, code: 'CC', name: 'Comprobante de Cierre', category: 'cierre', prefix: 'CC' },
      { company_id: company.id, code: 'CR', name: 'Comprobante de Reversión', category: 'reversion', prefix: 'CR' },
    ];
    await supabaseAdmin.from('document_types').insert(docTypes);

    // 6. Cargar PUC Colombia base
    if (cargar_puc_base) {
      const pucRows = COLOMBIA_BASE_PUC.map((acc) => ({
        company_id: company.id,
        code: acc.code,
        name: acc.name,
        level: acc.level,
        nature: acc.nature,
        account_type: acc.account_type,
        is_movement: acc.is_movement,
        requires_third_party: Boolean(acc.requires_third_party),
        requires_cost_center: Boolean(acc.requires_cost_center),
        is_bank_account: Boolean(acc.is_bank_account),
        is_cash_account: Boolean(acc.is_cash_account),
        is_tax_account: Boolean(acc.is_tax_account),
        is_inventory_account: Boolean(acc.is_inventory_account),
        is_cost_account: Boolean(acc.is_cost_account),
        is_revenue_account: Boolean(acc.is_revenue_account),
        is_expense_account: Boolean(acc.is_expense_account),
        is_equity_account: Boolean(acc.is_equity_account),
        niif_category: acc.niif_category || null,
      }));
      await supabaseAdmin.from('chart_of_accounts').insert(pucRows);
    }

    return NextResponse.json({ company }, { status: 201 });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Error interno';
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
