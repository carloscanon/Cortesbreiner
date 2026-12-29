'use client';

import React, { useMemo, useState } from 'react';
import { VOUCHER_TYPE_PARAMS, calculateTaxesFromBase } from '@/lib/accounting/voucher-rules';

interface AccountOption {
  id: string;
  code: string;
  name: string;
  is_movement?: boolean;
}

interface ThirdPartyOption {
  id: string;
  legal_name: string;
  document_number: string;
}

interface DocumentTypeOption {
  id: string;
  code: string;
  name: string;
}

interface GuidedLine {
  account_id: string;
  description: string;
  debit: number;
  credit: number;
  tax_base: number;
}

interface Props {
  companyId: string;
  periodId: string;
  accounts: AccountOption[];
  thirdParties: ThirdPartyOption[];
  documentTypes: DocumentTypeOption[];
  initialVoucherCode?: string;
  onClose: () => void;
  onSuccess: () => void;
}

export default function GuidedVoucherModal({
  companyId,
  periodId,
  accounts,
  thirdParties,
  documentTypes,
  initialVoucherCode = 'FV',
  onClose,
  onSuccess,
}: Props) {
  const [voucherCode, setVoucherCode] = useState<string>(initialVoucherCode);
  const [thirdPartyId, setThirdPartyId] = useState<string>('');
  const [thirdPartySearch, setThirdPartySearch] = useState<string>('');
  const [concept, setConcept] = useState<string>('');
  const [notes, setNotes] = useState<string>('');
  const [issueDate, setIssueDate] = useState<string>(() => new Date().toISOString().slice(0, 10));
  const [taxBaseInput, setTaxBaseInput] = useState<number>(0);
  const [ivaRate, setIvaRate] = useState<number>(19);
  const [reteFuenteRate, setReteFuenteRate] = useState<number>(2.5);
  const [reteIvaRate, setReteIvaRate] = useState<number>(0);
  const [reteIcaPerMil, setReteIcaPerMil] = useState<number>(0);
  const [saving, setSaving] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string>('');

  const param = VOUCHER_TYPE_PARAMS[voucherCode] || VOUCHER_TYPE_PARAMS.FV;

  const movementAccounts = useMemo(
    () =>
      accounts.filter((a) => {
        if (a.is_movement === false) return false;
        return !param.blockedPrefixes.some((pref) => a.code.startsWith(pref));
      }),
    [accounts, param]
  );

  const filteredThirdParties = useMemo(() => {
    const q = thirdPartySearch.trim().toLowerCase();
    if (!q) return thirdParties;
    return thirdParties.filter(
      (tp) =>
        tp.legal_name.toLowerCase().includes(q) ||
        tp.document_number.toLowerCase().includes(q)
    );
  }, [thirdParties, thirdPartySearch]);

  const buildSuggestedLines = (code: string): GuidedLine[] => {
    const p = VOUCHER_TYPE_PARAMS[code];
    if (!p) return [];
    return p.rules.slice(0, 4).map((r) => {
      const match = accounts.find((a) => a.code.startsWith(r.accountPrefix) && a.is_movement !== false);
      return {
        account_id: match?.id || '',
        description: r.defaultDescription,
        debit: 0,
        credit: 0,
        tax_base: 0,
      };
    });
  };

  const [lines, setLines] = useState<GuidedLine[]>(() => buildSuggestedLines(initialVoucherCode));

  const handleTypeChange = (newCode: string) => {
    setVoucherCode(newCode);
    setLines(buildSuggestedLines(newCode));
    setErrorMsg('');
  };

  const taxPreview = useMemo(
    () =>
      calculateTaxesFromBase({
        taxBase: taxBaseInput,
        ivaRate,
        reteFuenteRate,
        reteIvaRate,
        reteIcaPerMil,
      }),
    [taxBaseInput, ivaRate, reteFuenteRate, reteIvaRate, reteIcaPerMil]
  );

  const handleApplyTaxCalc = () => {
    if (voucherCode === 'FV') {
      setLines((prev) =>
        prev.map((l, idx) => {
          if (idx === 0) return { ...l, debit: taxPreview.netPayable, credit: 0 };
          if (idx === 1) return { ...l, debit: taxPreview.reteFuente + taxPreview.reteIva + taxPreview.reteIca, credit: 0, tax_base: taxPreview.taxBase };
          if (idx === 2) return { ...l, debit: 0, credit: taxPreview.taxBase, tax_base: taxPreview.taxBase };
          if (idx === 3) return { ...l, debit: 0, credit: taxPreview.iva, tax_base: taxPreview.taxBase };
          return l;
        })
      );
    } else if (voucherCode === 'FC') {
      setLines((prev) =>
        prev.map((l, idx) => {
          if (idx === 0) return { ...l, debit: taxPreview.taxBase, credit: 0, tax_base: taxPreview.taxBase };
          if (idx === 1) return { ...l, debit: taxPreview.iva, credit: 0, tax_base: taxPreview.taxBase };
          if (idx === 2) return { ...l, debit: 0, credit: taxPreview.reteFuente + taxPreview.reteIva + taxPreview.reteIca, tax_base: taxPreview.taxBase };
          if (idx === 3) return { ...l, debit: 0, credit: taxPreview.netPayable };
          return l;
        })
      );
    }
  };

  const totalDebit = lines.reduce((s, l) => s + Number(l.debit || 0), 0);
  const totalCredit = lines.reduce((s, l) => s + Number(l.credit || 0), 0);
  const diff = Math.abs(totalDebit - totalCredit);
  const isBalanced = diff <= 0.01 && totalDebit > 0;

  const handleAutoBalanceLastLine = () => {
    if (lines.length === 0 || diff <= 0.01) return;
    setLines((prev) => {
      const next = [...prev];
      const last = { ...next[next.length - 1] };
      if (totalDebit > totalCredit) {
        last.credit = Number(last.credit || 0) + diff;
      } else {
        last.debit = Number(last.debit || 0) + diff;
      }
      next[next.length - 1] = last;
      return next;
    });
  };

  const handleSubmit = async (autoPost: boolean) => {
    setErrorMsg('');
    const docType = documentTypes.find((d) => d.code === voucherCode);
    if (!docType) {
      setErrorMsg(`No existe el tipo de documento ${voucherCode} en la empresa.`);
      return;
    }
    if (autoPost && !isBalanced) {
      setErrorMsg('El comprobante está desbalanceado. Débitos y Créditos deben ser iguales.');
      return;
    }

    setSaving(true);
    try {
      const res = await fetch('/api/accounting/vouchers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          company_id: companyId,
          document_type_id: docType.id,
          period_id: periodId,
          issue_date: issueDate,
          accounting_date: issueDate,
          third_party_id: thirdPartyId || null,
          concept: concept || param.name,
          notes: notes || null,
          auto_post: autoPost,
          lines: lines.filter((l) => l.account_id && (l.debit > 0 || l.credit > 0)),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Error guardando comprobante');
      onSuccess();
    } catch (e: unknown) {
      setErrorMsg(e instanceof Error ? e.message : 'Error inesperado');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 9999,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: 'rgba(15, 23, 42, 0.72)',
        backdropFilter: 'blur(4px)',
        padding: '16px',
      }}
    >
      <div
        style={{
          width: '100%',
          maxWidth: '960px',
          maxHeight: '92vh',
          backgroundColor: '#ffffff',
          borderRadius: '16px',
          boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.35)',
          border: '1px solid #e2e8f0',
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
        }}
      >
        {/* Header */}
        <div
          style={{
            background: 'linear-gradient(90deg, #0f172a 0%, #1e1b4b 50%, #0f172a 100%)',
            padding: '16px 24px',
            color: '#ffffff',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          <div className="flex items-center gap-3">
            <span className="rounded-lg bg-indigo-500/20 border border-indigo-400/30 px-2.5 py-1 font-mono text-sm font-extrabold text-indigo-200">
              {param.code}
            </span>
            <div>
              <h2 className="text-base md:text-lg font-bold tracking-tight">Asistente Contable — {param.name}</h2>
              <p className="text-xs text-slate-300">{param.description}</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-300 hover:bg-white/10 hover:text-white transition text-xl leading-none"
            aria-label="Cerrar"
          >
            ×
          </button>
        </div>

        {/* Body */}
        <div className="p-6 overflow-y-auto space-y-5 flex-1">
          {/* Selector rápido en píldoras */}
          <div>
            <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-2">
              1. Tipo de Comprobante (PUC + NIIF)
            </label>
            <div className="flex flex-wrap gap-2">
              {Object.values(VOUCHER_TYPE_PARAMS).map((vt) => {
                const active = vt.code === voucherCode;
                return (
                  <button
                    key={vt.code}
                    type="button"
                    onClick={() => handleTypeChange(vt.code)}
                    className={`rounded-xl px-3 py-1.5 text-xs font-bold transition border ${
                      active
                        ? 'bg-indigo-600 text-white border-indigo-600 shadow-sm'
                        : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    <span className="font-mono mr-1">{vt.code}</span>
                    <span className="font-medium opacity-90">{vt.name}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Datos generales */}
          <div className="grid grid-cols-1 md:grid-cols-12 gap-3 bg-slate-50/80 p-4 rounded-xl border border-slate-200">
            <div className="md:col-span-5">
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Tercero {param.requiredFields.includes('third_party_id') && <span className="text-rose-500">*</span>}
              </label>
              <input
                type="text"
                placeholder="Buscar por nombre o NIT..."
                value={thirdPartySearch}
                onChange={(e) => setThirdPartySearch(e.target.value)}
                className="w-full rounded-t-lg border border-b-0 border-slate-300 bg-white px-3 py-1.5 text-xs focus:outline-none focus:ring-1 focus:ring-indigo-500"
              />
              <select
                value={thirdPartyId}
                onChange={(e) => setThirdPartyId(e.target.value)}
                className="w-full rounded-b-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium"
              >
                <option value="">Seleccionar tercero ({filteredThirdParties.length})...</option>
                {filteredThirdParties.map((tp) => (
                  <option key={tp.id} value={tp.id}>
                    {tp.legal_name} — {tp.document_number}
                  </option>
                ))}
              </select>
            </div>

            <div className="md:col-span-3">
              <label className="block text-xs font-semibold text-slate-700 mb-1">Fecha Contable</label>
              <input
                type="date"
                value={issueDate}
                onChange={(e) => setIssueDate(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium"
              />
              <span className="mt-1 inline-block text-[11px] text-slate-500">
                Mapeo Siigo: <strong className="font-mono text-slate-700">{param.siigoDocumentType}</strong>
              </span>
            </div>

            <div className="md:col-span-4 space-y-2">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Concepto</label>
                <input
                  type="text"
                  placeholder={`Ej: ${param.name}...`}
                  value={concept}
                  onChange={(e) => setConcept(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
                />
              </div>
              <div>
                <input
                  type="text"
                  placeholder={param.requiredFields.includes('reference_document') ? 'Referencia / CUFE / Doc. Origen *' : 'Referencia / CUFE (opcional)'}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
                />
              </div>
            </div>
          </div>

          {/* Calculadora inteligente de impuestos */}
          {(voucherCode === 'FV' || voucherCode === 'FC') && (
            <div className="rounded-xl bg-indigo-50/70 border border-indigo-200 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                <span className="text-xs font-bold text-indigo-950">Calculadora Automática de Impuestos (Colombia)</span>
                <span className="text-xs font-semibold text-indigo-700">
                  Neto a {voucherCode === 'FV' ? 'Cobrar' : 'Pagar'}: ${taxPreview.netPayable.toLocaleString('es-CO')}
                </span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-6 gap-2 items-end">
                <div className="col-span-2 sm:col-span-1">
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">Base Gravable</label>
                  <input
                    type="number"
                    value={taxBaseInput || ''}
                    onChange={(e) => setTaxBaseInput(Number(e.target.value))}
                    className="w-full rounded-lg border border-indigo-200 bg-white px-2.5 py-1.5 text-xs font-mono"
                    placeholder="1000000"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">IVA %</label>
                  <select
                    value={ivaRate}
                    onChange={(e) => setIvaRate(Number(e.target.value))}
                    className="w-full rounded-lg border border-indigo-200 bg-white px-2 py-1.5 text-xs"
                  >
                    <option value={19}>19%</option>
                    <option value={5}>5%</option>
                    <option value={0}>0% (Exento)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">ReteFuente %</label>
                  <input
                    type="number"
                    step="0.1"
                    value={reteFuenteRate}
                    onChange={(e) => setReteFuenteRate(Number(e.target.value))}
                    className="w-full rounded-lg border border-indigo-200 bg-white px-2 py-1.5 text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">ReteIVA %</label>
                  <input
                    type="number"
                    value={reteIvaRate}
                    onChange={(e) => setReteIvaRate(Number(e.target.value))}
                    className="w-full rounded-lg border border-indigo-200 bg-white px-2 py-1.5 text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">ReteICA ‰</label>
                  <input
                    type="number"
                    step="0.01"
                    value={reteIcaPerMil}
                    onChange={(e) => setReteIcaPerMil(Number(e.target.value))}
                    className="w-full rounded-lg border border-indigo-200 bg-white px-2 py-1.5 text-xs font-mono"
                  />
                </div>
                <button
                  type="button"
                  onClick={handleApplyTaxCalc}
                  className="rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-indigo-700 transition shadow-sm"
                >
                  Aplicar a Líneas
                </button>
              </div>
            </div>
          )}

          {/* Líneas de asiento */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                2. Líneas de Asiento Contable ({lines.length})
              </span>
              <button
                type="button"
                onClick={() => setLines((prev) => [...prev, { account_id: '', description: concept || '', debit: 0, credit: 0, tax_base: 0 }])}
                className="rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 py-1 text-xs font-bold text-indigo-700 hover:bg-indigo-100 transition"
              >
                + Agregar Línea
              </button>
            </div>

            <div className="space-y-2">
              {lines.map((line, idx) => (
                <div key={idx} className="grid grid-cols-12 gap-2 items-center bg-slate-50/70 p-2 rounded-lg border border-slate-200">
                  <select
                    value={line.account_id}
                    onChange={(e) => {
                      const next = [...lines];
                      next[idx].account_id = e.target.value;
                      setLines(next);
                    }}
                    className="col-span-12 md:col-span-5 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium"
                  >
                    <option value="">Seleccionar cuenta PUC...</option>
                    {movementAccounts.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.code} — {a.name}
                      </option>
                    ))}
                  </select>
                  <input
                    type="text"
                    value={line.description}
                    onChange={(e) => {
                      const next = [...lines];
                      next[idx].description = e.target.value;
                      setLines(next);
                    }}
                    placeholder="Descripción de la línea"
                    className="col-span-12 md:col-span-3 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                  />
                  <input
                    type="number"
                    value={line.debit || ''}
                    onChange={(e) => {
                      const next = [...lines];
                      next[idx].debit = Number(e.target.value);
                      if (next[idx].debit > 0) next[idx].credit = 0;
                      setLines(next);
                    }}
                    placeholder="Débito"
                    className="col-span-5 md:col-span-2 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-right font-mono"
                  />
                  <input
                    type="number"
                    value={line.credit || ''}
                    onChange={(e) => {
                      const next = [...lines];
                      next[idx].credit = Number(e.target.value);
                      if (next[idx].credit > 0) next[idx].debit = 0;
                      setLines(next);
                    }}
                    placeholder="Crédito"
                    className="col-span-5 md:col-span-1 rounded-md border border-slate-300 bg-white px-2 py-1.5 text-xs text-right font-mono"
                  />
                  <button
                    type="button"
                    onClick={() => setLines((prev) => prev.filter((_, i) => i !== idx))}
                    disabled={lines.length <= 2}
                    className="col-span-2 md:col-span-1 text-center text-xs text-rose-500 hover:text-rose-700 disabled:opacity-30 font-bold"
                    title="Eliminar línea"
                  >
                    ✕
                  </button>
                </div>
              ))}
            </div>
          </div>

          {errorMsg && (
            <div className="rounded-xl bg-rose-50 border border-rose-200 p-3 text-xs font-semibold text-rose-700">
              ⚠️ {errorMsg}
            </div>
          )}
        </div>

        {/* Footer / Semáforo de Cuadre */}
        <div className="border-t border-slate-200 bg-slate-50 px-6 py-4 flex flex-col md:flex-row items-center justify-between gap-4">
          <div className={`flex flex-wrap items-center gap-4 rounded-xl px-4 py-2 text-xs font-bold border ${
            isBalanced ? 'bg-emerald-50 text-emerald-800 border-emerald-200' : 'bg-amber-50 text-amber-800 border-amber-200'
          }`}>
            <span>Débito: <span className="font-mono">${totalDebit.toLocaleString('es-CO')}</span></span>
            <span>Crédito: <span className="font-mono">${totalCredit.toLocaleString('es-CO')}</span></span>
            <span>
              {isBalanced ? '✓ Cuadrado' : `Diferencia: $${diff.toLocaleString('es-CO')}`}
            </span>
            {!isBalanced && diff > 0.01 && (
              <button
                type="button"
                onClick={handleAutoBalanceLastLine}
                className="rounded-md bg-amber-600 px-2 py-0.5 text-[11px] text-white hover:bg-amber-700 transition"
              >
                Cuadrar última línea
              </button>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 transition"
            >
              Cancelar
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => handleSubmit(false)}
              className="rounded-xl bg-slate-700 px-4 py-2 text-xs font-bold text-white hover:bg-slate-800 disabled:opacity-50 transition"
            >
              Guardar Borrador
            </button>
            <button
              type="button"
              disabled={saving || !isBalanced}
              onClick={() => handleSubmit(true)}
              className="rounded-xl bg-emerald-600 px-5 py-2 text-xs font-bold text-white hover:bg-emerald-700 disabled:opacity-50 transition shadow-sm"
            >
              {saving ? 'Contabilizando...' : 'Contabilizar'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
