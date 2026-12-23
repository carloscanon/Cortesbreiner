'use client';

import { useState, useEffect, useRef } from 'react';
import { supabase } from '@/lib/supabase';
import BrainerHeroBanner, { useBrainer2 } from '@/components/BrainerHeroBanner';
import {
  CreditCard, CheckCircle2, Clock, DollarSign, Users, FileText, Printer,
  Search, X, Loader2, ChevronDown, ChevronUp, AlertCircle, Building2,
  Banknote, Receipt, Calendar, Filter, RefreshCw, TrendingUp, Eye,
  Plus, Trash2, Tag, Percent
} from 'lucide-react';

// â”€â”€ Types â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

export interface DiscountItem {
  id: string;
  motivo: string;
  monto: number;
}

interface Inspection {
  id: string;
  created_at: string;
  closed_at: string | null;
  order_id: string | null;
  sewing_order_id: string | null;
  workshop_name: string;
  items_inspected: number;
  items_approved: number;
  items_rejected: number;
  valor_prenda: number;
  descuento_defectos: number;
  pago_empaque: number;
  valor_pagar: number;
  pago_status: string;
  status: string;
  notes: string;
  lavanderia: number;
  saldos: number;
  costuras: number;
  operator_name: string;
  sewing_orders?: {
    id: string;
    confeccion_code: string;
    created_at?: string;
    status: string;
    products?: { id: string; nombre_producto: string; codigo_referencia?: string; categoria?: string; };
    workshops?: { id: string; nombre_taller: string; responsable?: string; };
    parent_order?: { id: string; client_name?: string; internal_code?: string; created_at?: string; };
  };
  orders?: { id: string; consecutive?: string; internal_code?: string; client_name?: string; brand?: string; created_at?: string; };
}

interface WorkshopGroup {
  workshopId: string;
  workshopName: string;
  responsable: string;
  inspections: Inspection[];
  totalPrendas: number;
  totalBruto: number;
  totalDescuentos: number;
  totalEmpaque: number;
  totalNeto: number;
  customDiscounts?: DiscountItem[];
}

interface Payment {
  id: string;
  created_at: string;
  paid_at: string | null;
  workshop_name: string;
  inspection_ids: string[];
  total_prendas: number;
  total_bruto: number;
  total_descuentos: number;
  total_neto: number;
  metodo_pago: string;
  numero_referencia: string | null;
  observaciones: string | null;
  status: string;
  created_by: string | null;
  paid_by: string | null;
  discounts_breakdown?: DiscountItem[] | null;
}

const METODOS_PAGO = ['Transferencia Bancaria', 'Efectivo', 'Cheque', 'Nequi', 'Daviplata', 'Otro'];

// â”€â”€ Helpers â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

function formatCOP(n: number) {
  return `$${n.toLocaleString('es-CO')}`;
}
function fmtDate(s: string | null) {
  if (!s) return 'â€”';
  return new Date(s).toLocaleDateString('es-CO', { day: '2-digit', month: 'short', year: 'numeric' });
}

// â”€â”€ Printable Receipt â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

function PrintReceipt({ group, paymentRef, metodo, obs, companyName, paymentNumber }: {
  group: WorkshopGroup;
  paymentRef: string;
  metodo: string;
  obs: string;
  companyName: string;
  paymentNumber: string;
}) {
  return (
    <div id="printable-receipt" style={{ fontFamily: 'Arial, sans-serif', fontSize: '11px', color: '#000', padding: '20px', maxWidth: '680px', margin: '0 auto' }}>
      {/* Header */}
      <div style={{ textAlign: 'center', borderBottom: '2.5px solid #000', paddingBottom: '12px', marginBottom: '12px' }}>
        <h1 style={{ fontSize: '18px', fontWeight: '900', margin: 0, textTransform: 'uppercase', letterSpacing: '0.05em' }}>{companyName}</h1>
        <p style={{ margin: '2px 0 0', fontSize: '10px', fontWeight: '700', textTransform: 'uppercase', letterSpacing: '0.08em', color: '#555' }}>Comprobante de Pago a Taller Satélite</p>
        <p style={{ margin: '2px 0 0', fontSize: '10px', color: '#444' }}>No. Comprobante: <strong>{paymentNumber}</strong> | Fecha: <strong>{new Date().toLocaleDateString('es-CO')}</strong></p>
      </div>
      {/* Workshop Info */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px', padding: '8px', background: '#f5f5f5', borderRadius: '4px', marginBottom: '12px' }}>
        <div>
          <p style={{ margin: 0, fontWeight: '800', fontSize: '10px', textTransform: 'uppercase', color: '#555' }}>Taller Satélite</p>
          <p style={{ margin: '2px 0 0', fontWeight: '900', fontSize: '13px' }}>{group.workshopName}</p>
          <p style={{ margin: '1px 0 0', fontSize: '10px' }}>Responsable: {group.responsable || 'â€”'}</p>
        </div>
        <div style={{ textAlign: 'right' }}>
          <p style={{ margin: 0, fontWeight: '800', fontSize: '10px', textTransform: 'uppercase', color: '#555' }}>Método de Pago</p>
          <p style={{ margin: '2px 0 0', fontWeight: '900', fontSize: '12px' }}>{metodo}</p>
          {paymentRef && <p style={{ margin: '1px 0 0', fontSize: '10px' }}>Ref: {paymentRef}</p>}
        </div>
      </div>
      {/* Table */}
      <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '10px', marginBottom: '12px' }}>
        <thead>
          <tr style={{ background: '#000', color: '#fff' }}>
            {['Orden Conf.', 'Cliente', 'Aprobadas', 'Tarifa/Prenda', 'Descuentos', 'Neto'].map(h => (
              <th key={h} style={{ padding: '5px 6px', textAlign: 'left', fontWeight: '800', fontSize: '9px', textTransform: 'uppercase' }}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {group.inspections.map((insp, idx) => (
            <tr key={insp.id} style={{ background: idx % 2 === 0 ? '#fff' : '#f8f8f8', borderBottom: '1px solid #eee' }}>
              <td style={{ padding: '5px 6px', fontWeight: '800' }}>{insp.sewing_orders?.confeccion_code || insp.orders?.internal_code || 'â€”'}</td>
              <td style={{ padding: '5px 6px' }}>{insp.sewing_orders?.parent_order?.client_name || insp.orders?.client_name || 'â€”'}</td>
              <td style={{ padding: '5px 6px', fontWeight: '700', textAlign: 'center' }}>{insp.items_approved}</td>
              <td style={{ padding: '5px 6px', textAlign: 'right' }}>{formatCOP(insp.valor_prenda || 0)}</td>
              <td style={{ padding: '5px 6px', textAlign: 'right', color: '#c00' }}>{formatCOP(insp.descuento_defectos || 0)}</td>
              <td style={{ padding: '5px 6px', fontWeight: '900', textAlign: 'right' }}>{formatCOP(insp.valor_pagar || 0)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {/* Totals */}
      <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: '16px' }}>
        <div style={{ minWidth: '260px', border: '2px solid #000', borderRadius: '4px', overflow: 'hidden' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', padding: '5px 10px', background: '#f5f5f5' }}>
            <span style={{ fontWeight: '700', fontSize: '10px' }}>Total Prendas:</span>
            <span style={{ fontWeight: '900' }}>{group.totalPrendas}</span>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', padding: '5px 10px' }}>
            <span style={{ fontWeight: '700', fontSize: '10px' }}>Subtotal Bruto:</span>
            <span>{formatCOP(group.totalBruto)}</span>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', padding: '5px 10px', background: '#fff0f0' }}>
            <span style={{ fontWeight: '700', fontSize: '10px', color: '#c00' }}>(-) Descuentos Totales:</span>
            <span style={{ color: '#c00', fontWeight: '800' }}>-{formatCOP(group.totalDescuentos)}</span>
          </div>
          {/* Discriminación de Descuentos si existen */}
          {group.customDiscounts && group.customDiscounts.length > 0 && (
            <div style={{ padding: '4px 10px', background: '#fef2f2', borderTop: '1px dashed #fecaca', borderBottom: '1px dashed #fecaca' }}>
              <span style={{ fontSize: '9px', fontWeight: '800', color: '#991b1b', textTransform: 'uppercase', display: 'block', marginBottom: '2px' }}>
                Discriminación de Descuentos:
              </span>
              {group.customDiscounts.map((d, dIdx) => (
                <div key={d.id || dIdx} style={{ display: 'flex', justifyContent: 'space-between', fontSize: '9px', color: '#b91c1c', padding: '1px 0' }}>
                  <span>â€¢ {d.motivo}:</span>
                  <span style={{ fontWeight: '700' }}>-{formatCOP(d.monto)}</span>
                </div>
              ))}
            </div>
          )}
          {group.totalEmpaque > 0 && (
            <div style={{ display: 'flex', justifyContent: 'space-between', padding: '5px 10px', background: '#f0fff0' }}>
              <span style={{ fontWeight: '700', fontSize: '10px', color: '#008' }}>(+) Empaque:</span>
              <span style={{ color: '#008' }}>+{formatCOP(group.totalEmpaque)}</span>
            </div>
          )}
          <div style={{ display: 'flex', justifyContent: 'space-between', padding: '8px 10px', background: '#000', color: '#fff' }}>
            <span style={{ fontWeight: '900', fontSize: '12px', textTransform: 'uppercase' }}>TOTAL NETO A PAGAR:</span>
            <span style={{ fontWeight: '900', fontSize: '13px' }}>{formatCOP(group.totalNeto)}</span>
          </div>
        </div>
      </div>
      {/* Observations */}
      {obs && (
        <div style={{ marginBottom: '14px', padding: '6px 10px', background: '#fffbeb', border: '1px solid #fcd34d', borderRadius: '4px', fontSize: '10px' }}>
          <strong>Observaciones:</strong> {obs}
        </div>
      )}
      {/* Signatures */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '30px', marginTop: '30px' }}>
        {[{ label: 'Empresa', sub: companyName }, { label: 'Taller Satélite', sub: group.workshopName }].map(s => (
          <div key={s.label} style={{ textAlign: 'center' }}>
            <div style={{ borderTop: '1.5px solid #000', paddingTop: '5px' }}>
              <p style={{ margin: 0, fontWeight: '700', fontSize: '10px' }}>Firma y Sello: {s.label}</p>
              <p style={{ margin: '1px 0 0', fontSize: '9px', color: '#555' }}>{s.sub}</p>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

// â”€â”€ Main Component â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

export default function WorkshopPaymentsPage() {
  const breiner2 = useBrainer2();
  // Data
  const [pendingInspections, setPendingInspections] = useState<Inspection[]>([]);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [loading, setLoading] = useState(true);
  const [companyName, setCompanyName] = useState('CORTES BREINER S.A.S.');
  const [currentUser, setCurrentUser] = useState<any>(null);

  // UI State
  const [activeTab, setActiveTab] = useState<'pending' | 'history'>('pending');
  const [searchHistory, setSearchHistory] = useState('');
  const [historyStatus, setHistoryStatus] = useState('all');
  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>({});

  // Modal
  const [showModal, setShowModal] = useState(false);
  const [selectedGroup, setSelectedGroup] = useState<WorkshopGroup | null>(null);
  const [selectedInspectionIds, setSelectedInspectionIds] = useState<string[]>([]);
  const [customDiscounts, setCustomDiscounts] = useState<DiscountItem[]>([]);
  const [newDiscountMotivo, setNewDiscountMotivo] = useState('');
  const [newDiscountMonto, setNewDiscountMonto] = useState('');
  const [metodo, setMetodo] = useState('Transferencia Bancaria');
  const [paymentRef, setPaymentRef] = useState('');
  const [obs, setObs] = useState('');
  const [saving, setSaving] = useState(false);
  const [showPreview, setShowPreview] = useState(false);

  // View payment detail modal
  const [viewingPayment, setViewingPayment] = useState<Payment | null>(null);

  // Modal detalle de prendas por orden
  const [inspectingOrderGarments, setInspectingOrderGarments] = useState<Inspection | null>(null);

  // â”€â”€ Fetch â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  // â”€â”€ Realtime & Subscriptions â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  useEffect(() => {
    fetchAll();
    loadCompany();
    loadUser();

    // Suscripción Realtime para actualizar la pantalla automáticamente al autorizar un pago en Calidad
    const channel = supabase
      .channel('payments_realtime')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'quality_inspections' }, () => {
        fetchAll();
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'workshop_payments' }, () => {
        fetchAll();
      })
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, []);

  const loadUser = async () => {
    const { data: { user } } = await supabase.auth.getUser();
    if (user) {
      const { data: profile } = await supabase.from('profiles').select('full_name').eq('id', user.id).single();
      if (profile) setCurrentUser(profile);
    }
  };

  const loadCompany = async () => {
    const { data } = await supabase.from('company_params').select('value').eq('name', 'company_name').maybeSingle();
    if (data?.value) setCompanyName(data.value);
  };

  const fetchAll = async () => {
    setLoading(true);
    try {
      // 1. Obtener todas las inspecciones con pago_status = 'Autorizado para Pago' usando paginación
      let allInspections: any[] = [];
      let from = 0;
      const step = 1000;
      while (true) {
        const { data, error } = await supabase
          .from('quality_inspections')
          .select(`
            *,
            sewing_orders (
              id, confeccion_code, created_at, status,
              products ( id, nombre_producto, codigo_referencia, categoria ),
              workshops ( id, nombre_taller, responsable ),
              parent_order:orders ( id, client_name, internal_code, created_at )
            ),
            orders ( id, consecutive, internal_code, client_name, brand, created_at )
          `)
          .eq('pago_status', 'Autorizado para Pago')
          .order('created_at', { ascending: false })
          .range(from, from + step - 1);
        if (error) throw error;
        if (data && data.length > 0) {
          allInspections = [...allInspections, ...data];
          from += step;
          if (data.length < step) break;
        } else break;
      }

      // 2. Obtener historial de pagos
      const { data: paymData } = await supabase
        .from('workshop_payments')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(200);

      setPendingInspections(allInspections);
      setPayments(paymData || []);
    } catch (e) { console.error(e); }
    finally { setLoading(false); }
  };

  // â”€â”€ Grouping â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  const grouped: WorkshopGroup[] = (() => {
    const map: Record<string, WorkshopGroup> = {};
    for (const insp of pendingInspections) {
      const ws = insp.sewing_orders?.workshops;
      const key = ws?.id || insp.workshop_name || 'sin-taller';
      const name = ws?.nombre_taller || insp.workshop_name || 'Sin taller';
      const resp = ws?.responsable || '';
      if (!map[key]) {
        map[key] = { workshopId: key, workshopName: name, responsable: resp, inspections: [], totalPrendas: 0, totalBruto: 0, totalDescuentos: 0, totalEmpaque: 0, totalNeto: 0 };
      }
      const g = map[key];
      g.inspections.push(insp);
      g.totalPrendas += insp.items_approved || 0;
      g.totalBruto += (insp.items_approved || 0) * (insp.valor_prenda || 0);
      g.totalDescuentos += insp.descuento_defectos || 0;
      g.totalEmpaque += insp.pago_empaque || 0;
      g.totalNeto += insp.valor_pagar || 0;
    }
    return Object.values(map).sort((a, b) => b.totalNeto - a.totalNeto);
  })();

  // â”€â”€ KPIs â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  const totalPendiente = grouped.reduce((s, g) => s + g.totalNeto, 0);
  const talleresPendientes = grouped.length;
  const thisMonth = new Date().toISOString().slice(0, 7);
  const pagadoMes = payments.filter(p => p.created_at.startsWith(thisMonth) && p.status === 'Pagado').reduce((s, p) => s + (p.total_neto || 0), 0);
  const numPagosMes = payments.filter(p => p.created_at.startsWith(thisMonth) && p.status === 'Pagado').length;

  // Selected orders subset calculations for partial liquidation / plan de pagos
  const activeInspections = selectedGroup
    ? selectedGroup.inspections.filter(i => selectedInspectionIds.includes(i.id))
    : [];
  const selectedPrendas = activeInspections.reduce((s, i) => s + (i.items_approved || 0), 0);
  const selectedBruto = activeInspections.reduce((s, i) => s + ((i.items_approved || 0) * (i.valor_prenda || 0)), 0);
  const selectedDefectos = activeInspections.reduce((s, i) => s + (i.descuento_defectos || 0), 0);
  const selectedCustomDiscountsTotal = customDiscounts.reduce((s, d) => s + (Number(d.monto) || 0), 0);
  const selectedDescuentos = selectedDefectos + selectedCustomDiscountsTotal;
  const selectedEmpaque = activeInspections.reduce((s, i) => s + (i.pago_empaque || 0), 0);
  const baseNeto = activeInspections.reduce((s, i) => s + (i.valor_pagar || 0), 0);
  const selectedNeto = Math.max(0, baseNeto - selectedCustomDiscountsTotal);

  // Lista consolidada de todos los descuentos para la discriminación
  const allDiscountsBreakdown: DiscountItem[] = [
    ...(selectedDefectos > 0 ? [{ id: 'defectos-calidad', motivo: 'Descuento por defectos en inspección de calidad', monto: selectedDefectos }] : []),
    ...customDiscounts
  ];

  const selectedGroupSubset: WorkshopGroup | null = selectedGroup ? {
    ...selectedGroup,
    inspections: activeInspections,
    totalPrendas: selectedPrendas,
    totalBruto: selectedBruto,
    totalDescuentos: selectedDescuentos,
    totalEmpaque: selectedEmpaque,
    totalNeto: selectedNeto,
    customDiscounts: allDiscountsBreakdown
  } : null;

  const handleAddDiscount = () => {
    const motivoTrimmed = newDiscountMotivo.trim();
    const montoNum = parseFloat(newDiscountMonto);
    if (!motivoTrimmed) {
      alert('Ingresa el motivo del descuento (ej: Adelanto de nómina, Faltante de tela, Daño de insumo, etc.).');
      return;
    }
    if (isNaN(montoNum) || montoNum <= 0) {
      alert('Ingresa un monto válido mayor a $0.');
      return;
    }
    const newDisc: DiscountItem = {
      id: `disc-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      motivo: motivoTrimmed,
      monto: montoNum
    };
    setCustomDiscounts(prev => [...prev, newDisc]);
    setNewDiscountMotivo('');
    setNewDiscountMonto('');
  };

  const handleRemoveDiscount = (id: string) => {
    setCustomDiscounts(prev => prev.filter(d => d.id !== id));
  };

  const toggleSelectInspection = (id: string) => {
    setSelectedInspectionIds(prev => 
      prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]
    );
  };

  const toggleSelectAllInspections = () => {
    if (!selectedGroup) return;
    if (selectedInspectionIds.length === selectedGroup.inspections.length) {
      setSelectedInspectionIds([]);
    } else {
      setSelectedInspectionIds(selectedGroup.inspections.map(i => i.id));
    }
  };

  // â”€â”€ Confirm Payment â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  const handleConfirmPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedGroup || saving) return;
    if (activeInspections.length === 0) {
      alert('Debes seleccionar al menos una orden para liquidar.');
      return;
    }
    setSaving(true);
    try {
      const g = selectedGroup;
      const now = new Date().toISOString();
      const payNumber = `PAG-${Date.now().toString().slice(-8)}`;

      // Preparar observaciones con desglose de descuentos si existen
      let finalObs = obs.trim();
      if (allDiscountsBreakdown.length > 0) {
        const discText = allDiscountsBreakdown.map(d => `â€¢ ${d.motivo}: -${formatCOP(d.monto)}`).join('\n');
        const breakdownSection = `[DESCUENTOS APLICADOS]:\n${discText}`;
        finalObs = finalObs ? `${finalObs}\n\n${breakdownSection}` : breakdownSection;
      }

      // 1. Insert workshop_payments for ONLY selected orders
      const { error: insErr } = await supabase.from('workshop_payments').insert({
        paid_at: now,
        workshop_id: g.workshopId !== 'sin-taller' ? g.workshopId : null,
        workshop_name: g.workshopName,
        inspection_ids: activeInspections.map(i => i.id),
        total_prendas: selectedPrendas,
        total_bruto: selectedBruto,
        total_descuentos: selectedDescuentos,
        total_neto: selectedNeto,
        metodo_pago: metodo,
        numero_referencia: paymentRef || null,
        observaciones: finalObs || null,
        status: 'Pagado',
        created_by: currentUser?.full_name || null,
        paid_by: currentUser?.full_name || null,
        payment_number: payNumber
      });
      if (insErr) throw insErr;

      // 2. Update quality_inspections pago_status â†’ 'Pagado' for ONLY selected orders
      const ids = activeInspections.map(i => i.id);
      const { error: updErr } = await supabase
        .from('quality_inspections')
        .update({ pago_status: 'Pagado' })
        .in('id', ids);
      if (updErr) throw updErr;

      const remainingCount = g.inspections.length - activeInspections.length;
      alert(`âœ… Pago registrado correctamente para ${g.workshopName}.\nComprobante No.: ${payNumber}\n${remainingCount > 0 ? `Quedan ${remainingCount} órdenes pendientes por pagar a este taller.` : 'Todas las órdenes de este taller han quedado pagadas.'}`);
      setShowModal(false);
      setShowPreview(false);
      setPaymentRef('');
      setObs('');
      setMetodo('Transferencia Bancaria');
      setSelectedGroup(null);
      setSelectedInspectionIds([]);
      setCustomDiscounts([]);
      setNewDiscountMotivo('');
      setNewDiscountMonto('');
      fetchAll();
    } catch (err: any) {
      alert('Error al registrar pago: ' + err.message);
    } finally {
      setSaving(false);
    }
  };

  // â”€â”€ History filter â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  const filteredHistory = payments.filter(p => {
    const q = searchHistory.toLowerCase();
    const matchSearch = !q || p.workshop_name.toLowerCase().includes(q) || (p.numero_referencia || '').toLowerCase().includes(q);
    const matchStatus = historyStatus === 'all' || p.status === historyStatus;
    return matchSearch && matchStatus;
  });

  // â”€â”€ Print â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  const handlePrint = () => {
    const el = document.getElementById('printable-receipt');
    if (!el) return;
    const w = window.open('', '_blank');
    if (!w) return;
    w.document.write(`
      <html><head><title>Comprobante de Pago</title>
      <style>@media print{body{margin:0;}} body{font-family:Arial,sans-serif;font-size:11px;}</style>
      </head><body>${el.innerHTML}</body></html>`);
    w.document.close();
    w.focus();
    setTimeout(() => { w.print(); w.close(); }, 400);
  };

  // â”€â”€ UI Helper â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  const KPI = ({ icon: Icon, label, value, sub, color }: { icon: any; label: string; value: string; sub?: string; color: string }) => (
    <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem', background: 'white', borderRadius: '16px', padding: '1.5rem', border: `1px solid ${color}20`, boxShadow: `0 4px 20px ${color}15` }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
        <div style={{ width: '44px', height: '44px', borderRadius: '12px', background: `${color}15`, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <Icon size={22} color={color} />
        </div>
      </div>
      <div>
        <p style={{ margin: 0, fontSize: '0.72rem', fontWeight: '800', textTransform: 'uppercase', letterSpacing: '0.06em', color: '#94a3b8' }}>{label}</p>
        <p style={{ margin: '0.25rem 0 0', fontSize: '1.6rem', fontWeight: '950', color: '#0f172a', lineHeight: 1 }}>{value}</p>
        {sub && <p style={{ margin: '0.25rem 0 0', fontSize: '0.72rem', color: '#64748b' }}>{sub}</p>}
      </div>
    </div>
  );

  // â”€â”€ Render â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  return (
    <div className="main-content" style={{ padding: '2rem', backgroundColor: '#f8fafc', minHeight: '100vh' }}>
      {/* Page Header */}
      {breiner2 ? (
        <div style={{ marginBottom: '2rem' }}>
          <BrainerHeroBanner
            title="Pagos a Talleres Satélite"
            subtitle="Liquidación y comprobantes de pago por órdenes de confección aprobadas en calidad"
            icon={<Banknote size={28} />}
            actions={
              <button
                onClick={fetchAll}
                style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', padding: '0.55rem 1.1rem', borderRadius: '10px', border: '1px solid rgba(255,255,255,0.3)', backgroundColor: 'rgba(255,255,255,0.16)', fontSize: '0.8rem', fontWeight: '700', cursor: 'pointer', color: 'white' }}
              >
                <RefreshCw size={15} /> Actualizar
              </button>
            }
          />
        </div>
      ) : (
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '2rem', flexWrap: 'wrap', gap: '1rem' }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', marginBottom: '0.35rem' }}>
              <div style={{ width: '42px', height: '42px', borderRadius: '12px', background: 'linear-gradient(135deg, #B70B50, #80082E)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <CreditCard size={22} color="white" />
              </div>
              <h1 style={{ margin: 0, fontSize: '1.65rem', fontWeight: '950', color: '#0f172a' }}>Pagos a Talleres Satélite</h1>
            </div>
            <p style={{ margin: 0, fontSize: '0.85rem', color: '#64748b' }}>Liquidación y comprobantes de pago por órdenes de confección aprobadas en calidad</p>
          </div>
          <button
            onClick={fetchAll}
            style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', padding: '0.6rem 1.25rem', borderRadius: '10px', border: '1.5px solid #e2e8f0', backgroundColor: 'white', fontSize: '0.8rem', fontWeight: '700', cursor: 'pointer', color: '#475569' }}
          >
            <RefreshCw size={15} /> Actualizar
          </button>
        </div>
      )}

      {/* KPIs */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: '1.25rem', marginBottom: '2rem' }}>
        {[
          { icon: DollarSign, label: 'Total Pendiente de Pago', value: formatCOP(totalPendiente), sub: `${talleresPendientes} taller${talleresPendientes !== 1 ? 'es' : ''} con saldo`, color: '#d97706', bg: 'linear-gradient(135deg, #fffbeb 0%, #fef3c7 100%)' },
          { icon: Users, label: 'Talleres con Liquidación', value: `${talleresPendientes}`, sub: 'Con inspecciones autorizadas', color: '#80082E', bg: 'linear-gradient(135deg, #fdf2f8 0%, #fce7f3 100%)' },
          { icon: TrendingUp, label: 'Pagado este Mes', value: formatCOP(pagadoMes), sub: `${numPagosMes} pago${numPagosMes !== 1 ? 's' : ''} registrado${numPagosMes !== 1 ? 's' : ''}`, color: '#059669', bg: 'linear-gradient(135deg, #ecfdf5 0%, #d1fae5 100%)' },
          { icon: Receipt, label: 'Total Pagos Histórico', value: `${payments.length}`, sub: 'Desde el inicio del sistema', color: '#B70B50', bg: 'linear-gradient(135deg, #fff1f2 0%, #ffe4e6 100%)' }
        ].map((k, idx) => (
          <div key={idx} className="card" style={{
            padding: '1.35rem 1.45rem',
            borderRadius: '18px',
            background: k.bg,
            border: `2px solid ${k.color}45`,
            boxShadow: `0 8px 22px -6px ${k.color}30`,
            display: 'flex',
            alignItems: 'center',
            gap: '1.1rem'
          }}>
            <div style={{
              width: '54px',
              height: '54px',
              borderRadius: '15px',
              backgroundColor: k.color,
              color: 'white',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
              boxShadow: `0 6px 16px ${k.color}45`
            }}>
              <k.icon size={26} />
            </div>
            <div style={{ minWidth: 0, flex: 1 }}>
              <span style={{ display: 'block', fontSize: '0.68rem', fontWeight: '800', color: '#475569', textTransform: 'uppercase', letterSpacing: '0.04em' }}>{k.label}</span>
              <h3 style={{ fontSize: '1.65rem', fontWeight: '950', margin: '0.15rem 0', color: k.color, lineHeight: 1.08, wordBreak: 'break-word' }}>{k.value}</h3>
              <p style={{ fontSize: '0.72rem', color: '#334155', margin: 0, fontWeight: '700' }}>{k.sub}</p>
            </div>
          </div>
        ))}
      </div>

      {/* Tabs */}
      <div style={{ display: 'flex', gap: '0.5rem', marginBottom: '1.5rem', borderBottom: '2px solid #e2e8f0', paddingBottom: '0' }}>
        {[{ key: 'pending', label: 'â³ Pendientes de Pago', count: grouped.length }, { key: 'history', label: 'âœ… Historial de Pagos', count: payments.length }].map(t => (
          <button
            key={t.key}
            onClick={() => setActiveTab(t.key as any)}
            style={{
              padding: '0.75rem 1.5rem',
              fontSize: '0.82rem',
              fontWeight: '800',
              border: 'none',
              background: 'transparent',
              cursor: 'pointer',
              borderBottom: activeTab === t.key ? '3px solid #B70B50' : '3px solid transparent',
              color: activeTab === t.key ? '#B70B50' : '#64748b',
              display: 'flex',
              alignItems: 'center',
              gap: '0.5rem',
              marginBottom: '-2px',
              transition: 'all 0.15s'
            }}
          >
            {t.label}
            <span style={{ padding: '0.1rem 0.5rem', borderRadius: '999px', backgroundColor: activeTab === t.key ? '#fce7f3' : '#f1f5f9', color: activeTab === t.key ? '#B70B50' : '#64748b', fontSize: '0.7rem', fontWeight: '900' }}>{t.count}</span>
          </button>
        ))}
      </div>

      {/* Loading */}
      {loading && (
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '5rem' }}>
          <Loader2 size={36} className="animate-spin" color="#B70B50" />
        </div>
      )}

      {/* â”€â”€ PENDING TAB â”€â”€ */}
      {!loading && activeTab === 'pending' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
          {grouped.length === 0 ? (
            <div className="card" style={{ textAlign: 'center', padding: '4rem', borderRadius: '16px' }}>
              <CheckCircle2 size={52} color="#10b981" style={{ margin: '0 auto 1rem' }} />
              <h3 style={{ margin: 0, fontWeight: '900', color: '#0f172a' }}>Todo al día</h3>
              <p style={{ margin: '0.5rem 0 0', color: '#64748b', fontSize: '0.875rem' }}>No hay inspecciones pendientes de pago en este momento.</p>
            </div>
          ) : grouped.map(g => {
            const isOpen = !!expandedGroups[g.workshopId];
            return (
              <div key={g.workshopId} className="card" style={{ borderRadius: '18px', overflow: 'hidden', padding: 0, border: '1px solid #e2e8f0', boxShadow: '0 4px 24px rgba(0,0,0,0.06)' }}>
                {/* Card Header */}
                <div style={{ padding: '1.5rem 1.75rem', background: 'linear-gradient(135deg, #faf5ff, #f5f3ff)', borderBottom: isOpen ? '1px solid #e2e8f0' : 'none', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
                    <div style={{ width: '48px', height: '48px', borderRadius: '14px', background: 'linear-gradient(135deg, #B70B50, #80082E)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, boxShadow: '0 4px 12px rgba(124,58,237,0.3)' }}>
                      <Building2 size={22} color="white" />
                    </div>
                    <div>
                      <h3 style={{ margin: 0, fontWeight: '950', fontSize: '1.1rem', color: '#0f172a' }}>{g.workshopName}</h3>
                      <p style={{ margin: '2px 0 0', fontSize: '0.75rem', color: '#64748b', fontWeight: '600' }}>
                        {g.responsable && `Resp: ${g.responsable} · `}
                        {g.inspections.length} orden{g.inspections.length !== 1 ? 'es' : ''} · {g.totalPrendas} prendas aprobadas
                      </p>
                    </div>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
                    {/* Mini breakdown */}
                    <div style={{ display: 'flex', gap: '1.5rem', flexWrap: 'wrap' }}>
                      <div style={{ textAlign: 'right' }}>
                        <p style={{ margin: 0, fontSize: '0.65rem', fontWeight: '800', textTransform: 'uppercase', color: '#94a3b8' }}>Bruto</p>
                        <p style={{ margin: 0, fontWeight: '800', fontSize: '0.9rem', color: '#475569' }}>{formatCOP(g.totalBruto)}</p>
                      </div>
                      <div style={{ textAlign: 'right' }}>
                        <p style={{ margin: 0, fontSize: '0.65rem', fontWeight: '800', textTransform: 'uppercase', color: '#94a3b8' }}>Descuentos</p>
                        <p style={{ margin: 0, fontWeight: '800', fontSize: '0.9rem', color: '#ef4444' }}>-{formatCOP(g.totalDescuentos)}</p>
                      </div>
                      <div style={{ textAlign: 'right' }}>
                        <p style={{ margin: 0, fontSize: '0.65rem', fontWeight: '800', textTransform: 'uppercase', color: '#94a3b8' }}>Neto a Pagar</p>
                        <p style={{ margin: 0, fontWeight: '950', fontSize: '1.25rem', color: '#B70B50' }}>{formatCOP(g.totalNeto)}</p>
                      </div>
                    </div>
                    <button
                      onClick={() => {
                        setSelectedGroup(g);
                        setSelectedInspectionIds(g.inspections.map(i => i.id));
                        setCustomDiscounts([]);
                        setNewDiscountMotivo('');
                        setNewDiscountMonto('');
                        setShowModal(true);
                        setShowPreview(false);
                      }}
                      style={{ padding: '0.65rem 1.4rem', borderRadius: '10px', backgroundColor: '#B70B50', color: 'white', border: 'none', fontSize: '0.8rem', fontWeight: '900', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '0.5rem', boxShadow: '0 4px 12px rgba(124,58,237,0.3)', whiteSpace: 'nowrap', transition: 'all 0.2s' }}
                      onMouseEnter={e => (e.currentTarget.style.backgroundColor = '#80082E')}
                      onMouseLeave={e => (e.currentTarget.style.backgroundColor = '#B70B50')}
                    >
                      <CreditCard size={15} /> Generar Liquidación
                    </button>
                    <button
                      onClick={() => setExpandedGroups(prev => ({ ...prev, [g.workshopId]: !prev[g.workshopId] }))}
                      style={{ width: '36px', height: '36px', borderRadius: '8px', border: '1.5px solid #e2e8f0', background: 'white', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}
                    >
                      {isOpen ? <ChevronUp size={16} color="#475569" /> : <ChevronDown size={16} color="#475569" />}
                    </button>
                  </div>
                </div>
                {/* Expandable orders table */}
                {isOpen && (
                  <div style={{ overflowX: 'auto' }}>
                    <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.78rem' }}>
                      <thead>
                        <tr style={{ background: '#f8fafc', borderBottom: '1.5px solid #e2e8f0' }}>
                          {['Orden Confección', 'Fecha Orden', 'Prenda / Producto', 'Aprobadas', 'Rechazadas', 'Tarifa/Prenda', 'Descuento', 'Empaque', 'Neto', 'Detalle'].map(h => (
                            <th key={h} style={{ padding: '0.75rem 1rem', fontWeight: '900', fontSize: '0.67rem', textTransform: 'uppercase', color: '#64748b', textAlign: h === 'Neto' || h === 'Tarifa/Prenda' || h === 'Descuento' || h === 'Empaque' ? 'right' : h === 'Aprobadas' || h === 'Rechazadas' || h === 'Fecha Orden' || h === 'Detalle' ? 'center' : 'left' }}>{h}</th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {g.inspections.map((insp, idx) => {
                          const rawDate = insp.sewing_orders?.created_at || insp.orders?.created_at || insp.created_at;
                          const formattedOrderDate = rawDate ? new Date(rawDate).toLocaleDateString('es-CO', { day: '2-digit', month: '2-digit', year: 'numeric' }) : 'â€”';
                          const prodName = insp.sewing_orders?.products?.nombre_producto || insp.sewing_orders?.parent_order?.client_name || insp.orders?.client_name || 'Prenda Confección';
                          const prodCat = insp.sewing_orders?.products?.categoria ? ` (${insp.sewing_orders.products.categoria})` : '';

                          return (
                            <tr key={insp.id} style={{ borderBottom: '1px solid #f1f5f9', background: idx % 2 === 0 ? 'white' : '#fafafa' }}>
                              <td style={{ padding: '0.85rem 1rem', fontWeight: '900', color: '#B70B50', whiteSpace: 'nowrap' }}>
                                {insp.sewing_orders?.confeccion_code || insp.orders?.internal_code || 'â€”'}
                              </td>
                              <td style={{ padding: '0.85rem 1rem', textAlign: 'center', color: '#475569', fontSize: '0.75rem', whiteSpace: 'nowrap' }}>
                                {formattedOrderDate}
                              </td>
                              <td style={{ padding: '0.85rem 1rem' }}>
                                <div style={{ fontWeight: '700', color: '#0f172a' }}>{prodName}{prodCat}</div>
                              </td>
                              <td style={{ padding: '0.85rem 1rem', textAlign: 'center' }}>
                                <span style={{ fontWeight: '900', fontSize: '0.95rem', color: '#10b981' }}>{insp.items_approved}</span>
                              </td>
                              <td style={{ padding: '0.85rem 1rem', textAlign: 'center' }}>
                                <span style={{ fontWeight: '700', color: insp.items_rejected > 0 ? '#ef4444' : '#94a3b8' }}>{insp.items_rejected}</span>
                              </td>
                              <td style={{ padding: '0.85rem 1rem', textAlign: 'right', fontWeight: '700' }}>{formatCOP(insp.valor_prenda || 0)}</td>
                              <td style={{ padding: '0.85rem 1rem', textAlign: 'right', color: '#ef4444', fontWeight: '700' }}>
                                {insp.descuento_defectos > 0 ? `-${formatCOP(insp.descuento_defectos)}` : 'â€”'}
                              </td>
                              <td style={{ padding: '0.85rem 1rem', textAlign: 'right', color: '#10b981', fontWeight: '700' }}>
                                {insp.pago_empaque > 0 ? `+${formatCOP(insp.pago_empaque)}` : 'â€”'}
                              </td>
                              <td style={{ padding: '0.85rem 1rem', textAlign: 'right', fontWeight: '950', fontSize: '0.95rem', color: '#0f172a' }}>
                                {formatCOP(insp.valor_pagar || 0)}
                              </td>
                              <td style={{ padding: '0.85rem 1rem', textAlign: 'center' }}>
                                <button
                                  type="button"
                                  onClick={() => setInspectingOrderGarments(insp)}
                                  style={{
                                    border: '1px solid #fbcfe8',
                                    backgroundColor: '#fce7f3',
                                    color: '#80082E',
                                    padding: '0.3rem 0.6rem',
                                    borderRadius: '6px',
                                    fontSize: '0.72rem',
                                    fontWeight: '800',
                                    cursor: 'pointer',
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: '0.25rem'
                                  }}
                                >
                                  <Eye size={12} /> Ver Prenda
                                </button>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                      <tfoot>
                        <tr style={{ background: 'linear-gradient(135deg, #faf5ff, #fce7f3)', borderTop: '2px solid #B70B50' }}>
                          <td colSpan={3} style={{ padding: '0.85rem 1rem', fontWeight: '900', fontSize: '0.8rem', textTransform: 'uppercase', color: '#B70B50' }}>TOTALES</td>
                          <td style={{ padding: '0.85rem 1rem', textAlign: 'center', fontWeight: '950', color: '#10b981', fontSize: '0.95rem' }}>{g.totalPrendas}</td>
                          <td />
                          <td style={{ padding: '0.85rem 1rem', textAlign: 'right', fontWeight: '950' }}>{formatCOP(g.totalBruto)}</td>
                          <td style={{ padding: '0.85rem 1rem', textAlign: 'right', fontWeight: '950', color: '#ef4444' }}>-{formatCOP(g.totalDescuentos)}</td>
                          <td style={{ padding: '0.85rem 1rem', textAlign: 'right', fontWeight: '950', color: '#10b981' }}>+{formatCOP(g.totalEmpaque)}</td>
                          <td style={{ padding: '0.85rem 1rem', textAlign: 'right', fontWeight: '950', fontSize: '1.05rem', color: '#B70B50' }}>{formatCOP(g.totalNeto)}</td>
                          <td />
                        </tr>
                      </tfoot>
                    </table>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* â”€â”€ HISTORY TAB â”€â”€ */}
      {!loading && activeTab === 'history' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
          {/* Filters */}
          <div className="card" style={{ padding: '1rem 1.5rem', borderRadius: '14px', display: 'flex', gap: '1rem', flexWrap: 'wrap', alignItems: 'center' }}>
            <div style={{ position: 'relative', flex: 1, minWidth: '200px' }}>
              <Search size={15} style={{ position: 'absolute', left: '0.75rem', top: '50%', transform: 'translateY(-50%)', color: '#94a3b8' }} />
              <input
                type="text"
                placeholder="Buscar por taller o referencia..."
                value={searchHistory}
                onChange={e => setSearchHistory(e.target.value)}
                style={{ width: '100%', padding: '0.6rem 0.75rem 0.6rem 2.25rem', borderRadius: '8px', border: '1.5px solid #e2e8f0', fontSize: '0.83rem', outline: 'none' }}
              />
            </div>
            <div style={{ display: 'flex', gap: '0.5rem' }}>
              {['all', 'Pagado', 'Anulado'].map(s => (
                <button key={s} onClick={() => setHistoryStatus(s)}
                  style={{ padding: '0.5rem 1rem', borderRadius: '8px', border: '1.5px solid #e2e8f0', fontSize: '0.75rem', fontWeight: '800', backgroundColor: historyStatus === s ? '#B70B50' : 'white', color: historyStatus === s ? 'white' : '#475569', cursor: 'pointer' }}>
                  {s === 'all' ? 'Todos' : s}
                </button>
              ))}
            </div>
          </div>

          <div className="card" style={{ padding: 0, borderRadius: '16px', overflow: 'hidden' }}>
            {filteredHistory.length === 0 ? (
              <div style={{ padding: '4rem', textAlign: 'center', color: '#94a3b8' }}>
                <Receipt size={40} style={{ margin: '0 auto 1rem', opacity: 0.3 }} />
                <p style={{ fontWeight: '700' }}>No hay pagos registrados aún.</p>
              </div>
            ) : (
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.8rem' }}>
                <thead>
                  <tr style={{ background: '#f8fafc', borderBottom: '2px solid #e2e8f0' }}>
                    {['Fecha', 'Taller', 'Prendas', 'Bruto', 'Descuentos', 'Neto', 'Método', 'Referencia', 'Estado', 'Acciones'].map(h => (
                      <th key={h} style={{ padding: '0.875rem 1rem', fontSize: '0.67rem', fontWeight: '900', textTransform: 'uppercase', color: '#64748b', textAlign: 'left' }}>{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {filteredHistory.map((p, idx) => (
                    <tr key={p.id} style={{ borderBottom: '1px solid #f1f5f9', background: idx % 2 === 0 ? 'white' : '#fafafa' }}>
                      <td style={{ padding: '0.875rem 1rem', fontWeight: '700', color: '#475569', whiteSpace: 'nowrap' }}>
                        {fmtDate(p.paid_at || p.created_at)}
                      </td>
                      <td style={{ padding: '0.875rem 1rem', fontWeight: '800', color: '#0f172a' }}>{p.workshop_name}</td>
                      <td style={{ padding: '0.875rem 1rem', textAlign: 'center', fontWeight: '800', color: '#B70B50' }}>{p.total_prendas}</td>
                      <td style={{ padding: '0.875rem 1rem', color: '#475569' }}>{formatCOP(p.total_bruto)}</td>
                      <td style={{ padding: '0.875rem 1rem', color: '#ef4444' }}>-{formatCOP(p.total_descuentos)}</td>
                      <td style={{ padding: '0.875rem 1rem', fontWeight: '950', color: '#10b981', fontSize: '0.9rem' }}>{formatCOP(p.total_neto)}</td>
                      <td style={{ padding: '0.875rem 1rem' }}>{p.metodo_pago}</td>
                      <td style={{ padding: '0.875rem 1rem', color: '#64748b', fontSize: '0.75rem', fontFamily: 'monospace' }}>{p.numero_referencia || 'â€”'}</td>
                      <td style={{ padding: '0.875rem 1rem' }}>
                        <span style={{
                          padding: '0.25rem 0.65rem', borderRadius: '999px', fontSize: '0.68rem', fontWeight: '900',
                          backgroundColor: p.status === 'Pagado' ? '#dcfce7' : p.status === 'Anulado' ? '#fee2e2' : '#fef3c7',
                          color: p.status === 'Pagado' ? '#166534' : p.status === 'Anulado' ? '#991b1b' : '#92400e'
                        }}>
                          {p.status}
                        </span>
                      </td>
                      <td style={{ padding: '0.875rem 1rem' }}>
                        <button
                          onClick={() => setViewingPayment(p)}
                          style={{ padding: '0.35rem 0.75rem', borderRadius: '6px', border: '1.5px solid #e2e8f0', background: 'white', fontSize: '0.72rem', fontWeight: '700', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '0.35rem', color: '#475569' }}
                        >
                          <Eye size={13} /> Ver
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}

      {/* â”€â”€ LIQUIDATION MODAL â”€â”€ */}
      {showModal && selectedGroup && (
        <div style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(15,23,42,0.75)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 2000, backdropFilter: 'blur(8px)', padding: '1rem' }}>
          <div className="card" style={{ width: '100%', maxWidth: '680px', maxHeight: '90vh', overflowY: 'auto', padding: 0, borderRadius: '20px', boxShadow: '0 25px 60px rgba(0,0,0,0.25)' }}>
            {/* Modal Header */}
            <div style={{ padding: '1.5rem 2rem', borderBottom: '1px solid #f1f5f9', display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: 'linear-gradient(135deg, #faf5ff, white)' }}>
              <div>
                <h3 style={{ margin: 0, fontWeight: '950', fontSize: '1.2rem', color: '#0f172a' }}>ðŸ’³ Generar Liquidación de Pago</h3>
                <p style={{ margin: '2px 0 0', fontSize: '0.78rem', color: '#B70B50', fontWeight: '700' }}>{selectedGroup.workshopName}</p>
              </div>
              <button onClick={() => { setShowModal(false); setShowPreview(false); }} style={{ border: 'none', background: 'transparent', cursor: 'pointer', color: '#64748b' }}>
                <X size={22} />
              </button>
            </div>

            {/* Toggle between form and preview */}
            <div style={{ display: 'flex', gap: '0', borderBottom: '1px solid #f1f5f9' }}>
              {[{ key: false, label: 'ðŸ“‹ Detalle y Pago' }, { key: true, label: 'ðŸ–¨ï¸ Vista Previa Comprobante' }].map(t => (
                <button key={String(t.key)} onClick={() => setShowPreview(t.key)}
                  style={{ flex: 1, padding: '0.75rem', fontSize: '0.8rem', fontWeight: '800', border: 'none', background: showPreview === t.key ? '#fce7f3' : 'white', color: showPreview === t.key ? '#B70B50' : '#64748b', cursor: 'pointer', borderBottom: showPreview === t.key ? '3px solid #B70B50' : '3px solid transparent', transition: 'all 0.15s' }}>
                  {t.label}
                </button>
              ))}
            </div>

            {!showPreview ? (
              <form onSubmit={handleConfirmPayment} style={{ padding: '1.5rem 2rem', display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
                {/* Selector de órdenes / Plan de Pagos */}
                <div style={{ background: '#f8fafc', padding: '0.85rem 1rem', borderRadius: '12px', border: '1px solid #e2e8f0' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.65rem' }}>
                    <div>
                      <span style={{ fontSize: '0.8rem', fontWeight: '900', color: '#0f172a' }}>Plan de Pagos: Seleccionar Ã“rdenes a Liquidar</span>
                      <p style={{ margin: 0, fontSize: '0.72rem', color: '#64748b' }}>
                        {activeInspections.length} de {selectedGroup.inspections.length} órdenes seleccionadas para este pago
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={toggleSelectAllInspections}
                      style={{ fontSize: '0.72rem', fontWeight: '800', color: '#B70B50', background: 'white', border: '1px solid #fbcfe8', padding: '0.35rem 0.65rem', borderRadius: '6px', cursor: 'pointer' }}
                    >
                      {selectedInspectionIds.length === selectedGroup.inspections.length ? 'Deseleccionar todas' : 'Seleccionar todas'}
                    </button>
                  </div>

                  {/* Mini orders table with Checkboxes */}
                  <div style={{ border: '1px solid #e2e8f0', borderRadius: '8px', overflow: 'hidden', maxHeight: '180px', overflowY: 'auto', background: 'white' }}>
                    <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.75rem' }}>
                      <thead>
                        <tr style={{ background: '#f1f5f9', borderBottom: '1px solid #e2e8f0', position: 'sticky', top: 0 }}>
                          <th style={{ padding: '0.5rem 0.6rem', width: '36px', textAlign: 'center' }}>
                            <input
                              type="checkbox"
                              checked={selectedGroup.inspections.length > 0 && selectedInspectionIds.length === selectedGroup.inspections.length}
                              onChange={toggleSelectAllInspections}
                              style={{ cursor: 'pointer' }}
                            />
                          </th>
                          {['Orden', 'Fecha Orden', 'Prenda / Referencia', 'Prendas', 'Tarifa', 'Descuento', 'Neto', 'Detalle'].map(h => (
                            <th key={h} style={{ padding: '0.5rem 0.6rem', fontWeight: '800', color: '#64748b', fontSize: '0.65rem', textTransform: 'uppercase', textAlign: h === 'Neto' || h === 'Tarifa' || h === 'Descuento' ? 'right' : h === 'Prendas' || h === 'Fecha Orden' || h === 'Detalle' ? 'center' : 'left' }}>{h}</th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {selectedGroup.inspections.map(insp => {
                          const isChecked = selectedInspectionIds.includes(insp.id);
                          const rawDate = insp.sewing_orders?.created_at || insp.orders?.created_at || insp.created_at;
                          const formattedOrderDate = rawDate ? new Date(rawDate).toLocaleDateString('es-CO', { day: '2-digit', month: '2-digit', year: 'numeric' }) : 'â€”';
                          const prodName = insp.sewing_orders?.products?.nombre_producto || insp.sewing_orders?.parent_order?.client_name || insp.orders?.client_name || 'Prenda Confección';
                          const prodCat = insp.sewing_orders?.products?.categoria ? ` (${insp.sewing_orders.products.categoria})` : '';

                          return (
                            <tr
                              key={insp.id}
                              onClick={() => toggleSelectInspection(insp.id)}
                              style={{
                                borderBottom: '1px solid #f1f5f9',
                                cursor: 'pointer',
                                background: isChecked ? '#f5f3ff' : 'white',
                                transition: 'background 0.15s'
                              }}
                            >
                              <td style={{ padding: '0.5rem 0.6rem', textAlign: 'center' }} onClick={e => e.stopPropagation()}>
                                <input
                                  type="checkbox"
                                  checked={isChecked}
                                  onChange={() => toggleSelectInspection(insp.id)}
                                  style={{ cursor: 'pointer' }}
                                />
                              </td>
                              <td style={{ padding: '0.5rem 0.6rem', fontWeight: '800', color: isChecked ? '#B70B50' : '#64748b', whiteSpace: 'nowrap' }}>
                                {insp.sewing_orders?.confeccion_code || insp.orders?.internal_code || 'â€”'}
                              </td>
                              <td style={{ padding: '0.5rem 0.6rem', textAlign: 'center', color: '#475569', fontSize: '0.72rem', whiteSpace: 'nowrap' }}>
                                {formattedOrderDate}
                              </td>
                              <td style={{ padding: '0.5rem 0.6rem', color: '#0f172a', fontWeight: '600', maxWidth: '140px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={`${prodName}${prodCat}`}>
                                {prodName}
                              </td>
                              <td style={{ padding: '0.5rem 0.6rem', textAlign: 'center', fontWeight: '700', color: isChecked ? '#10b981' : '#64748b' }}>
                                {insp.items_approved}
                              </td>
                              <td style={{ padding: '0.5rem 0.6rem', textAlign: 'right', color: '#64748b' }}>
                                {formatCOP(insp.valor_prenda || 0)}
                              </td>
                              <td style={{ padding: '0.5rem 0.6rem', textAlign: 'right', color: insp.descuento_defectos > 0 ? '#ef4444' : '#94a3b8' }}>
                                {insp.descuento_defectos > 0 ? `-${formatCOP(insp.descuento_defectos)}` : 'â€”'}
                              </td>
                              <td style={{ padding: '0.5rem 0.6rem', textAlign: 'right', fontWeight: '950', color: isChecked ? '#0f172a' : '#94a3b8' }}>
                                {formatCOP(insp.valor_pagar || 0)}
                              </td>
                              <td style={{ padding: '0.5rem 0.6rem', textAlign: 'center' }} onClick={e => e.stopPropagation()}>
                                <button
                                  type="button"
                                  onClick={() => setInspectingOrderGarments(insp)}
                                  title="Ver detalle del tipo de prendas de esta orden"
                                  style={{
                                    border: '1px solid #fbcfe8',
                                    backgroundColor: '#fce7f3',
                                    color: '#80082E',
                                    padding: '0.2rem 0.45rem',
                                    borderRadius: '6px',
                                    fontSize: '0.68rem',
                                    fontWeight: '800',
                                    cursor: 'pointer',
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: '0.2rem'
                                  }}
                                >
                                  <Eye size={11} /> Ver Prenda
                                </button>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                  {activeInspections.length === 0 && (
                    <p style={{ margin: '0.4rem 0 0', fontSize: '0.72rem', color: '#ef4444', fontWeight: '700' }}>
                      âš ï¸ Debe marcar al menos una orden para generar la liquidación. Las órdenes no seleccionadas permanecerán pendientes para próximos pagos.
                    </p>
                  )}
                </div>

                {/* â”€â”€ DISCRIMINACIÃ“N Y GESTIÃ“N DE DESCUENTOS â”€â”€ */}
                <div style={{ background: '#fff5f5', border: '1.5px solid #fed7aa', borderRadius: '14px', padding: '1rem', display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                      <div style={{ padding: '0.35rem', borderRadius: '8px', background: '#fee2e2', color: '#dc2626' }}>
                        <Tag size={16} />
                      </div>
                      <div>
                        <span style={{ fontSize: '0.82rem', fontWeight: '900', color: '#991b1b', textTransform: 'uppercase', letterSpacing: '0.02em' }}>
                          Discriminación de Descuentos
                        </span>
                        <p style={{ margin: 0, fontSize: '0.7rem', color: '#7f1d1d' }}>
                          Agrega deducciones detalladas (anticipos, faltantes, arreglos, insumos o préstamos)
                        </p>
                      </div>
                    </div>
                    {selectedDescuentos > 0 && (
                      <span style={{ fontSize: '0.85rem', fontWeight: '950', color: '#dc2626', background: '#fee2e2', padding: '0.2rem 0.6rem', borderRadius: '8px' }}>
                        Total Descuentos: -{formatCOP(selectedDescuentos)}
                      </span>
                    )}
                  </div>

                  {/* Lista de descuentos discriminados */}
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem' }}>
                    {/* Descuento automático de calidad por defectos si aplica */}
                    {selectedDefectos > 0 && (
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: 'white', padding: '0.55rem 0.85rem', borderRadius: '8px', border: '1px solid #fecaca' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                          <span style={{ fontSize: '0.72rem', fontWeight: '800', background: '#fef2f2', color: '#b91c1c', padding: '0.15rem 0.45rem', borderRadius: '4px' }}>
                            Calidad
                          </span>
                          <span style={{ fontSize: '0.78rem', color: '#334155', fontWeight: '700' }}>
                            Descuento por prendas rechazadas / defectos en confección
                          </span>
                        </div>
                        <span style={{ fontSize: '0.85rem', fontWeight: '900', color: '#dc2626' }}>
                          -{formatCOP(selectedDefectos)}
                        </span>
                      </div>
                    )}

                    {/* Descuentos personalizados adicionales agregados */}
                    {customDiscounts.map((disc, idx) => (
                      <div key={disc.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: 'white', padding: '0.55rem 0.85rem', borderRadius: '8px', border: '1px solid #fed7aa', boxShadow: '0 1px 3px rgba(0,0,0,0.03)' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                          <span style={{ fontSize: '0.72rem', fontWeight: '800', background: '#fff7ed', color: '#c2410c', padding: '0.15rem 0.45rem', borderRadius: '4px' }}>
                            #{idx + 1}
                          </span>
                          <span style={{ fontSize: '0.82rem', color: '#1e293b', fontWeight: '800' }}>
                            {disc.motivo}
                          </span>
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                          <span style={{ fontSize: '0.88rem', fontWeight: '950', color: '#dc2626' }}>
                            -{formatCOP(disc.monto)}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleRemoveDiscount(disc.id)}
                            title="Eliminar este descuento"
                            style={{ border: 'none', background: '#fee2e2', color: '#dc2626', width: '26px', height: '26px', borderRadius: '6px', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', transition: 'all 0.15s' }}
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                      </div>
                    ))}

                    {allDiscountsBreakdown.length === 0 && (
                      <div style={{ textAlign: 'center', padding: '0.75rem', background: 'rgba(255,255,255,0.6)', borderRadius: '8px', border: '1px dashed #fca5a5', color: '#991b1b', fontSize: '0.75rem' }}>
                        No hay descuentos aplicados a esta liquidación. Puedes agregar uno o más descuentos a continuación si corresponde.
                      </div>
                    )}
                  </div>

                  {/* Formulario para añadir un nuevo descuento */}
                  <div style={{ display: 'grid', gridTemplateColumns: '1.6fr 1fr auto', gap: '0.5rem', alignItems: 'center', background: 'white', padding: '0.65rem', borderRadius: '10px', border: '1px solid #fed7aa' }}>
                    <input
                      type="text"
                      placeholder="Motivo del descuento (ej: Adelanto, Hilos, Faltante...)"
                      value={newDiscountMotivo}
                      onChange={e => setNewDiscountMotivo(e.target.value)}
                      style={{ width: '100%', padding: '0.45rem 0.65rem', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '0.78rem', outline: 'none' }}
                      onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); handleAddDiscount(); } }}
                    />
                    <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
                      <span style={{ position: 'absolute', left: '0.6rem', fontSize: '0.75rem', fontWeight: '800', color: '#64748b' }}>$</span>
                      <input
                        type="number"
                        placeholder="Monto"
                        min="0"
                        step="100"
                        value={newDiscountMonto}
                        onChange={e => setNewDiscountMonto(e.target.value)}
                        style={{ width: '100%', padding: '0.45rem 0.65rem 0.45rem 1.4rem', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '0.78rem', outline: 'none' }}
                        onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); handleAddDiscount(); } }}
                      />
                    </div>
                    <button
                      type="button"
                      onClick={handleAddDiscount}
                      style={{ padding: '0.45rem 0.85rem', borderRadius: '6px', border: 'none', background: '#dc2626', color: 'white', fontSize: '0.75rem', fontWeight: '800', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '0.35rem', whiteSpace: 'nowrap' }}
                    >
                      <Plus size={14} /> Agregar Descuento
                    </button>
                  </div>
                </div>

                {/* Resumen financiero de la selección */}
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '0.75rem' }}>
                  {[
                    { label: 'Prendas a Liquidar', value: `${selectedPrendas} und`, color: '#B70B50' },
                    { label: 'Valor Bruto', value: formatCOP(selectedBruto), color: '#475569' },
                    { label: 'Descuentos', value: `-${formatCOP(selectedDescuentos)}`, color: '#ef4444' },
                  ].map(r => (
                    <div key={r.label} style={{ padding: '0.75rem', borderRadius: '10px', background: '#f8fafc', border: '1px solid #e2e8f0', textAlign: 'center' }}>
                      <p style={{ margin: 0, fontSize: '0.65rem', textTransform: 'uppercase', fontWeight: '800', color: '#94a3b8' }}>{r.label}</p>
                      <p style={{ margin: '3px 0 0', fontWeight: '950', fontSize: '0.95rem', color: r.color }}>{r.value}</p>
                    </div>
                  ))}
                </div>

                {/* Neto grande */}
                <div style={{ padding: '1rem 1.5rem', borderRadius: '12px', background: activeInspections.length > 0 ? 'linear-gradient(135deg, #B70B50, #80082E)' : '#94a3b8', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <div>
                    <p style={{ margin: 0, fontSize: '0.72rem', fontWeight: '900', color: '#c4b5fd', textTransform: 'uppercase' }}>
                      Total Neto de la Liquidación ({activeInspections.length} orden{activeInspections.length !== 1 ? 'es' : ''})
                    </p>
                    <p style={{ margin: '2px 0 0', fontSize: '1.85rem', fontWeight: '950', color: 'white', lineHeight: 1 }}>{formatCOP(selectedNeto)}</p>
                  </div>
                  <DollarSign size={38} color="rgba(255,255,255,0.3)" />
                </div>

                {/* Payment fields */}
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
                  <div>
                    <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: '800', color: '#334155', marginBottom: '0.4rem' }}>Método de Pago</label>
                    <select value={metodo} onChange={e => setMetodo(e.target.value)}
                      style={{ width: '100%', padding: '0.625rem', borderRadius: '8px', border: '1.5px solid #cbd5e1', fontSize: '0.85rem', fontWeight: '700', backgroundColor: '#f8fafc' }}>
                      {METODOS_PAGO.map(m => <option key={m} value={m}>{m}</option>)}
                    </select>
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: '800', color: '#334155', marginBottom: '0.4rem' }}>No. Referencia / Comprobante</label>
                    <input type="text" value={paymentRef} onChange={e => setPaymentRef(e.target.value)}
                      placeholder="Ej: 123456789"
                      style={{ width: '100%', padding: '0.625rem', borderRadius: '8px', border: '1.5px solid #cbd5e1', fontSize: '0.85rem', outline: 'none' }} />
                  </div>
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: '800', color: '#334155', marginBottom: '0.4rem' }}>Observaciones</label>
                  <textarea rows={2} value={obs} onChange={e => setObs(e.target.value)}
                    placeholder="Observaciones o acuerdos adicionales del pago parcial / total..."
                    style={{ width: '100%', padding: '0.625rem', borderRadius: '8px', border: '1.5px solid #cbd5e1', fontSize: '0.85rem', outline: 'none', resize: 'vertical' }} />
                </div>

                <div style={{ display: 'flex', gap: '0.75rem', borderTop: '1px solid #f1f5f9', paddingTop: '1.25rem' }}>
                  <button type="button" onClick={() => { setShowModal(false); setShowPreview(false); }}
                    style={{ flex: 1, padding: '0.75rem', borderRadius: '10px', border: '1.5px solid #cbd5e1', background: 'white', fontSize: '0.83rem', fontWeight: '700', cursor: 'pointer' }}>
                    Cancelar
                  </button>
                  <button type="button" disabled={activeInspections.length === 0} onClick={() => setShowPreview(true)}
                    style={{ padding: '0.75rem 1.25rem', borderRadius: '10px', border: '1.5px solid #B70B50', background: '#fce7f3', color: '#B70B50', fontSize: '0.83rem', fontWeight: '800', cursor: activeInspections.length === 0 ? 'not-allowed' : 'pointer', display: 'flex', alignItems: 'center', gap: '0.5rem', opacity: activeInspections.length === 0 ? 0.5 : 1 }}>
                    <Printer size={15} /> Previsualizar
                  </button>
                  <button type="submit" disabled={saving || activeInspections.length === 0}
                    style={{ flex: 1, padding: '0.75rem', borderRadius: '10px', border: 'none', background: 'linear-gradient(135deg, #10b981, #059669)', color: 'white', fontSize: '0.83rem', fontWeight: '950', cursor: (saving || activeInspections.length === 0) ? 'not-allowed' : 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.5rem', opacity: (saving || activeInspections.length === 0) ? 0.7 : 1 }}>
                    {saving ? <Loader2 size={16} className="animate-spin" /> : <CheckCircle2 size={16} />}
                    {saving ? 'Registrando...' : `Liquidar ${activeInspections.length} Orden${activeInspections.length !== 1 ? 'es' : ''}`}
                  </button>
                </div>
              </form>
            ) : (
              <div style={{ padding: '1.5rem 2rem' }}>
                <div style={{ border: '1px solid #e2e8f0', borderRadius: '12px', overflow: 'hidden', marginBottom: '1rem' }}>
                  <PrintReceipt
                    group={selectedGroupSubset || selectedGroup}
                    paymentRef={paymentRef}
                    metodo={metodo}
                    obs={obs}
                    companyName={companyName}
                    paymentNumber={`PAG-PREVIEW`}
                  />
                </div>
                <div style={{ display: 'flex', gap: '0.75rem' }}>
                  <button onClick={() => setShowPreview(false)}
                    style={{ flex: 1, padding: '0.75rem', borderRadius: '10px', border: '1.5px solid #e2e8f0', background: 'white', fontSize: '0.83rem', fontWeight: '700', cursor: 'pointer' }}>
                    â† Volver a Selección de Ã“rdenes
                  </button>
                  <button onClick={handlePrint}
                    style={{ flex: 1, padding: '0.75rem', borderRadius: '10px', border: 'none', background: '#B70B50', color: 'white', fontSize: '0.83rem', fontWeight: '800', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.5rem' }}>
                    <Printer size={15} /> Imprimir Comprobante
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* â”€â”€ VIEW PAYMENT MODAL â”€â”€ */}
      {viewingPayment && (
        <div style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(15,23,42,0.75)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 2000, backdropFilter: 'blur(8px)', padding: '1rem' }}>
          <div className="card" style={{ width: '100%', maxWidth: '560px', padding: '2rem', borderRadius: '20px', boxShadow: '0 25px 60px rgba(0,0,0,0.25)', display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h3 style={{ margin: 0, fontWeight: '950', fontSize: '1.1rem', color: '#0f172a', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <Receipt size={20} color="#B70B50" /> Detalle del Pago
              </h3>
              <button onClick={() => setViewingPayment(null)} style={{ border: 'none', background: 'transparent', cursor: 'pointer', color: '#64748b' }}><X size={20} /></button>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
              {[
                { label: 'Taller', value: viewingPayment.workshop_name },
                { label: 'Fecha de Pago', value: fmtDate(viewingPayment.paid_at || viewingPayment.created_at) },
                { label: 'Método', value: viewingPayment.metodo_pago },
                { label: 'Referencia', value: viewingPayment.numero_referencia || 'â€”' },
                { label: 'Total Prendas', value: `${viewingPayment.total_prendas}` },
                { label: 'Estado', value: viewingPayment.status },
              ].map(r => (
                <div key={r.label} style={{ padding: '0.875rem', borderRadius: '10px', background: '#f8fafc', border: '1px solid #e2e8f0' }}>
                  <p style={{ margin: 0, fontSize: '0.65rem', textTransform: 'uppercase', fontWeight: '800', color: '#94a3b8' }}>{r.label}</p>
                  <p style={{ margin: '3px 0 0', fontWeight: '800', color: '#0f172a', fontSize: '0.9rem' }}>{r.value}</p>
                </div>
              ))}
            </div>
            <div style={{ padding: '1rem 1.25rem', borderRadius: '12px', background: 'linear-gradient(135deg, #B70B50, #80082E)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div>
                <p style={{ margin: 0, fontSize: '0.7rem', color: '#c4b5fd', fontWeight: '800', textTransform: 'uppercase' }}>Neto Pagado</p>
                <p style={{ margin: 0, fontSize: '1.75rem', fontWeight: '950', color: 'white' }}>{formatCOP(viewingPayment.total_neto)}</p>
              </div>
              <div style={{ textAlign: 'right' }}>
                <p style={{ margin: 0, fontSize: '0.7rem', color: '#c4b5fd', fontWeight: '800' }}>(-) Descuentos</p>
                <p style={{ margin: 0, fontSize: '1rem', fontWeight: '800', color: '#fca5a5' }}>-{formatCOP(viewingPayment.total_descuentos)}</p>
              </div>
            </div>
            {viewingPayment.observaciones && (
              <div style={{ padding: '0.75rem 1rem', background: '#fffbeb', borderRadius: '8px', border: '1px solid #fcd34d', fontSize: '0.82rem', color: '#92400e' }}>
                <strong>Obs:</strong> {viewingPayment.observaciones}
              </div>
            )}
            <div style={{ padding: '0.75rem 1rem', background: '#f8fafc', borderRadius: '8px', border: '1px solid #e2e8f0', fontSize: '0.75rem', color: '#64748b' }}>
              Registrado por: <strong>{viewingPayment.created_by || 'â€”'}</strong> | {viewingPayment.inspection_ids?.length || 0} órdenes incluidas
            </div>
            <button onClick={() => setViewingPayment(null)}
              style={{ padding: '0.75rem', borderRadius: '10px', border: 'none', background: '#1e293b', color: 'white', fontWeight: '800', fontSize: '0.83rem', cursor: 'pointer' }}>
              Cerrar
            </button>
          </div>
        </div>
      )}

      {/* â”€â”€ MODAL ESPECIFICACIÃ“N TIPO DE PRENDAS DE LA ORDEN â”€â”€ */}
      {inspectingOrderGarments && (
        <div style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(15,23,42,0.7)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 2100, backdropFilter: 'blur(6px)', padding: '1.25rem' }}>
          <div className="card" style={{ width: '100%', maxWidth: '540px', padding: '1.75rem', borderRadius: '20px', boxShadow: '0 25px 60px rgba(0,0,0,0.3)', display: 'flex', flexDirection: 'column', gap: '1.2rem', backgroundColor: 'white' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid #f1f5f9', paddingBottom: '0.85rem' }}>
              <div>
                <h3 style={{ margin: 0, fontWeight: '950', fontSize: '1.15rem', color: '#0f172a', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  ðŸ‘” Tipo de Prendas a Liquidar
                </h3>
                <span style={{ fontSize: '0.75rem', color: '#B70B50', fontWeight: '800' }}>
                  Orden: {inspectingOrderGarments.sewing_orders?.confeccion_code || inspectingOrderGarments.orders?.internal_code || 'â€”'}
                </span>
              </div>
              <button onClick={() => setInspectingOrderGarments(null)} style={{ border: 'none', background: 'transparent', cursor: 'pointer', color: '#64748b' }}>
                <X size={20} />
              </button>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              {/* Card principal del tipo de prenda */}
              <div style={{ padding: '1.25rem', borderRadius: '14px', background: 'linear-gradient(135deg, #f5f3ff 0%, #fce7f3 100%)', border: '1.5px solid #fbcfe8' }}>
                <span style={{ fontSize: '0.68rem', fontWeight: '900', color: '#B70B50', textTransform: 'uppercase', letterSpacing: '0.05em', display: 'block', marginBottom: '0.35rem' }}>
                  REFERENCIA Y TIPO DE PRODUCTO
                </span>
                <h4 style={{ margin: 0, fontSize: '1.2rem', fontWeight: '950', color: '#4c1d95' }}>
                  {inspectingOrderGarments.sewing_orders?.products?.nombre_producto || inspectingOrderGarments.sewing_orders?.parent_order?.client_name || inspectingOrderGarments.orders?.client_name || 'Prenda de Confección'}
                </h4>
                {inspectingOrderGarments.sewing_orders?.products?.categoria && (
                  <span style={{ display: 'inline-block', marginTop: '0.4rem', padding: '0.2rem 0.6rem', borderRadius: '9999px', fontSize: '0.72rem', fontWeight: '800', backgroundColor: '#B70B50', color: 'white' }}>
                    Categoría: {inspectingOrderGarments.sewing_orders.products.categoria}
                  </span>
                )}
                {inspectingOrderGarments.sewing_orders?.products?.codigo_referencia && (
                  <span style={{ display: 'inline-block', marginLeft: '0.5rem', marginTop: '0.4rem', padding: '0.2rem 0.6rem', borderRadius: '9999px', fontSize: '0.72rem', fontWeight: '800', backgroundColor: 'white', color: '#80082E', border: '1px solid #c4b5fd' }}>
                    Ref: {inspectingOrderGarments.sewing_orders.products.codigo_referencia}
                  </span>
                )}
              </div>

              {/* Métricas y resumen de pago de la prenda */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '0.75rem' }}>
                <div style={{ padding: '0.85rem', borderRadius: '10px', background: '#f8fafc', border: '1px solid #e2e8f0' }}>
                  <span style={{ fontSize: '0.68rem', fontWeight: '800', color: '#64748b', textTransform: 'uppercase' }}>Fecha de Orden</span>
                  <p style={{ margin: '0.2rem 0 0', fontWeight: '900', color: '#0f172a', fontSize: '0.88rem' }}>
                    {(() => {
                      const d = inspectingOrderGarments.sewing_orders?.created_at || inspectingOrderGarments.orders?.created_at || inspectingOrderGarments.created_at;
                      return d ? new Date(d).toLocaleDateString('es-CO', { day: '2-digit', month: 'long', year: 'numeric' }) : 'â€”';
                    })()}
                  </p>
                </div>

                <div style={{ padding: '0.85rem', borderRadius: '10px', background: '#f8fafc', border: '1px solid #e2e8f0' }}>
                  <span style={{ fontSize: '0.68rem', fontWeight: '800', color: '#64748b', textTransform: 'uppercase' }}>Taller Asignado</span>
                  <p style={{ margin: '0.2rem 0 0', fontWeight: '900', color: '#0f172a', fontSize: '0.88rem' }}>
                    {inspectingOrderGarments.workshop_name}
                  </p>
                </div>

                <div style={{ padding: '0.85rem', borderRadius: '10px', background: '#f0fdf4', border: '1px solid #bbf7d0' }}>
                  <span style={{ fontSize: '0.68rem', fontWeight: '800', color: '#166534', textTransform: 'uppercase' }}>Prendas Aprobadas</span>
                  <p style={{ margin: '0.2rem 0 0', fontWeight: '950', color: '#15803d', fontSize: '1.25rem' }}>
                    {inspectingOrderGarments.items_approved} und
                  </p>
                </div>

                <div style={{ padding: '0.85rem', borderRadius: '10px', background: '#f8fafc', border: '1px solid #e2e8f0' }}>
                  <span style={{ fontSize: '0.68rem', fontWeight: '800', color: '#64748b', textTransform: 'uppercase' }}>Tarifa Unitaria</span>
                  <p style={{ margin: '0.2rem 0 0', fontWeight: '900', color: '#0f172a', fontSize: '1.1rem' }}>
                    {formatCOP(inspectingOrderGarments.valor_prenda || 0)}
                  </p>
                </div>
              </div>

              {/* Liquidación total de la orden */}
              <div style={{ padding: '1rem', borderRadius: '12px', background: '#1e293b', color: 'white', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div>
                  <span style={{ fontSize: '0.7rem', color: '#94a3b8', fontWeight: '800', textTransform: 'uppercase' }}>Total a Pagar por esta Prenda</span>
                  <p style={{ margin: 0, fontSize: '1.35rem', fontWeight: '950', color: '#38bdf8' }}>
                    {formatCOP(inspectingOrderGarments.valor_pagar || 0)}
                  </p>
                </div>
                {inspectingOrderGarments.descuento_defectos > 0 && (
                  <div style={{ textAlign: 'right' }}>
                    <span style={{ fontSize: '0.68rem', color: '#fca5a5', fontWeight: '800' }}>Descuento defectos</span>
                    <p style={{ margin: 0, fontSize: '0.88rem', fontWeight: '800', color: '#f87171' }}>
                      -{formatCOP(inspectingOrderGarments.descuento_defectos)}
                    </p>
                  </div>
                )}
              </div>
            </div>

            <button
              onClick={() => setInspectingOrderGarments(null)}
              style={{
                width: '100%',
                padding: '0.75rem',
                borderRadius: '10px',
                border: 'none',
                background: '#B70B50',
                color: 'white',
                fontWeight: '900',
                fontSize: '0.85rem',
                cursor: 'pointer',
                marginTop: '0.5rem'
              }}
            >
              Cerrar Detalle
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
