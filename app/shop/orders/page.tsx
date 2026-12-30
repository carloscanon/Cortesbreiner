'use client';

import { Suspense, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import {
  RefreshCw, ShoppingCart, Search, ChevronLeft, ChevronRight,
  ArrowUpDown, Printer, Download, Play, Columns, X, MapPin,
  CreditCard, Package, Truck, History, CheckCircle2, AlertTriangle
} from 'lucide-react';

const FINANCIAL_LABELS: Record<string, { label: string; bg: string; color: string; border: string }> = {
  PAID: { label: 'Pagado', bg: '#dcfce7', color: '#166534', border: '#bbf7d0' },
  PENDING: { label: 'Pendiente de pago', bg: '#fef3c7', color: '#92400e', border: '#fde68a' },
  AUTHORIZED: { label: 'Autorizado', bg: '#dbeafe', color: '#1e40af', border: '#bfdbfe' },
  PARTIALLY_PAID: { label: 'Pago parcial', bg: '#ffedd5', color: '#9a3412', border: '#fed7aa' },
  REFUNDED: { label: 'Reembolsado', bg: '#fee2e2', color: '#991b1b', border: '#fecaca' },
  PARTIALLY_REFUNDED: { label: 'Reembolso parcial', bg: '#fee2e2', color: '#991b1b', border: '#fecaca' },
  VOIDED: { label: 'Anulado', bg: '#f1f5f9', color: '#475569', border: '#cbd5e1' },
};

const LOGISTIC_LABELS: Record<string, { label: string; bg: string; color: string; border: string }> = {
  UNFULFILLED: { label: 'Sin despachar', bg: '#fef3c7', color: '#92400e', border: '#fde68a' },
  IN_PROGRESS: { label: 'En preparación', bg: '#dbeafe', color: '#1e40af', border: '#bfdbfe' },
  PARTIALLY_FULFILLED: { label: 'Despacho parcial', bg: '#e0e7ff', color: '#3730a3', border: '#c7d2fe' },
  PARTIAL: { label: 'Despacho parcial', bg: '#e0e7ff', color: '#3730a3', border: '#c7d2fe' },
  FULFILLED: { label: 'Despachado', bg: '#dcfce7', color: '#166534', border: '#bbf7d0' },
  RESTOCKED: { label: 'Reincorporado', bg: '#f1f5f9', color: '#475569', border: '#cbd5e1' },
};

const OPERATIONAL_LABELS: Record<string, string> = {
  new: 'Nuevo',
  sourcing: 'Abasteciendo',
  allocated: 'Asignado',
  picking: 'En Alistamiento',
  packing: 'En Empacado',
  ready_to_ship: 'Listo Despacho',
  shipped: 'Despachado',
  delivered: 'Entregado',
  cancelled: 'Cancelado',
  exception: 'Excepción'
};

function getFinancialBadge(status?: string | null) {
  const key = (status || '').toUpperCase().trim();
  return FINANCIAL_LABELS[key] || { label: status || 'Sin estado', bg: '#f1f5f9', color: '#475569', border: '#cbd5e1' };
}

function getLogisticBadge(fulfillmentStatus?: string | null, operationalStatus?: string | null) {
  if (operationalStatus === 'cancelled') {
    return { label: 'Cancelado', bg: '#fee2e2', color: '#991b1b', border: '#fecaca' };
  }
  const key = (fulfillmentStatus || 'UNFULFILLED').toUpperCase().trim();
  return LOGISTIC_LABELS[key] || { label: fulfillmentStatus || 'Sin despachar', bg: '#f1f5f9', color: '#475569', border: '#cbd5e1' };
}

const DEFAULT_COLS = {
  fecha: true,
  cliente: true,
  items: true,
  total: true,
  operativo: true,
  financiero: true,
  logistico: true
};

export default function ShopOrdersPage() {
  return (
    <Suspense fallback={<div style={{ padding: '2rem', color: '#64748b' }}>Cargando Centro de Pedidos...</div>}>
      <ShopOrdersContent />
    </Suspense>
  );
}

function ShopOrdersContent() {
  const searchParams = useSearchParams();

  const [orders, setOrders] = useState<any[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [consolidatedTotal, setConsolidatedTotal] = useState(0);
  const [inProcessCount, setInProcessCount] = useState(0);
  const [dispatchedCount, setDispatchedCount] = useState(0);
  const [stageCounts, setStageCounts] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);

  // Filters & Server Pagination
  const [statusFilter, setStatusFilter] = useState(searchParams.get('status') || 'all');
  const [datePreset, setDatePreset] = useState(searchParams.get('datePreset') || 'all');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [financialFilter, setFinancialFilter] = useState(searchParams.get('financial') || 'all');
  const [logisticFilter, setLogisticFilter] = useState(searchParams.get('logistic') || 'all');
  const [search, setSearch] = useState('');
  const [sortBy, setSortBy] = useState<'placed_at' | 'total_amount' | 'order_number'>('placed_at');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [page, setPage] = useState(1);
  const pageSize = 25;

  // Selection & Bulk Actions
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [bulkBusy, setBulkBusy] = useState(false);
  const [msg, setMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Configurable Columns (DB-persisted)
  const [cols, setCols] = useState(DEFAULT_COLS);
  const [showColsMenu, setShowColsMenu] = useState(false);

  // Order 360° Slide-Over Drawer
  const [drawerOrderId, setDrawerOrderId] = useState<string | null>(searchParams.get('orderId'));
  const [drawerData, setDrawerData] = useState<any>(null);
  const [drawerLoading, setDrawerLoading] = useState(false);
  const [allocatingId, setAllocatingId] = useState<string | null>(null);

  useEffect(() => {
    fetch('/api/shop/preferences')
      .then(r => r.json())
      .then(d => {
        if (d.ok && d.preferences?.orderColumns) {
          setCols({ ...DEFAULT_COLS, ...d.preferences.orderColumns });
        }
      })
      .catch(() => {});
  }, []);

  const toggleCol = (key: keyof typeof DEFAULT_COLS) => {
    const next = { ...cols, [key]: !cols[key] };
    setCols(next);
    fetch('/api/shop/preferences', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ preferences: { orderColumns: next } })
    }).catch(() => {});
  };

  const loadOrders = async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({
        status: statusFilter,
        datePreset,
        startDate,
        endDate,
        financial: financialFilter,
        logistic: logisticFilter,
        q: search.trim(),
        sortBy,
        sortDir,
        page: String(page),
        pageSize: String(pageSize)
      });
      const res = await fetch(`/api/shop/orders?${qs.toString()}`, { cache: 'no-store' });
      const data = await res.json();
      if (data.ok) {
        setOrders(data.orders || []);
        setTotalCount(data.totalCount || 0);
        setConsolidatedTotal(data.consolidatedTotal || 0);
        setInProcessCount(data.inProcessCount || 0);
        setDispatchedCount(data.dispatchedCount || 0);
        setStageCounts(data.stageCounts || {});
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const timer = setTimeout(() => { loadOrders(); }, 150);
    return () => clearTimeout(timer);
  }, [statusFilter, datePreset, startDate, endDate, financialFilter, logisticFilter, search, sortBy, sortDir, page]);

  const loadOrder360 = async (id: string) => {
    setDrawerOrderId(id);
    setDrawerLoading(true);
    setDrawerData(null);
    try {
      const res = await fetch(`/api/shop/orders/${id}`);
      const data = await res.json();
      if (data.ok) setDrawerData(data);
    } finally {
      setDrawerLoading(false);
    }
  };

  useEffect(() => {
    const oid = searchParams.get('orderId');
    if (oid) loadOrder360(oid);
  }, [searchParams]);

  const handleSync = async (mode: 'new' | 'full' = 'new') => {
    setSyncing(true);
    setMsg(null);
    try {
      const res = await fetch('/api/shop/orders/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mode })
      });
      const data = await res.json();
      if (!data.ok) throw new Error(data.error || 'Error al sincronizar');
      setMsg({
        type: 'ok',
        text: data.syncedCount === 0
          ? 'No hay pedidos nuevos en Shopify. Todo está al día.'
          : `Sincronizados ${data.syncedCount} pedidos ${mode === 'new' ? 'nuevos ' : ''}desde Shopify.`
      });
      await loadOrders();
    } catch (err: any) {
      setMsg({ type: 'err', text: err.message });
    } finally {
      setSyncing(false);
    }
  };

  const handleBulkAction = async (action: 'print_batch' | 'mark_picking' | 'mark_packing') => {
    if (selectedIds.length === 0) return;
    setBulkBusy(true);
    setMsg(null);
    try {
      const res = await fetch('/api/shop/orders/bulk', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, orderIds: selectedIds })
      });
      const data = await res.json();
      if (!data.ok) throw new Error(data.error || 'Error en acción masiva');
      setMsg({ type: 'ok', text: `Acción completada sobre ${data.count} pedido(s).` });
      setSelectedIds([]);
      await loadOrders();
    } catch (err: any) {
      setMsg({ type: 'err', text: err.message });
    } finally {
      setBulkBusy(false);
    }
  };

  const handleExportCsv = () => {
    const target = selectedIds.length > 0 ? orders.filter(o => selectedIds.includes(o.id)) : orders;
    const rows = [
      ['Pedido', 'Fecha', 'Cliente', 'Total', 'Moneda', 'Financiero', 'Logistico', 'Operativo'].join(','),
      ...target.map(o => [
        `"${o.order_number}"`,
        `"${new Date(o.placed_at).toLocaleString('es-CO', { timeZone: 'America/Bogota' })}"`,
        `"${`${o.customer_snapshot?.firstName || ''} ${o.customer_snapshot?.lastName || ''}`.trim() || o.customer_snapshot?.email || ''}"`,
        o.total_amount || 0,
        o.currency || 'COP',
        `"${getFinancialBadge(o.financial_status).label}"`,
        `"${getLogisticBadge(o.fulfillment_status, o.operational_status).label}"`,
        `"${OPERATIONAL_LABELS[o.operational_status] || o.operational_status}"`
      ].join(','))
    ].join('\n');

    const blob = new Blob([rows], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `brainer-shop-orders-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleAllocateFromDrawer = async (orderId: string) => {
    setAllocatingId(orderId);
    try {
      const res = await fetch(`/api/shop/orders/${orderId}/allocate`, { method: 'POST' });
      const data = await res.json();
      if (!data.ok) throw new Error(data.error || 'Error en abastecimiento');
      setMsg({ type: 'ok', text: `Abastecimiento ejecutado: ${data.allocatedTotal} reservadas, ${data.shortageTotal} faltantes.` });
      await Promise.all([loadOrder360(orderId), loadOrders()]);
    } catch (err: any) {
      setMsg({ type: 'err', text: err.message });
    } finally {
      setAllocatingId(null);
    }
  };

  const toggleSort = (field: 'placed_at' | 'total_amount' | 'order_number') => {
    if (sortBy === field) setSortDir(d => (d === 'asc' ? 'desc' : 'asc'));
    else { setSortBy(field); setSortDir('desc'); }
    setPage(1);
  };

  const allOnPageSelected = orders.length > 0 && orders.every(o => selectedIds.includes(o.id));
  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));

  const quickTabs = [
    { id: 'all', label: 'Todos', count: stageCounts.all || 0 },
    { id: 'new', label: 'Nuevos', count: stageCounts.new || 0 },
    { id: 'pending_payment', label: 'Pendientes Pago', count: stageCounts.pending_payment || 0 },
    { id: 'sourcing', label: 'Abastecimiento', count: stageCounts.sourcing || 0 },
    { id: 'allocated', label: 'Asignados', count: stageCounts.allocated || 0 },
    { id: 'picking', label: 'Alistamiento', count: stageCounts.picking || 0 },
    { id: 'packing', label: 'Empacado', count: stageCounts.packing || 0 },
    { id: 'ready_to_ship', label: 'Listos Despacho', count: stageCounts.ready_to_ship || 0 },
    { id: 'shipped', label: 'Despachados', count: stageCounts.shipped || 0 },
    { id: 'exception', label: 'Excepciones', count: stageCounts.exception || 0 },
  ];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
      {/* Top Toolbar */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
          <ShoppingCart size={22} color="#80082E" />
          <div>
            <h1 style={{ margin: 0, fontSize: '1.25rem', fontWeight: '900', color: '#0f172a' }}>
              Centro de Pedidos Shopify
            </h1>
            <p style={{ margin: 0, fontSize: '0.76rem', color: '#64748b' }}>
              Haz clic en cualquier pedido para abrir la vista <strong>Order 360°</strong>.
            </p>
          </div>
        </div>

        <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
          <div style={{ position: 'relative' }}>
            <button
              type="button"
              onClick={() => setShowColsMenu(p => !p)}
              style={{
                display: 'inline-flex', alignItems: 'center', gap: '0.35rem',
                padding: '0.5rem 0.85rem', borderRadius: '9px', border: '1px solid #cbd5e1',
                backgroundColor: 'white', fontSize: '0.76rem', fontWeight: '700', cursor: 'pointer'
              }}
            >
              <Columns size={14} /> Columnas
            </button>
            {showColsMenu && (
              <div style={{
                position: 'absolute', right: 0, top: '100%', marginTop: '0.3rem',
                backgroundColor: 'white', border: '1px solid #e2e8f0', borderRadius: '10px',
                padding: '0.6rem', boxShadow: '0 12px 24px rgba(15,23,42,0.12)', zIndex: 40, minWidth: '170px'
              }}>
                {(Object.keys(DEFAULT_COLS) as Array<keyof typeof DEFAULT_COLS>).map(k => (
                  <label key={k} style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.75rem', padding: '0.25rem 0', cursor: 'pointer', textTransform: 'capitalize' }}>
                    <input type="checkbox" checked={cols[k]} onChange={() => toggleCol(k)} />
                    {k}
                  </label>
                ))}
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={handleExportCsv}
            style={{
              display: 'inline-flex', alignItems: 'center', gap: '0.35rem',
              padding: '0.5rem 0.85rem', borderRadius: '9px', border: '1px solid #cbd5e1',
              backgroundColor: 'white', fontSize: '0.76rem', fontWeight: '700', cursor: 'pointer'
            }}
          >
            <Download size={14} /> Exportar CSV
          </button>

          <button
            type="button"
            onClick={() => handleSync('new')}
            disabled={syncing}
            style={{
              display: 'inline-flex', alignItems: 'center', gap: '0.4rem',
              padding: '0.5rem 1rem', borderRadius: '9px', border: 'none',
              backgroundColor: '#80082E', color: 'white', fontSize: '0.76rem', fontWeight: '800',
              cursor: syncing ? 'not-allowed' : 'pointer', opacity: syncing ? 0.7 : 1
            }}
          >
            <RefreshCw size={14} className={syncing ? 'animate-spin' : ''} />
            {syncing ? 'Sincronizando...' : 'Traer nuevos'}
          </button>

          <button
            type="button"
            onClick={loadOrders}
            disabled={loading}
            title="Recargar pedidos y tarjetas desde la base de datos"
            style={{
              display: 'inline-flex', alignItems: 'center', gap: '0.4rem',
              padding: '0.5rem 0.85rem', borderRadius: '9px', border: '1px solid #0f172a',
              backgroundColor: '#0f172a', color: 'white', fontSize: '0.74rem', fontWeight: '800',
              cursor: loading ? 'not-allowed' : 'pointer', opacity: loading ? 0.7 : 1
            }}
          >
            <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
            {loading ? 'Actualizando...' : 'Actualizar'}
          </button>

          <button
            type="button"
            onClick={() => handleSync('full')}
            disabled={syncing}
            title="Sincronizar los últimos 50 pedidos completos desde Shopify"
            style={{
              display: 'inline-flex', alignItems: 'center', gap: '0.4rem',
              padding: '0.5rem 0.85rem', borderRadius: '9px', border: '1px solid #cbd5e1',
              backgroundColor: 'white', color: '#334155', fontSize: '0.74rem', fontWeight: '700',
              cursor: syncing ? 'not-allowed' : 'pointer', opacity: syncing ? 0.7 : 1
            }}
          >
            Sincronizar todo
          </button>
        </div>
      </div>

      {msg && (
        <div style={{
          padding: '0.65rem 0.9rem', borderRadius: '10px', fontSize: '0.78rem', fontWeight: '700',
          backgroundColor: msg.type === 'ok' ? '#f0fdf4' : '#fef2f2',
          border: msg.type === 'ok' ? '1px solid #bbf7d0' : '1px solid #fecaca',
          color: msg.type === 'ok' ? '#166534' : '#991b1b',
          display: 'flex', justifyContent: 'space-between', alignItems: 'center'
        }}>
          <span>{msg.text}</span>
          <button type="button" onClick={() => setMsg(null)} style={{ background: 'none', border: 'none', cursor: 'pointer' }}><X size={14} /></button>
        </div>
      )}

      {/* Tarjetas de Resumen Consolidado (100% Base de Datos) */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: '0.85rem' }}>
        <div style={{ backgroundColor: 'white', border: '1px solid #e2e8f0', borderRadius: '14px', padding: '1rem 1.15rem' }}>
          <div style={{ fontSize: '0.74rem', fontWeight: '800', color: '#64748b', textTransform: 'uppercase' }}>Total Pedidos</div>
          <div style={{ fontSize: '2.45rem', fontWeight: '950', color: '#0f172a', marginTop: '0.25rem', lineHeight: 1.05, letterSpacing: '-0.03em', fontVariantNumeric: 'tabular-nums' }}>{totalCount.toLocaleString('es-CO')}</div>
        </div>
        <div style={{ backgroundColor: 'white', border: '1px solid #fde68a', borderRadius: '14px', padding: '1rem 1.15rem' }}>
          <div style={{ fontSize: '0.74rem', fontWeight: '800', color: '#b45309', textTransform: 'uppercase' }}>Por Alistar / Proceso</div>
          <div style={{ fontSize: '2.45rem', fontWeight: '950', color: '#d97706', marginTop: '0.25rem', lineHeight: 1.05, letterSpacing: '-0.03em', fontVariantNumeric: 'tabular-nums' }}>
            {inProcessCount.toLocaleString('es-CO')}
          </div>
        </div>
        <div style={{ backgroundColor: 'white', border: '1px solid #bbf7d0', borderRadius: '14px', padding: '1rem 1.15rem' }}>
          <div style={{ fontSize: '0.74rem', fontWeight: '800', color: '#15803d', textTransform: 'uppercase' }}>Despachados / Entregados</div>
          <div style={{ fontSize: '2.45rem', fontWeight: '950', color: '#16a34a', marginTop: '0.25rem', lineHeight: 1.05, letterSpacing: '-0.03em', fontVariantNumeric: 'tabular-nums' }}>
            {dispatchedCount.toLocaleString('es-CO')}
          </div>
        </div>
        <div style={{ backgroundColor: 'white', border: '1px solid #fecdd3', borderRadius: '14px', padding: '1rem 1.15rem' }}>
          <div style={{ fontSize: '0.74rem', fontWeight: '800', color: '#80082E', textTransform: 'uppercase' }}>Valor Consolidado</div>
          <div style={{ fontSize: '2.05rem', fontWeight: '950', color: '#80082E', marginTop: '0.25rem', lineHeight: 1.05, letterSpacing: '-0.03em', fontVariantNumeric: 'tabular-nums' }}>
            ${consolidatedTotal.toLocaleString('es-CO')}
          </div>
        </div>
      </div>

      {/* Quick Stage Views */}
      <div style={{ display: 'flex', gap: '0.4rem', overflowX: 'auto', paddingBottom: '0.2rem' }}>
        {quickTabs.map(t => {
          const active = statusFilter === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => { setStatusFilter(t.id); setPage(1); }}
              style={{
                display: 'inline-flex', alignItems: 'center', gap: '0.35rem',
                padding: '0.42rem 0.78rem', borderRadius: '999px', fontSize: '0.74rem',
                fontWeight: active ? '800' : '600', whiteSpace: 'nowrap', cursor: 'pointer',
                border: active ? '1px solid #80082E' : '1px solid #e2e8f0',
                backgroundColor: active ? '#80082E' : 'white',
                color: active ? 'white' : '#334155'
              }}
            >
              <span>{t.label}</span>
              <span style={{
                fontSize: '0.66rem', fontWeight: '800', padding: '0.05rem 0.38rem', borderRadius: '999px',
                backgroundColor: active ? 'rgba(255,255,255,0.22)' : '#f1f5f9',
                color: active ? 'white' : '#475569'
              }}>
                {t.count}
              </span>
            </button>
          );
        })}
      </div>

      {/* Filters Card */}
      <div style={{ backgroundColor: 'white', borderRadius: '14px', padding: '0.9rem 1rem', border: '1px solid #e2e8f0', display: 'flex', gap: '0.65rem', flexWrap: 'wrap', alignItems: 'center' }}>
        <div style={{ position: 'relative', flex: 1, minWidth: '220px' }}>
          <Search size={15} style={{ position: 'absolute', left: '0.75rem', top: '50%', transform: 'translateY(-50%)', color: '#94a3b8' }} />
          <input
            type="text"
            value={search}
            onChange={e => { setSearch(e.target.value); setPage(1); }}
            placeholder="Buscar #pedido, cliente, email o SKU..."
            style={{ width: '100%', padding: '0.48rem 0.75rem 0.48rem 2.2rem', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.78rem' }}
          />
        </div>

        <div style={{ display: 'flex', gap: '0.3rem' }}>
          {[
            { id: 'today', label: 'Hoy' },
            { id: 'week', label: '7d' },
            { id: 'month', label: '30d' },
            { id: 'all', label: 'Todo' },
            { id: 'custom', label: 'Rango' },
          ].map(p => (
            <button
              key={p.id}
              type="button"
              onClick={() => { setDatePreset(p.id); setPage(1); }}
              style={{
                padding: '0.42rem 0.7rem', borderRadius: '8px', fontSize: '0.73rem', fontWeight: '800',
                border: '1px solid #cbd5e1', cursor: 'pointer',
                backgroundColor: datePreset === p.id ? '#0f172a' : 'white',
                color: datePreset === p.id ? 'white' : '#334155'
              }}
            >
              {p.label}
            </button>
          ))}
        </div>

        {datePreset === 'custom' && (
          <div style={{ display: 'flex', gap: '0.35rem', alignItems: 'center' }}>
            <input type="date" value={startDate} onChange={e => { setStartDate(e.target.value); setPage(1); }} style={{ padding: '0.38rem', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.74rem' }} />
            <span style={{ fontSize: '0.72rem', color: '#64748b' }}>a</span>
            <input type="date" value={endDate} onChange={e => { setEndDate(e.target.value); setPage(1); }} style={{ padding: '0.38rem', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.74rem' }} />
          </div>
        )}

        <select value={financialFilter} onChange={e => { setFinancialFilter(e.target.value); setPage(1); }} style={{ padding: '0.44rem 0.7rem', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.75rem', fontWeight: '700', backgroundColor: 'white' }}>
          <option value="all">Financiero: Todos</option>
          <option value="paid">Solo Pagados</option>
          <option value="pending">Pendientes de Pago</option>
        </select>

        <select value={logisticFilter} onChange={e => { setLogisticFilter(e.target.value); setPage(1); }} style={{ padding: '0.44rem 0.7rem', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.75rem', fontWeight: '700', backgroundColor: 'white' }}>
          <option value="all">Logístico: Todos</option>
          <option value="unfulfilled">Sin Despachar</option>
          <option value="fulfilled">Despachados</option>
        </select>
      </div>

      {/* Contextual Bulk Action Bar */}
      {selectedIds.length > 0 && (
        <div style={{
          background: 'linear-gradient(135deg, #80082E 0%, #610522 100%)', color: 'white', borderRadius: '12px',
          padding: '0.7rem 1rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem',
          boxShadow: '0 4px 12px rgba(128, 8, 46, 0.2)'
        }}>
          <span style={{ fontSize: '0.8rem', fontWeight: '800' }}>
            {selectedIds.length} pedido(s) seleccionado(s)
          </span>
          <div style={{ display: 'flex', gap: '0.45rem', flexWrap: 'wrap', alignItems: 'center' }}>
            <button type="button" disabled={bulkBusy} onClick={() => handleBulkAction('print_batch')} style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', padding: '0.4rem 0.85rem', borderRadius: '8px', border: 'none', backgroundColor: 'white', color: '#80082E', fontSize: '0.74rem', fontWeight: '800', cursor: 'pointer' }}>
              <Printer size={13} /> Imprimir Lote
            </button>
            <button type="button" disabled={bulkBusy} onClick={() => handleBulkAction('mark_picking')} style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', padding: '0.4rem 0.8rem', borderRadius: '8px', border: '1px solid rgba(255,255,255,0.35)', backgroundColor: 'rgba(255,255,255,0.12)', color: 'white', fontSize: '0.74rem', fontWeight: '700', cursor: 'pointer' }}>
              Pasar a Alistamiento
            </button>
            <button type="button" disabled={bulkBusy} onClick={() => handleBulkAction('mark_packing')} style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', padding: '0.4rem 0.8rem', borderRadius: '8px', border: '1px solid rgba(255,255,255,0.35)', backgroundColor: 'rgba(255,255,255,0.12)', color: 'white', fontSize: '0.74rem', fontWeight: '700', cursor: 'pointer' }}>
              Pasar a Empacado
            </button>
            <button type="button" onClick={() => setSelectedIds([])} style={{ background: 'none', border: 'none', color: 'rgba(255,255,255,0.85)', cursor: 'pointer', fontSize: '0.74rem', fontWeight: '700', padding: '0.3rem 0.5rem' }}>
              Limpiar
            </button>
          </div>
        </div>
      )}

      {/* Orders Table */}
      <div style={{ backgroundColor: 'white', borderRadius: '14px', border: '1px solid #e2e8f0', overflow: 'hidden' }}>
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.78rem' }}>
            <thead>
              <tr style={{ backgroundColor: '#f8fafc', textAlign: 'left', borderBottom: '1.5px solid #e2e8f0' }}>
                <th style={{ padding: '0.7rem', width: '36px' }}>
                  <input
                    type="checkbox"
                    checked={allOnPageSelected}
                    onChange={e => setSelectedIds(e.target.checked ? orders.map(o => o.id) : [])}
                  />
                </th>
                <th style={{ padding: '0.7rem', cursor: 'pointer' }} onClick={() => toggleSort('order_number')}>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}>Pedido <ArrowUpDown size={12} /></span>
                </th>
                {cols.fecha && (
                  <th style={{ padding: '0.7rem', cursor: 'pointer' }} onClick={() => toggleSort('placed_at')}>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}>Fecha <ArrowUpDown size={12} /></span>
                  </th>
                )}
                {cols.cliente && <th style={{ padding: '0.7rem' }}>Cliente</th>}
                {cols.items && <th style={{ padding: '0.7rem' }}>Ítems</th>}
                {cols.total && (
                  <th style={{ padding: '0.7rem', cursor: 'pointer' }} onClick={() => toggleSort('total_amount')}>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}>Total <ArrowUpDown size={12} /></span>
                  </th>
                )}
                {cols.operativo && <th style={{ padding: '0.7rem' }}>Operativo</th>}
                {cols.financiero && <th style={{ padding: '0.7rem' }}>Estado Financiero</th>}
                {cols.logistico && <th style={{ padding: '0.7rem' }}>Estado Logístico</th>}
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={9} style={{ padding: '1.5rem', textAlign: 'center', color: '#64748b' }}>Cargando pedidos...</td></tr>
              ) : orders.length === 0 ? (
                <tr><td colSpan={9} style={{ padding: '1.5rem', textAlign: 'center', color: '#64748b' }}>Sin pedidos para los filtros actuales.</td></tr>
              ) : orders.map(o => {
                const fin = getFinancialBadge(o.financial_status);
                const log = getLogisticBadge(o.fulfillment_status, o.operational_status);
                const checked = selectedIds.includes(o.id);
                return (
                  <tr
                    key={o.id}
                    onClick={() => loadOrder360(o.id)}
                    style={{
                      borderBottom: '1px solid #f1f5f9',
                      cursor: 'pointer',
                      backgroundColor: drawerOrderId === o.id ? '#fdf2f8' : (checked ? '#f8fafc' : 'white')
                    }}
                  >
                    <td style={{ padding: '0.68rem' }} onClick={e => e.stopPropagation()}>
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={e => setSelectedIds(prev => e.target.checked ? [...prev, o.id] : prev.filter(id => id !== o.id))}
                      />
                    </td>
                    <td style={{ padding: '0.68rem' }}>
                      <span style={{
                        display: 'inline-block',
                        fontSize: '0.92rem',
                        fontWeight: '950',
                        color: '#80082E',
                        backgroundColor: '#fdf2f8',
                        border: '1px solid #fbcfe8',
                        padding: '0.22rem 0.6rem',
                        borderRadius: '8px',
                        fontFamily: 'monospace',
                        letterSpacing: '0.02em'
                      }}>
                        {o.order_number}
                      </span>
                    </td>
                    {cols.fecha && (
                      <td style={{ padding: '0.68rem', color: '#64748b', whiteSpace: 'nowrap' }}>
                        {new Date(o.placed_at).toLocaleString('es-CO', { timeZone: 'America/Bogota', dateStyle: 'short', timeStyle: 'short' })}
                      </td>
                    )}
                    {cols.cliente && (
                      <td style={{ padding: '0.68rem' }}>
                        <div style={{ fontWeight: '700' }}>
                          {`${o.customer_snapshot?.firstName || ''} ${o.customer_snapshot?.lastName || ''}`.trim() || o.customer_snapshot?.email || '—'}
                        </div>
                        {o.shipping_address_snapshot?.city && (
                          <div style={{ fontSize: '0.68rem', color: '#64748b' }}>{o.shipping_address_snapshot.city}</div>
                        )}
                      </td>
                    )}
                    {cols.items && <td style={{ padding: '0.68rem' }}>{(o.shop_order_items || []).reduce((acc: number, i: any) => acc + Number(i.quantity || 0), 0)} uds</td>}
                    {cols.total && (
                      <td style={{ padding: '0.68rem', fontWeight: '800', whiteSpace: 'nowrap' }}>
                        {o.currency} {Number(o.total_amount || 0).toLocaleString('es-CO')}
                      </td>
                    )}
                    {cols.operativo && (
                      <td style={{ padding: '0.68rem', fontWeight: '700', color: '#334155' }}>
                        {OPERATIONAL_LABELS[o.operational_status] || o.operational_status}
                      </td>
                    )}
                    {cols.financiero && (
                      <td style={{ padding: '0.68rem' }}>
                        <span style={{ display: 'inline-block', padding: '0.18rem 0.55rem', borderRadius: '999px', fontSize: '0.68rem', fontWeight: '800', backgroundColor: fin.bg, color: fin.color, border: `1px solid ${fin.border}` }}>
                          {fin.label}
                        </span>
                      </td>
                    )}
                    {cols.logistico && (
                      <td style={{ padding: '0.68rem' }}>
                        <span style={{ display: 'inline-block', padding: '0.18rem 0.55rem', borderRadius: '999px', fontSize: '0.68rem', fontWeight: '800', backgroundColor: log.bg, color: log.color, border: `1px solid ${log.border}` }}>
                          {log.label}
                        </span>
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        <div style={{ padding: '0.75rem 1rem', borderTop: '1px solid #e2e8f0', display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.76rem', color: '#64748b' }}>
          <span>Mostrando página {page} de {totalPages} ({totalCount} pedidos)</span>
          <div style={{ display: 'flex', gap: '0.35rem' }}>
            <button type="button" disabled={page <= 1} onClick={() => setPage(p => Math.max(1, p - 1))} style={{ padding: '0.35rem 0.65rem', borderRadius: '7px', border: '1px solid #cbd5e1', backgroundColor: 'white', cursor: page <= 1 ? 'not-allowed' : 'pointer', display: 'inline-flex', alignItems: 'center' }}>
              <ChevronLeft size={14} /> Anterior
            </button>
            <button type="button" disabled={page >= totalPages} onClick={() => setPage(p => Math.min(totalPages, p + 1))} style={{ padding: '0.35rem 0.65rem', borderRadius: '7px', border: '1px solid #cbd5e1', backgroundColor: 'white', cursor: page >= totalPages ? 'not-allowed' : 'pointer', display: 'inline-flex', alignItems: 'center' }}>
              Siguiente <ChevronRight size={14} />
            </button>
          </div>
        </div>
      </div>

      {/* ORDER 360° SLIDE-OVER DRAWER */}
      {drawerOrderId && (
        <div
          onClick={() => setDrawerOrderId(null)}
          style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(15,23,42,0.45)', zIndex: 90, display: 'flex', justifyContent: 'flex-end' }}
        >
          <div
            onClick={e => e.stopPropagation()}
            style={{
              width: '100%', maxWidth: '580px', height: '100%', backgroundColor: 'white',
              boxShadow: '-12px 0 36px rgba(15,23,42,0.2)', display: 'flex', flexDirection: 'column', overflow: 'hidden'
            }}
          >
            <div style={{
              padding: '1rem 1.25rem', borderBottom: '1px solid #e2e8f0',
              background: 'linear-gradient(135deg, #0f172a 0%, #80082E 100%)', color: 'white',
              display: 'flex', justifyContent: 'space-between', alignItems: 'center'
            }}>
              <div>
                <div style={{ fontSize: '0.68rem', fontWeight: '800', opacity: 0.78, textTransform: 'uppercase' }}>Order 360° — Vista Integral</div>
                <div style={{ fontSize: '1.15rem', fontWeight: '900' }}>
                  {drawerData?.order?.order_number || 'Cargando pedido...'}
                </div>
              </div>
              <button type="button" onClick={() => setDrawerOrderId(null)} style={{ background: 'rgba(255,255,255,0.15)', border: 'none', borderRadius: '8px', padding: '0.4rem', color: 'white', cursor: 'pointer' }}>
                <X size={18} />
              </button>
            </div>

            <div style={{ flex: 1, overflowY: 'auto', padding: '1.15rem', display: 'flex', flexDirection: 'column', gap: '1rem', fontSize: '0.78rem' }}>
              {drawerLoading || !drawerData?.order ? (
                <div style={{ padding: '2rem', textAlign: 'center', color: '#64748b' }}>Cargando detalle 360° desde Brainer DB...</div>
              ) : (
                <>
                  {/* Quick Authorized Actions */}
                  <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      disabled={allocatingId === drawerData.order.id}
                      onClick={() => handleAllocateFromDrawer(drawerData.order.id)}
                      style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', padding: '0.48rem 0.9rem', borderRadius: '8px', border: 'none', backgroundColor: '#0f172a', color: 'white', fontSize: '0.75rem', fontWeight: '800', cursor: 'pointer' }}
                    >
                      <Play size={13} /> {allocatingId === drawerData.order.id ? 'Abasteciendo...' : 'Ejecutar Abastecimiento'}
                    </button>
                    <Link href="/shop/packing" style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', padding: '0.48rem 0.9rem', borderRadius: '8px', border: '1px solid #cbd5e1', backgroundColor: 'white', color: '#0f172a', fontSize: '0.75rem', fontWeight: '800', textDecoration: 'none' }}>
                      Ir a Empacado
                    </Link>
                  </div>

                  {/* States */}
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '0.5rem' }}>
                    <div style={{ padding: '0.65rem', borderRadius: '10px', backgroundColor: '#f8fafc', border: '1px solid #e2e8f0' }}>
                      <div style={{ fontSize: '0.66rem', color: '#64748b', fontWeight: '700' }}>Financiero</div>
                      <div style={{ fontWeight: '800', marginTop: '0.15rem' }}>{getFinancialBadge(drawerData.order.financial_status).label}</div>
                    </div>
                    <div style={{ padding: '0.65rem', borderRadius: '10px', backgroundColor: '#f8fafc', border: '1px solid #e2e8f0' }}>
                      <div style={{ fontSize: '0.66rem', color: '#64748b', fontWeight: '700' }}>Logístico</div>
                      <div style={{ fontWeight: '800', marginTop: '0.15rem' }}>{getLogisticBadge(drawerData.order.fulfillment_status, drawerData.order.operational_status).label}</div>
                    </div>
                    <div style={{ padding: '0.65rem', borderRadius: '10px', backgroundColor: '#f8fafc', border: '1px solid #e2e8f0' }}>
                      <div style={{ fontSize: '0.66rem', color: '#64748b', fontWeight: '700' }}>Operativo</div>
                      <div style={{ fontWeight: '800', marginTop: '0.15rem' }}>{OPERATIONAL_LABELS[drawerData.order.operational_status] || drawerData.order.operational_status}</div>
                    </div>
                  </div>

                  {/* Customer & Address */}
                  <div style={{ padding: '0.85rem', borderRadius: '12px', border: '1px solid #e2e8f0', display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontWeight: '900', color: '#0f172a' }}>
                      <MapPin size={15} color="#80082E" /> Cliente y Entrega
                    </div>
                    <div><strong>Nombre:</strong> {`${drawerData.order.customer_snapshot?.firstName || ''} ${drawerData.order.customer_snapshot?.lastName || ''}`.trim() || '—'}</div>
                    <div><strong>Email:</strong> {drawerData.order.customer_snapshot?.email || '—'}</div>
                    <div><strong>Destino:</strong> {[drawerData.order.shipping_address_snapshot?.city, drawerData.order.shipping_address_snapshot?.province, drawerData.order.shipping_address_snapshot?.country].filter(Boolean).join(', ') || '—'}</div>
                  </div>

                  {/* Financials */}
                  <div style={{ padding: '0.85rem', borderRadius: '12px', border: '1px solid #e2e8f0', display: 'flex', flexDirection: 'column', gap: '0.3rem' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontWeight: '900', color: '#0f172a', marginBottom: '0.2rem' }}>
                      <CreditCard size={15} color="#80082E" /> Valores Originales ({drawerData.order.currency})
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}><span>Subtotal</span><span>${Number(drawerData.order.subtotal_amount || 0).toLocaleString('es-CO')}</span></div>
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}><span>Descuentos</span><span>-${Number(drawerData.order.discount_amount || 0).toLocaleString('es-CO')}</span></div>
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}><span>Impuestos</span><span>${Number(drawerData.order.tax_amount || 0).toLocaleString('es-CO')}</span></div>
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}><span>Envío</span><span>${Number(drawerData.order.shipping_amount || 0).toLocaleString('es-CO')}</span></div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', borderTop: '1px solid #e2e8f0', paddingTop: '0.35rem', fontWeight: '900', fontSize: '0.88rem', color: '#80082E' }}>
                      <span>Total</span><span>${Number(drawerData.order.total_amount || 0).toLocaleString('es-CO')}</span>
                    </div>
                  </div>

                  {/* Line Items + ERP Homologation + Allocations */}
                  <div style={{ padding: '0.85rem', borderRadius: '12px', border: '1px solid #e2e8f0', display: 'flex', flexDirection: 'column', gap: '0.55rem' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontWeight: '900', color: '#0f172a' }}>
                      <Package size={15} color="#80082E" /> Líneas y Abastecimiento ({(drawerData.order.shop_order_items || []).length})
                    </div>
                    {(drawerData.order.shop_order_items || []).map((li: any) => (
                      <div key={li.id} style={{ padding: '0.65rem', borderRadius: '10px', backgroundColor: '#f8fafc', border: '1px solid #e2e8f0', display: 'flex', gap: '0.65rem', alignItems: 'center' }}>
                        {li.erp_product?.imagen_url ? (
                          <img src={li.erp_product.imagen_url} alt={li.title} style={{ width: '44px', height: '44px', borderRadius: '8px', objectFit: 'cover', border: '1px solid #cbd5e1' }} />
                        ) : (
                          <div style={{ width: '44px', height: '44px', borderRadius: '8px', backgroundColor: '#e2e8f0', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#64748b', fontSize: '0.65rem', fontWeight: '800' }}>SKU</div>
                        )}
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div style={{ fontWeight: '800', color: '#0f172a' }}>{li.title}</div>
                          <div style={{ fontSize: '0.7rem', color: '#64748b' }}>
                            {li.variant_title || 'Única'} • SKU: <code>{li.sku || '—'}</code> • Cant: <strong>{li.quantity}</strong>
                          </div>
                          <div style={{ fontSize: '0.68rem', marginTop: '0.2rem', display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
                            {li.erp_product ? (
                              <span style={{ color: '#166534', fontWeight: '700', display: 'inline-flex', alignItems: 'center', gap: '0.2rem' }}>
                                <CheckCircle2 size={11} /> ERP: {li.erp_product.nombre_producto} ({li.erp_color?.nombre_color || '—'} / {li.erp_size?.codigo_talla || '—'})
                              </span>
                            ) : (
                              <span style={{ color: '#b45309', fontWeight: '700', display: 'inline-flex', alignItems: 'center', gap: '0.2rem' }}>
                                <AlertTriangle size={11} /> Sin homologar en ERP
                              </span>
                            )}
                          </div>
                          {li.allocations?.length > 0 && (
                            <div style={{ fontSize: '0.68rem', color: '#4338ca', fontWeight: '700', marginTop: '0.15rem' }}>
                              Reservas: {li.allocations.map((a: any) => `${a.warehouse_name || a.source_type}: ${a.quantity} uds (${a.status})`).join(' | ')}
                            </div>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Logistics & Shipments */}
                  <div style={{ padding: '0.85rem', borderRadius: '12px', border: '1px solid #e2e8f0', display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontWeight: '900', color: '#0f172a' }}>
                      <Truck size={15} color="#80082E" /> Packing, Guías y Despacho
                    </div>
                    <div>Sesiones Picking: <strong>{drawerData.pickingSessions?.length || 0}</strong> • Packing: <strong>{drawerData.packingSessions?.length || 0}</strong> • Escaneos: <strong>{drawerData.scanEvents?.length || 0}</strong></div>
                    {drawerData.shipments?.length > 0 ? drawerData.shipments.map((sh: any) => (
                      <div key={sh.id} style={{ padding: '0.45rem', borderRadius: '8px', backgroundColor: '#f8fafc', border: '1px solid #e2e8f0' }}>
                        {sh.carrier_code} • Guía: <strong>{sh.tracking_number || 'Pendiente'}</strong> • Estado: {sh.status}
                      </div>
                    )) : <div style={{ color: '#64748b' }}>Sin guías generadas aún.</div>}
                  </div>

                  {/* Audit Timeline */}
                  <div style={{ padding: '0.85rem', borderRadius: '12px', border: '1px solid #e2e8f0', display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontWeight: '900', color: '#0f172a' }}>
                      <History size={15} color="#80082E" /> Trazabilidad y Auditoría
                    </div>
                    {drawerData.audit?.length > 0 ? drawerData.audit.map((a: any) => (
                      <div key={a.id} style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.72rem', borderBottom: '1px solid #f1f5f9', paddingBottom: '0.25rem' }}>
                        <span><strong>{a.action}</strong> — {a.actor}</span>
                        <span style={{ color: '#64748b' }}>{new Date(a.created_at).toLocaleString('es-CO', { timeZone: 'America/Bogota' })}</span>
                      </div>
                    )) : <div style={{ color: '#64748b' }}>Sin eventos registrados aún para este pedido.</div>}
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
