'use client';

import { useState, useEffect, useMemo } from 'react';
import { supabase } from '@/lib/supabase';
import BrainerHeroBanner, { useBrainer2 } from '@/components/BrainerHeroBanner';
import {
  History,
  Truck,
  ShoppingBag,
  AlertTriangle,
  ShieldCheck,
  Search,
  Download,
  RefreshCw,
  Calendar,
  Building2,
  Store,
  User,
  CheckCircle2,
  Clock,
  XCircle,
  TrendingUp,
  ArrowRight,
  Filter
} from 'lucide-react';

async function fetchAllPages(queryBuilder: any, maxRecords = 50000) {
  let allData: any[] = [];
  let page = 0;
  const pageSize = 1000;
  while (true) {
    const { data, error } = await queryBuilder.range(page * pageSize, (page + 1) * pageSize - 1);
    if (error || !data || data.length === 0) break;
    allData = allData.concat(data);
    if (data.length < pageSize || allData.length >= maxRecords) break;
    page++;
  }
  return allData;
}

export default function HistoryModulePage() {
  const breiner2 = useBrainer2();
  const [activeTab, setActiveTab] = useState<'transfers' | 'sales' | 'rejections' | 'quality'>('transfers');
  const [loading, setLoading] = useState(true);

  // Catalogs
  const [warehouses, setWarehouses] = useState<any[]>([]);
  const [stores, setStores] = useState<any[]>([]);

  // Data
  const [transfers, setTransfers] = useState<any[]>([]);
  const [sales, setSales] = useState<any[]>([]);
  const [rejectedHistory, setRejectedHistory] = useState<any[]>([]);
  const [qualityHistory, setQualityHistory] = useState<any[]>([]);

  // Filters: Transfers
  const [txSearch, setTxSearch] = useState('');
  const [txOrigWh, setTxOrigWh] = useState('all');
  const [txDestWh, setTxDestWh] = useState('all');
  const [txStatus, setTxStatus] = useState('all');
  const [txStartDate, setTxStartDate] = useState('');
  const [txEndDate, setTxEndDate] = useState('');
  const [txPage, setTxPage] = useState(1);

  // Filters: Sales
  const [saleSearch, setSaleSearch] = useState('');
  const [qualitySearch, setQualitySearch] = useState('');
  const [rejSearch, setRejSearch] = useState('');
  const [rejStatusFilter, setRejStatusFilter] = useState('all');
  const [saleStoreId, setSaleStoreId] = useState('all');
  const [saleStartDate, setSaleStartDate] = useState('');
  const [saleEndDate, setSaleEndDate] = useState('');
  const [saleMinAmount, setSaleMinAmount] = useState('');
  const [saleSortBy, setSaleSortBy] = useState<'total_desc' | 'date_desc' | 'items_desc'>('total_desc');
  const [salePage, setSalePage] = useState(1);

  const PAGE_SIZE = 50;

  useEffect(() => {
    loadAllHistory();
  }, []);

  const loadAllHistory = async () => {
    setLoading(true);
    try {
      const [whRes, stRes, txData, salesData] = await Promise.all([
        supabase.from('warehouses').select('id, nombre_bodega, tipo').order('nombre_bodega'),
        supabase.from('stores').select('id, codigo, nombre').order('codigo'),
        fetchAllPages(
          supabase
            .from('finished_goods_transfers')
            .select(`
              id,
              consecutive,
              estado,
              usuario,
              observaciones,
              created_at,
              updated_at,
              warehouse_orig_id,
              warehouse_dest_id,
              orig:warehouses!finished_goods_transfers_warehouse_orig_id_fkey (nombre_bodega),
              dest:warehouses!finished_goods_transfers_warehouse_dest_id_fkey (nombre_bodega),
              finished_goods_transfer_items (cantidad)
            `)
            .order('created_at', { ascending: false }),
          20000
        ),
        fetchAllPages(
          supabase
            .from('pos_sales')
            .select(`
              id,
              consecutive,
              store_id,
              total,
              subtotal,
              descuento,
              estado,
              vendedor,
              cliente_nombre,
              cliente_documento,
              observaciones,
              created_at,
              stores (id, codigo, nombre),
              pos_payments (metodo_pago, monto),
              pos_sale_items (cantidad)
            `)
            .order('created_at', { ascending: false }),
          30000
        )
      ]);

      setWarehouses(whRes.data || []);
      setStores(stRes.data || []);
      setTransfers(txData || []);
      setSales(salesData || []);

      const { data: qHist } = await supabase
        .from('quality_inspections')
        .select('id, status, notes, items_inspected, items_approved, items_rejected, operator_name, updated_at, created_at, sewing_orders(confeccion_code, orders(client_name), workshops(nombre_taller))')
        .or('status.eq.Inhabilitado,notes.ilike.%[INHABILITADO]%')
        .order('updated_at', { ascending: false })
        .limit(300);
      setQualityHistory(qHist || []);
    } catch (err: any) {
      console.error('Error loading history:', err);
      alert('Error cargando históricos: ' + err.message);
    } finally {
      setLoading(false);
    }
  };

  // Filtered Transfers
  const filteredTransfers = useMemo(() => {
    return transfers
      .map((tx: any) => {
        const totalUnits = (tx.finished_goods_transfer_items || []).reduce(
          (sum: number, it: any) => sum + (Number(it.cantidad) || 0),
          0
        );
        const docCode = `TR-${String(tx.consecutive || 0).padStart(4, '0')}`;
        return {
          ...tx,
          docCode,
          totalUnits,
          origName: tx.orig?.nombre_bodega || 'Origen N/D',
          destName: tx.dest?.nombre_bodega || 'Destino N/D'
        };
      })
      .filter((tx: any) => {
        if (txOrigWh !== 'all' && String(tx.warehouse_orig_id) !== txOrigWh) return false;
        if (txDestWh !== 'all' && String(tx.warehouse_dest_id) !== txDestWh) return false;
        if (txStatus !== 'all' && tx.estado !== txStatus) return false;

        const createdDay = tx.created_at ? tx.created_at.slice(0, 10) : '';
        if (txStartDate && createdDay < txStartDate) return false;
        if (txEndDate && createdDay > txEndDate) return false;

        if (txSearch.trim()) {
          const q = txSearch.toLowerCase();
          const match =
            tx.docCode.toLowerCase().includes(q) ||
            tx.origName.toLowerCase().includes(q) ||
            tx.destName.toLowerCase().includes(q) ||
            (tx.usuario || '').toLowerCase().includes(q) ||
            (tx.observaciones || '').toLowerCase().includes(q);
          if (!match) return false;
        }
        return true;
      });
  }, [transfers, txOrigWh, txDestWh, txStatus, txStartDate, txEndDate, txSearch]);

  const txTotalUnits = useMemo(
    () => filteredTransfers.reduce((acc, t) => acc + t.totalUnits, 0),
    [filteredTransfers]
  );

  const txTotalPages = Math.max(1, Math.ceil(filteredTransfers.length / PAGE_SIZE));
  const paginatedTransfers = useMemo(
    () => filteredTransfers.slice((txPage - 1) * PAGE_SIZE, txPage * PAGE_SIZE),
    [filteredTransfers, txPage]
  );

  // Filtered & Ranked Sales
  const filteredSales = useMemo(() => {
    const minAmt = saleMinAmount ? Number(saleMinAmount) : 0;
    const list = sales
      .map((s: any) => {
        const totalUnits = (s.pos_sale_items || []).reduce(
          (sum: number, it: any) => sum + (Number(it.cantidad) || 0),
          0
        );
        const storeName = s.stores?.nombre || 'Punto N/D';
        const storeCode = s.stores?.codigo || '';
        const paymentMethods = (s.pos_payments || []).map((p: any) => p.metodo_pago).filter(Boolean).join(', ') || 'Efectivo';
        const prefix = storeName.substring(0, 3).toUpperCase();
        const docCode = `#${prefix}-${String(s.consecutive || 0).padStart(4, '0')}`;
        return {
          ...s,
          totalUnits,
          storeName,
          storeCode,
          paymentMethods,
          docCode,
          totalNumeric: Number(s.total || 0)
        };
      })
      .filter((s: any) => {
        if (saleStoreId !== 'all' && String(s.store_id || s.stores?.id || '') !== saleStoreId) return false;

        const createdDay = s.created_at ? s.created_at.slice(0, 10) : '';
        if (saleStartDate && createdDay < saleStartDate) return false;
        if (saleEndDate && createdDay > saleEndDate) return false;
        if (minAmt > 0 && s.totalNumeric < minAmt) return false;

        if (saleSearch.trim()) {
          const q = saleSearch.toLowerCase();
          const match =
            s.docCode.toLowerCase().includes(q) ||
            s.storeName.toLowerCase().includes(q) ||
            (s.vendedor || '').toLowerCase().includes(q) ||
            (s.cliente_nombre || '').toLowerCase().includes(q) ||
            (s.cliente_documento || '').toLowerCase().includes(q);
          if (!match) return false;
        }
        return true;
      });

    if (saleSortBy === 'total_desc') {
      list.sort((a, b) => b.totalNumeric - a.totalNumeric);
    } else if (saleSortBy === 'items_desc') {
      list.sort((a, b) => b.totalUnits - a.totalUnits);
    } else {
      list.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
    }

    return list;
  }, [sales, saleStoreId, saleStartDate, saleEndDate, saleMinAmount, saleSearch, saleSortBy]);

  const salesMetrics = useMemo(() => {
    const active = filteredSales.filter(s => s.estado !== 'anulada');
    const totalAmount = active.reduce((acc, s) => acc + s.totalNumeric, 0);
    const totalUnits = active.reduce((acc, s) => acc + s.totalUnits, 0);
    const avgTicket = active.length > 0 ? totalAmount / active.length : 0;
    return { count: active.length, totalAmount, totalUnits, avgTicket };
  }, [filteredSales]);

  const saleTotalPages = Math.max(1, Math.ceil(filteredSales.length / PAGE_SIZE));
  const paginatedSales = useMemo(
    () => filteredSales.slice((salePage - 1) * PAGE_SIZE, salePage * PAGE_SIZE),
    [filteredSales, salePage]
  );

  const handleExportTransfersCSV = () => {
    if (filteredTransfers.length === 0) return alert('No hay traslados para exportar.');
    const BOM = '\uFEFF';
    const headers = [
      'N° Traslado',
      'Fecha Creación',
      'Fecha Autorización / Recepción',
      'Bodega Origen',
      'Bodega Destino',
      'Cantidad de Prendas',
      'Estado',
      'Autorizado / Creado Por',
      'Observaciones'
    ];
    const rows = filteredTransfers.map(tx => [
      tx.docCode,
      tx.created_at ? new Date(tx.created_at).toLocaleString('es-CO') : '',
      tx.updated_at ? new Date(tx.updated_at).toLocaleString('es-CO') : 'Pendiente',
      tx.origName,
      tx.destName,
      tx.totalUnits,
      tx.estado,
      tx.usuario || 'Sistema',
      tx.observaciones || ''
    ].map(v => `"${String(v).replace(/"/g, '""')}"`).join(';'));

    const csv = BOM + [headers.join(';'), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Historico_Traslados_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleExportSalesCSV = () => {
    if (filteredSales.length === 0) return alert('No hay ventas para exportar.');
    const BOM = '\uFEFF';
    const headers = [
      'Factura / Ticket',
      'Fecha',
      'Sucursal / Punto',
      'Vendedor',
      'Cliente',
      'Cantidad Prendas',
      'Método Pago',
      'Total ($)',
      'Estado'
    ];
    const rows = filteredSales.map(s => [
      s.docCode,
      s.created_at ? new Date(s.created_at).toLocaleString('es-CO') : '',
      s.storeName,
      s.vendedor || 'Vendedor',
      s.cliente_nombre || 'Cliente General',
      s.totalUnits,
      s.paymentMethods,
      s.totalNumeric,
      s.estado || 'completada'
    ].map(v => `"${String(v).replace(/"/g, '""')}"`).join(';'));

    const csv = BOM + [headers.join(';'), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Historico_Ventas_Importantes_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div style={{ padding: '1.5rem 2rem', maxWidth: '1440px', margin: '0 auto', display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
      {/* HEADER */}
      {!breiner2 && (
      <div style={{
        padding: '1.35rem 1.75rem',
        borderRadius: '18px',
        position: 'relative',
        overflow: 'hidden',
        backgroundColor: '#3a041d',
        color: 'white',
        boxShadow: '0 10px 28px rgba(72, 4, 34, 0.28)',
        border: '1px solid rgba(255,255,255,0.16)',
        display: 'flex',
        flexWrap: 'wrap',
        justifyContent: 'space-between',
        alignItems: 'center',
        gap: '1rem'
      }}>
        <div style={{
          position: 'absolute',
          inset: 0,
          backgroundImage: 'linear-gradient(90deg, rgba(48,4,26,0.76) 0%, rgba(157,23,77,0.12) 55%, rgba(48,4,26,0.45) 100%), url(/images/textile-fashion-bg.jpg)',
          backgroundSize: 'cover',
          backgroundPosition: 'center',
          filter: 'brightness(1.42) contrast(1.18) saturate(1.3)',
          pointerEvents: 'none',
          zIndex: 0
        }} />
        <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', position: 'relative', zIndex: 1 }}>
          <div style={{
            width: '54px',
            height: '54px',
            borderRadius: '14px',
            background: 'linear-gradient(135deg, #f43f5e 0%, #db2777 50%, #be185d 100%)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            color: 'white',
            boxShadow: '0 6px 16px rgba(219, 39, 119, 0.4)'
          }}>
            <History size={28} />
          </div>
          <div>
            <h1 style={{ margin: 0, fontSize: '1.45rem', fontWeight: '900', color: 'white' }}>Módulo de Históricos</h1>
            <p style={{ margin: '0.2rem 0 0', fontSize: '0.85rem', color: 'rgba(255,255,255,0.8)' }}>
              Consulta histórica de traslados inter-bodega, ventas importantes, rechazos y calidad.
            </p>
          </div>
        </div>

        <button
          onClick={loadAllHistory}
          disabled={loading}
          style={{
            position: 'relative',
            zIndex: 1,
            display: 'flex',
            alignItems: 'center',
            gap: '0.5rem',
            padding: '0.65rem 1.2rem',
            borderRadius: '10px',
            border: 'none',
            backgroundColor: 'white',
            color: '#0f172a',
            fontWeight: '800',
            cursor: loading ? 'not-allowed' : 'pointer'
          }}
        >
          <RefreshCw size={16} className={loading ? 'animate-spin' : ''} />
          {loading ? 'Cargando...' : 'Actualizar Datos'}
        </button>
      </div>
      )}

      {breiner2 && (
        <BrainerHeroBanner
          title="Módulo de Históricos"
          subtitle="Consulta histórica de traslados inter-bodega, ventas importantes, rechazos y calidad"
          icon={<History size={28} />}
          actions={
            <button
              onClick={loadAllHistory}
              disabled={loading}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '0.5rem',
                padding: '0.55rem 1.1rem',
                borderRadius: '10px',
                border: '1px solid rgba(255,255,255,0.3)',
                backgroundColor: 'rgba(255,255,255,0.16)',
                color: 'white',
                fontWeight: '700',
                fontSize: '0.8rem',
                cursor: loading ? 'not-allowed' : 'pointer'
              }}
            >
              <RefreshCw size={15} className={loading ? 'animate-spin' : ''} />
              {loading ? 'Cargando...' : 'Actualizar Datos'}
            </button>
          }
        />
      )}

      {/* TABLERO SUCINTO KPI */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: '1rem' }}>
        {[
          { label: 'Traslados Históricos', value: transfers.length, color: '#059669', bg: 'linear-gradient(135deg, #ecfdf5 0%, #d1fae5 100%)', icon: Truck, tab: 'transfers' as const },
          { label: 'Ventas Importantes', value: sales.length, color: '#80082E', bg: 'linear-gradient(135deg, #fdf2f8 0%, #fce7f3 100%)', icon: ShoppingBag, tab: 'sales' as const },
          { label: 'Rechazos Registrados', value: rejectedHistory.length, color: '#d97706', bg: 'linear-gradient(135deg, #fffbeb 0%, #fef3c7 100%)', icon: AlertTriangle, tab: 'rejections' as const },
          { label: 'Calidad Archivada', value: qualityHistory.length, color: '#2563eb', bg: 'linear-gradient(135deg, #eff6ff 0%, #dbeafe 100%)', icon: ShieldCheck, tab: 'quality' as const }
        ].map((k, i) => (
          <div
            key={i}
            onClick={() => setActiveTab(k.tab)}
            style={{
              padding: '1.25rem 1.4rem',
              borderRadius: '16px',
              background: k.bg,
              border: `2px solid ${k.color}45`,
              boxShadow: `0 6px 18px -6px ${k.color}30`,
              display: 'flex',
              alignItems: 'center',
              gap: '1rem',
              cursor: 'pointer'
            }}
          >
            <div style={{
              width: '50px',
              height: '50px',
              borderRadius: '14px',
              backgroundColor: k.color,
              color: 'white',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
              boxShadow: `0 6px 14px ${k.color}40`
            }}>
              <k.icon size={24} />
            </div>
            <div>
              <div style={{ fontSize: '0.7rem', fontWeight: '800', color: '#475569', textTransform: 'uppercase', letterSpacing: '0.04em' }}>{k.label}</div>
              <div style={{ fontSize: '1.9rem', fontWeight: '950', color: k.color, lineHeight: 1.1 }}>{k.value}</div>
            </div>
          </div>
        ))}
      </div>

      {/* TABS */}
      <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap' }}>
        <button
          onClick={() => setActiveTab('transfers')}
          style={{
            padding: '0.75rem 1.25rem',
            borderRadius: '12px',
            border: '1.5px solid',
            borderColor: activeTab === 'transfers' ? '#059669' : '#e2e8f0',
            backgroundColor: activeTab === 'transfers' ? '#059669' : 'white',
            color: activeTab === 'transfers' ? 'white' : '#334155',
            fontWeight: '800',
            fontSize: '0.9rem',
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            gap: '0.5rem'
          }}
        >
          <Truck size={18} /> Histórico de Traslados ({transfers.length})
        </button>

        <button
          onClick={() => setActiveTab('sales')}
          style={{
            padding: '0.75rem 1.25rem',
            borderRadius: '12px',
            border: '1.5px solid',
            borderColor: activeTab === 'sales' ? '#80082E' : '#e2e8f0',
            backgroundColor: activeTab === 'sales' ? '#80082E' : 'white',
            color: activeTab === 'sales' ? 'white' : '#334155',
            fontWeight: '800',
            fontSize: '0.9rem',
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            gap: '0.5rem'
          }}
        >
          <ShoppingBag size={18} /> Discriminación de Ventas Importantes ({sales.length})
        </button>

        <button
          onClick={async () => {
            setActiveTab('rejections');
            const { data } = await supabase
              .from('individual_garments')
              .select('id, barcode, reference_name, color_name, size_code, status, notes, updated_at')
              .or('notes.ilike.%Liquidado a Taller%,status.eq.Rechazada')
              .order('updated_at', { ascending: false })
              .limit(300);
            setRejectedHistory(data || []);
          }}
          style={{
            padding: '0.75rem 1.25rem',
            borderRadius: '12px',
            border: '1.5px solid',
            borderColor: activeTab === 'rejections' ? '#d97706' : '#e2e8f0',
            backgroundColor: activeTab === 'rejections' ? '#d97706' : 'white',
            color: activeTab === 'rejections' ? 'white' : '#334155',
            fontWeight: '800',
            fontSize: '0.9rem',
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            gap: '0.5rem'
          }}
        >
          ⚠️ Rechazos Liquidados ({rejectedHistory.length})
        </button>

        <button
          onClick={async () => {
            setActiveTab('quality');
            const { data } = await supabase
              .from('quality_inspections')
              .select('id, status, notes, items_inspected, items_approved, items_rejected, operator_name, updated_at, created_at, sewing_orders(confeccion_code, orders(client_name), workshops(nombre_taller))')
              .or('status.eq.Inhabilitado,notes.ilike.%[INHABILITADO]%')
              .order('updated_at', { ascending: false })
              .limit(300);
            setQualityHistory(data || []);
          }}
          style={{
            padding: '0.75rem 1.25rem',
            borderRadius: '12px',
            border: '1.5px solid',
            borderColor: activeTab === 'quality' ? '#475569' : '#e2e8f0',
            backgroundColor: activeTab === 'quality' ? '#475569' : 'white',
            color: activeTab === 'quality' ? 'white' : '#334155',
            fontWeight: '800',
            fontSize: '0.9rem',
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            gap: '0.5rem'
          }}
        >
          📦 Calidad ({qualityHistory.length})
        </button>
      </div>

      {/* TAB 4: HISTÓRICO DE CALIDAD */}
      {activeTab === 'quality' && (
        <div className="card" style={{ padding: '1.25rem', borderRadius: '16px', border: '1px solid #e2e8f0' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem', flexWrap: 'wrap', gap: '0.75rem' }}>
            <div>
              <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: '900', color: '#0f172a' }}>Órdenes de Calidad en Históricos</h3>
              <p style={{ margin: '0.2rem 0 0', fontSize: '0.8rem', color: '#64748b' }}>Órdenes marcadas desde el módulo de Calidad para ocultarlas de la vista activa.</p>
            </div>
            <div style={{ position: 'relative', minWidth: '280px', flex: '0 1 360px' }}>
              <Search size={16} style={{ position: 'absolute', left: '0.75rem', top: '50%', transform: 'translateY(-50%)', color: '#94a3b8' }} />
              <input
                type="text"
                value={qualitySearch}
                onChange={e => setQualitySearch(e.target.value)}
                placeholder="Buscar orden, cliente o taller..."
                style={{ width: '100%', padding: '0.55rem 0.75rem 0.55rem 2.25rem', borderRadius: '10px', border: '1px solid #cbd5e1', fontSize: '0.82rem' }}
              />
            </div>
          </div>
          {qualityHistory.length === 0 ? (
            <div style={{ padding: '2.5rem', textAlign: 'center', color: '#64748b', fontSize: '0.9rem' }}>
              No hay órdenes de calidad marcadas en históricos.
            </div>
          ) : (
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.85rem' }}>
                <thead>
                  <tr style={{ borderBottom: '2px solid #e2e8f0', textAlign: 'left', color: '#475569', fontSize: '0.75rem', textTransform: 'uppercase' }}>
                    <th style={{ padding: '0.75rem' }}>Orden / Confección</th>
                    <th style={{ padding: '0.75rem' }}>Cliente</th>
                    <th style={{ padding: '0.75rem' }}>Taller</th>
                    <th style={{ padding: '0.75rem' }}>Aprobadas / Rech.</th>
                    <th style={{ padding: '0.75rem' }}>Fecha</th>
                    <th style={{ padding: '0.75rem', textAlign: 'right' }}>Acción</th>
                  </tr>
                </thead>
                <tbody>
                  {qualityHistory.filter((q: any) => {
                    const term = qualitySearch.trim().toLowerCase();
                    if (!term) return true;
                    return [
                      q.sewing_orders?.confeccion_code,
                      q.sewing_orders?.orders?.client_name,
                      q.sewing_orders?.workshops?.nombre_taller,
                      q.id
                    ].some(v => String(v || '').toLowerCase().includes(term));
                  }).map((q: any) => (
                    <tr key={q.id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                      <td style={{ padding: '0.75rem', fontWeight: '800', color: '#80082E' }}>
                        {q.sewing_orders?.confeccion_code || q.id.slice(0, 8)}
                      </td>
                      <td style={{ padding: '0.75rem', fontWeight: '600' }}>
                        {q.sewing_orders?.orders?.client_name || '—'}
                      </td>
                      <td style={{ padding: '0.75rem', color: '#475569' }}>
                        {q.sewing_orders?.workshops?.nombre_taller || '—'}
                      </td>
                      <td style={{ padding: '0.75rem' }}>
                        <span style={{ color: '#059669', fontWeight: '800' }}>{q.items_approved || 0}</span>
                        {' / '}
                        <span style={{ color: '#dc2626', fontWeight: '800' }}>{q.items_rejected || 0}</span>
                      </td>
                      <td style={{ padding: '0.75rem', color: '#64748b', fontSize: '0.8rem' }}>
                        {q.updated_at ? new Date(q.updated_at).toLocaleDateString('es-CO') : '—'}
                      </td>
                      <td style={{ padding: '0.75rem', textAlign: 'right' }}>
                        <button
                          onClick={async () => {
                            const { error } = await supabase
                              .from('quality_inspections')
                              .update({
                                status: 'Pendiente',
                                notes: (q.notes || '').replace('[INHABILITADO] ', ''),
                                updated_at: new Date().toISOString()
                              })
                              .eq('id', q.id);
                            if (!error) {
                              setQualityHistory(prev => prev.filter(item => item.id !== q.id));
                            }
                          }}
                          style={{
                            padding: '0.35rem 0.75rem',
                            fontSize: '0.75rem',
                            fontWeight: '800',
                            backgroundColor: '#0284c7',
                            color: 'white',
                            border: 'none',
                            borderRadius: '8px',
                            cursor: 'pointer'
                          }}
                        >
                          ↩️ Restaurar a Calidad
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* TAB 1: HISTÓRICO DE TRASLADOS */}
      {activeTab === 'transfers' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
          {/* Filtros Traslados */}
          <div className="card" style={{ padding: '1.25rem', borderRadius: '16px', border: '1px solid #e2e8f0', display: 'flex', flexWrap: 'wrap', gap: '0.85rem', alignItems: 'flex-end' }}>
            <div>
              <label style={{ display: 'block', fontSize: '0.72rem', fontWeight: '800', color: '#64748b', marginBottom: '0.25rem' }}>BUSCAR TRASLADO / USUARIO</label>
              <div style={{ position: 'relative' }}>
                <Search size={14} style={{ position: 'absolute', left: '0.75rem', top: '50%', transform: 'translateY(-50%)', color: '#94a3b8' }} />
                <input
                  type="text"
                  placeholder="TR-0250, bodega, autorizador..."
                  value={txSearch}
                  onChange={e => { setTxSearch(e.target.value); setTxPage(1); }}
                  style={{ padding: '0.5rem 0.75rem 0.5rem 2.1rem', borderRadius: '10px', border: '1.5px solid #cbd5e1', fontSize: '0.82rem', width: '220px' }}
                />
              </div>
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '0.72rem', fontWeight: '800', color: '#64748b', marginBottom: '0.25rem' }}>DE DÓNDE (ORIGEN)</label>
              <select value={txOrigWh} onChange={e => { setTxOrigWh(e.target.value); setTxPage(1); }} style={{ padding: '0.5rem 0.75rem', borderRadius: '10px', border: '1.5px solid #cbd5e1', fontSize: '0.82rem', backgroundColor: 'white' }}>
                <option value="all">Todas las bodegas</option>
                {warehouses.map(w => <option key={w.id} value={w.id}>{w.nombre_bodega}</option>)}
              </select>
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '0.72rem', fontWeight: '800', color: '#64748b', marginBottom: '0.25rem' }}>HACIA DÓNDE (DESTINO)</label>
              <select value={txDestWh} onChange={e => { setTxDestWh(e.target.value); setTxPage(1); }} style={{ padding: '0.5rem 0.75rem', borderRadius: '10px', border: '1.5px solid #cbd5e1', fontSize: '0.82rem', backgroundColor: 'white' }}>
                <option value="all">Todas las bodegas</option>
                {warehouses.map(w => <option key={w.id} value={w.id}>{w.nombre_bodega}</option>)}
              </select>
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '0.72rem', fontWeight: '800', color: '#64748b', marginBottom: '0.25rem' }}>ESTADO</label>
              <select value={txStatus} onChange={e => { setTxStatus(e.target.value); setTxPage(1); }} style={{ padding: '0.5rem 0.75rem', borderRadius: '10px', border: '1.5px solid #cbd5e1', fontSize: '0.82rem', backgroundColor: 'white' }}>
                <option value="all">Todos</option>
                <option value="Recibida">Recibida</option>
                <option value="Parcialmente Recibida">Parcialmente Recibida</option>
                <option value="Pendiente">Pendiente</option>
                <option value="Cancelada">Cancelada</option>
              </select>
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '0.72rem', fontWeight: '800', color: '#64748b', marginBottom: '0.25rem' }}>DESDE</label>
              <input type="date" value={txStartDate} onChange={e => { setTxStartDate(e.target.value); setTxPage(1); }} style={{ padding: '0.45rem 0.65rem', borderRadius: '10px', border: '1.5px solid #cbd5e1', fontSize: '0.82rem' }} />
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '0.72rem', fontWeight: '800', color: '#64748b', marginBottom: '0.25rem' }}>HASTA</label>
              <input type="date" value={txEndDate} onChange={e => { setTxEndDate(e.target.value); setTxPage(1); }} style={{ padding: '0.45rem 0.65rem', borderRadius: '10px', border: '1.5px solid #cbd5e1', fontSize: '0.82rem' }} />
            </div>

            <button
              onClick={handleExportTransfersCSV}
              style={{
                marginLeft: 'auto',
                display: 'flex',
                alignItems: 'center',
                gap: '0.4rem',
                padding: '0.55rem 1rem',
                borderRadius: '10px',
                border: 'none',
                backgroundColor: '#10b981',
                color: 'white',
                fontWeight: '800',
                fontSize: '0.82rem',
                cursor: 'pointer'
              }}
            >
              <Download size={15} /> Exportar CSV
            </button>
          </div>

          {/* Resumen rápido */}
          <div style={{ display: 'flex', gap: '1rem', flexWrap: 'wrap' }}>
            <div className="card" style={{ padding: '1rem 1.25rem', borderRadius: '14px', border: '1px solid #e2e8f0', flex: 1, minWidth: '200px' }}>
              <span style={{ fontSize: '0.72rem', fontWeight: '800', color: '#64748b' }}>TRASLADOS FILTRADOS</span>
              <div style={{ fontSize: '1.4rem', fontWeight: '900', color: '#0f172a' }}>{filteredTransfers.length.toLocaleString('es-CO')}</div>
            </div>
            <div className="card" style={{ padding: '1rem 1.25rem', borderRadius: '14px', border: '1px solid #e2e8f0', flex: 1, minWidth: '200px' }}>
              <span style={{ fontSize: '0.72rem', fontWeight: '800', color: '#64748b' }}>TOTAL PRENDAS TRASLADADAS</span>
              <div style={{ fontSize: '1.4rem', fontWeight: '900', color: '#059669' }}>{txTotalUnits.toLocaleString('es-CO')} uds</div>
            </div>
          </div>

          {/* Tabla Traslados */}
          <div className="card" style={{ padding: 0, overflow: 'hidden', borderRadius: '16px', border: '1px solid #e2e8f0' }}>
            <div style={{ maxHeight: '560px', overflowY: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.82rem' }}>
                <thead style={{ backgroundColor: '#f1f5f9', position: 'sticky', top: 0 }}>
                  <tr>
                    <th style={{ padding: '0.85rem 1rem', fontWeight: '800', color: '#475569' }}>N° Traslado</th>
                    <th style={{ padding: '0.85rem 1rem', fontWeight: '800', color: '#475569' }}>Fecha Creación</th>
                    <th style={{ padding: '0.85rem 1rem', fontWeight: '800', color: '#475569' }}>De Dónde → Hacia Dónde</th>
                    <th style={{ padding: '0.85rem 1rem', fontWeight: '800', color: '#475569' }}>Cantidad Prendas</th>
                    <th style={{ padding: '0.85rem 1rem', fontWeight: '800', color: '#475569' }}>Quién Autorizó</th>
                    <th style={{ padding: '0.85rem 1rem', fontWeight: '800', color: '#475569' }}>Fecha Autorización / Recepción</th>
                    <th style={{ padding: '0.85rem 1rem', fontWeight: '800', color: '#475569' }}>Estado</th>
                  </tr>
                </thead>
                <tbody>
                  {paginatedTransfers.map((tx: any) => (
                    <tr key={tx.id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                      <td style={{ padding: '0.8rem 1rem', fontFamily: 'monospace', fontWeight: '900', color: '#059669' }}>{tx.docCode}</td>
                      <td style={{ padding: '0.8rem 1rem', color: '#475569' }}>{tx.created_at ? new Date(tx.created_at).toLocaleString('es-CO') : '—'}</td>
                      <td style={{ padding: '0.8rem 1rem', fontWeight: '700', color: '#0f172a' }}>
                        {tx.origName} <span style={{ color: '#94a3b8', margin: '0 0.3rem' }}>→</span> {tx.destName}
                      </td>
                      <td style={{ padding: '0.8rem 1rem', fontWeight: '900', color: '#0f172a' }}>{tx.totalUnits.toLocaleString('es-CO')} uds</td>
                      <td style={{ padding: '0.8rem 1rem', color: '#334155', fontWeight: '600' }}>{tx.usuario || 'Sistema'}</td>
                      <td style={{ padding: '0.8rem 1rem', color: '#475569' }}>{tx.updated_at ? new Date(tx.updated_at).toLocaleString('es-CO') : '—'}</td>
                      <td style={{ padding: '0.8rem 1rem' }}>
                        <span style={{
                          padding: '0.2rem 0.55rem',
                          borderRadius: '6px',
                          fontSize: '0.72rem',
                          fontWeight: '800',
                          backgroundColor: tx.estado === 'Recibida' ? '#dcfce7' : tx.estado === 'Cancelada' ? '#fee2e2' : '#fef3c7',
                          color: tx.estado === 'Recibida' ? '#166534' : tx.estado === 'Cancelada' ? '#991b1b' : '#92400e'
                        }}>
                          {tx.estado}
                        </span>
                      </td>
                    </tr>
                  ))}
                  {paginatedTransfers.length === 0 && (
                    <tr><td colSpan={7} style={{ padding: '3rem', textAlign: 'center', color: '#94a3b8' }}>No hay traslados que coincidan con los filtros.</td></tr>
                  )}
                </tbody>
              </table>
            </div>
            {/* Paginación */}
            <div style={{ padding: '0.8rem 1rem', backgroundColor: '#f8fafc', borderTop: '1px solid #e2e8f0', display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.8rem' }}>
              <span>Página {txPage} de {txTotalPages} ({filteredTransfers.length} registros)</span>
              <div style={{ display: 'flex', gap: '0.5rem' }}>
                <button disabled={txPage <= 1} onClick={() => setTxPage(p => Math.max(1, p - 1))} style={{ padding: '0.35rem 0.75rem', borderRadius: '8px', border: '1px solid #cbd5e1', backgroundColor: 'white', cursor: txPage <= 1 ? 'not-allowed' : 'pointer' }}>Anterior</button>
                <button disabled={txPage >= txTotalPages} onClick={() => setTxPage(p => Math.min(txTotalPages, p + 1))} style={{ padding: '0.35rem 0.75rem', borderRadius: '8px', border: '1px solid #cbd5e1', backgroundColor: 'white', cursor: txPage >= txTotalPages ? 'not-allowed' : 'pointer' }}>Siguiente</button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: DISCRIMINACIÓN DE VENTAS IMPORTANTES */}
      {activeTab === 'rejections' && (
        <div className="card" style={{ padding: '1rem', borderRadius: '12px', border: '1px solid #e2e8f0', backgroundColor: 'white' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem', flexWrap: 'wrap', gap: '0.75rem' }}>
            <h3 style={{ margin: 0, fontSize: '0.95rem', fontWeight: '900', color: '#0f172a' }}>
              Histórico de Productos Rechazados y Liquidados
            </h3>
            <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', alignItems: 'center' }}>
              <div style={{ position: 'relative', minWidth: '240px' }}>
                <Search size={16} style={{ position: 'absolute', left: '0.75rem', top: '50%', transform: 'translateY(-50%)', color: '#94a3b8' }} />
                <input
                  type="text"
                  value={rejSearch}
                  onChange={e => setRejSearch(e.target.value)}
                  placeholder="Buscar código, referencia, color..."
                  style={{ width: '100%', padding: '0.5rem 0.75rem 0.5rem 2.25rem', borderRadius: '10px', border: '1px solid #cbd5e1', fontSize: '0.8rem' }}
                />
              </div>
              <select
                value={rejStatusFilter}
                onChange={e => setRejStatusFilter(e.target.value)}
                style={{ padding: '0.5rem 0.75rem', borderRadius: '10px', border: '1px solid #cbd5e1', fontSize: '0.8rem', backgroundColor: 'white' }}
              >
                <option value="all">Todos los estados</option>
                <option value="Rechazada">Rechazada</option>
                <option value="Liquidado">Liquidado a Taller</option>
              </select>
            </div>
          </div>
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.78rem' }}>
              <thead>
                <tr style={{ backgroundColor: '#f8fafc', textAlign: 'left', borderBottom: '1px solid #e2e8f0' }}>
                  <th style={{ padding: '0.6rem' }}>Código</th>
                  <th style={{ padding: '0.6rem' }}>Referencia</th>
                  <th style={{ padding: '0.6rem' }}>Color / Talla</th>
                  <th style={{ padding: '0.6rem' }}>Estado</th>
                  <th style={{ padding: '0.6rem' }}>Detalle / Liquidación</th>
                  <th style={{ padding: '0.6rem' }}>Fecha</th>
                </tr>
              </thead>
              <tbody>
                {rejectedHistory.filter((g: any) => {
                  const q = rejSearch.trim().toLowerCase();
                  const matchQ = !q || [g.barcode, g.reference_name, g.color_name, g.notes].some(v => String(v || '').toLowerCase().includes(q));
                  const matchStatus = rejStatusFilter === 'all' || (rejStatusFilter === 'Liquidado' ? String(g.notes || '').toLowerCase().includes('liquidado') : g.status === rejStatusFilter);
                  return matchQ && matchStatus;
                }).length === 0 ? (
                  <tr><td colSpan={6} style={{ padding: '1rem', textAlign: 'center', color: '#64748b' }}>Sin registros de rechazos liquidados.</td></tr>
                ) : rejectedHistory.filter((g: any) => {
                  const q = rejSearch.trim().toLowerCase();
                  const matchQ = !q || [g.barcode, g.reference_name, g.color_name, g.notes].some(v => String(v || '').toLowerCase().includes(q));
                  const matchStatus = rejStatusFilter === 'all' || (rejStatusFilter === 'Liquidado' ? String(g.notes || '').toLowerCase().includes('liquidado') : g.status === rejStatusFilter);
                  return matchQ && matchStatus;
                }).map((g: any) => (
                  <tr key={g.id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                    <td style={{ padding: '0.6rem', fontFamily: 'monospace', fontWeight: '700' }}>{g.barcode}</td>
                    <td style={{ padding: '0.6rem' }}>{g.reference_name}</td>
                    <td style={{ padding: '0.6rem' }}>{g.color_name} / {g.size_code}</td>
                    <td style={{ padding: '0.6rem', fontWeight: '800' }}>{g.status}</td>
                    <td style={{ padding: '0.6rem', color: '#475569' }}>{g.notes || '—'}</td>
                    <td style={{ padding: '0.6rem', color: '#64748b' }}>{g.updated_at ? new Date(g.updated_at).toLocaleString('es-CO') : '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {activeTab === 'sales' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
          {/* Filtros Ventas */}
          <div className="card" style={{ padding: '1.25rem', borderRadius: '16px', border: '1px solid #e2e8f0', display: 'flex', flexWrap: 'wrap', gap: '0.85rem', alignItems: 'flex-end' }}>
            <div>
              <label style={{ display: 'block', fontSize: '0.72rem', fontWeight: '800', color: '#64748b', marginBottom: '0.25rem' }}>BUSCAR FACTURA / CLIENTE / VENDEDOR</label>
              <div style={{ position: 'relative' }}>
                <Search size={14} style={{ position: 'absolute', left: '0.75rem', top: '50%', transform: 'translateY(-50%)', color: '#94a3b8' }} />
                <input
                  type="text"
                  placeholder="Ticket, vendedor, cliente..."
                  value={saleSearch}
                  onChange={e => { setSaleSearch(e.target.value); setSalePage(1); }}
                  style={{ padding: '0.5rem 0.75rem 0.5rem 2.1rem', borderRadius: '10px', border: '1.5px solid #cbd5e1', fontSize: '0.82rem', width: '210px' }}
                />
              </div>
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '0.72rem', fontWeight: '800', color: '#64748b', marginBottom: '0.25rem' }}>PUNTO / SUCURSAL</label>
              <select value={saleStoreId} onChange={e => { setSaleStoreId(e.target.value); setSalePage(1); }} style={{ padding: '0.5rem 0.75rem', borderRadius: '10px', border: '1.5px solid #cbd5e1', fontSize: '0.82rem', backgroundColor: 'white' }}>
                <option value="all">Todos los puntos ({stores.length})</option>
                {stores.map(st => <option key={st.id} value={st.id}>{st.nombre} ({st.codigo})</option>)}
              </select>
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '0.72rem', fontWeight: '800', color: '#64748b', marginBottom: '0.25rem' }}>MONTO MÍNIMO ($)</label>
              <input type="number" placeholder="Ej: 200000" value={saleMinAmount} onChange={e => { setSaleMinAmount(e.target.value); setSalePage(1); }} style={{ padding: '0.5rem 0.75rem', borderRadius: '10px', border: '1.5px solid #cbd5e1', fontSize: '0.82rem', width: '130px' }} />
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '0.72rem', fontWeight: '800', color: '#64748b', marginBottom: '0.25rem' }}>ORDENAR POR</label>
              <select value={saleSortBy} onChange={e => setSaleSortBy(e.target.value as any)} style={{ padding: '0.5rem 0.75rem', borderRadius: '10px', border: '1.5px solid #cbd5e1', fontSize: '0.82rem', backgroundColor: 'white' }}>
                <option value="total_desc">Mayor Valor ($)</option>
                <option value="items_desc">Mayor Cantidad de Prendas</option>
                <option value="date_desc">Más Recientes</option>
              </select>
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '0.72rem', fontWeight: '800', color: '#64748b', marginBottom: '0.25rem' }}>DESDE</label>
              <input type="date" value={saleStartDate} onChange={e => { setSaleStartDate(e.target.value); setSalePage(1); }} style={{ padding: '0.45rem 0.65rem', borderRadius: '10px', border: '1.5px solid #cbd5e1', fontSize: '0.82rem' }} />
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '0.72rem', fontWeight: '800', color: '#64748b', marginBottom: '0.25rem' }}>HASTA</label>
              <input type="date" value={saleEndDate} onChange={e => { setSaleEndDate(e.target.value); setSalePage(1); }} style={{ padding: '0.45rem 0.65rem', borderRadius: '10px', border: '1.5px solid #cbd5e1', fontSize: '0.82rem' }} />
            </div>

            <button
              onClick={handleExportSalesCSV}
              style={{
                marginLeft: 'auto',
                display: 'flex',
                alignItems: 'center',
                gap: '0.4rem',
                padding: '0.55rem 1rem',
                borderRadius: '10px',
                border: 'none',
                backgroundColor: '#10b981',
                color: 'white',
                fontWeight: '800',
                fontSize: '0.82rem',
                cursor: 'pointer'
              }}
            >
              <Download size={15} /> Exportar CSV
            </button>
          </div>

          {/* Resumen Ventas */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '1rem' }}>
            <div className="card" style={{ padding: '1rem 1.25rem', borderRadius: '14px', border: '1px solid #e2e8f0' }}>
              <span style={{ fontSize: '0.72rem', fontWeight: '800', color: '#64748b' }}>VENTAS ACTIVAS</span>
              <div style={{ fontSize: '1.4rem', fontWeight: '900', color: '#0f172a' }}>{salesMetrics.count.toLocaleString('es-CO')}</div>
            </div>
            <div className="card" style={{ padding: '1rem 1.25rem', borderRadius: '14px', border: '1px solid #e2e8f0' }}>
              <span style={{ fontSize: '0.72rem', fontWeight: '800', color: '#64748b' }}>TOTAL FACTURADO</span>
              <div style={{ fontSize: '1.4rem', fontWeight: '900', color: '#80082E' }}>${Math.round(salesMetrics.totalAmount).toLocaleString('es-CO')}</div>
            </div>
            <div className="card" style={{ padding: '1rem 1.25rem', borderRadius: '14px', border: '1px solid #e2e8f0' }}>
              <span style={{ fontSize: '0.72rem', fontWeight: '800', color: '#64748b' }}>PRENDAS VENDIDAS</span>
              <div style={{ fontSize: '1.4rem', fontWeight: '900', color: '#0f172a' }}>{salesMetrics.totalUnits.toLocaleString('es-CO')} uds</div>
            </div>
            <div className="card" style={{ padding: '1rem 1.25rem', borderRadius: '14px', border: '1px solid #e2e8f0' }}>
              <span style={{ fontSize: '0.72rem', fontWeight: '800', color: '#64748b' }}>TICKET PROMEDIO</span>
              <div style={{ fontSize: '1.4rem', fontWeight: '900', color: '#0284c7' }}>${Math.round(salesMetrics.avgTicket).toLocaleString('es-CO')}</div>
            </div>
          </div>

          {/* Tabla Ventas */}
          <div className="card" style={{ padding: 0, overflow: 'hidden', borderRadius: '16px', border: '1px solid #e2e8f0' }}>
            <div style={{ maxHeight: '560px', overflowY: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.82rem' }}>
                <thead style={{ backgroundColor: '#f1f5f9', position: 'sticky', top: 0 }}>
                  <tr>
                    <th style={{ padding: '0.85rem 1rem', fontWeight: '800', color: '#475569' }}>Factura / Ticket</th>
                    <th style={{ padding: '0.85rem 1rem', fontWeight: '800', color: '#475569' }}>Fecha</th>
                    <th style={{ padding: '0.85rem 1rem', fontWeight: '800', color: '#475569' }}>Sucursal / Punto</th>
                    <th style={{ padding: '0.85rem 1rem', fontWeight: '800', color: '#475569' }}>Vendedor / Cliente</th>
                    <th style={{ padding: '0.85rem 1rem', fontWeight: '800', color: '#475569' }}>Prendas</th>
                    <th style={{ padding: '0.85rem 1rem', fontWeight: '800', color: '#475569' }}>Método Pago</th>
                    <th style={{ padding: '0.85rem 1rem', fontWeight: '800', color: '#475569', textAlign: 'right' }}>Total Venta</th>
                  </tr>
                </thead>
                <tbody>
                  {paginatedSales.map((s: any) => (
                    <tr key={s.id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                      <td style={{ padding: '0.8rem 1rem', fontFamily: 'monospace', fontWeight: '900', color: '#80082E' }}>{s.docCode}</td>
                      <td style={{ padding: '0.8rem 1rem', color: '#475569' }}>{s.created_at ? new Date(s.created_at).toLocaleString('es-CO') : '—'}</td>
                      <td style={{ padding: '0.8rem 1rem', fontWeight: '700', color: '#0f172a' }}>{s.storeName}</td>
                      <td style={{ padding: '0.8rem 1rem' }}>
                        <div style={{ fontWeight: '700', color: '#334155' }}>{s.vendedor || 'Vendedor'}</div>
                        <div style={{ fontSize: '0.72rem', color: '#64748b' }}>{s.cliente_nombre || 'Cliente General'}</div>
                      </td>
                      <td style={{ padding: '0.8rem 1rem', fontWeight: '800' }}>{s.totalUnits} uds</td>
                      <td style={{ padding: '0.8rem 1rem', color: '#475569' }}>{s.paymentMethods}</td>
                      <td style={{ padding: '0.8rem 1rem', textAlign: 'right', fontWeight: '900', color: '#0f172a' }}>
                        ${s.totalNumeric.toLocaleString('es-CO')}
                      </td>
                    </tr>
                  ))}
                  {paginatedSales.length === 0 && (
                    <tr><td colSpan={7} style={{ padding: '3rem', textAlign: 'center', color: '#94a3b8' }}>No hay ventas que coincidan con los filtros.</td></tr>
                  )}
                </tbody>
              </table>
            </div>
            {/* Paginación */}
            <div style={{ padding: '0.8rem 1rem', backgroundColor: '#f8fafc', borderTop: '1px solid #e2e8f0', display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.8rem' }}>
              <span>Página {salePage} de {saleTotalPages} ({filteredSales.length} registros)</span>
              <div style={{ display: 'flex', gap: '0.5rem' }}>
                <button disabled={salePage <= 1} onClick={() => setSalePage(p => Math.max(1, p - 1))} style={{ padding: '0.35rem 0.75rem', borderRadius: '8px', border: '1px solid #cbd5e1', backgroundColor: 'white', cursor: salePage <= 1 ? 'not-allowed' : 'pointer' }}>Anterior</button>
                <button disabled={salePage >= saleTotalPages} onClick={() => setSalePage(p => Math.min(saleTotalPages, p + 1))} style={{ padding: '0.35rem 0.75rem', borderRadius: '8px', border: '1px solid #cbd5e1', backgroundColor: 'white', cursor: salePage >= saleTotalPages ? 'not-allowed' : 'pointer' }}>Siguiente</button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
