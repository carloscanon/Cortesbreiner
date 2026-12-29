'use client';

import React, { useState, useEffect, useCallback } from 'react';
import GuidedVoucherModal from '@/components/accounting/GuidedVoucherModal';
import { VOUCHER_TYPE_PARAMS } from '@/lib/accounting/voucher-rules';
import {
  LayoutDashboard, BookOpen, FileText, ListTree, Users, Building2,
  Landmark, Receipt, Percent, FileSpreadsheet, Package, Cpu,
  Wallet, Target, BarChart3, Lock, Download, Settings, Plus,
  CheckCircle2, AlertCircle, RefreshCw, Sparkles, Search, Trash2, Calendar
} from 'lucide-react';
import { calculateDianDV } from '@/lib/accounting/nit-utils';
import AlegraIndividualInvoice from '@/components/accounting/AlegraIndividualInvoice';
import AccountingSubmoduleView from '@/components/accounting/AccountingSubmoduleView';
import DianCalendar2027 from '@/components/accounting/DianCalendar2027';

type NavKey =
  | 'dashboard' | 'general' | 'vouchers' | 'voucher_types' | 'puc' | 'receivables'
  | 'payables' | 'treasury' | 'einvoicing' | 'taxes' | 'tax_calendar' | 'exogenous'
  | 'inventory_costs' | 'assets' | 'payroll' | 'budgets'
  | 'financial_statements' | 'closures' | 'reports' | 'settings';

const NAV_ITEMS: { key: NavKey; label: string; icon: React.ElementType }[] = [
  { key: 'dashboard', label: 'Resumen financiero', icon: LayoutDashboard },
  { key: 'general', label: 'Contabilidad general', icon: BookOpen },
  { key: 'vouchers', label: 'Comprobantes', icon: FileText },
  { key: 'voucher_types', label: 'Comprobantes PUC', icon: BookOpen },
  { key: 'puc', label: 'Plan de cuentas (PUC)', icon: ListTree },
  { key: 'receivables', label: 'Cartera (CxC)', icon: Users },
  { key: 'payables', label: 'Proveedores (CxP)', icon: Building2 },
  { key: 'treasury', label: 'Tesorería y bancos', icon: Landmark },
  { key: 'einvoicing', label: 'Facturación electrónica', icon: Receipt },
  { key: 'taxes', label: 'Impuestos Colombia', icon: Percent },
  { key: 'tax_calendar', label: 'Calendario DIAN 2027', icon: Calendar },
  { key: 'exogenous', label: 'Información exógena', icon: FileSpreadsheet },
  { key: 'inventory_costs', label: 'Inventarios y costos', icon: Package },
  { key: 'assets', label: 'Activos fijos', icon: Cpu },
  { key: 'payroll', label: 'Nómina', icon: Wallet },
  { key: 'budgets', label: 'Presupuestos', icon: Target },
  { key: 'financial_statements', label: 'Estados financieros', icon: BarChart3 },
  { key: 'closures', label: 'Cierres contables', icon: Lock },
  { key: 'reports', label: 'Reportes', icon: Download },
  { key: 'settings', label: 'Configuración', icon: Settings },
];

interface CompanyItem {
  id: string;
  razon_social: string;
  nit: string;
  dv: string;
  tipo_societario?: string;
  ciudad?: string;
  company_tax_profiles?: Array<{ regimen_tributario: string; grupo_niif: string }>;
}

interface PucAccount {
  id: string;
  code: string;
  name: string;
  level: number;
  nature: 'D' | 'C';
  account_type: string;
  is_movement: boolean;
  requires_third_party: boolean;
  niif_category?: string;
  is_active: boolean;
}

interface TrialRow {
  account_id: string;
  code: string;
  name: string;
  nature: 'D' | 'C';
  previous_balance: number;
  debit_movement: number;
  credit_movement: number;
  final_balance: number;
}

interface VoucherItem {
  id: string;
  voucher_number: string;
  accounting_date: string;
  concept: string;
  total_debit: number;
  total_credit: number;
  status: string;
  document_types?: { code: string; name: string };
}

const cardStyle: React.CSSProperties = {
  backgroundColor: '#ffffff',
  border: '1px solid #e2e8f0',
  borderRadius: '12px',
  boxShadow: '0 1px 3px rgba(15, 23, 42, 0.05)',
};

const inputStyle: React.CSSProperties = {
  width: '100%',
  padding: '9px 12px',
  fontSize: '13.5px',
  border: '1px solid #cbd5e1',
  borderRadius: '8px',
  backgroundColor: '#ffffff',
  color: '#0f172a',
  outline: 'none',
};

const labelStyle: React.CSSProperties = {
  display: 'block',
  fontSize: '12px',
  fontWeight: 600,
  color: '#475569',
  marginBottom: '5px',
};

export default function BrainerAccountingPage() {
  const [activeNav, setActiveNav] = useState<NavKey>('dashboard');
  const [companies, setCompanies] = useState<CompanyItem[]>([]);
  const [selectedCompanyId, setSelectedCompanyId] = useState<string>('');
  const [pucAccounts, setPucAccounts] = useState<PucAccount[]>([]);
  const [trialBalance, setTrialBalance] = useState<TrialRow[]>([]);
  const [vouchers, setVouchers] = useState<VoucherItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [statusMsg, setStatusMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [pucSearch, setPucSearch] = useState('');
  const [showGuidedModal, setShowGuidedModal] = useState(false);
  const [guidedMeta, setGuidedMeta] = useState<{ periodId: string; thirdParties: any[]; documentTypes: any[]; initialCode?: string }>({
    periodId: '',
    thirdParties: [],
    documentTypes: [],
    initialCode: 'FV',
  });

  // Formulario nueva empresa SAS Colombia
  const [newCompany, setNewCompany] = useState({
    razon_social: '',
    nit: '',
    ciudad: 'Bogotá D.C.',
    departamento: 'Cundinamarca',
    ciiu_principal: '1410',
    regimen_tributario: 'ordinario',
    grupo_niif: 'grupo_2',
    responsable_iva: true,
    agente_retenedor_renta: true,
  });

  // Formulario nuevo comprobante
  const [voucherConcept, setVoucherConcept] = useState('');
  const [voucherDate, setVoucherDate] = useState(new Date().toISOString().slice(0, 10));
  const [voucherLines, setVoucherLines] = useState([
    { account_id: '', description: '', debit: 0, credit: 0 },
    { account_id: '', description: '', debit: 0, credit: 0 },
  ]);

  const loadCompanies = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/accounting/companies');
      const json = await res.json();
      if (res.ok && json.companies) {
        setCompanies(json.companies);
        if (json.companies.length > 0 && !selectedCompanyId) {
          setSelectedCompanyId(json.companies[0].id);
        }
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  }, [selectedCompanyId]);

  const loadCompanyData = useCallback(async (compId: string) => {
    if (!compId) return;
    try {
      const [pucRes, tbRes, vRes] = await Promise.all([
        fetch(`/api/accounting/puc?company_id=${compId}`),
        fetch(`/api/accounting/reports/trial-balance?company_id=${compId}`),
        fetch(`/api/accounting/vouchers?company_id=${compId}`),
      ]);
      const [pucJson, tbJson, vJson] = await Promise.all([pucRes.json(), tbRes.json(), vRes.json()]);
      if (pucRes.ok) setPucAccounts(pucJson.accounts || []);
      if (tbRes.ok) setTrialBalance(tbJson.rows || []);
      if (vRes.ok) setVouchers(vJson.vouchers || []);
    } catch (e) {
      console.error(e);
    }
  }, []);

  useEffect(() => {
    loadCompanies();
  }, [loadCompanies]);

  useEffect(() => {
    if (selectedCompanyId) {
      loadCompanyData(selectedCompanyId);
    }
  }, [selectedCompanyId, loadCompanyData]);

  const handleCreateCompany = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatusMsg(null);
    setLoading(true);
    try {
      const res = await fetch('/api/accounting/companies', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...newCompany, cargar_puc_base: true }),
      });
      const json = await res.json();
      if (!res.ok) {
        setStatusMsg({ type: 'err', text: json.error || 'Error al crear empresa' });
      } else {
        setStatusMsg({
          type: 'ok',
          text: `Empresa ${json.company.razon_social} (NIT ${json.company.nit}-${json.company.dv}) creada con PUC Colombia.`,
        });
        setNewCompany({ ...newCompany, razon_social: '', nit: '' });
        await loadCompanies();
        setSelectedCompanyId(json.company.id);
      }
    } catch {
      setStatusMsg({ type: 'err', text: 'Error de red al crear empresa' });
    } finally {
      setLoading(false);
    }
  };

  const selectedCompany = companies.find((c) => c.id === selectedCompanyId);
  let computedDv = '';
  try {
    if (newCompany.nit.replace(/\D/g, '').length >= 5) {
      computedDv = calculateDianDV(newCompany.nit);
    }
  } catch {
    computedDv = '';
  }

  const filteredPuc = pucAccounts.filter(
    (a) =>
      a.code.toLowerCase().includes(pucSearch.toLowerCase()) ||
      a.name.toLowerCase().includes(pucSearch.toLowerCase())
  );

  const movementAccounts = pucAccounts.filter((a) => a.is_movement && a.is_active);
  const sumDebit = voucherLines.reduce((s, l) => s + Number(l.debit || 0), 0);
  const sumCredit = voucherLines.reduce((s, l) => s + Number(l.credit || 0), 0);

  return (
    <div style={{ minHeight: '100vh', backgroundColor: '#f8fafc', color: '#0f172a', display: 'flex', flexDirection: 'column' }}>
      {/* Header corporativo */}
      <header
        style={{
          backgroundColor: '#ffffff',
          borderBottom: '1px solid #e2e8f0',
          padding: '16px 24px',
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '16px',
        }}
      >
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
            <span
              style={{
                padding: '3px 10px',
                fontSize: '11px',
                fontWeight: 700,
                borderRadius: '999px',
                backgroundColor: '#eff6ff',
                color: '#1d4ed8',
                border: '1px solid #bfdbfe',
              }}
            >
              COLOMBIA · NIIF · DIAN
            </span>
            <h1 style={{ fontSize: '20px', fontWeight: 700, color: '#0f172a', margin: 0 }}>
              BRAINER CONTABILIDAD COLOMBIA
            </h1>
          </div>
          <p style={{ fontSize: '12px', color: '#64748b', marginTop: '4px' }}>
            Sistema contable integral multiempresa conectado a Supabase PostgreSQL
          </p>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
          {companies.length > 0 && (
            <select
              value={selectedCompanyId}
              onChange={(e) => setSelectedCompanyId(e.target.value)}
              style={{ ...inputStyle, width: 'auto', minWidth: '260px', fontWeight: 600 }}
            >
              {companies.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.razon_social} — NIT {c.nit}-{c.dv}
                </option>
              ))}
            </select>
          )}
          <button
            onClick={() => selectedCompanyId && loadCompanyData(selectedCompanyId)}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              padding: '9px 14px',
              fontSize: '13px',
              fontWeight: 600,
              color: '#334155',
              backgroundColor: '#ffffff',
              border: '1px solid #cbd5e1',
              borderRadius: '8px',
              cursor: 'pointer',
            }}
          >
            <RefreshCw size={15} />
            Actualizar
          </button>
        </div>
      </header>

      {statusMsg && (
        <div
          style={{
            margin: '16px 24px 0',
            padding: '12px 16px',
            borderRadius: '10px',
            border: `1px solid ${statusMsg.type === 'ok' ? '#a7f3d0' : '#fecaca'}`,
            backgroundColor: statusMsg.type === 'ok' ? '#ecfdf5' : '#fef2f2',
            color: statusMsg.type === 'ok' ? '#065f46' : '#991b1b',
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            fontSize: '13.5px',
            fontWeight: 500,
          }}
        >
          {statusMsg.type === 'ok' ? <CheckCircle2 size={16} /> : <AlertCircle size={16} />}
          <span>{statusMsg.text}</span>
        </div>
      )}

      {/* Contenedor principal con menú lateral + contenido */}
      <div style={{ display: 'flex', flex: 1, minHeight: 0 }}>
        <aside
          style={{
            width: '256px',
            flexShrink: 0,
            backgroundColor: '#ffffff',
            borderRight: '1px solid #e2e8f0',
            padding: '16px 12px',
            overflowY: 'auto',
          }}
        >
          <div
            style={{
              fontSize: '11px',
              fontWeight: 700,
              textTransform: 'uppercase',
              letterSpacing: '0.06em',
              color: '#94a3b8',
              padding: '0 10px 8px',
            }}
          >
            Módulos Contables
          </div>
          <nav style={{ display: 'flex', flexDirection: 'column', gap: '3px' }}>
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = activeNav === item.key;
              return (
                <button
                  key={item.key}
                  onClick={() => setActiveNav(item.key)}
                  style={{
                    width: '100%',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '10px',
                    padding: '9px 12px',
                    borderRadius: '8px',
                    fontSize: '13.5px',
                    fontWeight: active ? 600 : 500,
                    textAlign: 'left',
                    cursor: 'pointer',
                    backgroundColor: active ? '#eff6ff' : 'transparent',
                    color: active ? '#1d4ed8' : '#475569',
                    border: active ? '1px solid #bfdbfe' : '1px solid transparent',
                  }}
                >
                  <Icon size={16} color={active ? '#1d4ed8' : '#94a3b8'} />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>

          <div
            style={{
              marginTop: '20px',
              padding: '12px',
              borderRadius: '10px',
              background: 'linear-gradient(135deg, #f5f3ff 0%, #ecfeff 100%)',
              border: '1px solid #ddd6fe',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12px', fontWeight: 700, color: '#5b21b6' }}>
              <Sparkles size={14} color="#7c3aed" />
              BRAINER AI CONTABLE
            </div>
            <p style={{ fontSize: '11.5px', color: '#475569', marginTop: '4px', lineHeight: 1.4 }}>
              Asistente de auditoría, sugerencia de cuentas PUC y detección de anomalías.
            </p>
          </div>
        </aside>

        <main style={{ flex: 1, padding: '24px', overflowY: 'auto' }}>
          {activeNav === 'dashboard' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))',
                  gap: '16px',
                }}
              >
                {[
                  { label: 'Cuentas PUC Activas', value: pucAccounts.filter((a) => a.is_active).length, color: '#1d4ed8' },
                  { label: 'Comprobantes Registrados', value: vouchers.length, color: '#0891b2' },
                  { label: 'Grupo NIIF', value: selectedCompany?.company_tax_profiles?.[0]?.grupo_niif?.toUpperCase() || 'GRUPO 2', color: '#7c3aed' },
                  { label: 'Régimen Tributario', value: selectedCompany?.company_tax_profiles?.[0]?.regimen_tributario?.toUpperCase() || 'ORDINARIO', color: '#0f172a' },
                ].map((kpi) => (
                  <div key={kpi.label} style={{ ...cardStyle, padding: '18px 20px' }}>
                    <div style={{ fontSize: '12px', fontWeight: 600, color: '#64748b' }}>{kpi.label}</div>
                    <div style={{ fontSize: '24px', fontWeight: 700, color: kpi.color, marginTop: '6px' }}>{kpi.value}</div>
                  </div>
                ))}
              </div>

              {companies.length === 0 && (
                <div style={{ ...cardStyle, padding: '24px', borderColor: '#bfdbfe' }}>
                  <h2 style={{ fontSize: '16px', fontWeight: 700, color: '#0f172a' }}>
                    Bienvenido a Brainer Contabilidad Colombia
                  </h2>
                  <p style={{ fontSize: '13.5px', color: '#475569', marginTop: '6px' }}>
                    Aún no hay empresas contables configuradas en Supabase. Ve a{' '}
                    <button
                      onClick={() => setActiveNav('settings')}
                      style={{
                        background: 'none',
                        border: 'none',
                        color: '#1d4ed8',
                        fontWeight: 700,
                        textDecoration: 'underline',
                        cursor: 'pointer',
                      }}
                    >
                      Configuración
                    </button>{' '}
                    para crear tu primera SAS colombiana con su NIT, perfil RUT y PUC automático.
                  </p>
                </div>
              )}
            </div>
          )}

          {activeNav === 'puc' && (
            <div style={cardStyle}>
              <div
                style={{
                  padding: '18px 20px',
                  borderBottom: '1px solid #e2e8f0',
                  display: 'flex',
                  flexWrap: 'wrap',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '12px',
                }}
              >
                <div>
                  <h2 style={{ fontSize: '16px', fontWeight: 700, color: '#0f172a' }}>Plan Único de Cuentas (PUC)</h2>
                  <p style={{ fontSize: '12px', color: '#64748b' }}>Catálogo contable jerárquico con mapeo NIIF y control de terceros</p>
                </div>
                <div style={{ position: 'relative', width: '260px' }}>
                  <Search size={15} color="#94a3b8" style={{ position: 'absolute', left: '10px', top: '11px' }} />
                  <input
                    type="text"
                    placeholder="Buscar código o cuenta..."
                    value={pucSearch}
                    onChange={(e) => setPucSearch(e.target.value)}
                    style={{ ...inputStyle, paddingLeft: '32px' }}
                  />
                </div>
              </div>
              <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px', textAlign: 'left' }}>
                  <thead>
                    <tr style={{ backgroundColor: '#f8fafc', borderBottom: '1px solid #e2e8f0', color: '#475569', fontSize: '11.5px', textTransform: 'uppercase' }}>
                      <th style={{ padding: '12px 16px' }}>Código</th>
                      <th style={{ padding: '12px 16px' }}>Descripción</th>
                      <th style={{ padding: '12px 16px' }}>Nat.</th>
                      <th style={{ padding: '12px 16px' }}>Tipo</th>
                      <th style={{ padding: '12px 16px' }}>Movimiento</th>
                      <th style={{ padding: '12px 16px' }}>Tercero</th>
                      <th style={{ padding: '12px 16px' }}>Rubro NIIF</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredPuc.map((acc) => (
                      <tr key={acc.id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                        <td style={{ padding: '10px 16px', fontFamily: 'monospace', fontWeight: 700 }}>{acc.code}</td>
                        <td style={{ padding: '10px 16px', fontWeight: acc.level <= 2 ? 700 : 400 }}>{acc.name}</td>
                        <td style={{ padding: '10px 16px' }}>
                          <span
                            style={{
                              padding: '2px 8px',
                              borderRadius: '6px',
                              fontSize: '11px',
                              fontWeight: 700,
                              backgroundColor: acc.nature === 'D' ? '#eff6ff' : '#f5f3ff',
                              color: acc.nature === 'D' ? '#1d4ed8' : '#6d28d9',
                            }}
                          >
                            {acc.nature}
                          </span>
                        </td>
                        <td style={{ padding: '10px 16px', textTransform: 'capitalize', color: '#475569' }}>
                          {acc.account_type.replace('_', ' ')}
                        </td>
                        <td style={{ padding: '10px 16px' }}>{acc.is_movement ? 'Sí' : 'No'}</td>
                        <td style={{ padding: '10px 16px' }}>{acc.requires_third_party ? 'Obligatorio' : 'Opcional'}</td>
                        <td style={{ padding: '10px 16px', fontSize: '12px', color: '#64748b' }}>{acc.niif_category || '—'}</td>
                      </tr>
                    ))}
                    {filteredPuc.length === 0 && (
                      <tr>
                        <td colSpan={7} style={{ padding: '32px', textAlign: 'center', color: '#64748b' }}>
                          No hay cuentas en el PUC para esta empresa.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {activeNav === 'vouchers' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
              <div style={{ ...cardStyle, padding: '18px 20px', background: 'linear-gradient(135deg, #eef2ff 0%, #f8fafc 100%)', border: '1px solid #c7d2fe' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px', marginBottom: '12px' }}>
                  <div>
                    <h2 style={{ fontSize: '15px', fontWeight: 800, color: '#1e1b4b' }}>⚡ Registro Guiado de Comprobantes (PUC Colombia + NIIF)</h2>
                    <p style={{ fontSize: '12px', color: '#4338ca', marginTop: '2px' }}>
                      Elige el tipo de comprobante para abrir el asistente con cuentas sugeridas, cálculo de impuestos y semáforo de cuadre.
                    </p>
                  </div>
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                  {Object.values(VOUCHER_TYPE_PARAMS).map((vt) => (
                    <button
                      key={vt.code}
                      type="button"
                      onClick={async () => {
                        if (!selectedCompanyId) return;
                        const [tpRes, dtRes, perRes] = await Promise.all([
                          fetch(`/api/accounting/submodules?company_id=${selectedCompanyId}&type=third_parties`).then((r) => r.json()).catch(() => ({ items: [] })),
                          fetch(`/api/accounting/submodules?company_id=${selectedCompanyId}&type=document_types`).then((r) => r.json()).catch(() => ({ items: [] })),
                          fetch(`/api/accounting/submodules?company_id=${selectedCompanyId}&type=periods`).then((r) => r.json()).catch(() => ({ items: [] })),
                        ]);
                        const openPeriod = (perRes.items || []).find((p: any) => p.status === 'open') || (perRes.items || [])[0];
                        setGuidedMeta({
                          periodId: openPeriod?.id || '',
                          thirdParties: tpRes.items || [],
                          documentTypes: dtRes.items || [],
                          initialCode: vt.code,
                        });
                        setShowGuidedModal(true);
                      }}
                      style={{ backgroundColor: '#ffffff', color: '#312e81', border: '1px solid #a5b4fc', borderRadius: '8px', padding: '7px 12px', fontSize: '12px', fontWeight: 700, cursor: 'pointer', boxShadow: '0 1px 2px rgba(0,0,0,0.04)' }}
                    >
                      + {vt.code} · {vt.name}
                    </button>
                  ))}
                </div>
              </div>

              <div style={{ ...cardStyle, padding: '20px' }}>
                <h2 style={{ fontSize: '16px', fontWeight: 700 }}>Nuevo Comprobante Contable (Partida Doble)</h2>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '12px', marginTop: '14px' }}>
                  <div>
                    <label style={labelStyle}>Fecha Contable</label>
                    <input type="date" value={voucherDate} onChange={(e) => setVoucherDate(e.target.value)} style={inputStyle} />
                  </div>
                  <div style={{ gridColumn: 'span 2' }}>
                    <label style={labelStyle}>Concepto / Descripción</label>
                    <input
                      type="text"
                      placeholder="Ej: Causación factura de venta o compra"
                      value={voucherConcept}
                      onChange={(e) => setVoucherConcept(e.target.value)}
                      style={inputStyle}
                    />
                  </div>
                </div>

                <div style={{ marginTop: '16px', overflowX: 'auto' }}>
                  <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px' }}>
                    <thead>
                      <tr style={{ backgroundColor: '#f8fafc', borderBottom: '1px solid #e2e8f0', textAlign: 'left' }}>
                        <th style={{ padding: '8px 10px' }}>Cuenta PUC</th>
                        <th style={{ padding: '8px 10px' }}>Detalle</th>
                        <th style={{ padding: '8px 10px', width: '140px' }}>Débito</th>
                        <th style={{ padding: '8px 10px', width: '140px' }}>Crédito</th>
                        <th style={{ padding: '8px 10px', width: '48px' }}></th>
                      </tr>
                    </thead>
                    <tbody>
                      {voucherLines.map((line, idx) => (
                        <tr key={idx} style={{ borderBottom: '1px solid #f1f5f9' }}>
                          <td style={{ padding: '6px 8px' }}>
                            <select
                              value={line.account_id}
                              onChange={(e) => {
                                const next = [...voucherLines];
                                next[idx].account_id = e.target.value;
                                setVoucherLines(next);
                              }}
                              style={inputStyle}
                            >
                              <option value="">Seleccionar cuenta...</option>
                              {movementAccounts.map((a) => (
                                <option key={a.id} value={a.id}>
                                  {a.code} — {a.name}
                                </option>
                              ))}
                            </select>
                          </td>
                          <td style={{ padding: '6px 8px' }}>
                            <input
                              type="text"
                              value={line.description}
                              onChange={(e) => {
                                const next = [...voucherLines];
                                next[idx].description = e.target.value;
                                setVoucherLines(next);
                              }}
                              style={inputStyle}
                            />
                          </td>
                          <td style={{ padding: '6px 8px' }}>
                            <input
                              type="number"
                              min={0}
                              value={line.debit}
                              onChange={(e) => {
                                const next = [...voucherLines];
                                next[idx].debit = Number(e.target.value);
                                setVoucherLines(next);
                              }}
                              style={inputStyle}
                            />
                          </td>
                          <td style={{ padding: '6px 8px' }}>
                            <input
                              type="number"
                              min={0}
                              value={line.credit}
                              onChange={(e) => {
                                const next = [...voucherLines];
                                next[idx].credit = Number(e.target.value);
                                setVoucherLines(next);
                              }}
                              style={inputStyle}
                            />
                          </td>
                          <td style={{ padding: '6px 8px', textAlign: 'center' }}>
                            {voucherLines.length > 2 && (
                              <button
                                type="button"
                                onClick={() => setVoucherLines(voucherLines.filter((_, i) => i !== idx))}
                                style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#ef4444' }}
                              >
                                <Trash2 size={15} />
                              </button>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div style={{ marginTop: '14px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
                  <button
                    type="button"
                    onClick={() => setVoucherLines([...voucherLines, { account_id: '', description: '', debit: 0, credit: 0 }])}
                    style={{
                      padding: '8px 12px',
                      fontSize: '12.5px',
                      fontWeight: 600,
                      borderRadius: '8px',
                      border: '1px solid #cbd5e1',
                      backgroundColor: '#ffffff',
                      cursor: 'pointer',
                    }}
                  >
                    + Agregar línea
                  </button>
                  <div style={{ fontSize: '13.5px', fontWeight: 700, color: Math.abs(sumDebit - sumCredit) < 0.01 && sumDebit > 0 ? '#059669' : '#dc2626' }}>
                    Débitos: ${sumDebit.toLocaleString('es-CO')} | Créditos: ${sumCredit.toLocaleString('es-CO')}
                  </div>
                </div>
              </div>

              <div style={cardStyle}>
                <div style={{ padding: '16px 20px', borderBottom: '1px solid #e2e8f0', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <h3 style={{ fontSize: '15px', fontWeight: 700 }}>Historial de Comprobantes</h3>
                  <button
                    type="button"
                    onClick={async () => {
                      if (!selectedCompanyId) return;
                      const [tpRes, dtRes, perRes] = await Promise.all([
                        fetch(`/api/accounting/submodules?company_id=${selectedCompanyId}&type=third_parties`).then((r) => r.json()).catch(() => ({ items: [] })),
                        fetch(`/api/accounting/submodules?company_id=${selectedCompanyId}&type=document_types`).then((r) => r.json()).catch(() => ({ items: [] })),
                        fetch(`/api/accounting/submodules?company_id=${selectedCompanyId}&type=periods`).then((r) => r.json()).catch(() => ({ items: [] })),
                      ]);
                      const openPeriod = (perRes.items || []).find((p: any) => p.status === 'open') || (perRes.items || [])[0];
                      setGuidedMeta({
                        periodId: openPeriod?.id || '',
                        thirdParties: tpRes.items || [],
                        documentTypes: dtRes.items || [],
                      });
                      setShowGuidedModal(true);
                    }}
                    style={{ backgroundColor: '#4f46e5', color: '#fff', border: 'none', borderRadius: '8px', padding: '8px 14px', fontSize: '12.5px', fontWeight: 700, cursor: 'pointer' }}
                  >
                    + Nuevo Comprobante Guiado (PUC)
                  </button>
                </div>
                {showGuidedModal && selectedCompanyId && (
                  <GuidedVoucherModal
                    companyId={selectedCompanyId}
                    periodId={guidedMeta.periodId}
                    accounts={pucAccounts}
                    thirdParties={guidedMeta.thirdParties}
                    documentTypes={guidedMeta.documentTypes}
                    initialVoucherCode={guidedMeta.initialCode || 'FV'}
                    onClose={() => setShowGuidedModal(false)}
                    onSuccess={() => {
                      setShowGuidedModal(false);
                      fetch(`/api/accounting/vouchers?company_id=${selectedCompanyId}`)
                        .then((r) => r.json())
                        .then((d) => setVouchers(d.vouchers || []));
                    }}
                  />
                )}
                <div style={{ overflowX: 'auto' }}>
                  <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px', textAlign: 'left' }}>
                    <thead>
                      <tr style={{ backgroundColor: '#f8fafc', borderBottom: '1px solid #e2e8f0', color: '#475569', fontSize: '11.5px', textTransform: 'uppercase' }}>
                        <th style={{ padding: '10px 16px' }}>Número</th>
                        <th style={{ padding: '10px 16px' }}>Fecha</th>
                        <th style={{ padding: '10px 16px' }}>Concepto</th>
                        <th style={{ padding: '10px 16px', textAlign: 'right' }}>Débito</th>
                        <th style={{ padding: '10px 16px', textAlign: 'right' }}>Crédito</th>
                        <th style={{ padding: '10px 16px' }}>Estado</th>
                      </tr>
                    </thead>
                    <tbody>
                      {vouchers.map((v) => (
                        <tr key={v.id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                          <td style={{ padding: '10px 16px', fontFamily: 'monospace', fontWeight: 700 }}>{v.voucher_number}</td>
                          <td style={{ padding: '10px 16px' }}>{v.accounting_date}</td>
                          <td style={{ padding: '10px 16px' }}>{v.concept}</td>
                          <td style={{ padding: '10px 16px', textAlign: 'right', fontFamily: 'monospace' }}>
                            ${Number(v.total_debit).toLocaleString('es-CO')}
                          </td>
                          <td style={{ padding: '10px 16px', textAlign: 'right', fontFamily: 'monospace' }}>
                            ${Number(v.total_credit).toLocaleString('es-CO')}
                          </td>
                          <td style={{ padding: '10px 16px', textTransform: 'uppercase', fontSize: '11px', fontWeight: 700 }}>{v.status}</td>
                        </tr>
                      ))}
                      {vouchers.length === 0 && (
                        <tr>
                          <td colSpan={6} style={{ padding: '28px', textAlign: 'center', color: '#64748b' }}>
                            No hay comprobantes registrados aún.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {activeNav === 'general' && (
            <div style={cardStyle}>
              <div style={{ padding: '18px 20px', borderBottom: '1px solid #e2e8f0' }}>
                <h2 style={{ fontSize: '16px', fontWeight: 700, color: '#0f172a' }}>Balance de Prueba</h2>
                <p style={{ fontSize: '12px', color: '#64748b' }}>Calculado en tiempo real desde comprobantes contabilizados (posted)</p>
              </div>
              <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px', textAlign: 'left' }}>
                  <thead>
                    <tr style={{ backgroundColor: '#f8fafc', borderBottom: '1px solid #e2e8f0', color: '#475569', fontSize: '11.5px', textTransform: 'uppercase' }}>
                      <th style={{ padding: '12px 16px' }}>Código</th>
                      <th style={{ padding: '12px 16px' }}>Cuenta</th>
                      <th style={{ padding: '12px 16px', textAlign: 'right' }}>Saldo Anterior</th>
                      <th style={{ padding: '12px 16px', textAlign: 'right' }}>Débitos</th>
                      <th style={{ padding: '12px 16px', textAlign: 'right' }}>Créditos</th>
                      <th style={{ padding: '12px 16px', textAlign: 'right' }}>Saldo Final</th>
                    </tr>
                  </thead>
                  <tbody>
                    {trialBalance.map((row) => (
                      <tr key={row.account_id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                        <td style={{ padding: '10px 16px', fontFamily: 'monospace' }}>{row.code}</td>
                        <td style={{ padding: '10px 16px' }}>{row.name}</td>
                        <td style={{ padding: '10px 16px', textAlign: 'right', fontFamily: 'monospace' }}>
                          {row.previous_balance.toLocaleString('es-CO')}
                        </td>
                        <td style={{ padding: '10px 16px', textAlign: 'right', fontFamily: 'monospace', color: '#1d4ed8' }}>
                          {row.debit_movement.toLocaleString('es-CO')}
                        </td>
                        <td style={{ padding: '10px 16px', textAlign: 'right', fontFamily: 'monospace', color: '#6d28d9' }}>
                          {row.credit_movement.toLocaleString('es-CO')}
                        </td>
                        <td style={{ padding: '10px 16px', textAlign: 'right', fontFamily: 'monospace', fontWeight: 700 }}>
                          {row.final_balance.toLocaleString('es-CO')}
                        </td>
                      </tr>
                    ))}
                    {trialBalance.length === 0 && (
                      <tr>
                        <td colSpan={6} style={{ padding: '32px', textAlign: 'center', color: '#64748b' }}>
                          Sin movimientos contabilizados en el período seleccionado.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {activeNav === 'settings' && (
            <div style={{ ...cardStyle, maxWidth: '760px', padding: '24px' }}>
              <h2 style={{ fontSize: '16px', fontWeight: 700, color: '#0f172a' }}>
                Asistente de Configuración de Empresa Colombiana (SAS)
              </h2>
              <p style={{ fontSize: '12.5px', color: '#64748b', marginTop: '4px' }}>
                Registra una empresa con cálculo automático de Dígito de Verificación DIAN, perfil tributario y PUC Colombia.
              </p>

              <form
                onSubmit={handleCreateCompany}
                style={{
                  marginTop: '20px',
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))',
                  gap: '16px',
                }}
              >
                <div style={{ gridColumn: '1 / -1' }}>
                  <label style={labelStyle}>Razón Social *</label>
                  <input
                    required
                    type="text"
                    placeholder="Ej: BRAINER TEXTIL S.A.S."
                    value={newCompany.razon_social}
                    onChange={(e) => setNewCompany({ ...newCompany, razon_social: e.target.value })}
                    style={inputStyle}
                  />
                </div>

                <div>
                  <label style={labelStyle}>
                    NIT (sin DV) * {computedDv && <span style={{ color: '#1d4ed8' }}>— DV calculado: {computedDv}</span>}
                  </label>
                  <input
                    required
                    type="text"
                    placeholder="900123456"
                    value={newCompany.nit}
                    onChange={(e) => setNewCompany({ ...newCompany, nit: e.target.value })}
                    style={inputStyle}
                  />
                </div>

                <div>
                  <label style={labelStyle}>Actividad CIIU Principal</label>
                  <input
                    type="text"
                    value={newCompany.ciiu_principal}
                    onChange={(e) => setNewCompany({ ...newCompany, ciiu_principal: e.target.value })}
                    style={inputStyle}
                  />
                </div>

                <div>
                  <label style={labelStyle}>Régimen Tributario</label>
                  <select
                    value={newCompany.regimen_tributario}
                    onChange={(e) => setNewCompany({ ...newCompany, regimen_tributario: e.target.value })}
                    style={inputStyle}
                  >
                    <option value="ordinario">Régimen Ordinario</option>
                    <option value="simple">Régimen Simple de Tributación (RST)</option>
                    <option value="especial">Régimen Tributario Especial</option>
                  </select>
                </div>

                <div>
                  <label style={labelStyle}>Grupo de Convergencia NIIF</label>
                  <select
                    value={newCompany.grupo_niif}
                    onChange={(e) => setNewCompany({ ...newCompany, grupo_niif: e.target.value })}
                    style={inputStyle}
                  >
                    <option value="grupo_1">Grupo 1 (NIIF Plenas)</option>
                    <option value="grupo_2">Grupo 2 (NIIF para PYMES)</option>
                    <option value="grupo_3">Grupo 3 (Contabilidad Simplificada)</option>
                  </select>
                </div>

                <div style={{ gridColumn: '1 / -1', display: 'flex', gap: '20px', flexWrap: 'wrap', paddingTop: '4px' }}>
                  <label style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', fontSize: '13.5px', color: '#334155' }}>
                    <input
                      type="checkbox"
                      checked={newCompany.responsable_iva}
                      onChange={(e) => setNewCompany({ ...newCompany, responsable_iva: e.target.checked })}
                    />
                    Responsable de IVA
                  </label>
                  <label style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', fontSize: '13.5px', color: '#334155' }}>
                    <input
                      type="checkbox"
                      checked={newCompany.agente_retenedor_renta}
                      onChange={(e) => setNewCompany({ ...newCompany, agente_retenedor_renta: e.target.checked })}
                    />
                    Agente Retenedor de Renta
                  </label>
                </div>

                <div style={{ gridColumn: '1 / -1', paddingTop: '8px' }}>
                  <button
                    type="submit"
                    disabled={loading}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '8px',
                      padding: '10px 18px',
                      backgroundColor: '#1d4ed8',
                      color: '#ffffff',
                      fontSize: '13.5px',
                      fontWeight: 600,
                      borderRadius: '8px',
                      border: 'none',
                      cursor: 'pointer',
                    }}
                  >
                    <Plus size={16} />
                    Crear Empresa y Cargar PUC Colombia
                  </button>
                </div>
              </form>
            </div>
          )}

          {activeNav === 'einvoicing' && <AlegraIndividualInvoice />}
          {activeNav === 'tax_calendar' && <DianCalendar2027 companyNit={selectedCompany?.nit} />}

          {activeNav === 'voucher_types' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
              <div style={cardStyle}>
                <div style={{ padding: '16px 20px', borderBottom: '1px solid #e2e8f0' }}>
                  <h3 style={{ fontSize: '16px', fontWeight: 700, color: '#0f172a' }}>Catálogo de Comprobantes Contables (PUC Colombia + NIIF)</h3>
                  <p style={{ fontSize: '12.5px', color: '#64748b', marginTop: '4px' }}>
                    Selecciona cualquier comprobante para registrarlo de forma guiada con sus cuentas permitidas y cálculo automático de impuestos.
                  </p>
                </div>
                <div style={{ padding: '20px', display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: '16px' }}>
                  {Object.values(VOUCHER_TYPE_PARAMS).map((vt) => (
                    <div key={vt.code} style={{ border: '1px solid #e2e8f0', borderRadius: '10px', padding: '16px', backgroundColor: '#f8fafc', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: '12px' }}>
                      <div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                          <span style={{ backgroundColor: '#e0e7ff', color: '#3730a3', fontSize: '12px', fontWeight: 800, padding: '3px 8px', borderRadius: '6px', fontFamily: 'monospace' }}>
                            {vt.code}
                          </span>
                          <span style={{ fontSize: '11px', color: '#64748b' }}>Siigo: {vt.siigoDocumentType}</span>
                        </div>
                        <div style={{ fontSize: '14px', fontWeight: 700, color: '#0f172a', marginBottom: '4px' }}>{vt.name}</div>
                        <div style={{ fontSize: '12px', color: '#475569', lineHeight: 1.4 }}>{vt.description}</div>
                        {vt.blockedPrefixes.length > 0 && (
                          <div style={{ marginTop: '8px', fontSize: '11px', color: '#b91c1c' }}>
                            Bloqueadas: {vt.blockedPrefixes.join(', ')}
                          </div>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={async () => {
                          if (!selectedCompanyId) return;
                          const [tpRes, dtRes, perRes] = await Promise.all([
                            fetch(`/api/accounting/submodules?company_id=${selectedCompanyId}&type=third_parties`).then((r) => r.json()).catch(() => ({ items: [] })),
                            fetch(`/api/accounting/submodules?company_id=${selectedCompanyId}&type=document_types`).then((r) => r.json()).catch(() => ({ items: [] })),
                            fetch(`/api/accounting/submodules?company_id=${selectedCompanyId}&type=periods`).then((r) => r.json()).catch(() => ({ items: [] })),
                          ]);
                          const openPeriod = (perRes.items || []).find((p: any) => p.status === 'open') || (perRes.items || [])[0];
                          setGuidedMeta({
                            periodId: openPeriod?.id || '',
                            thirdParties: tpRes.items || [],
                            documentTypes: dtRes.items || [],
                            initialCode: vt.code,
                          });
                          setShowGuidedModal(true);
                        }}
                        style={{ width: '100%', backgroundColor: '#4f46e5', color: '#fff', border: 'none', borderRadius: '8px', padding: '8px 12px', fontSize: '12.5px', fontWeight: 700, cursor: 'pointer' }}
                      >
                        + Registrar {vt.code}
                      </button>
                    </div>
                  ))}
                </div>
              </div>
              {showGuidedModal && selectedCompanyId && (
                <GuidedVoucherModal
                  companyId={selectedCompanyId}
                  periodId={guidedMeta.periodId}
                  accounts={pucAccounts}
                  thirdParties={guidedMeta.thirdParties}
                  documentTypes={guidedMeta.documentTypes}
                  initialVoucherCode={guidedMeta.initialCode || 'FV'}
                  onClose={() => setShowGuidedModal(false)}
                  onSuccess={() => {
                    setShowGuidedModal(false);
                    fetch(`/api/accounting/vouchers?company_id=${selectedCompanyId}`)
                      .then((r) => r.json())
                      .then((d) => setVouchers(d.vouchers || []));
                  }}
                />
              )}
            </div>
          )}

          {!['dashboard', 'puc', 'vouchers', 'voucher_types', 'general', 'einvoicing', 'tax_calendar', 'settings'].includes(activeNav) && (
            <AccountingSubmoduleView
              moduleKey={activeNav}
              moduleLabel={NAV_ITEMS.find((n) => n.key === activeNav)?.label || activeNav}
              companyId={selectedCompanyId}
            />
          )}
        </main>
      </div>
    </div>
  );
}
