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

type LineOrigin = 'Plantilla' | 'Tributaria' | 'Manual';

interface GuidedLine {
  account_id: string;
  description: string;
  debit: number;
  credit: number;
  tax_base: number;
  origin: LineOrigin;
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

const PALETTE = {
  bg: '#F4F7FC',
  surface: '#FFFFFF',
  navy: '#14264A',
  blue: '#2563EB',
  violet: '#7454F5',
  cyan: '#06B6D4',
  text: '#182238',
  muted: '#64748B',
  border: '#E3E9F2',
  success: '#12A67A',
  warning: '#F59E0B',
  error: '#EF4444',
};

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
  const [expertMode, setExpertMode] = useState<boolean>(false);
  const [showConfirmPost, setShowConfirmPost] = useState<boolean>(false);
  const [showHelp, setShowHelp] = useState<boolean>(false);
  const [saving, setSaving] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string>('');
  const [toastMsg, setToastMsg] = useState<string>('');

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

  const selectedThirdParty = useMemo(
    () => thirdParties.find((t) => t.id === thirdPartyId) || null,
    [thirdParties, thirdPartyId]
  );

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
        origin: 'Plantilla',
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
    const totalRet = taxPreview.reteFuente + taxPreview.reteIva + taxPreview.reteIca;
    if (voucherCode === 'FV') {
      setLines((prev) =>
        prev.map((l, idx) => {
          if (idx === 0) return { ...l, debit: taxPreview.netPayable, credit: 0, origin: 'Tributaria' };
          if (idx === 1) return { ...l, debit: totalRet, credit: 0, tax_base: taxPreview.taxBase, origin: 'Tributaria' };
          if (idx === 2) return { ...l, debit: 0, credit: taxPreview.taxBase, tax_base: taxPreview.taxBase, origin: 'Tributaria' };
          if (idx === 3) return { ...l, debit: 0, credit: taxPreview.iva, tax_base: taxPreview.taxBase, origin: 'Tributaria' };
          return l;
        })
      );
    } else if (voucherCode === 'FC') {
      setLines((prev) =>
        prev.map((l, idx) => {
          if (idx === 0) return { ...l, debit: taxPreview.taxBase, credit: 0, tax_base: taxPreview.taxBase, origin: 'Tributaria' };
          if (idx === 1) return { ...l, debit: taxPreview.iva, credit: 0, tax_base: taxPreview.taxBase, origin: 'Tributaria' };
          if (idx === 2) return { ...l, debit: 0, credit: totalRet, tax_base: taxPreview.taxBase, origin: 'Tributaria' };
          if (idx === 3) return { ...l, debit: 0, credit: taxPreview.netPayable, origin: 'Tributaria' };
          return l;
        })
      );
    }
    setToastMsg('Impuestos aplicados correctamente al asiento.');
    setTimeout(() => setToastMsg(''), 3000);
  };

  const totalDebit = lines.reduce((s, l) => s + Number(l.debit || 0), 0);
  const totalCredit = lines.reduce((s, l) => s + Number(l.credit || 0), 0);
  const diff = Math.abs(totalDebit - totalCredit);
  const hasValues = totalDebit > 0 || totalCredit > 0;
  const isBalanced = diff <= 0.01 && totalDebit > 0;

  const validations = useMemo(() => {
    const list: { label: string; ok: boolean; required: boolean; hint: string }[] = [
      {
        label: 'Tercero asociado',
        ok: !param.requiredFields.includes('third_party_id') || Boolean(thirdPartyId),
        required: param.requiredFields.includes('third_party_id'),
        hint: thirdPartyId ? 'Tercero listo' : 'Selecciona un cliente o proveedor',
      },
      {
        label: 'Referencia / Doc. origen',
        ok: !param.requiredFields.includes('reference_document') || Boolean(notes.trim()),
        required: param.requiredFields.includes('reference_document'),
        hint: notes.trim() ? 'Referencia registrada' : 'Ingresa el número de documento o CUFE',
      },
      {
        label: 'Cuentas PUC válidas',
        ok: lines.filter((l) => l.account_id && (l.debit > 0 || l.credit > 0)).length >= 2,
        required: true,
        hint: 'Mínimo 2 líneas con cuenta y valor',
      },
      {
        label: 'Equilibrio contable',
        ok: isBalanced,
        required: true,
        hint: !hasValues ? 'Ingresa valores para validar' : isBalanced ? 'Débitos y créditos coinciden' : `Diferencia de $${diff.toLocaleString('es-CO')}`,
      },
    ];
    return list;
  }, [param, thirdPartyId, notes, lines, isBalanced, hasValues, diff]);

  const canPost = validations.every((v) => !v.required || v.ok);

  const handleAutoBalanceLastLine = () => {
    if (lines.length === 0 || diff <= 0.01) return;
    setLines((prev) => {
      const next = [...prev];
      const last = { ...next[next.length - 1] };
      if (totalDebit > totalCredit) {
        last.credit = Number(last.credit || 0) + diff;
        last.debit = 0;
      } else {
        last.debit = Number(last.debit || 0) + diff;
        last.credit = 0;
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
    if (autoPost && !canPost) {
      setErrorMsg('Revisa las validaciones pendientes antes de contabilizar.');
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
          lines: lines
            .filter((l) => l.account_id && (l.debit > 0 || l.credit > 0))
            .map(({ account_id, description, debit, credit, tax_base }) => ({
              account_id,
              description,
              debit,
              credit,
              tax_base,
            })),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'No pudimos guardar los cambios. Inténtalo nuevamente.');
      onSuccess();
    } catch (e: unknown) {
      setErrorMsg(e instanceof Error ? e.message : 'No pudimos guardar los cambios.');
    } finally {
      setSaving(false);
      setShowConfirmPost(false);
    }
  };

  const tabular: React.CSSProperties = { fontVariantNumeric: 'tabular-nums' };

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 9999,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: 'rgba(20, 38, 74, 0.68)',
        backdropFilter: 'blur(6px)',
        padding: '16px',
        fontFamily: 'Inter, system-ui, -apple-system, sans-serif',
      }}
    >
      <div
        style={{
          width: '100%',
          maxWidth: '1320px',
          height: '92vh',
          backgroundColor: PALETTE.bg,
          borderRadius: '18px',
          boxShadow: '0 28px 60px -15px rgba(20, 38, 74, 0.45)',
          border: `1px solid ${PALETTE.border}`,
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
          color: PALETTE.text,
        }}
      >
        {/* ZONA SUPERIOR: ENCABEZADO INTELIGENTE */}
        <div
          style={{
            background: `linear-gradient(100deg, ${PALETTE.navy} 0%, #1E3A6D 65%, #2B2A6E 100%)`,
            padding: '14px 24px',
            color: '#FFFFFF',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '12px',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
            <div
              style={{
                width: '44px',
                height: '44px',
                borderRadius: '12px',
                backgroundColor: 'rgba(116, 84, 245, 0.25)',
                border: '1px solid rgba(116, 84, 245, 0.55)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontFamily: 'monospace',
                fontWeight: 800,
                fontSize: '14px',
                color: '#E0E7FF',
              }}
            >
              {param.code}
            </div>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <span style={{ fontSize: '10px', fontWeight: 700, letterSpacing: '0.1em', color: PALETTE.cyan, textTransform: 'uppercase' }}>
                  BRAINER FINANCE · WORKSPACE
                </span>
                <span style={{ fontSize: '11px', backgroundColor: 'rgba(255,255,255,0.12)', padding: '2px 8px', borderRadius: '999px', color: '#E2E8F0' }}>
                  Integración Siigo: {param.siigoDocumentType}
                </span>
                <span style={{ fontSize: '11px', backgroundColor: isBalanced ? 'rgba(18, 166, 122, 0.25)' : 'rgba(245, 158, 11, 0.25)', padding: '2px 8px', borderRadius: '999px', color: '#FFFFFF', fontWeight: 600 }}>
                  {isBalanced ? 'Validado' : 'En edición'}
                </span>
              </div>
              <h2 style={{ fontSize: '17px', fontWeight: 700, margin: '2px 0 0 0' }}>
                Asistente Contable — {param.name}
              </h2>
              <p style={{ fontSize: '12px', color: '#CBD5E1', margin: 0 }}>{param.description}</p>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <button
              type="button"
              onClick={() => setExpertMode((v) => !v)}
              style={{
                backgroundColor: expertMode ? PALETTE.violet : 'rgba(255,255,255,0.1)',
                color: '#FFFFFF',
                border: '1px solid rgba(255,255,255,0.2)',
                borderRadius: '8px',
                padding: '6px 12px',
                fontSize: '12px',
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              {expertMode ? '⚡ Modo Experto ON' : 'Modo Experto'}
            </button>
            <button
              type="button"
              onClick={() => setShowHelp((v) => !v)}
              style={{
                backgroundColor: 'rgba(255,255,255,0.1)',
                color: '#FFFFFF',
                border: '1px solid rgba(255,255,255,0.2)',
                borderRadius: '8px',
                padding: '6px 12px',
                fontSize: '12px',
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              Ayuda
            </button>
            <button
              type="button"
              onClick={onClose}
              style={{
                backgroundColor: 'rgba(255,255,255,0.12)',
                color: '#FFFFFF',
                border: 'none',
                borderRadius: '8px',
                width: '32px',
                height: '32px',
                fontSize: '18px',
                cursor: 'pointer',
              }}
              aria-label="Cerrar"
            >
              ×
            </button>
          </div>
        </div>

        {/* STEPPER + SELECTOR DE COMPROBANTE */}
        <div style={{ backgroundColor: PALETTE.surface, borderBottom: `1px solid ${PALETTE.border}`, padding: '10px 24px', display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '10px' }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
            {Object.values(VOUCHER_TYPE_PARAMS).map((vt) => {
              const active = vt.code === voucherCode;
              return (
                <button
                  key={vt.code}
                  type="button"
                  onClick={() => handleTypeChange(vt.code)}
                  style={{
                    padding: '5px 11px',
                    borderRadius: '8px',
                    fontSize: '12px',
                    fontWeight: 700,
                    cursor: 'pointer',
                    border: `1px solid ${active ? PALETTE.blue : PALETTE.border}`,
                    backgroundColor: active ? PALETTE.blue : '#F8FAFC',
                    color: active ? '#FFFFFF' : PALETTE.text,
                  }}
                >
                  <span style={{ fontFamily: 'monospace', marginRight: '5px' }}>{vt.code}</span>
                  <span style={{ fontWeight: 500 }}>{vt.name}</span>
                </button>
              );
            })}
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '14px', fontSize: '11.5px', color: PALETTE.muted, fontWeight: 600 }}>
            <span style={{ color: PALETTE.blue }}>01 Comprobante</span>
            <span>→</span>
            <span style={{ color: thirdPartyId ? PALETTE.success : PALETTE.text }}>02 Datos</span>
            <span>→</span>
            <span style={{ color: hasValues ? PALETTE.blue : PALETTE.muted }}>03 Asiento</span>
            <span>→</span>
            <span style={{ color: isBalanced ? PALETTE.success : PALETTE.muted }}>04 Validación</span>
          </div>
        </div>

        {showHelp && (
          <div style={{ backgroundColor: '#EEF2FF', borderBottom: `1px solid #C7D2FE`, padding: '10px 24px', fontSize: '12px', color: '#312E81', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span>
              <strong>Guía rápida:</strong> Selecciona el tipo de comprobante, asocia el tercero, calcula impuestos (en FV/FC) y verifica que el semáforo lateral marque <strong>Asiento equilibrado</strong> antes de contabilizar.
            </span>
            <button type="button" onClick={() => setShowHelp(false)} style={{ border: 'none', background: 'transparent', color: '#312E81', fontWeight: 700, cursor: 'pointer' }}>Entendido</button>
          </div>
        )}

        {/* WORKSPACE 3 ZONAS */}
        <div
          style={{
            flex: 1,
            overflowY: 'auto',
            padding: '18px 24px',
            display: 'grid',
            gridTemplateColumns: 'minmax(290px, 1.05fr) minmax(420px, 1.65fr) minmax(270px, 0.95fr)',
            gap: '18px',
            alignItems: 'start',
          }}
        >
          {/* ZONA IZQUIERDA: DATOS Y CALCULADORA */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            {/* 01. Datos de la operación */}
            <div style={{ backgroundColor: PALETTE.surface, borderRadius: '14px', border: `1px solid ${PALETTE.border}`, padding: '16px', boxShadow: '0 2px 8px rgba(20,38,74,0.03)' }}>
              <div style={{ marginBottom: '12px' }}>
                <div style={{ fontSize: '13px', fontWeight: 800, color: PALETTE.navy }}>01. Datos de la operación</div>
                <div style={{ fontSize: '11.5px', color: PALETTE.muted }}>Define la información principal del movimiento.</div>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '11.5px', fontWeight: 700, color: PALETTE.text, marginBottom: '4px' }}>
                    Tercero {param.requiredFields.includes('third_party_id') && <span style={{ color: PALETTE.error }}>*</span>}
                  </label>
                  {thirdParties.length === 0 ? (
                    <div style={{ padding: '10px', borderRadius: '8px', backgroundColor: '#F8FAFC', border: `1px dashed ${PALETTE.border}`, fontSize: '11.5px', color: PALETTE.muted }}>
                      Aún no hay terceros registrados en esta empresa.
                    </div>
                  ) : (
                    <>
                      <input
                        type="text"
                        placeholder="Buscar por nombre o NIT..."
                        value={thirdPartySearch}
                        onChange={(e) => setThirdPartySearch(e.target.value)}
                        style={{ width: '100%', padding: '7px 10px', fontSize: '12px', border: `1px solid ${PALETTE.border}`, borderBottom: 'none', borderRadius: '8px 8px 0 0', outline: 'none' }}
                      />
                      <select
                        value={thirdPartyId}
                        onChange={(e) => setThirdPartyId(e.target.value)}
                        style={{ width: '100%', padding: '7px 10px', fontSize: '12px', border: `1px solid ${PALETTE.border}`, borderRadius: '0 0 8px 8px', backgroundColor: '#FFFFFF' }}
                      >
                        <option value="">Seleccionar tercero ({filteredThirdParties.length})...</option>
                        {filteredThirdParties.map((tp) => (
                          <option key={tp.id} value={tp.id}>
                            {tp.legal_name} · {tp.document_number}
                          </option>
                        ))}
                      </select>
                    </>
                  )}
                  {selectedThirdParty && (
                    <div style={{ marginTop: '6px', padding: '7px 10px', borderRadius: '8px', backgroundColor: '#F0FDF4', border: '1px solid #BBF7D0', fontSize: '11.5px', color: '#166534', display: 'flex', justifyContent: 'space-between' }}>
                      <strong>{selectedThirdParty.legal_name}</strong>
                      <span style={{ fontFamily: 'monospace' }}>{selectedThirdParty.document_number}</span>
                    </div>
                  )}
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '11.5px', fontWeight: 700, color: PALETTE.text, marginBottom: '4px' }}>Fecha contable</label>
                  <input
                    type="date"
                    value={issueDate}
                    onChange={(e) => setIssueDate(e.target.value)}
                    style={{ width: '100%', padding: '7px 10px', fontSize: '12px', border: `1px solid ${PALETTE.border}`, borderRadius: '8px' }}
                  />
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '11.5px', fontWeight: 700, color: PALETTE.text, marginBottom: '4px' }}>Concepto</label>
                  <input
                    type="text"
                    placeholder={`Ej: ${param.name}...`}
                    value={concept}
                    onChange={(e) => setConcept(e.target.value)}
                    style={{ width: '100%', padding: '7px 10px', fontSize: '12px', border: `1px solid ${PALETTE.border}`, borderRadius: '8px' }}
                  />
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '11.5px', fontWeight: 700, color: PALETTE.text, marginBottom: '4px' }}>
                    Referencia / CUFE {param.requiredFields.includes('reference_document') && <span style={{ color: PALETTE.error }}>*</span>}
                  </label>
                  <input
                    type="text"
                    placeholder="Número de documento o CUFE"
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    style={{ width: '100%', padding: '7px 10px', fontSize: '12px', border: `1px solid ${PALETTE.border}`, borderRadius: '8px' }}
                  />
                </div>
              </div>
            </div>

            {/* 02. Calculadora tributaria */}
            {(voucherCode === 'FV' || voucherCode === 'FC') && (
              <div style={{ backgroundColor: PALETTE.surface, borderRadius: '14px', border: `1px solid ${PALETTE.border}`, padding: '16px', boxShadow: '0 2px 8px rgba(20,38,74,0.03)' }}>
                <div style={{ marginBottom: '10px' }}>
                  <div style={{ fontSize: '13px', fontWeight: 800, color: PALETTE.navy }}>02. Calculadora tributaria</div>
                  <div style={{ fontSize: '11.5px', color: PALETTE.muted }}>Calcula y distribuye IVA y retenciones.</div>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px', marginBottom: '10px' }}>
                  <div style={{ gridColumn: 'span 2' }}>
                    <label style={{ display: 'block', fontSize: '11px', fontWeight: 700, color: PALETTE.text, marginBottom: '3px' }}>Base gravable (COP)</label>
                    <input
                      type="number"
                      value={taxBaseInput || ''}
                      onChange={(e) => setTaxBaseInput(Number(e.target.value))}
                      placeholder="1000000"
                      style={{ width: '100%', padding: '7px 10px', fontSize: '12.5px', fontWeight: 700, border: `1px solid ${PALETTE.border}`, borderRadius: '8px', ...tabular }}
                    />
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: '11px', fontWeight: 700, color: PALETTE.text, marginBottom: '3px' }}>IVA %</label>
                    <select value={ivaRate} onChange={(e) => setIvaRate(Number(e.target.value))} style={{ width: '100%', padding: '7px 8px', fontSize: '12px', border: `1px solid ${PALETTE.border}`, borderRadius: '8px', backgroundColor: '#FFF' }}>
                      <option value={19}>19%</option>
                      <option value={5}>5%</option>
                      <option value={0}>0% Exento</option>
                    </select>
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: '11px', fontWeight: 700, color: PALETTE.text, marginBottom: '3px' }}>ReteFuente %</label>
                    <input type="number" step="0.1" value={reteFuenteRate} onChange={(e) => setReteFuenteRate(Number(e.target.value))} style={{ width: '100%', padding: '7px 8px', fontSize: '12px', border: `1px solid ${PALETTE.border}`, borderRadius: '8px', ...tabular }} />
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: '11px', fontWeight: 700, color: PALETTE.text, marginBottom: '3px' }}>ReteIVA %</label>
                    <input type="number" value={reteIvaRate} onChange={(e) => setReteIvaRate(Number(e.target.value))} style={{ width: '100%', padding: '7px 8px', fontSize: '12px', border: `1px solid ${PALETTE.border}`, borderRadius: '8px', ...tabular }} />
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: '11px', fontWeight: 700, color: PALETTE.text, marginBottom: '3px' }}>ReteICA ‰</label>
                    <input type="number" step="0.01" value={reteIcaPerMil} onChange={(e) => setReteIcaPerMil(Number(e.target.value))} style={{ width: '100%', padding: '7px 8px', fontSize: '12px', border: `1px solid ${PALETTE.border}`, borderRadius: '8px', ...tabular }} />
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleApplyTaxCalc}
                  style={{ width: '100%', backgroundColor: PALETTE.violet, color: '#FFFFFF', border: 'none', borderRadius: '9px', padding: '9px 12px', fontSize: '12px', fontWeight: 700, cursor: 'pointer' }}
                >
                  Aplicar impuestos al asiento
                </button>
              </div>
            )}
          </div>

          {/* ZONA CENTRAL: 03. CONSTRUCTOR DE ASIENTO */}
          <div style={{ backgroundColor: PALETTE.surface, borderRadius: '14px', border: `1px solid ${PALETTE.border}`, padding: '16px', boxShadow: '0 2px 8px rgba(20,38,74,0.03)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px', flexWrap: 'wrap', gap: '8px' }}>
              <div>
                <div style={{ fontSize: '13px', fontWeight: 800, color: PALETTE.navy }}>03. Constructor de asiento ({lines.length} líneas)</div>
                <div style={{ fontSize: '11.5px', color: PALETTE.muted }}>Organiza las cuentas y valida el equilibrio de la operación.</div>
              </div>
              <div style={{ display: 'flex', gap: '6px' }}>
                <button
                  type="button"
                  onClick={() => setLines((prev) => [...prev, { account_id: '', description: concept || '', debit: 0, credit: 0, tax_base: 0, origin: 'Manual' }])}
                  style={{ backgroundColor: '#EFF6FF', color: PALETTE.blue, border: `1px solid #BFDBFE`, borderRadius: '8px', padding: '6px 10px', fontSize: '12px', fontWeight: 700, cursor: 'pointer' }}
                >
                  + Agregar línea
                </button>
                <button
                  type="button"
                  onClick={() => setLines(buildSuggestedLines(voucherCode))}
                  style={{ backgroundColor: '#F8FAFC', color: PALETTE.muted, border: `1px solid ${PALETTE.border}`, borderRadius: '8px', padding: '6px 10px', fontSize: '12px', fontWeight: 600, cursor: 'pointer' }}
                >
                  Restaurar plantilla
                </button>
              </div>
            </div>

            {toastMsg && (
              <div style={{ marginBottom: '10px', padding: '8px 12px', borderRadius: '8px', backgroundColor: '#ECFDF5', border: '1px solid #A7F3D0', color: '#065F46', fontSize: '12px', fontWeight: 600 }}>
                ✓ {toastMsg}
              </div>
            )}

            <div style={{ display: 'flex', flexDirection: 'column', gap: expertMode ? '6px' : '10px' }}>
              {lines.map((line, idx) => (
                <div
                  key={idx}
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'minmax(160px, 2fr) minmax(110px, 1.4fr) 105px 105px 68px 28px',
                    gap: '8px',
                    alignItems: 'center',
                    padding: expertMode ? '6px 8px' : '10px',
                    borderRadius: '10px',
                    backgroundColor: '#F8FAFC',
                    border: `1px solid ${PALETTE.border}`,
                  }}
                >
                  <select
                    value={line.account_id}
                    onChange={(e) => {
                      const next = [...lines];
                      next[idx].account_id = e.target.value;
                      setLines(next);
                    }}
                    style={{ width: '100%', padding: '6px 8px', fontSize: '12px', border: `1px solid ${PALETTE.border}`, borderRadius: '7px', backgroundColor: '#FFFFFF' }}
                  >
                    <option value="">Cuenta PUC...</option>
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
                    placeholder="Descripción"
                    style={{ width: '100%', padding: '6px 8px', fontSize: '12px', border: `1px solid ${PALETTE.border}`, borderRadius: '7px', backgroundColor: '#FFFFFF' }}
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
                    style={{ width: '100%', padding: '6px 8px', fontSize: '12px', textAlign: 'right', border: `1px solid ${PALETTE.border}`, borderRadius: '7px', backgroundColor: '#FFFFFF', ...tabular }}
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
                    style={{ width: '100%', padding: '6px 8px', fontSize: '12px', textAlign: 'right', border: `1px solid ${PALETTE.border}`, borderRadius: '7px', backgroundColor: '#FFFFFF', ...tabular }}
                  />

                  <span
                    style={{
                      fontSize: '10px',
                      fontWeight: 700,
                      textAlign: 'center',
                      padding: '3px 6px',
                      borderRadius: '6px',
                      backgroundColor: line.origin === 'Tributaria' ? '#EDE9FE' : line.origin === 'Plantilla' ? '#E0F2FE' : '#F1F5F9',
                      color: line.origin === 'Tributaria' ? '#5B21B6' : line.origin === 'Plantilla' ? '#0369A1' : '#475569',
                    }}
                  >
                    {line.origin}
                  </span>

                  <button
                    type="button"
                    onClick={() => setLines((prev) => prev.filter((_, i) => i !== idx))}
                    disabled={lines.length <= 2}
                    style={{ border: 'none', background: 'transparent', color: PALETTE.error, fontWeight: 800, cursor: 'pointer', opacity: lines.length <= 2 ? 0.3 : 1 }}
                    title="Eliminar línea"
                  >
                    ✕
                  </button>
                </div>
              ))}
            </div>
          </div>

          {/* ZONA DERECHA: RESUMEN FINANCIERO Y VALIDACIONES */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            {/* Resumen de la operación */}
            <div style={{ backgroundColor: PALETTE.surface, borderRadius: '14px', border: `1px solid ${PALETTE.border}`, padding: '16px', boxShadow: '0 2px 8px rgba(20,38,74,0.03)' }}>
              <div style={{ fontSize: '12px', fontWeight: 700, color: PALETTE.muted, textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                Resumen de la operación
              </div>
              <div style={{ fontSize: '26px', fontWeight: 800, color: PALETTE.navy, margin: '6px 0 12px 0', ...tabular }}>
                ${(taxPreview.netPayable || totalDebit).toLocaleString('es-CO')}
              </div>

              {(voucherCode === 'FV' || voucherCode === 'FC') && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', fontSize: '12px', borderTop: `1px solid ${PALETTE.border}`, paddingTop: '10px', ...tabular }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span style={{ color: PALETTE.muted }}>Base gravable</span>
                    <strong>${taxPreview.taxBase.toLocaleString('es-CO')}</strong>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span style={{ color: PALETTE.muted }}>IVA</span>
                    <strong>${taxPreview.iva.toLocaleString('es-CO')}</strong>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span style={{ color: PALETTE.muted }}>Retenciones</span>
                    <strong style={{ color: PALETTE.violet }}>
                      -${(taxPreview.reteFuente + taxPreview.reteIva + taxPreview.reteIca).toLocaleString('es-CO')}
                    </strong>
                  </div>
                </div>
              )}
            </div>

            {/* Equilibrio del asiento */}
            <div
              style={{
                backgroundColor: !hasValues ? PALETTE.surface : isBalanced ? '#ECFDF5' : '#FFFBEB',
                borderRadius: '14px',
                border: `1px solid ${!hasValues ? PALETTE.border : isBalanced ? '#A7F3D0' : '#FDE68A'}`,
                padding: '16px',
              }}
            >
              <div style={{ fontSize: '13px', fontWeight: 800, color: !hasValues ? PALETTE.navy : isBalanced ? '#065F46' : '#92400E', marginBottom: '8px' }}>
                {!hasValues ? 'Comienza a construir el asiento' : isBalanced ? '✓ Asiento equilibrado' : '⚠ Asiento pendiente de equilibrio'}
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '5px', fontSize: '12.5px', ...tabular }}>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span>Total Débito</span>
                  <strong>${totalDebit.toLocaleString('es-CO')}</strong>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span>Total Crédito</span>
                  <strong>${totalCredit.toLocaleString('es-CO')}</strong>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', borderTop: '1px solid rgba(0,0,0,0.08)', paddingTop: '5px' }}>
                  <span>Diferencia</span>
                  <strong style={{ color: isBalanced ? PALETTE.success : PALETTE.error }}>${diff.toLocaleString('es-CO')}</strong>
                </div>
              </div>
              {!isBalanced && diff > 0.01 && (
                <button
                  type="button"
                  onClick={handleAutoBalanceLastLine}
                  style={{ marginTop: '10px', width: '100%', backgroundColor: PALETTE.warning, color: '#FFFFFF', border: 'none', borderRadius: '8px', padding: '7px 10px', fontSize: '11.5px', fontWeight: 700, cursor: 'pointer' }}
                >
                  Cuadrar última línea (${diff.toLocaleString('es-CO')})
                </button>
              )}
            </div>

            {/* Validaciones inteligentes */}
            <div style={{ backgroundColor: PALETTE.surface, borderRadius: '14px', border: `1px solid ${PALETTE.border}`, padding: '16px' }}>
              <div style={{ fontSize: '13px', fontWeight: 800, color: PALETTE.navy, marginBottom: '10px' }}>Validaciones inteligentes</div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                {validations.map((v, i) => (
                  <div key={i} style={{ display: 'flex', alignItems: 'flex-start', gap: '8px', fontSize: '12px' }}>
                    <span style={{ color: v.ok ? PALETTE.success : v.required ? PALETTE.error : PALETTE.warning, fontWeight: 800 }}>
                      {v.ok ? '✓' : '•'}
                    </span>
                    <div>
                      <div style={{ fontWeight: 700, color: PALETTE.text }}>{v.label}</div>
                      <div style={{ fontSize: '11px', color: PALETTE.muted }}>{v.hint}</div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>

        {errorMsg && (
          <div style={{ margin: '0 24px 8px 24px', padding: '10px 14px', borderRadius: '10px', backgroundColor: '#FEF2F2', border: '1px solid #FECACA', color: '#B91C1C', fontSize: '12.5px', fontWeight: 600 }}>
            {errorMsg}
          </div>
        )}

        {/* BARRA INFERIOR DE ACCIONES */}
        <div style={{ backgroundColor: PALETTE.surface, borderTop: `1px solid ${PALETTE.border}`, padding: '12px 24px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
          <button
            type="button"
            onClick={onClose}
            style={{ backgroundColor: 'transparent', color: PALETTE.muted, border: `1px solid ${PALETTE.border}`, borderRadius: '10px', padding: '8px 16px', fontSize: '12.5px', fontWeight: 600, cursor: 'pointer' }}
          >
            Cancelar
          </button>
          <div style={{ display: 'flex', gap: '10px' }}>
            <button
              type="button"
              disabled={saving}
              onClick={() => handleSubmit(false)}
              style={{ backgroundColor: '#F1F5F9', color: PALETTE.navy, border: `1px solid ${PALETTE.border}`, borderRadius: '10px', padding: '8px 16px', fontSize: '12.5px', fontWeight: 700, cursor: 'pointer', opacity: saving ? 0.6 : 1 }}
            >
              Guardar borrador
            </button>
            <button
              type="button"
              disabled={saving || !canPost}
              onClick={() => setShowConfirmPost(true)}
              style={{ backgroundColor: canPost ? PALETTE.blue : '#94A3B8', color: '#FFFFFF', border: 'none', borderRadius: '10px', padding: '8px 20px', fontSize: '12.5px', fontWeight: 700, cursor: canPost ? 'pointer' : 'not-allowed' }}
            >
              {saving ? 'Contabilizando...' : 'Contabilizar'}
            </button>
          </div>
        </div>
      </div>

      {/* MODAL CONFIRMACIÓN DE CONTABILIZACIÓN */}
      {showConfirmPost && (
        <div style={{ position: 'fixed', inset: 0, zIndex: 10000, backgroundColor: 'rgba(15,23,42,0.55)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '16px' }}>
          <div style={{ width: '100%', maxWidth: '420px', backgroundColor: '#FFFFFF', borderRadius: '16px', padding: '22px', boxShadow: '0 20px 40px rgba(0,0,0,0.3)' }}>
            <h3 style={{ fontSize: '16px', fontWeight: 800, color: PALETTE.navy, margin: '0 0 6px 0' }}>¿Contabilizar este comprobante?</h3>
            <p style={{ fontSize: '12.5px', color: PALETTE.muted, margin: '0 0 14px 0' }}>
              Una vez contabilizado, el movimiento quedará sujeto a las reglas de modificación y anulación de la empresa.
            </p>
            <div style={{ backgroundColor: '#F8FAFC', borderRadius: '10px', padding: '12px', fontSize: '12px', marginBottom: '16px', display: 'flex', flexDirection: 'column', gap: '4px', ...tabular }}>
              <div><strong>Tipo:</strong> {param.code} — {param.name}</div>
              <div><strong>Fecha:</strong> {issueDate}</div>
              <div><strong>Total Débito / Crédito:</strong> ${totalDebit.toLocaleString('es-CO')}</div>
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
              <button type="button" onClick={() => setShowConfirmPost(false)} style={{ padding: '8px 14px', borderRadius: '8px', border: `1px solid ${PALETTE.border}`, backgroundColor: '#FFFFFF', fontSize: '12px', fontWeight: 600, cursor: 'pointer' }}>
                Volver a revisar
              </button>
              <button type="button" disabled={saving} onClick={() => handleSubmit(true)} style={{ padding: '8px 16px', borderRadius: '8px', border: 'none', backgroundColor: PALETTE.success, color: '#FFFFFF', fontSize: '12px', fontWeight: 700, cursor: 'pointer' }}>
                {saving ? 'Procesando...' : 'Confirmar contabilización'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
