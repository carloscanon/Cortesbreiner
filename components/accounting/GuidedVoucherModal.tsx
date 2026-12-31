'use client';

import React, { useEffect, useMemo, useState } from 'react';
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

interface InvoiceItemRow {
  product_code: string;
  product_name: string;
  description: string;
  qty: number;
  unit_price: number;
  discount_pct: number;
  iva_pct: number;
  rete_pct: number;
}

interface PaymentRow {
  method: 'Contado' | 'Crédito';
  account_id: string;
  term: string;
  due_date: string;
  amount: number;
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
  initialVoucherCode = 'RC',
  onClose,
  onSuccess,
}: Props) {
  const [voucherCode, setVoucherCode] = useState<string>(initialVoucherCode);
  const [thirdPartyId, setThirdPartyId] = useState<string>('');
  const [thirdPartySearch, setThirdPartySearch] = useState<string>('');
  const [showTpDropdown, setShowTpDropdown] = useState<boolean>(false);
  const [loadingThirdParties, setLoadingThirdParties] = useState<boolean>(false);
  const [remoteThirdParties, setRemoteThirdParties] = useState<
    Array<{ id: string | null; legal_name: string; document_number: string; source: 'third_parties' | 'pos_sales' }>
  >([]);
  const [selectedThirdPartyObj, setSelectedThirdPartyObj] = useState<{
    id: string;
    legal_name: string;
    document_number: string;
  } | null>(null);
  const [showNewTpModal, setShowNewTpModal] = useState<boolean>(false);
  const [newTpDocType, setNewTpDocType] = useState<string>('CC');
  const [newTpDocNumber, setNewTpDocNumber] = useState<string>('');
  const [newTpName, setNewTpName] = useState<string>('');
  const [savingTp, setSavingTp] = useState<boolean>(false);
  const [newTpError, setNewTpError] = useState<string>('');
  const [concept, setConcept] = useState<string>('');
  const [notes, setNotes] = useState<string>('');
  const [issueDate, setIssueDate] = useState<string>(() => new Date().toISOString().slice(0, 10));

  // Campos rápidos estilo Siigo para Recibo de Caja (RC)
  const [rcMode, setRcMode] = useState<'abono' | 'anticipo' | 'ingreso'>('abono');
  const [rcTreasuryAccountId, setRcTreasuryAccountId] = useState<string>('');
  const [rcAmount, setRcAmount] = useState<number>(0);

  // Calculadora tributaria (FC)
  const [taxBaseInput, setTaxBaseInput] = useState<number>(0);
  const [ivaRate, setIvaRate] = useState<number>(19);
  const [reteFuenteRate, setReteFuenteRate] = useState<number>(2.5);
  const [reteIvaRate, setReteIvaRate] = useState<number>(0);
  const [reteIcaPerMil, setReteIcaPerMil] = useState<number>(0);

  // Estado estilo Siigo para Factura de Venta (FV) / Compra (FC)
  const [catalogProducts, setCatalogProducts] = useState<
    {
      id: string;
      codigo_referencia: string | null;
      nombre_producto: string;
      categoria?: string | null;
      descripcion?: string | null;
      precio: number | null;
      precio_con_iva?: number | null;
      precio_costo?: number | null;
      iva?: number | null;
    }[]
  >([]);
  const [productSearch, setProductSearch] = useState<string>('');
  const [showNewProductModal, setShowNewProductModal] = useState<boolean>(false);
  const [newProdTargetIdx, setNewProdTargetIdx] = useState<number>(0);
  const [newProdCode, setNewProdCode] = useState<string>('');
  const [newProdName, setNewProdName] = useState<string>('');
  const [newProdCat, setNewProdCat] = useState<string>('General');
  const [newProdPrice, setNewProdPrice] = useState<number>(0);
  const [newProdCost, setNewProdCost] = useState<number>(0);
  const [newProdIva, setNewProdIva] = useState<number>(19);
  const [savingProduct, setSavingProduct] = useState<boolean>(false);
  const [newProdError, setNewProdError] = useState<string>('');

  const [fvContact, setFvContact] = useState<string>('');
  const [fvItems, setFvItems] = useState<InvoiceItemRow[]>([
    { product_code: '', product_name: '', description: '', qty: 1, unit_price: 0, discount_pct: 0, iva_pct: 19, rete_pct: 0 },
  ]);
  const [fvPayMethod, setFvPayMethod] = useState<'Contado' | 'Crédito'>('Crédito');
  const [fvReteIvaPct, setFvReteIvaPct] = useState<number>(0);
  const [fvReteIcaPerMil, setFvReteIcaPerMil] = useState<number>(0);
  const [fvPayments, setFvPayments] = useState<PaymentRow[]>([
    { method: 'Crédito', account_id: '', term: 'Hoy', due_date: new Date().toISOString().slice(0, 10), amount: 0 },
  ]);
  const [fvShowAccountingLines, setFvShowAccountingLines] = useState<boolean>(false);

  const loadProducts = async (q = '') => {
    try {
      const qs = q.trim() ? `?search=${encodeURIComponent(q.trim())}` : '';
      const res = await fetch(`/api/accounting/products${qs}`);
      const d = await res.json();
      if (d?.ok && Array.isArray(d.products)) setCatalogProducts(d.products);
    } catch {}
  };

  useEffect(() => {
    loadProducts();
  }, []);

  const handleCreateMasterProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newProdName.trim()) {
      setNewProdError('El nombre del producto es obligatorio.');
      return;
    }
    setSavingProduct(true);
    setNewProdError('');
    try {
      const res = await fetch('/api/accounting/products', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          codigo_referencia: newProdCode.trim(),
          nombre_producto: newProdName.trim(),
          categoria: newProdCat.trim() || 'General',
          precio: newProdPrice,
          precio_costo: newProdCost,
          iva: newProdIva,
        }),
      });
      const d = await res.json();
      if (!d?.ok || !d.product) throw new Error(d?.error || 'Error creando producto');
      const created = d.product;
      setCatalogProducts((prev) => [created, ...prev]);
      setFvItems((prev) =>
        prev.map((row, i) =>
          i === newProdTargetIdx
            ? {
                ...row,
                product_code: created.codigo_referencia || '',
                product_name: created.nombre_producto,
                description: created.nombre_producto,
                unit_price: isPurchase ? Number(created.precio_costo || created.precio || 0) : Number(created.precio || 0),
                iva_pct: Number(created.iva ?? 19),
              }
            : row
        )
      );
      setShowNewProductModal(false);
      setNewProdCode('');
      setNewProdName('');
      setNewProdPrice(0);
      setNewProdCost(0);
      setToastMsg(`Producto "${created.nombre_producto}" agregado al maestro.`);
      setTimeout(() => setToastMsg(''), 3000);
    } catch (err: any) {
      setNewProdError(err.message || 'No se pudo crear el producto');
    } finally {
      setSavingProduct(false);
    }
  };

  const [expertMode, setExpertMode] = useState<boolean>(false);
  const [showConfirmPost, setShowConfirmPost] = useState<boolean>(false);
  const [showHelp, setShowHelp] = useState<boolean>(false);
  const [saving, setSaving] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string>('');
  const [toastMsg, setToastMsg] = useState<string>('');

  const param = VOUCHER_TYPE_PARAMS[voucherCode] || VOUCHER_TYPE_PARAMS.RC;

  const movementAccounts = useMemo(
    () =>
      accounts.filter((a) => {
        if (a.is_movement === false) return false;
        return !param.blockedPrefixes.some((pref) => a.code.startsWith(pref));
      }),
    [accounts, param]
  );

  const treasuryAccounts = useMemo(
    () =>
      accounts.filter(
        (a) => a.is_movement !== false && (a.code.startsWith('1105') || a.code.startsWith('1110'))
      ),
    [accounts]
  );

  useEffect(() => {
    let active = true;
    const timer = setTimeout(async () => {
      if (!companyId) return;
      setLoadingThirdParties(true);
      try {
        const res = await fetch(
          `/api/accounting/third-parties?company_id=${encodeURIComponent(companyId)}&search=${encodeURIComponent(
            thirdPartySearch.trim()
          )}`
        );
        const data = await res.json();
        if (active && data?.ok && Array.isArray(data.thirdParties)) {
          setRemoteThirdParties(data.thirdParties);
        }
      } catch {
        // fallback silently to props
      } finally {
        if (active) setLoadingThirdParties(false);
      }
    }, 200);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [companyId, thirdPartySearch]);

  const filteredThirdParties = useMemo(() => {
    const merged = new Map<
      string,
      { id: string | null; legal_name: string; document_number: string; source: 'third_parties' | 'pos_sales' }
    >();
    for (const tp of remoteThirdParties) {
      const key = (tp.document_number || tp.legal_name).trim().toLowerCase();
      if (!merged.has(key)) merged.set(key, tp);
    }
    for (const tp of thirdParties) {
      const key = (tp.document_number || tp.legal_name).trim().toLowerCase();
      if (!merged.has(key)) {
        merged.set(key, {
          id: tp.id,
          legal_name: tp.legal_name,
          document_number: tp.document_number,
          source: 'third_parties',
        });
      }
    }
    const q = thirdPartySearch.trim().toLowerCase();
    const list = Array.from(merged.values());
    if (!q) return list.slice(0, 30);
    return list
      .filter(
        (tp) =>
          tp.legal_name.toLowerCase().includes(q) ||
          tp.document_number.toLowerCase().includes(q)
      )
      .slice(0, 30);
  }, [remoteThirdParties, thirdParties, thirdPartySearch]);

  const selectedThirdParty = useMemo(
    () => selectedThirdPartyObj || thirdParties.find((t) => t.id === thirdPartyId) || null,
    [selectedThirdPartyObj, thirdParties, thirdPartyId]
  );

  const handleSelectThirdParty = async (tp: {
    id: string | null;
    legal_name: string;
    document_number: string;
    source: 'third_parties' | 'pos_sales';
  }) => {
    setErrorMsg('');
    if (tp.id) {
      setThirdPartyId(tp.id);
      setSelectedThirdPartyObj({
        id: tp.id,
        legal_name: tp.legal_name,
        document_number: tp.document_number,
      });
      setThirdPartySearch(`${tp.document_number} · ${tp.legal_name}`);
      setShowTpDropdown(false);
      return;
    }

    setLoadingThirdParties(true);
    try {
      const res = await fetch('/api/accounting/third-parties', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          company_id: companyId,
          legal_name: tp.legal_name,
          document_number: tp.document_number,
        }),
      });
      const data = await res.json();
      if (!data?.ok || !data.thirdParty?.id) {
        throw new Error(data?.error || 'No se pudo vincular el cliente');
      }
      const created = data.thirdParty;
      setThirdPartyId(created.id);
      setSelectedThirdPartyObj(created);
      setThirdPartySearch(`${created.document_number} · ${created.legal_name}`);
      setRemoteThirdParties((prev) =>
        prev.map((item) =>
          item.document_number === tp.document_number
            ? { ...item, id: created.id, source: 'third_parties' }
            : item
        )
      );
      setShowTpDropdown(false);
    } catch (err: any) {
      setErrorMsg(err.message || 'Error vinculando el cliente seleccionado');
    } finally {
      setLoadingThirdParties(false);
    }
  };

  const handleCreateQuickThirdParty = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTpDocNumber.trim() || !newTpName.trim()) {
      setNewTpError('La cédula/NIT y el nombre son obligatorios');
      return;
    }
    setSavingTp(true);
    setNewTpError('');
    try {
      const res = await fetch('/api/accounting/third-parties', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          company_id: companyId,
          document_type: newTpDocType,
          document_number: newTpDocNumber.trim(),
          legal_name: newTpName.trim(),
        }),
      });
      const data = await res.json();
      if (!data?.ok || !data.thirdParty?.id) {
        throw new Error(data?.error || 'No se pudo crear el tercero');
      }
      const created = data.thirdParty;
      setThirdPartyId(created.id);
      setSelectedThirdPartyObj(created);
      setThirdPartySearch(`${created.document_number} · ${created.legal_name}`);
      setRemoteThirdParties((prev) => [
        { ...created, source: 'third_parties' },
        ...prev,
      ]);
      setShowNewTpModal(false);
      setShowTpDropdown(false);
      setNewTpDocNumber('');
      setNewTpName('');
      setToastMsg(`Tercero "${created.legal_name}" guardado.`);
      setTimeout(() => setToastMsg(''), 3000);
    } catch (err: any) {
      setNewTpError(err.message || 'Error al guardar el tercero');
    } finally {
      setSavingTp(false);
    }
  };

  const renderThirdPartyPicker = (placeholder: string, isRequired: boolean) => {
    const showInvalid = isRequired && !thirdPartyId;
    return (
      <div style={{ position: 'relative' }}>
        <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
          <input
            type="text"
            placeholder={placeholder}
            value={thirdPartySearch}
            onFocus={() => setShowTpDropdown(true)}
            onChange={(e) => {
              const val = e.target.value;
              setThirdPartySearch(val);
              if (thirdPartyId) {
                setThirdPartyId('');
                setSelectedThirdPartyObj(null);
              }
              setShowTpDropdown(true);
            }}
            style={{
              width: '100%',
              padding: '7px 54px 7px 10px',
              fontSize: '12.5px',
              border: `1.5px solid ${showInvalid ? '#EF4444' : '#CBD5E1'}`,
              borderRadius: '6px',
              outline: 'none',
              backgroundColor: '#FFFFFF',
            }}
          />
          {thirdPartySearch && (
            <button
              type="button"
              onClick={() => {
                setThirdPartySearch('');
                setThirdPartyId('');
                setSelectedThirdPartyObj(null);
                setShowTpDropdown(true);
              }}
              style={{
                position: 'absolute',
                right: '26px',
                border: 'none',
                background: 'transparent',
                color: '#94A3B8',
                fontSize: '14px',
                cursor: 'pointer',
                padding: '0 4px',
              }}
              title="Limpiar"
            >
              ×
            </button>
          )}
          <span
            onClick={() => setShowTpDropdown((prev) => !prev)}
            style={{
              position: 'absolute',
              right: '8px',
              color: '#64748B',
              fontSize: '13px',
              cursor: 'pointer',
              userSelect: 'none',
            }}
          >
            🔍
          </span>
        </div>

        {showInvalid && (
          <div style={{ fontSize: '11px', color: '#EF4444', marginTop: '2px', fontWeight: 600 }}>
            El tercero es obligatorio (busca por cédula, NIT o nombre)
          </div>
        )}

        {selectedThirdParty && (
          <div style={{ fontSize: '11px', color: '#15803D', marginTop: '2px', fontWeight: 600 }}>
            ✓ {selectedThirdParty.legal_name} · Doc: {selectedThirdParty.document_number}
          </div>
        )}

        {showTpDropdown && (
          <div
            style={{
              position: 'absolute',
              top: '100%',
              left: 0,
              right: 0,
              zIndex: 60,
              marginTop: '3px',
              backgroundColor: '#FFFFFF',
              border: '1px solid #CBD5E1',
              borderRadius: '8px',
              boxShadow: '0 10px 25px rgba(15,23,42,0.14)',
              maxHeight: '230px',
              overflowY: 'auto',
            }}
          >
            <div
              style={{
                padding: '6px 10px',
                borderBottom: '1px solid #F1F5F9',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                backgroundColor: '#F8FAFC',
                fontSize: '11px',
                color: '#64748B',
              }}
            >
              <span>
                {loadingThirdParties
                  ? 'Buscando en facturados y terceros...'
                  : `${filteredThirdParties.length} resultado(s)`}
              </span>
              <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                <button
                  type="button"
                  onClick={() => {
                    const q = thirdPartySearch.trim();
                    if (/^\d+$/.test(q)) {
                      setNewTpDocNumber(q);
                      setNewTpName('');
                    } else {
                      setNewTpName(q);
                      setNewTpDocNumber('');
                    }
                    setNewTpError('');
                    setShowNewTpModal(true);
                    setShowTpDropdown(false);
                  }}
                  style={{
                    border: 'none',
                    background: 'transparent',
                    color: '#0095D9',
                    fontWeight: 700,
                    cursor: 'pointer',
                    fontSize: '11px',
                  }}
                >
                  + Crear tercero
                </button>
                <button
                  type="button"
                  onClick={() => setShowTpDropdown(false)}
                  style={{
                    border: 'none',
                    background: 'transparent',
                    color: '#64748B',
                    fontWeight: 700,
                    cursor: 'pointer',
                    fontSize: '11px',
                  }}
                >
                  Cerrar
                </button>
              </div>
            </div>

            {filteredThirdParties.length === 0 ? (
              <div style={{ padding: '12px', fontSize: '12px', color: '#64748B', textAlign: 'center' }}>
                No encontramos coincidencias por cédula, NIT o nombre.
              </div>
            ) : (
              filteredThirdParties.map((tp, idx) => (
                <button
                  key={`${tp.document_number}-${idx}`}
                  type="button"
                  onClick={() => handleSelectThirdParty(tp)}
                  style={{
                    width: '100%',
                    textAlign: 'left',
                    padding: '8px 10px',
                    border: 'none',
                    borderBottom: '1px solid #F1F5F9',
                    backgroundColor: '#FFFFFF',
                    cursor: 'pointer',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: '8px',
                  }}
                >
                  <div>
                    <div style={{ fontSize: '12px', fontWeight: 700, color: '#0F172A' }}>
                      {tp.legal_name}
                    </div>
                    <div style={{ fontSize: '11px', color: '#475569', ...tabular }}>
                      CC / NIT: {tp.document_number}
                    </div>
                  </div>
                  <span
                    style={{
                      fontSize: '10px',
                      fontWeight: 700,
                      padding: '2px 7px',
                      borderRadius: '999px',
                      backgroundColor: tp.source === 'pos_sales' ? '#E0F2FE' : '#DCFCE7',
                      color: tp.source === 'pos_sales' ? '#0369A1' : '#166534',
                    }}
                  >
                    {tp.source === 'pos_sales' ? 'Facturado' : 'Tercero'}
                  </span>
                </button>
              ))
            )}
          </div>
        )}
      </div>
    );
  };

  const buildSuggestedLines = (code: string): GuidedLine[] => {
    const p = VOUCHER_TYPE_PARAMS[code] || VOUCHER_TYPE_PARAMS.RC;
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

  const handleApplyRcReceipt = () => {
    if (!rcAmount || rcAmount <= 0) {
      setErrorMsg('Ingresa un valor recibido mayor a 0 para el Recibo de Caja.');
      return;
    }
    setErrorMsg('');
    const treasuryAcc =
      accounts.find((a) => a.id === rcTreasuryAccountId) ||
      treasuryAccounts[0] ||
      accounts.find((a) => a.code.startsWith('1110') || a.code.startsWith('1105'));

    const counterPrefix =
      rcMode === 'anticipo' ? '2805' : rcMode === 'ingreso' ? '4135' : '1305';
    const counterAcc = accounts.find(
      (a) => a.code.startsWith(counterPrefix) && a.is_movement !== false
    );

    const descPrefix =
      rcMode === 'anticipo'
        ? 'Anticipo recibido de cliente'
        : rcMode === 'ingreso'
        ? 'Ingreso directo a caja/banco'
        : 'Abono a cartera / factura cliente';

    setLines([
      {
        account_id: treasuryAcc?.id || '',
        description: concept || `Ingreso ${treasuryAcc?.name || 'Caja/Banco'}`,
        debit: rcAmount,
        credit: 0,
        tax_base: 0,
        origin: 'Tributaria',
      },
      {
        account_id: counterAcc?.id || '',
        description: concept || descPrefix,
        debit: 0,
        credit: rcAmount,
        tax_base: 0,
        origin: 'Tributaria',
      },
    ]);
    setToastMsg('Recibo de Caja aplicado al asiento contable.');
    setTimeout(() => setToastMsg(''), 3000);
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

  // Totales Siigo Factura de Venta (FV)
  const fvTotals = useMemo(() => {
    let totalBruto = 0;
    let totalDescuentos = 0;
    let totalIva = 0;
    let totalReteFuente = 0;

    for (const it of fvItems) {
      const qty = Number(it.qty || 0);
      const unit = Number(it.unit_price || 0);
      const bruto = qty * unit;
      const desc = bruto * (Number(it.discount_pct || 0) / 100);
      const sub = bruto - desc;
      const iva = sub * (Number(it.iva_pct || 0) / 100);
      const rete = sub * (Number(it.rete_pct || 0) / 100);
      totalBruto += bruto;
      totalDescuentos += desc;
      totalIva += iva;
      totalReteFuente += rete;
    }

    const subtotal = totalBruto - totalDescuentos;
    const reteIva = totalIva * (fvReteIvaPct / 100);
    const reteIca = subtotal * (fvReteIcaPerMil / 1000);
    const totalNeto = Math.max(0, subtotal + totalIva - totalReteFuente - reteIva - reteIca);
    const totalPagos = fvPayments.reduce((s, p) => s + Number(p.amount || 0), 0);
    const pagosCuadrados = totalNeto > 0 && Math.abs(totalPagos - totalNeto) <= 1;

    return {
      totalBruto,
      totalDescuentos,
      subtotal,
      totalIva,
      totalReteFuente,
      reteIva,
      reteIca,
      totalNeto,
      totalPagos,
      pagosCuadrados,
    };
  }, [fvItems, fvReteIvaPct, fvReteIcaPerMil, fvPayments]);

  const isSiigoInvoiceType = voucherCode === 'FV' || voucherCode === 'FC';
  const isPurchase = voucherCode === 'FC';

  const buildFvAccountingLines = (): GuidedLine[] => {
    const out: GuidedLine[] = [];
    if (isPurchase) {
      const defaultSupplierAcc = accounts.find((a) => a.code.startsWith('2205') && a.is_movement !== false);
      const defaultCashAcc = accounts.find((a) => (a.code.startsWith('1110') || a.code.startsWith('1105')) && a.is_movement !== false);
      const invOrExpAcc =
        accounts.find((a) => a.code.startsWith('1435') && a.is_movement !== false) ||
        accounts.find((a) => a.code.startsWith('51') && a.is_movement !== false);
      const ivaDescAcc =
        accounts.find((a) => a.code.startsWith('240810') && a.is_movement !== false) ||
        accounts.find((a) => a.code.startsWith('2408') && a.is_movement !== false);
      const rfPayAcc = accounts.find((a) => a.code.startsWith('2365') && a.is_movement !== false);
      const riPayAcc = accounts.find((a) => a.code.startsWith('2367') && a.is_movement !== false);
      const rcPayAcc = accounts.find((a) => a.code.startsWith('2368') && a.is_movement !== false);

      if (fvTotals.subtotal > 0 && invOrExpAcc) {
        out.push({ account_id: invOrExpAcc.id, description: concept || 'Compra de mercancía / gasto', debit: fvTotals.subtotal, credit: 0, tax_base: fvTotals.subtotal, origin: 'Tributaria' });
      }
      if (fvTotals.totalIva > 0 && ivaDescAcc) {
        out.push({ account_id: ivaDescAcc.id, description: 'IVA descontable en compras', debit: fvTotals.totalIva, credit: 0, tax_base: fvTotals.subtotal, origin: 'Tributaria' });
      }
      if (fvTotals.totalReteFuente > 0 && rfPayAcc) {
        out.push({ account_id: rfPayAcc.id, description: 'ReteFuente por pagar', debit: 0, credit: fvTotals.totalReteFuente, tax_base: fvTotals.subtotal, origin: 'Tributaria' });
      }
      if (fvTotals.reteIva > 0 && riPayAcc) {
        out.push({ account_id: riPayAcc.id, description: 'ReteIVA por pagar', debit: 0, credit: fvTotals.reteIva, tax_base: fvTotals.totalIva, origin: 'Tributaria' });
      }
      if (fvTotals.reteIca > 0 && rcPayAcc) {
        out.push({ account_id: rcPayAcc.id, description: 'ReteICA por pagar', debit: 0, credit: fvTotals.reteIca, tax_base: fvTotals.subtotal, origin: 'Tributaria' });
      }
      for (const p of fvPayments) {
        if (Number(p.amount || 0) <= 0) continue;
        const fallbackAcc = fvPayMethod === 'Contado' ? defaultCashAcc : defaultSupplierAcc;
        out.push({
          account_id: p.account_id || fallbackAcc?.id || '',
          description: concept || `Forma de pago compra (${fvPayMethod})`,
          debit: 0,
          credit: Number(p.amount),
          tax_base: 0,
          origin: 'Tributaria',
        });
      }
      return out;
    }

    const defaultClientAcc = accounts.find((a) => a.code.startsWith('1305') && a.is_movement !== false);
    const defaultCashAcc = accounts.find((a) => (a.code.startsWith('1110') || a.code.startsWith('1105')) && a.is_movement !== false);
    const revAcc = accounts.find((a) => a.code.startsWith('4135') && a.is_movement !== false);
    const ivaAcc = accounts.find((a) => a.code.startsWith('240805') && a.is_movement !== false) || accounts.find((a) => a.code.startsWith('2408') && a.is_movement !== false);
    const rfAcc = accounts.find((a) => a.code.startsWith('135515') && a.is_movement !== false);
    const riAcc = accounts.find((a) => a.code.startsWith('135517') && a.is_movement !== false);
    const rcAcc = accounts.find((a) => a.code.startsWith('135518') && a.is_movement !== false);

    for (const p of fvPayments) {
      if (Number(p.amount || 0) <= 0) continue;
      const fallbackAcc = fvPayMethod === 'Contado' ? defaultCashAcc : defaultClientAcc;
      out.push({
        account_id: p.account_id || fallbackAcc?.id || '',
        description: concept || `Forma de pago ${fvPayMethod}`,
        debit: Number(p.amount),
        credit: 0,
        tax_base: 0,
        origin: 'Tributaria',
      });
    }
    if (fvTotals.totalReteFuente > 0 && rfAcc) {
      out.push({ account_id: rfAcc.id, description: 'Anticipo ReteFuente', debit: fvTotals.totalReteFuente, credit: 0, tax_base: fvTotals.subtotal, origin: 'Tributaria' });
    }
    if (fvTotals.reteIva > 0 && riAcc) {
      out.push({ account_id: riAcc.id, description: 'Anticipo ReteIVA', debit: fvTotals.reteIva, credit: 0, tax_base: fvTotals.totalIva, origin: 'Tributaria' });
    }
    if (fvTotals.reteIca > 0 && rcAcc) {
      out.push({ account_id: rcAcc.id, description: 'Anticipo ReteICA', debit: fvTotals.reteIca, credit: 0, tax_base: fvTotals.subtotal, origin: 'Tributaria' });
    }
    if (fvTotals.subtotal > 0 && revAcc) {
      out.push({ account_id: revAcc.id, description: concept || 'Ingresos por ventas', debit: 0, credit: fvTotals.subtotal, tax_base: fvTotals.subtotal, origin: 'Tributaria' });
    }
    if (fvTotals.totalIva > 0 && ivaAcc) {
      out.push({ account_id: ivaAcc.id, description: 'IVA generado en ventas', debit: 0, credit: fvTotals.totalIva, tax_base: fvTotals.subtotal, origin: 'Tributaria' });
    }
    return out;
  };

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
        hint: !hasValues ? 'Ingresa valores' : isBalanced ? 'Débitos = Créditos' : `Diferencia $${diff.toLocaleString('es-CO')}`,
      },
    ];
    return list;
  }, [param, thirdPartyId, notes, lines, isBalanced, hasValues, diff]);

  const canPost =
    isSiigoInvoiceType && !fvShowAccountingLines
      ? Boolean(thirdPartyId) && fvTotals.totalNeto > 0 && fvTotals.pagosCuadrados
      : validations.every((v) => !v.required || v.ok);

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
    const docType =
      documentTypes.find((d) => d.code === voucherCode) ||
      (voucherCode === 'RC'
        ? documentTypes.find(
            (d) => d.code === 'CI' || d.name.toLowerCase().includes('recibo') || d.name.toLowerCase().includes('ingreso')
          )
        : undefined);

    if (!docType) {
      setErrorMsg(`No existe el tipo de documento ${voucherCode} en la empresa.`);
      return;
    }
    if (autoPost && !canPost) {
      setErrorMsg('Revisa las validaciones pendientes antes de contabilizar.');
      return;
    }

    const effectiveLines =
      isSiigoInvoiceType && !fvShowAccountingLines ? buildFvAccountingLines() : lines;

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
          lines: effectiveLines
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
        padding: '14px',
        fontFamily: 'Inter, system-ui, -apple-system, sans-serif',
      }}
    >
      <div
        style={{
          width: '100%',
          maxWidth: '1120px',
          height: '93vh',
          backgroundColor: PALETTE.bg,
          borderRadius: '16px',
          boxShadow: '0 28px 60px -15px rgba(20, 38, 74, 0.45)',
          border: `1px solid ${PALETTE.border}`,
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
          color: PALETTE.text,
        }}
      >
        {/* ENCABEZADO ESTILO SIIGO */}
        <div
          style={{
            background: `linear-gradient(100deg, ${PALETTE.navy} 0%, #1E3A6D 65%, #2B2A6E 100%)`,
            padding: '12px 22px',
            color: '#FFFFFF',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '10px',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <div
              style={{
                width: '40px',
                height: '40px',
                borderRadius: '10px',
                backgroundColor: 'rgba(6, 182, 212, 0.22)',
                border: '1px solid rgba(6, 182, 212, 0.55)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontFamily: 'monospace',
                fontWeight: 900,
                fontSize: '14px',
                color: '#E0F2FE',
              }}
            >
              {param.code}
            </div>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <span style={{ fontSize: '10px', fontWeight: 800, letterSpacing: '0.08em', color: PALETTE.cyan, textTransform: 'uppercase' }}>
                  NUEVO COMPROBANTE · ESTILO SIIGO
                </span>
                <span style={{ fontSize: '11px', backgroundColor: 'rgba(255,255,255,0.14)', padding: '2px 8px', borderRadius: '999px', color: '#E2E8F0' }}>
                  Tipo Siigo: {param.siigoDocumentType}
                </span>
                <span style={{ fontSize: '11px', backgroundColor: isBalanced ? 'rgba(18, 166, 122, 0.28)' : 'rgba(245, 158, 11, 0.28)', padding: '2px 8px', borderRadius: '999px', color: '#FFFFFF', fontWeight: 700 }}>
                  {isBalanced ? '✓ Cuadrado' : 'En edición'}
                </span>
              </div>
              <h2 style={{ fontSize: '16px', fontWeight: 800, margin: '2px 0 0 0' }}>
                {param.name}
              </h2>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            {isSiigoInvoiceType && (
              <button
                type="button"
                onClick={() => setFvShowAccountingLines((v) => !v)}
                style={{
                  backgroundColor: fvShowAccountingLines ? PALETTE.cyan : 'rgba(255,255,255,0.14)',
                  color: '#FFFFFF',
                  border: '1px solid rgba(255,255,255,0.28)',
                  borderRadius: '8px',
                  padding: '6px 11px',
                  fontSize: '12px',
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                {fvShowAccountingLines ? '📄 Ver Factura Siigo' : '📒 Ver Asiento PUC'}
              </button>
            )}
            <button
              type="button"
              onClick={() => setExpertMode((v) => !v)}
              style={{
                backgroundColor: expertMode ? PALETTE.violet : 'rgba(255,255,255,0.1)',
                color: '#FFFFFF',
                border: '1px solid rgba(255,255,255,0.2)',
                borderRadius: '8px',
                padding: '6px 11px',
                fontSize: '12px',
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              {expertMode ? '⚡ Compacto' : 'Modo Compacto'}
            </button>
            <button
              type="button"
              onClick={() => setShowHelp((v) => !v)}
              style={{
                backgroundColor: 'rgba(255,255,255,0.1)',
                color: '#FFFFFF',
                border: '1px solid rgba(255,255,255,0.2)',
                borderRadius: '8px',
                padding: '6px 11px',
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
                backgroundColor: 'rgba(255,255,255,0.14)',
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

        {showHelp && (
          <div style={{ backgroundColor: '#EEF2FF', borderBottom: `1px solid #C7D2FE`, padding: '9px 22px', fontSize: '12px', color: '#312E81', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span>
              <strong>Flujo vertical estilo Siigo:</strong> 1) Completa los datos del encabezado (o usa el asistente de Recibo de Caja / Calculadora), 2) Edita las líneas del asiento contable abajo, 3) Verifica el total y contabiliza.
            </span>
            <button type="button" onClick={() => setShowHelp(false)} style={{ border: 'none', background: 'transparent', color: '#312E81', fontWeight: 700, cursor: 'pointer' }}>Entendido</button>
          </div>
        )}

        {/* FLUJO VERTICAL ESTILO SIIGO */}
        <div style={{ flex: 1, overflowY: 'auto', padding: '16px 22px', display: 'flex', flexDirection: 'column', gap: '14px' }}>
          {isSiigoInvoiceType && !fvShowAccountingLines ? (
            <div style={{ backgroundColor: '#FFFFFF', borderRadius: '12px', border: `1px solid ${PALETTE.border}`, padding: '20px 24px', display: 'flex', flexDirection: 'column', gap: '14px' }}>
              {/* Título + Banner DIAN estilo Siigo */}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
                <h2 style={{ margin: 0, fontSize: '21px', fontWeight: 700, color: '#0095D9' }}>
                  {isPurchase ? 'Nueva factura de compra / Gastos' : 'Nueva factura de venta / Ingresos'}
                </h2>
                <span style={{ fontSize: '12px', color: '#16A34A', fontWeight: 700 }}>
                  {isPurchase ? 'Causación Compras · Retenciones' : 'Numeración Automática · DIAN 1.7'}
                </span>
              </div>

              <div style={{ backgroundColor: '#E0F2FE', border: '1px solid #BAE6FD', borderRadius: '6px', padding: '9px 12px', fontSize: '12px', color: '#0C4A6E' }}>
                {isPurchase
                  ? 'Registra compras de inventario o gastos con IVA descontable y retenciones practicadas (ReteFuente, ReteIVA, ReteICA).'
                  : <>Ten en cuenta que <strong>tu factura electrónica debe manejar decimales.</strong> Según Anexo Técnico DIAN de facturación electrónica versión 1.7 - 2020 - Artículo 1.2.1.1</>}
              </div>

              {/* Encabezado 2 columnas estilo Siigo */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '18px', alignItems: 'start' }}>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                  <div style={{ display: 'grid', gridTemplateColumns: '130px 1fr', alignItems: 'center', gap: '10px' }}>
                    <label style={{ fontSize: '12.5px', fontWeight: 700, color: '#334155' }}>Tipo</label>
                    <select
                      value={voucherCode}
                      onChange={(e) => handleTypeChange(e.target.value)}
                      style={{ padding: '7px 10px', borderRadius: '6px', border: '1px solid #CBD5E1', fontSize: '12.5px', backgroundColor: '#FFFFFF' }}
                    >
                      <option value={voucherCode}>
                        {isPurchase ? 'FC - 1 - Factura de compra' : 'FV - 1 - Factura de venta'}
                      </option>
                    </select>
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: '130px 1fr', alignItems: 'start', gap: '10px' }}>
                    <label style={{ fontSize: '12.5px', fontWeight: 700, color: '#334155', paddingTop: '7px' }}>
                      {isPurchase ? 'Proveedor' : 'Cliente'}
                    </label>
                    {renderThirdPartyPicker(
                      `Buscar ${isPurchase ? 'proveedor' : 'cliente'} por cédula, NIT o nombre...`,
                      true
                    )}
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: '130px 1fr', alignItems: 'center', gap: '10px' }}>
                    <label style={{ fontSize: '12.5px', fontWeight: 700, color: '#334155' }}>Contacto</label>
                    <input
                      type="text"
                      placeholder="Nombre de contacto (opcional)"
                      value={fvContact}
                      onChange={(e) => setFvContact(e.target.value)}
                      style={{ padding: '7px 10px', borderRadius: '6px', border: '1px solid #CBD5E1', fontSize: '12.5px' }}
                    />
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: '130px 1fr', alignItems: 'center', gap: '10px' }}>
                    <label style={{ fontSize: '12.5px', fontWeight: 700, color: '#334155' }}>Fecha de elaboración</label>
                    <input
                      type="date"
                      value={issueDate}
                      onChange={(e) => setIssueDate(e.target.value)}
                      style={{ padding: '7px 10px', borderRadius: '6px', border: '1px solid #CBD5E1', fontSize: '12.5px' }}
                    />
                  </div>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                  <div style={{ display: 'grid', gridTemplateColumns: '130px 1fr', alignItems: 'center', gap: '10px' }}>
                    <label style={{ fontSize: '12.5px', fontWeight: 700, color: '#334155' }}>Número</label>
                    <span style={{ fontSize: '13px', fontWeight: 700, color: '#1E293B' }}>1 (Numeración Automática)</span>
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: '130px 1fr', alignItems: 'center', gap: '10px' }}>
                    <label style={{ fontSize: '12.5px', fontWeight: 700, color: '#334155' }}>Observaciones</label>
                    <input
                      type="text"
                      placeholder="Observaciones o concepto de la factura"
                      value={concept}
                      onChange={(e) => setConcept(e.target.value)}
                      style={{ padding: '7px 10px', borderRadius: '6px', border: '1px solid #CBD5E1', fontSize: '12.5px' }}
                    />
                  </div>
                </div>
              </div>

              {/* Grilla de Productos estilo Siigo */}
              <div style={{ overflowX: 'auto', marginTop: '6px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', marginBottom: '8px', flexWrap: 'wrap' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flex: 1, minWidth: '240px' }}>
                    <input
                      type="text"
                      value={productSearch}
                      onChange={(e) => {
                        setProductSearch(e.target.value);
                        loadProducts(e.target.value);
                      }}
                      placeholder={`Filtrar maestro de productos (${catalogProducts.length} cargados)...`}
                      style={{ flex: 1, maxWidth: '340px', padding: '6px 10px', borderRadius: '6px', border: '1px solid #CBD5E1', fontSize: '12px' }}
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setNewProdTargetIdx(fvItems.length - 1);
                      setNewProdError('');
                      setShowNewProductModal(true);
                    }}
                    style={{ padding: '6px 12px', borderRadius: '7px', border: '1px solid #0095D9', backgroundColor: '#F0F9FF', color: '#0369A1', fontSize: '12px', fontWeight: 700, cursor: 'pointer' }}
                  >
                    + Nuevo producto en maestro
                  </button>
                </div>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12px' }}>
                  <thead>
                    <tr style={{ backgroundColor: '#D1D5DB', color: '#1F2937', textAlign: 'left', fontWeight: 700 }}>
                      <th style={{ padding: '8px 6px', width: '30px' }}>#</th>
                      <th style={{ padding: '8px 6px', minWidth: '175px' }}>Producto</th>
                      <th style={{ padding: '8px 6px', minWidth: '185px' }}>Descripción</th>
                      <th style={{ padding: '8px 6px', width: '75px', textAlign: 'right' }}>Cant</th>
                      <th style={{ padding: '8px 6px', width: '115px', textAlign: 'right' }}>Valor Unitario</th>
                      <th style={{ padding: '8px 6px', width: '72px', textAlign: 'right' }}>% Desc.</th>
                      <th style={{ padding: '8px 6px', width: '110px' }}>Impuesto Cargo</th>
                      <th style={{ padding: '8px 6px', width: '115px' }}>Impuesto Retención</th>
                      <th style={{ padding: '8px 6px', width: '115px', textAlign: 'right' }}>Valor Total</th>
                      <th style={{ padding: '8px 6px', width: '32px' }}></th>
                    </tr>
                  </thead>
                  <tbody>
                    {fvItems.map((it, idx) => {
                      const sub = Number(it.qty || 0) * Number(it.unit_price || 0) * (1 - Number(it.discount_pct || 0) / 100);
                      const lineTotal = sub * (1 + Number(it.iva_pct || 0) / 100);
                      return (
                        <tr key={idx} style={{ borderBottom: '1px solid #E2E8F0' }}>
                          <td style={{ padding: '7px 6px', fontWeight: 700, color: '#475569' }}>{idx + 1}</td>
                          <td style={{ padding: '7px 6px' }}>
                            <select
                              value={it.product_name}
                              onChange={(e) => {
                                const prod = catalogProducts.find((p) => p.nombre_producto === e.target.value);
                                const next = [...fvItems];
                                next[idx].product_name = e.target.value;
                                if (prod) {
                                  next[idx].product_code = prod.codigo_referencia || '';
                                  next[idx].description = prod.descripcion || prod.nombre_producto.trim();
                                  const unitVal = isPurchase
                                    ? Number(prod.precio_costo || prod.precio || 0)
                                    : Number(prod.precio || 0);
                                  next[idx].unit_price = unitVal;
                                  if (typeof prod.iva === 'number') next[idx].iva_pct = prod.iva;
                                }
                                setFvItems(next);
                              }}
                              style={{ width: '100%', padding: '6px', borderRadius: '5px', border: '1px solid #CBD5E1', fontSize: '12px', backgroundColor: '#FFF' }}
                            >
                              <option value="">Buscar producto ({catalogProducts.length})...</option>
                              {catalogProducts.map((p) => (
                                <option key={p.id} value={p.nombre_producto}>
                                  {p.codigo_referencia ? `${p.codigo_referencia} - ` : ''}{p.nombre_producto.trim()}
                                </option>
                              ))}
                            </select>
                          </td>
                          <td style={{ padding: '7px 6px' }}>
                            <input
                              type="text"
                              value={it.description}
                              onChange={(e) => {
                                const next = [...fvItems];
                                next[idx].description = e.target.value;
                                setFvItems(next);
                              }}
                              placeholder="Descripción del ítem"
                              style={{ width: '100%', padding: '6px', borderRadius: '5px', border: '1px solid #CBD5E1', fontSize: '12px' }}
                            />
                          </td>
                          <td style={{ padding: '7px 6px' }}>
                            <input
                              type="number"
                              step="0.01"
                              value={it.qty || ''}
                              onChange={(e) => {
                                const next = [...fvItems];
                                next[idx].qty = Number(e.target.value);
                                setFvItems(next);
                              }}
                              style={{ width: '100%', padding: '6px', borderRadius: '5px', border: '1px solid #CBD5E1', fontSize: '12px', textAlign: 'right', ...tabular }}
                            />
                          </td>
                          <td style={{ padding: '7px 6px' }}>
                            <input
                              type="number"
                              step="0.01"
                              value={it.unit_price || ''}
                              onChange={(e) => {
                                const next = [...fvItems];
                                next[idx].unit_price = Number(e.target.value);
                                setFvItems(next);
                              }}
                              style={{ width: '100%', padding: '6px', borderRadius: '5px', border: '1px solid #CBD5E1', fontSize: '12px', textAlign: 'right', ...tabular }}
                            />
                          </td>
                          <td style={{ padding: '7px 6px' }}>
                            <input
                              type="number"
                              step="0.01"
                              value={it.discount_pct || ''}
                              onChange={(e) => {
                                const next = [...fvItems];
                                next[idx].discount_pct = Number(e.target.value);
                                setFvItems(next);
                              }}
                              style={{ width: '100%', padding: '6px', borderRadius: '5px', border: '1px solid #CBD5E1', fontSize: '12px', textAlign: 'right', ...tabular }}
                            />
                          </td>
                          <td style={{ padding: '7px 6px' }}>
                            <select
                              value={it.iva_pct}
                              onChange={(e) => {
                                const next = [...fvItems];
                                next[idx].iva_pct = Number(e.target.value);
                                setFvItems(next);
                              }}
                              style={{ width: '100%', padding: '6px', borderRadius: '5px', border: '1px solid #CBD5E1', fontSize: '12px', backgroundColor: '#FFF' }}
                            >
                              <option value={19}>IVA 19%</option>
                              <option value={5}>IVA 5%</option>
                              <option value={0}>Exento 0%</option>
                            </select>
                          </td>
                          <td style={{ padding: '7px 6px' }}>
                            <select
                              value={it.rete_pct}
                              onChange={(e) => {
                                const next = [...fvItems];
                                next[idx].rete_pct = Number(e.target.value);
                                setFvItems(next);
                              }}
                              style={{ width: '100%', padding: '6px', borderRadius: '5px', border: '1px solid #CBD5E1', fontSize: '12px', backgroundColor: '#FFF' }}
                            >
                              <option value={0}>Sin retención</option>
                              <option value={2.5}>ReteFuente 2.5%</option>
                              <option value={3.5}>ReteFuente 3.5%</option>
                              <option value={1}>ReteFuente 1%</option>
                              <option value={4}>ReteFuente 4%</option>
                            </select>
                          </td>
                          <td style={{ padding: '7px 6px', textAlign: 'right', fontWeight: 700, ...tabular }}>
                            {lineTotal.toLocaleString('es-CO', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                          </td>
                          <td style={{ padding: '4px', textAlign: 'center' }}>
                            <button
                              type="button"
                              disabled={fvItems.length <= 1}
                              onClick={() => setFvItems((prev) => prev.filter((_, i) => i !== idx))}
                              style={{ border: 'none', background: 'transparent', color: '#EF4444', cursor: 'pointer', opacity: fvItems.length <= 1 ? 0.3 : 1 }}
                            >
                              🗑
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
                <button
                  type="button"
                  onClick={() =>
                    setFvItems((prev) => [
                      ...prev,
                      { product_code: '', product_name: '', description: '', qty: 1, unit_price: 0, discount_pct: 0, iva_pct: 19, rete_pct: 0 },
                    ])
                  }
                  style={{ marginTop: '8px', border: 'none', background: 'transparent', color: '#16A34A', fontSize: '12px', fontWeight: 700, cursor: 'pointer', textDecoration: 'underline' }}
                >
                  + Agregar producto / ítem
                </button>
              </div>

              {/* Parte inferior estilo Siigo: Formas de Pago (Izq) + Totales (Der) */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '24px', borderTop: '1px solid #E2E8F0', paddingTop: '16px' }}>
                <div>
                  <div style={{ fontSize: '17px', fontWeight: 700, color: '#0095D9', marginBottom: '10px' }}>
                    Formas de pago
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '16px', marginBottom: '12px', fontSize: '13px' }}>
                    <span style={{ fontWeight: 700 }}>Método de pago:</span>
                    <label style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', cursor: 'pointer' }}>
                      <input type="radio" checked={fvPayMethod === 'Contado'} onChange={() => setFvPayMethod('Contado')} /> Contado
                    </label>
                    <label style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', cursor: 'pointer' }}>
                      <input type="radio" checked={fvPayMethod === 'Crédito'} onChange={() => setFvPayMethod('Crédito')} /> Crédito
                    </label>
                  </div>

                  <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                    {fvPayments.map((p, idx) => (
                      <div key={idx} style={{ display: 'grid', gridTemplateColumns: '1.3fr 75px 125px 110px 26px', gap: '6px', alignItems: 'center' }}>
                        <select
                          value={p.account_id}
                          onChange={(e) => {
                            const next = [...fvPayments];
                            next[idx].account_id = e.target.value;
                            setFvPayments(next);
                          }}
                          style={{ padding: '6px', borderRadius: '5px', border: '1px solid #CBD5E1', fontSize: '12px', backgroundColor: '#FFF' }}
                        >
                          <option value="">
                            {fvPayMethod === 'Contado'
                              ? 'Caja / Bancos (1105/1110)'
                              : isPurchase
                              ? 'Proveedores Nacionales (220505)'
                              : 'Clientes Nacionales (130505)'}
                          </option>
                          {movementAccounts
                            .filter((a) =>
                              isPurchase
                                ? a.code.startsWith('2205') || a.code.startsWith('2335') || a.code.startsWith('1105') || a.code.startsWith('1110')
                                : a.code.startsWith('1305') || a.code.startsWith('1105') || a.code.startsWith('1110')
                            )
                            .map((a) => (
                              <option key={a.id} value={a.id}>
                                {a.code} - {a.name}
                              </option>
                            ))}
                        </select>
                        <select
                          value={p.term}
                          onChange={(e) => {
                            const next = [...fvPayments];
                            next[idx].term = e.target.value;
                            setFvPayments(next);
                          }}
                          style={{ padding: '6px', borderRadius: '5px', border: '1px solid #CBD5E1', fontSize: '12px', backgroundColor: '#FFF' }}
                        >
                          <option value="Hoy">Hoy</option>
                          <option value="15d">15 d</option>
                          <option value="30d">30 d</option>
                        </select>
                        <input
                          type="date"
                          value={p.due_date}
                          onChange={(e) => {
                            const next = [...fvPayments];
                            next[idx].due_date = e.target.value;
                            setFvPayments(next);
                          }}
                          style={{ padding: '6px', borderRadius: '5px', border: '1px solid #CBD5E1', fontSize: '12px' }}
                        />
                        <input
                          type="number"
                          step="0.01"
                          value={p.amount || ''}
                          onChange={(e) => {
                            const next = [...fvPayments];
                            next[idx].amount = Number(e.target.value);
                            setFvPayments(next);
                          }}
                          placeholder="0.00"
                          style={{ padding: '6px', borderRadius: '5px', border: '1.5px solid #22D3EE', fontSize: '12px', textAlign: 'right', fontWeight: 700, ...tabular }}
                        />
                        <button
                          type="button"
                          disabled={fvPayments.length <= 1}
                          onClick={() => setFvPayments((prev) => prev.filter((_, i) => i !== idx))}
                          style={{ border: 'none', background: 'transparent', color: '#EF4444', cursor: 'pointer', opacity: fvPayments.length <= 1 ? 0.3 : 1 }}
                        >
                          🗑
                        </button>
                      </div>
                    ))}
                  </div>
                  <div style={{ display: 'flex', gap: '14px', marginTop: '8px', alignItems: 'center' }}>
                    <button
                      type="button"
                      onClick={() =>
                        setFvPayments((prev) => [
                          ...prev,
                          { method: fvPayMethod, account_id: '', term: 'Hoy', due_date: issueDate, amount: 0 },
                        ])
                      }
                      style={{ border: 'none', background: 'transparent', color: '#16A34A', fontSize: '12px', fontWeight: 700, cursor: 'pointer', textDecoration: 'underline' }}
                    >
                      + Agregar otra forma de pago
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setFvPayments((prev) =>
                          prev.map((p, i) => (i === 0 ? { ...p, amount: Number(fvTotals.totalNeto.toFixed(2)) } : p))
                        )
                      }
                      style={{ border: '1px solid #0095D9', backgroundColor: '#F0F9FF', color: '#0369A1', borderRadius: '6px', padding: '3px 9px', fontSize: '11.5px', fontWeight: 700, cursor: 'pointer' }}
                    >
                      Igualar al Total Neto
                    </button>
                  </div>
                </div>

                {/* Totales derecha */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', fontSize: '13px', maxWidth: '360px', marginLeft: 'auto', width: '100%', ...tabular }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span style={{ fontWeight: 700 }}>Total Bruto:</span>
                    <span>{fvTotals.totalBruto.toLocaleString('es-CO', { minimumFractionDigits: 2 })}</span>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span style={{ fontWeight: 700 }}>Descuentos:</span>
                    <span>{fvTotals.totalDescuentos.toLocaleString('es-CO', { minimumFractionDigits: 2 })}</span>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span style={{ fontWeight: 700 }}>Subtotal:</span>
                    <span>{fvTotals.subtotal.toLocaleString('es-CO', { minimumFractionDigits: 2 })}</span>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span style={{ fontWeight: 700 }}>IVA:</span>
                    <span>{fvTotals.totalIva.toLocaleString('es-CO', { minimumFractionDigits: 2 })}</span>
                  </div>
                  {fvTotals.totalReteFuente > 0 && (
                    <div style={{ display: 'flex', justifyContent: 'space-between', color: '#B45309' }}>
                      <span style={{ fontWeight: 700 }}>ReteFuente:</span>
                      <span>-{fvTotals.totalReteFuente.toLocaleString('es-CO', { minimumFractionDigits: 2 })}</span>
                    </div>
                  )}
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span style={{ fontWeight: 700 }}>ReteIVA:</span>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <select value={fvReteIvaPct} onChange={(e) => setFvReteIvaPct(Number(e.target.value))} style={{ padding: '4px 8px', borderRadius: '5px', border: '1px solid #CBD5E1', fontSize: '12px' }}>
                        <option value={0}>0%</option>
                        <option value={15}>15%</option>
                      </select>
                      <span>{fvTotals.reteIva.toLocaleString('es-CO', { minimumFractionDigits: 2 })}</span>
                    </div>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span style={{ fontWeight: 700 }}>ReteICA:</span>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <select value={fvReteIcaPerMil} onChange={(e) => setFvReteIcaPerMil(Number(e.target.value))} style={{ padding: '4px 8px', borderRadius: '5px', border: '1px solid #CBD5E1', fontSize: '12px' }}>
                        <option value={0}>0‰</option>
                        <option value={4.14}>4.14‰</option>
                        <option value={9.66}>9.66‰</option>
                        <option value={11.04}>11.04‰</option>
                      </select>
                      <span>{fvTotals.reteIca.toLocaleString('es-CO', { minimumFractionDigits: 2 })}</span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Barra inferior de totales Siigo */}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px', borderTop: '1.5px solid #E2E8F0', paddingTop: '14px', ...tabular }}>
                <div>
                  <div style={{ fontSize: '17px', fontWeight: 800, color: fvTotals.pagosCuadrados ? '#065F46' : '#0F172A' }}>
                    Total formas de pagos: &nbsp; {fvTotals.totalPagos.toLocaleString('es-CO', { minimumFractionDigits: 2 })}{' '}
                    <span style={{ color: fvTotals.pagosCuadrados ? '#16A34A' : '#EF4444' }}>
                      {fvTotals.pagosCuadrados ? '✓' : '⊗'}
                    </span>
                  </div>
                  {!fvTotals.pagosCuadrados && fvTotals.totalNeto > 0 && (
                    <div style={{ fontSize: '11.5px', color: '#EF4444', fontWeight: 600 }}>
                      El total de las formas de pago debe coincidir con el total neto ({fvTotals.totalNeto.toLocaleString('es-CO', { minimumFractionDigits: 2 })})
                    </div>
                  )}
                </div>
                <div style={{ fontSize: '19px', fontWeight: 900, color: '#0F172A' }}>
                  Total Neto: &nbsp; {fvTotals.totalNeto.toLocaleString('es-CO', { minimumFractionDigits: 2 })}
                </div>
              </div>
            </div>
          ) : (
            <div style={{ backgroundColor: '#FFFFFF', borderRadius: '12px', border: `1px solid ${PALETTE.border}`, padding: '20px 24px', display: 'flex', flexDirection: 'column', gap: '16px' }}>
              {/* Título estilo Siigo */}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
                <h2 style={{ margin: 0, fontSize: '21px', fontWeight: 700, color: '#0095D9' }}>
                  Nuevo {param.name}
                </h2>
                <span style={{ fontSize: '12px', color: '#16A34A', fontWeight: 700 }}>
                  Numeración Automática · {param.code}
                </span>
              </div>

              {/* Banner informativo azul suave estilo Siigo */}
              <div style={{ backgroundColor: '#E0F2FE', border: '1px solid #BAE6FD', borderRadius: '6px', padding: '9px 12px', fontSize: '12px', color: '#0C4A6E' }}>
                {param.description}
              </div>

              {/* Encabezado 2 columnas estilo Siigo */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '18px', alignItems: 'start' }}>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                  <div style={{ display: 'grid', gridTemplateColumns: '130px 1fr', alignItems: 'center', gap: '10px' }}>
                    <label style={{ fontSize: '12.5px', fontWeight: 700, color: '#334155' }}>Tipo</label>
                    <select
                      value={voucherCode}
                      onChange={(e) => handleTypeChange(e.target.value)}
                      style={{ padding: '7px 10px', borderRadius: '6px', border: '1px solid #CBD5E1', fontSize: '12.5px', backgroundColor: '#FFFFFF', fontWeight: 600 }}
                    >
                      <option value={voucherCode}>
                        {param.code} - {param.name}
                      </option>
                    </select>
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: '130px 1fr', alignItems: 'start', gap: '10px' }}>
                    <label style={{ fontSize: '12.5px', fontWeight: 700, color: '#334155', paddingTop: '7px' }}>
                      Tercero / Cliente {param.requiredFields.includes('third_party_id') && <span style={{ color: '#EF4444' }}>*</span>}
                    </label>
                    {renderThirdPartyPicker(
                      'Buscar por cédula, NIT o nombre...',
                      param.requiredFields.includes('third_party_id')
                    )}
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: '130px 1fr', alignItems: 'center', gap: '10px' }}>
                    <label style={{ fontSize: '12.5px', fontWeight: 700, color: '#334155' }}>Fecha de elaboración</label>
                    <input
                      type="date"
                      value={issueDate}
                      onChange={(e) => setIssueDate(e.target.value)}
                      style={{ padding: '7px 10px', borderRadius: '6px', border: '1px solid #CBD5E1', fontSize: '12.5px' }}
                    />
                  </div>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                  <div style={{ display: 'grid', gridTemplateColumns: '130px 1fr', alignItems: 'center', gap: '10px' }}>
                    <label style={{ fontSize: '12.5px', fontWeight: 700, color: '#334155' }}>Número</label>
                    <span style={{ fontSize: '13px', fontWeight: 700, color: '#1E293B' }}>1 (Numeración Automática)</span>
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: '130px 1fr', alignItems: 'center', gap: '10px' }}>
                    <label style={{ fontSize: '12.5px', fontWeight: 700, color: '#334155' }}>Concepto</label>
                    <input
                      type="text"
                      placeholder={`Ej: ${param.name}...`}
                      value={concept}
                      onChange={(e) => setConcept(e.target.value)}
                      style={{ padding: '7px 10px', borderRadius: '6px', border: '1px solid #CBD5E1', fontSize: '12.5px' }}
                    />
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: '130px 1fr', alignItems: 'center', gap: '10px' }}>
                    <label style={{ fontSize: '12.5px', fontWeight: 700, color: '#334155' }}>
                      Referencia / Cruce {param.requiredFields.includes('reference_document') && <span style={{ color: '#EF4444' }}>*</span>}
                    </label>
                    <input
                      type="text"
                      placeholder="Ej: FV-1024 o número de soporte"
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      style={{ padding: '7px 10px', borderRadius: '6px', border: '1px solid #CBD5E1', fontSize: '12.5px' }}
                    />
                  </div>
                </div>
              </div>

              {/* ASISTENTE RÁPIDO ESTILO SIIGO PARA RECIBO DE CAJA (RC / CI) */}
              {(voucherCode === 'RC' || voucherCode === 'CI') && (
                <div style={{ padding: '12px 14px', borderRadius: '8px', backgroundColor: '#F8FAFC', border: '1px solid #E2E8F0', display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: '10px', alignItems: 'end' }}>
                  <div>
                    <label style={{ display: 'block', fontSize: '11.5px', fontWeight: 700, color: '#334155', marginBottom: '4px' }}>
                      Realizar un:
                    </label>
                    <select
                      value={rcMode}
                      onChange={(e) => setRcMode(e.target.value as any)}
                      style={{ width: '100%', padding: '7px 10px', fontSize: '12.5px', border: '1px solid #CBD5E1', borderRadius: '6px', backgroundColor: '#FFFFFF', fontWeight: 600 }}
                    >
                      <option value="abono">Abono a deuda / Factura (1305)</option>
                      <option value="anticipo">Anticipo de cliente (2805)</option>
                      <option value="ingreso">Otro ingreso directo (4135)</option>
                    </select>
                  </div>

                  <div>
                    <label style={{ display: 'block', fontSize: '11.5px', fontWeight: 700, color: '#334155', marginBottom: '4px' }}>
                      Dónde ingresa el dinero (Caja / Banco):
                    </label>
                    <select
                      value={rcTreasuryAccountId}
                      onChange={(e) => setRcTreasuryAccountId(e.target.value)}
                      style={{ width: '100%', padding: '7px 10px', fontSize: '12.5px', border: '1px solid #CBD5E1', borderRadius: '6px', backgroundColor: '#FFFFFF' }}
                    >
                      <option value="">Automático (Caja / Banco principal)</option>
                      {treasuryAccounts.map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.code} — {a.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label style={{ display: 'block', fontSize: '11.5px', fontWeight: 700, color: '#334155', marginBottom: '4px' }}>
                      Valor recibido (COP):
                    </label>
                    <input
                      type="number"
                      value={rcAmount || ''}
                      onChange={(e) => setRcAmount(Number(e.target.value))}
                      placeholder="250000"
                      style={{ width: '100%', padding: '7px 10px', fontSize: '12.5px', fontWeight: 700, border: '1px solid #CBD5E1', borderRadius: '6px', backgroundColor: '#FFFFFF', ...tabular }}
                    />
                  </div>

                  <button
                    type="button"
                    onClick={handleApplyRcReceipt}
                    style={{ padding: '8px 14px', borderRadius: '6px', border: 'none', backgroundColor: '#0095D9', color: '#FFFFFF', fontSize: '12px', fontWeight: 700, cursor: 'pointer' }}
                  >
                    Aplicar al asiento
                  </button>
                </div>
              )}

              {/* CALCULADORA TRIBUTARIA (SI APLICA) */}
              {(voucherCode === 'NC' || voucherCode === 'ND') && (
                <div style={{ padding: '12px 14px', borderRadius: '8px', backgroundColor: '#F8FAFC', border: '1px solid #E2E8F0', display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(120px, 1fr))', gap: '10px', alignItems: 'end' }}>
                  <div>
                    <label style={{ display: 'block', fontSize: '11px', fontWeight: 700, color: '#334155', marginBottom: '3px' }}>Base gravable</label>
                    <input
                      type="number"
                      value={taxBaseInput || ''}
                      onChange={(e) => setTaxBaseInput(Number(e.target.value))}
                      placeholder="100000"
                      style={{ width: '100%', padding: '6px 8px', fontSize: '12px', fontWeight: 700, border: '1px solid #CBD5E1', borderRadius: '6px', backgroundColor: '#FFFFFF', ...tabular }}
                    />
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: '11px', fontWeight: 700, color: '#334155', marginBottom: '3px' }}>IVA %</label>
                    <select value={ivaRate} onChange={(e) => setIvaRate(Number(e.target.value))} style={{ width: '100%', padding: '6px 8px', fontSize: '12px', border: '1px solid #CBD5E1', borderRadius: '6px', backgroundColor: '#FFFFFF' }}>
                      <option value={19}>19%</option>
                      <option value={5}>5%</option>
                      <option value={0}>0% Exento</option>
                    </select>
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: '11px', fontWeight: 700, color: '#334155', marginBottom: '3px' }}>ReteFuente %</label>
                    <input type="number" step="0.1" value={reteFuenteRate} onChange={(e) => setReteFuenteRate(Number(e.target.value))} style={{ width: '100%', padding: '6px 8px', fontSize: '12px', border: '1px solid #CBD5E1', borderRadius: '6px', backgroundColor: '#FFFFFF', ...tabular }} />
                  </div>
                  <button
                    type="button"
                    onClick={handleApplyTaxCalc}
                    style={{ backgroundColor: '#0095D9', color: '#FFFFFF', border: 'none', borderRadius: '6px', padding: '7px 12px', fontSize: '12px', fontWeight: 700, cursor: 'pointer' }}
                  >
                    Aplicar impuestos
                  </button>
                </div>
              )}

              {toastMsg && (
                <div style={{ padding: '8px 12px', borderRadius: '6px', backgroundColor: '#ECFDF5', border: '1px solid #A7F3D0', color: '#065F46', fontSize: '12px', fontWeight: 600 }}>
                  ✓ {toastMsg}
                </div>
              )}

              {/* TABLA DE MOVIMIENTOS CONTABLES ESTILO SIIGO (#D1D5DB) */}
              <div style={{ overflowX: 'auto', border: '1px solid #E2E8F0', borderRadius: '6px' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12.5px' }}>
                  <thead>
                    <tr style={{ backgroundColor: '#D1D5DB', color: '#1E293B', textAlign: 'left', fontSize: '11.5px', fontWeight: 700 }}>
                      <th style={{ padding: '9px 8px', width: '36px' }}>#</th>
                      <th style={{ padding: '9px 8px', minWidth: '250px' }}>Cuenta Contable (PUC)</th>
                      <th style={{ padding: '9px 8px', minWidth: '180px' }}>Descripción</th>
                      <th style={{ padding: '9px 8px', width: '115px', textAlign: 'right' }}>Base</th>
                      <th style={{ padding: '9px 8px', width: '125px', textAlign: 'right' }}>Débito</th>
                      <th style={{ padding: '9px 8px', width: '125px', textAlign: 'right' }}>Crédito</th>
                      <th style={{ padding: '9px 8px', width: '40px' }}></th>
                    </tr>
                  </thead>
                  <tbody>
                    {lines.map((line, idx) => (
                      <tr key={idx} style={{ borderBottom: '1px solid #E2E8F0', backgroundColor: '#FFFFFF' }}>
                        <td style={{ padding: '7px 8px', color: '#64748B', fontWeight: 700, ...tabular }}>{idx + 1}</td>
                        <td style={{ padding: '6px' }}>
                          <select
                            value={line.account_id}
                            onChange={(e) => {
                              const next = [...lines];
                              next[idx].account_id = e.target.value;
                              setLines(next);
                            }}
                            style={{ width: '100%', padding: '6px 8px', fontSize: '12px', border: '1px solid #CBD5E1', borderRadius: '4px', backgroundColor: '#FFFFFF' }}
                          >
                            <option value="">Seleccionar cuenta PUC...</option>
                            {movementAccounts.map((a) => (
                              <option key={a.id} value={a.id}>
                                {a.code} — {a.name}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td style={{ padding: '6px' }}>
                          <input
                            type="text"
                            value={line.description}
                            onChange={(e) => {
                              const next = [...lines];
                              next[idx].description = e.target.value;
                              setLines(next);
                            }}
                            placeholder="Detalle del movimiento"
                            style={{ width: '100%', padding: '6px 8px', fontSize: '12px', border: '1px solid #CBD5E1', borderRadius: '4px', backgroundColor: '#FFFFFF' }}
                          />
                        </td>
                        <td style={{ padding: '6px' }}>
                          <input
                            type="number"
                            value={line.tax_base || ''}
                            onChange={(e) => {
                              const next = [...lines];
                              next[idx].tax_base = Number(e.target.value);
                              setLines(next);
                            }}
                            placeholder="0"
                            style={{ width: '100%', padding: '6px 8px', fontSize: '12px', textAlign: 'right', border: '1px solid #CBD5E1', borderRadius: '4px', backgroundColor: '#FFFFFF', ...tabular }}
                          />
                        </td>
                        <td style={{ padding: '6px' }}>
                          <input
                            type="number"
                            value={line.debit || ''}
                            onChange={(e) => {
                              const next = [...lines];
                              next[idx].debit = Number(e.target.value);
                              if (next[idx].debit > 0) next[idx].credit = 0;
                              setLines(next);
                            }}
                            placeholder="0"
                            style={{ width: '100%', padding: '6px 8px', fontSize: '12px', textAlign: 'right', border: '1px solid #CBD5E1', borderRadius: '4px', backgroundColor: '#FFFFFF', fontWeight: 600, ...tabular }}
                          />
                        </td>
                        <td style={{ padding: '6px' }}>
                          <input
                            type="number"
                            value={line.credit || ''}
                            onChange={(e) => {
                              const next = [...lines];
                              next[idx].credit = Number(e.target.value);
                              if (next[idx].credit > 0) next[idx].debit = 0;
                              setLines(next);
                            }}
                            placeholder="0"
                            style={{ width: '100%', padding: '6px 8px', fontSize: '12px', textAlign: 'right', border: '1px solid #CBD5E1', borderRadius: '4px', backgroundColor: '#FFFFFF', fontWeight: 600, ...tabular }}
                          />
                        </td>
                        <td style={{ padding: '4px', textAlign: 'center' }}>
                          <button
                            type="button"
                            onClick={() => setLines((prev) => prev.filter((_, i) => i !== idx))}
                            disabled={lines.length <= 2}
                            style={{ border: 'none', background: 'transparent', color: '#EF4444', fontWeight: 800, cursor: 'pointer', opacity: lines.length <= 2 ? 0.3 : 1 }}
                            title="Eliminar fila"
                          >
                            🗑
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
                <div style={{ display: 'flex', gap: '14px', alignItems: 'center' }}>
                  <button
                    type="button"
                    onClick={() => setLines((prev) => [...prev, { account_id: '', description: concept || '', debit: 0, credit: 0, tax_base: 0, origin: 'Manual' }])}
                    style={{ border: 'none', background: 'transparent', color: '#16A34A', fontSize: '12.5px', fontWeight: 700, cursor: 'pointer', padding: 0 }}
                  >
                    + Agregar fila
                  </button>
                  <button
                    type="button"
                    onClick={() => setLines(buildSuggestedLines(voucherCode))}
                    style={{ border: 'none', background: 'transparent', color: '#64748B', fontSize: '12px', fontWeight: 600, cursor: 'pointer', padding: 0 }}
                  >
                    Restaurar plantilla
                  </button>
                </div>

                {!isBalanced && diff > 0.01 && (
                  <button
                    type="button"
                    onClick={handleAutoBalanceLastLine}
                    style={{ backgroundColor: '#F59E0B', color: '#FFFFFF', border: 'none', borderRadius: '6px', padding: '6px 12px', fontSize: '12px', fontWeight: 700, cursor: 'pointer' }}
                  >
                    Cuadrar diferencia (${diff.toLocaleString('es-CO')})
                  </button>
                )}
              </div>

              {/* TOTALES INFERIORES ESTILO SIIGO */}
              <div style={{ borderTop: '1px solid #E2E8F0', paddingTop: '14px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '14px' }}>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                  {validations.map((v, i) => (
                    <span
                      key={i}
                      title={v.hint}
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '4px',
                        padding: '3px 9px',
                        borderRadius: '999px',
                        fontSize: '11px',
                        fontWeight: 700,
                        backgroundColor: v.ok ? '#ECFDF5' : v.required ? '#FEF2F2' : '#FFFBEB',
                        color: v.ok ? '#065F46' : v.required ? '#991B1B' : '#92400E',
                        border: `1px solid ${v.ok ? '#A7F3D0' : v.required ? '#FECACA' : '#FDE68A'}`,
                      }}
                    >
                      {v.ok ? '✓' : '•'} {v.label}
                    </span>
                  ))}
                </div>

                <div style={{ display: 'flex', gap: '20px', alignItems: 'center', fontSize: '13.5px', ...tabular }}>
                  <span style={{ color: '#475569' }}>
                    Total Débito: <strong style={{ color: '#0F172A' }}>${totalDebit.toLocaleString('es-CO', { minimumFractionDigits: 2 })}</strong>
                  </span>
                  <span style={{ color: '#475569' }}>
                    Total Crédito: <strong style={{ color: '#0F172A' }}>${totalCredit.toLocaleString('es-CO', { minimumFractionDigits: 2 })}</strong>
                  </span>
                  <span style={{ fontSize: '16px', fontWeight: 900, color: isBalanced ? '#16A34A' : '#EF4444' }}>
                    {isBalanced ? '✓ Cuadrado' : `Diferencia: $${diff.toLocaleString('es-CO', { minimumFractionDigits: 2 })}`}
                  </span>
                </div>
              </div>
            </div>
          )}
        </div>

        {errorMsg && (
          <div style={{ margin: '0 22px 8px 22px', padding: '10px 14px', borderRadius: '10px', backgroundColor: '#FEF2F2', border: '1px solid #FECACA', color: '#B91C1C', fontSize: '12.5px', fontWeight: 600 }}>
            {errorMsg}
          </div>
        )}

        {/* BARRA INFERIOR DE ACCIONES CENTRADA ESTILO SIIGO */}
        <div style={{ backgroundColor: '#FFFFFF', borderTop: `1px solid ${PALETTE.border}`, padding: '12px 22px', display: 'flex', justifyContent: 'center', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
          <button
            type="button"
            onClick={onClose}
            style={{ backgroundColor: '#0EA5E9', color: '#FFFFFF', border: 'none', borderRadius: '6px', padding: '8px 18px', fontSize: '12.5px', fontWeight: 700, cursor: 'pointer' }}
          >
            Cancelar
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={() => handleSubmit(false)}
            style={{ backgroundColor: '#84CC16', color: '#FFFFFF', border: 'none', borderRadius: '6px', padding: '8px 18px', fontSize: '12.5px', fontWeight: 700, cursor: 'pointer', opacity: saving ? 0.6 : 1 }}
          >
            Guardar
          </button>
          <button
            type="button"
            disabled={saving || !canPost}
            onClick={() => setShowConfirmPost(true)}
            style={{ backgroundColor: canPost ? '#65A30D' : '#94A3B8', color: '#FFFFFF', border: 'none', borderRadius: '6px', padding: '8px 20px', fontSize: '12.5px', fontWeight: 700, cursor: canPost ? 'pointer' : 'not-allowed' }}
          >
            {saving ? 'Contabilizando...' : 'Contabilizar'}
          </button>
        </div>
      </div>

      {/* MODAL CREAR TERCERO RÁPIDO */}
      {showNewTpModal && (
        <div style={{ position: 'fixed', inset: 0, zIndex: 10002, backgroundColor: 'rgba(15,23,42,0.55)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '16px' }}>
          <form onSubmit={handleCreateQuickThirdParty} style={{ width: '100%', maxWidth: '420px', backgroundColor: '#FFFFFF', borderRadius: '14px', padding: '20px', boxShadow: '0 20px 40px rgba(0,0,0,0.3)', display: 'flex', flexDirection: 'column', gap: '10px' }}>
            <h3 style={{ fontSize: '16px', fontWeight: 800, color: '#0095D9', margin: 0 }}>
              Registrar Nuevo Tercero / Cliente
            </h3>
            <div style={{ display: 'grid', gridTemplateColumns: '100px 1fr', gap: '8px' }}>
              <label style={{ fontSize: '11.5px', fontWeight: 700 }}>
                Tipo Doc.
                <select value={newTpDocType} onChange={(e) => setNewTpDocType(e.target.value)} style={{ width: '100%', marginTop: '3px', padding: '7px', borderRadius: '6px', border: '1px solid #CBD5E1', fontSize: '12px' }}>
                  <option value="CC">CC</option>
                  <option value="NIT">NIT</option>
                  <option value="CE">CE</option>
                  <option value="PAS">PAS</option>
                </select>
              </label>
              <label style={{ fontSize: '11.5px', fontWeight: 700 }}>
                Cédula o NIT *
                <input required value={newTpDocNumber} onChange={(e) => setNewTpDocNumber(e.target.value)} placeholder="Ej. 1012345678" style={{ width: '100%', marginTop: '3px', padding: '7px', borderRadius: '6px', border: '1px solid #CBD5E1', fontSize: '12px' }} />
              </label>
            </div>
            <label style={{ fontSize: '11.5px', fontWeight: 700 }}>
              Nombre completo / Razón social *
              <input required value={newTpName} onChange={(e) => setNewTpName(e.target.value)} placeholder="Ej. María Pérez" style={{ width: '100%', marginTop: '3px', padding: '7px', borderRadius: '6px', border: '1px solid #CBD5E1', fontSize: '12px' }} />
            </label>
            {newTpError && (
              <div style={{ fontSize: '12px', color: '#B91C1C', fontWeight: 700 }}>{newTpError}</div>
            )}
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '6px' }}>
              <button type="button" onClick={() => setShowNewTpModal(false)} style={{ padding: '7px 14px', borderRadius: '8px', border: '1px solid #CBD5E1', backgroundColor: '#FFF', fontSize: '12px', fontWeight: 600, cursor: 'pointer' }}>
                Cancelar
              </button>
              <button type="submit" disabled={savingTp} style={{ padding: '7px 16px', borderRadius: '8px', border: 'none', backgroundColor: '#0095D9', color: '#FFF', fontSize: '12px', fontWeight: 700, cursor: 'pointer' }}>
                {savingTp ? 'Guardando...' : 'Guardar Tercero'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL NUEVO PRODUCTO EN MAESTRO */}
      {showNewProductModal && (
        <div style={{ position: 'fixed', inset: 0, zIndex: 10001, backgroundColor: 'rgba(15,23,42,0.55)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '16px' }}>
          <form onSubmit={handleCreateMasterProduct} style={{ width: '100%', maxWidth: '460px', backgroundColor: '#FFFFFF', borderRadius: '14px', padding: '20px', boxShadow: '0 20px 40px rgba(0,0,0,0.3)', display: 'flex', flexDirection: 'column', gap: '10px' }}>
            <h3 style={{ fontSize: '16px', fontWeight: 800, color: PALETTE.navy, margin: 0 }}>
              Adicionar Producto al Maestro
            </h3>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
              <label style={{ fontSize: '11.5px', fontWeight: 700 }}>
                Código / Referencia
                <input value={newProdCode} onChange={(e) => setNewProdCode(e.target.value)} placeholder="Ej. 26099" style={{ width: '100%', marginTop: '3px', padding: '7px', borderRadius: '6px', border: '1px solid #CBD5E1', fontSize: '12px' }} />
              </label>
              <label style={{ fontSize: '11.5px', fontWeight: 700 }}>
                Categoría
                <input value={newProdCat} onChange={(e) => setNewProdCat(e.target.value)} placeholder="General" style={{ width: '100%', marginTop: '3px', padding: '7px', borderRadius: '6px', border: '1px solid #CBD5E1', fontSize: '12px' }} />
              </label>
            </div>
            <label style={{ fontSize: '11.5px', fontWeight: 700 }}>
              Nombre del producto *
              <input required value={newProdName} onChange={(e) => setNewProdName(e.target.value)} placeholder="Ej. Body Premium Nuevo" style={{ width: '100%', marginTop: '3px', padding: '7px', borderRadius: '6px', border: '1px solid #CBD5E1', fontSize: '12px' }} />
            </label>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 90px', gap: '8px' }}>
              <label style={{ fontSize: '11.5px', fontWeight: 700 }}>
                Precio Venta (sin IVA)
                <input type="number" value={newProdPrice || ''} onChange={(e) => setNewProdPrice(Number(e.target.value))} placeholder="50000" style={{ width: '100%', marginTop: '3px', padding: '7px', borderRadius: '6px', border: '1px solid #CBD5E1', fontSize: '12px', ...tabular }} />
              </label>
              <label style={{ fontSize: '11.5px', fontWeight: 700 }}>
                Precio Costo
                <input type="number" value={newProdCost || ''} onChange={(e) => setNewProdCost(Number(e.target.value))} placeholder="0" style={{ width: '100%', marginTop: '3px', padding: '7px', borderRadius: '6px', border: '1px solid #CBD5E1', fontSize: '12px', ...tabular }} />
              </label>
              <label style={{ fontSize: '11.5px', fontWeight: 700 }}>
                IVA %
                <select value={newProdIva} onChange={(e) => setNewProdIva(Number(e.target.value))} style={{ width: '100%', marginTop: '3px', padding: '7px', borderRadius: '6px', border: '1px solid #CBD5E1', fontSize: '12px' }}>
                  <option value={19}>19%</option>
                  <option value={5}>5%</option>
                  <option value={0}>0%</option>
                </select>
              </label>
            </div>
            {newProdError && (
              <div style={{ fontSize: '12px', color: '#B91C1C', fontWeight: 700 }}>{newProdError}</div>
            )}
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '6px' }}>
              <button type="button" onClick={() => setShowNewProductModal(false)} style={{ padding: '7px 14px', borderRadius: '8px', border: '1px solid #CBD5E1', backgroundColor: '#FFF', fontSize: '12px', fontWeight: 600, cursor: 'pointer' }}>
                Cancelar
              </button>
              <button type="submit" disabled={savingProduct} style={{ padding: '7px 16px', borderRadius: '8px', border: 'none', backgroundColor: '#0095D9', color: '#FFF', fontSize: '12px', fontWeight: 700, cursor: 'pointer' }}>
                {savingProduct ? 'Guardando...' : 'Guardar en Maestro'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL CONFIRMACIÓN */}
      {showConfirmPost && (
        <div style={{ position: 'fixed', inset: 0, zIndex: 10000, backgroundColor: 'rgba(15,23,42,0.55)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '16px' }}>
          <div style={{ width: '100%', maxWidth: '420px', backgroundColor: '#FFFFFF', borderRadius: '16px', padding: '22px', boxShadow: '0 20px 40px rgba(0,0,0,0.3)' }}>
            <h3 style={{ fontSize: '16px', fontWeight: 800, color: PALETTE.navy, margin: '0 0 6px 0' }}>¿Contabilizar este comprobante?</h3>
            <p style={{ fontSize: '12.5px', color: PALETTE.muted, margin: '0 0 14px 0' }}>
              Una vez contabilizado, el movimiento quedará registrado en el libro diario.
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
