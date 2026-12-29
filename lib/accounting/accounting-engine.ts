import { supabaseAdmin } from '@/lib/supabase';
import { CreateVoucherInput, TrialBalanceRow } from './types';
import { validateVoucherAgainstRules } from './voucher-rules';

export class AccountingEngine {
  /**
   * Crea un comprobante contable y opcionalmente lo contabiliza de forma atómica.
   */
  static async createVoucher(input: CreateVoucherInput) {
    const totalDebit = input.lines.reduce((sum, l) => sum + Number(l.debit || 0), 0);
    const totalCredit = input.lines.reduce((sum, l) => sum + Number(l.credit || 0), 0);

    if (input.auto_post && Math.abs(totalDebit - totalCredit) > 0.01) {
      throw new Error(`Partida doble inválida: Débitos (${totalDebit}) != Créditos (${totalCredit})`);
    }

    // Obtener siguiente consecutivo del tipo de documento
    const { data: docType, error: docErr } = await supabaseAdmin
      .from('document_types')
      .select('id, code, prefix, next_number')
      .eq('id', input.document_type_id)
      .eq('company_id', input.company_id)
      .single();

    if (docErr || !docType) {
      throw new Error('Tipo de comprobante no encontrado para la empresa.');
    }

    // Validar reglas contables PUC/NIIF del comprobante
    const accountIds = Array.from(new Set(input.lines.map((l) => l.account_id).filter(Boolean)));
    const accountCodesById: Record<string, string> = {};
    if (accountIds.length > 0) {
      const { data: accs } = await supabaseAdmin
        .from('chart_of_accounts')
        .select('id, code')
        .in('id', accountIds);
      for (const a of accs || []) {
        accountCodesById[a.id] = a.code;
      }
    }

    const ruleErrors = validateVoucherAgainstRules(docType.code, input, accountCodesById);
    if (ruleErrors.length > 0) {
      throw new Error(ruleErrors[0]);
    }

    const voucherNumber = `${docType.prefix}-${String(docType.next_number).padStart(6, '0')}`;

    const { data: voucher, error: vErr } = await supabaseAdmin
      .from('journal_vouchers')
      .insert({
        company_id: input.company_id,
        branch_id: input.branch_id || null,
        document_type_id: input.document_type_id,
        period_id: input.period_id,
        voucher_number: voucherNumber,
        issue_date: input.issue_date,
        accounting_date: input.accounting_date,
        third_party_id: input.third_party_id || null,
        concept: input.concept,
        currency_code: input.currency_code || 'COP',
        exchange_rate: input.exchange_rate || 1,
        total_debit: totalDebit,
        total_credit: totalCredit,
        status: 'draft',
        source_module: input.source_module || 'manual',
        source_record_id: input.source_record_id || null,
        idempotency_key: input.idempotency_key || null,
        notes: input.notes || null,
        created_by: input.created_by,
      })
      .select()
      .single();

    if (vErr || !voucher) {
      throw new Error(`Error creando encabezado de comprobante: ${vErr?.message}`);
    }

    // Incrementar consecutivo
    await supabaseAdmin
      .from('document_types')
      .update({ next_number: docType.next_number + 1 })
      .eq('id', docType.id);

    // Insertar líneas
    const linesPayload = input.lines.map((line, idx) => ({
      company_id: input.company_id,
      voucher_id: voucher.id,
      line_number: idx + 1,
      account_id: line.account_id,
      third_party_id: line.third_party_id || null,
      cost_center_id: line.cost_center_id || null,
      branch_id: line.branch_id || input.branch_id || null,
      description: line.description || input.concept,
      debit: Number(line.debit || 0),
      credit: Number(line.credit || 0),
      tax_base: Number(line.tax_base || 0),
      dimensions: line.dimensions || {},
    }));

    const { error: linesErr } = await supabaseAdmin
      .from('journal_voucher_lines')
      .insert(linesPayload);

    if (linesErr) {
      // Limpiar borrador si fallan las líneas
      await supabaseAdmin.from('journal_vouchers').delete().eq('id', voucher.id);
      throw new Error(`Error insertando líneas del comprobante: ${linesErr.message}`);
    }

    if (input.auto_post) {
      const { data: postRes, error: postErr } = await supabaseAdmin.rpc('post_journal_voucher', {
        p_voucher_id: voucher.id,
        p_user_id: input.created_by,
      });

      if (postErr) {
        throw new Error(`Error al contabilizar comprobante: ${postErr.message}`);
      }
      return { voucher: { ...voucher, status: 'posted' }, postResult: postRes };
    }

    return { voucher };
  }

  /**
   * Genera el Balance de Prueba real desde movimientos contabilizados (posted).
   */
  static async getTrialBalance(
    companyId: string,
    startDate: string,
    endDate: string
  ): Promise<TrialBalanceRow[]> {
    const { data: accounts, error: accErr } = await supabaseAdmin
      .from('chart_of_accounts')
      .select('id, code, name, nature, account_type, is_movement')
      .eq('company_id', companyId)
      .eq('is_active', true)
      .order('code', { ascending: true });

    if (accErr || !accounts) {
      throw new Error(`Error consultando PUC: ${accErr?.message}`);
    }

    const { data: lines, error: linesErr } = await supabaseAdmin
      .from('journal_voucher_lines')
      .select(`
        account_id,
        debit,
        credit,
        journal_vouchers!inner(accounting_date, status, company_id)
      `)
      .eq('company_id', companyId)
      .eq('journal_vouchers.status', 'posted')
      .lte('journal_vouchers.accounting_date', endDate);

    if (linesErr) {
      throw new Error(`Error consultando movimientos contables: ${linesErr.message}`);
    }

    const movementMap = new Map<string, { prev: number; deb: number; cred: number }>();

    for (const row of lines || []) {
      const voucherInfo = Array.isArray(row.journal_vouchers)
        ? row.journal_vouchers[0]
        : row.journal_vouchers;
      const accDate = voucherInfo?.accounting_date as string;
      const curr = movementMap.get(row.account_id) || { prev: 0, deb: 0, cred: 0 };
      const d = Number(row.debit || 0);
      const c = Number(row.credit || 0);

      if (accDate < startDate) {
        curr.prev += d - c;
      } else {
        curr.deb += d;
        curr.cred += c;
      }
      movementMap.set(row.account_id, curr);
    }

    return accounts
      .filter((a) => a.is_movement || movementMap.has(a.id))
      .map((acc) => {
        const m = movementMap.get(acc.id) || { prev: 0, deb: 0, cred: 0 };
        const sign = acc.nature === 'D' ? 1 : -1;
        const previous_balance = m.prev * sign;
        const final_balance = (m.prev + m.deb - m.cred) * sign;

        return {
          account_id: acc.id,
          code: acc.code,
          name: acc.name,
          nature: acc.nature,
          account_type: acc.account_type,
          previous_balance,
          debit_movement: m.deb,
          credit_movement: m.cred,
          final_balance,
        };
      });
  }
}
