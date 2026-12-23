'use client';

import React, { useState, useEffect, useMemo, useCallback } from 'react';
import * as XLSX from 'xlsx';
import {
  Calendar,
  ChevronLeft,
  ChevronRight,
  Download,
  Printer,
  RefreshCw,
  TrendingUp,
  TrendingDown,
  DollarSign,
  FileCheck2,
  FileWarning,
  Globe,
  Store,
  Search,
  Filter,
  Sparkles,
  Award,
  BarChart3,
  Layers,
  Loader2,
  AlertCircle,
  CreditCard,
  ArrowUpRight,
  RotateCcw,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  AreaChart,
  Area,
  PieChart,
  Pie,
  Cell,
} from 'recharts';

interface StoreInfo {
  id: string;
  codigo: string;
  nombre: string;
  channel: 'online' | 'presencial';
  isTest: boolean;
}

interface SaleRecord {
  id: string;
  consecutive: number;
  date: string;
  day: number;
  created_at: string;
  store_id: string;
  store_code: string;
  store_name: string;
  channel: 'online' | 'presencial';
  client_name: string;
  client_document: string;
  vendedor: string;
  concepto_venta: string;
  subtotal: number;
  descuento: number;
  impuestos: number;
  total: number;
  estado: string;
  dian: boolean;
  dian_invoice: string | null;
  payment_hint: string;
  observaciones: string;
}

interface ApiResponse {
  month: string;
  prevMonth: string;
  daysInMonth: number;
  stores: StoreInfo[];
  prevSummary: { total: number; count: number };
  sales: SaleRecord[];
}

const STORE_COLORS = ['#74082a', '#2563eb', '#10b981', '#f59e0b', '#7c3aed', '#ec4899', '#0ea5e9'];
const CHANNEL_COLORS = { online: '#2563eb', presencial: '#74082a' };
const DIAN_COLORS = { dian: '#10b981', nonDian: '#94a3b8' };

const formatCOP = (value: number) =>
  `$${Math.round(value || 0).toLocaleString('es-CO')}`;

const formatShortCOP = (value: number) => {
  if (Math.abs(value) >= 1_000_000) return `$${(value / 1_000_000).toFixed(1)}M`;
  if (Math.abs(value) >= 1_000) return `$${Math.round(value / 1_000)}K`;
  return `$${Math.round(value)}`;
};

const getMonthLabel = (ym: string) => {
  const [y, m] = ym.split('-').map(Number);
  if (!y || !m) return ym;
  const d = new Date(y, m - 1, 1);
  return d.toLocaleDateString('es-CO', { month: 'long', year: 'numeric' }).replace(/^\w/, (c) => c.toUpperCase());
};

const shiftMonth = (ym: string, delta: number) => {
  const [y, m] = ym.split('-').map(Number);
  const d = new Date(y, m - 1 + delta, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
};

export default function MonthlySalesExecutiveReport() {
  const currentMonth = useMemo(() => {
    const nowBogota = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Bogota' });
    return nowBogota.slice(0, 7);
  }, []);

  const [month, setMonth] = useState<string>(currentMonth);
  const [includeTest, setIncludeTest] = useState<boolean>(false);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [data, setData] = useState<ApiResponse | null>(null);

  // Filters
  const [filterStore, setFilterStore] = useState<string>('all');
  const [filterChannel, setFilterChannel] = useState<'all' | 'online' | 'presencial'>('all');
  const [filterDian, setFilterDian] = useState<'all' | 'dian' | 'non_dian'>('all');
  const [filterConcept, setFilterConcept] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [activeSection, setActiveSection] = useState<'resumen' | 'diario' | 'detalle'>('resumen');
  const [detailPage, setDetailPage] = useState<number>(0);
  const pageSize = 25;

  const fetchData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(
        `/api/analytics/monthly-sales?month=${encodeURIComponent(month)}&includeTest=${includeTest}`,
        { cache: 'no-store' }
      );
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Error cargando reporte');
      setData(json);
      setDetailPage(0);
    } catch (e: any) {
      setError(e?.message || 'No se pudo cargar el reporte');
    } finally {
      setLoading(false);
    }
  }, [month, includeTest]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const availableConcepts = useMemo(() => {
    if (!data?.sales) return [];
    const set = new Set<string>();
    data.sales.forEach((s) => set.add(s.concepto_venta));
    return Array.from(set).sort();
  }, [data]);

  const filteredSales = useMemo(() => {
    if (!data?.sales) return [];
    const q = searchQuery.trim().toLowerCase();
    return data.sales.filter((s) => {
      if (filterStore !== 'all' && s.store_id !== filterStore) return false;
      if (filterChannel !== 'all' && s.channel !== filterChannel) return false;
      if (filterDian === 'dian' && !s.dian) return false;
      if (filterDian === 'non_dian' && s.dian) return false;
      if (filterConcept !== 'all' && s.concepto_venta !== filterConcept) return false;
      if (q) {
        const hay = `${s.consecutive} ${s.client_name} ${s.client_document} ${s.store_name} ${s.dian_invoice || ''} ${s.vendedor}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [data, filterStore, filterChannel, filterDian, filterConcept, searchQuery]);

  const kpis = useMemo(() => {
    const total = filteredSales.reduce((acc, s) => acc + s.total, 0);
    const count = filteredSales.length;
    const descuentos = filteredSales.reduce((acc, s) => acc + s.descuento, 0);
    const avgTicket = count > 0 ? total / count : 0;

    const dianSales = filteredSales.filter((s) => s.dian);
    const dianTotal = dianSales.reduce((acc, s) => acc + s.total, 0);
    const dianCount = dianSales.length;
    const dianPct = total > 0 ? (dianTotal / total) * 100 : 0;

    const nonDianTotal = total - dianTotal;
    const nonDianCount = count - dianCount;

    const onlineSales = filteredSales.filter((s) => s.channel === 'online');
    const onlineTotal = onlineSales.reduce((acc, s) => acc + s.total, 0);
    const onlineCount = onlineSales.length;
    const onlinePct = total > 0 ? (onlineTotal / total) * 100 : 0;

    const presencialSales = filteredSales.filter((s) => s.channel === 'presencial');
    const presencialTotal = presencialSales.reduce((acc, s) => acc + s.total, 0);
    const presencialCount = presencialSales.length;
    const presencialPct = total > 0 ? (presencialTotal / total) * 100 : 0;

    const prevTotal = data?.prevSummary?.total || 0;
    const hasFilters = filterStore !== 'all' || filterChannel !== 'all' || filterDian !== 'all' || filterConcept !== 'all' || searchQuery.trim() !== '';
    const momGrowth = !hasFilters && prevTotal > 0 ? ((total - prevTotal) / prevTotal) * 100 : null;

    const activeDays = new Set(filteredSales.map((s) => s.day)).size;
    const dailyAvg = activeDays > 0 ? total / activeDays : 0;

    // Análisis de IVA (19% incluido en precios de venta en Colombia)
    const baseTotal = total / 1.19;
    const ivaTotal = total - baseTotal;
    const baseDian = dianTotal / 1.19;
    const ivaDian = dianTotal - baseDian;
    const baseNonDian = nonDianTotal / 1.19;
    const ivaNonDian = nonDianTotal - baseNonDian;

    return {
      total,
      count,
      descuentos,
      avgTicket,
      dianTotal,
      dianCount,
      dianPct,
      nonDianTotal,
      nonDianCount,
      onlineTotal,
      onlineCount,
      onlinePct,
      presencialTotal,
      presencialCount,
      presencialPct,
      prevTotal,
      momGrowth,
      activeDays,
      dailyAvg,
      baseTotal,
      ivaTotal,
      baseDian,
      ivaDian,
      baseNonDian,
      ivaNonDian,
    };
  }, [filteredSales, data, filterStore, filterChannel, filterDian, filterConcept, searchQuery]);

  const storeBreakdown = useMemo(() => {
    const stores = data?.stores || [];
    const map = new Map<
      string,
      {
        id: string;
        codigo: string;
        nombre: string;
        channel: 'online' | 'presencial';
        total: number;
        count: number;
        dianTotal: number;
        dianCount: number;
      }
    >();
    for (const st of stores) {
      map.set(st.id, {
        id: st.id,
        codigo: st.codigo,
        nombre: st.nombre,
        channel: st.channel,
        total: 0,
        count: 0,
        dianTotal: 0,
        dianCount: 0,
      });
    }
    for (const s of filteredSales) {
      if (!map.has(s.store_id)) {
        map.set(s.store_id, {
          id: s.store_id,
          codigo: s.store_code,
          nombre: s.store_name,
          channel: s.channel,
          total: 0,
          count: 0,
          dianTotal: 0,
          dianCount: 0,
        });
      }
      const row = map.get(s.store_id)!;
      row.total += s.total;
      row.count += 1;
      if (s.dian) {
        row.dianTotal += s.total;
        row.dianCount += 1;
      }
    }
    return Array.from(map.values())
      .filter((r) => filterStore === 'all' || r.id === filterStore)
      .sort((a, b) => b.total - a.total);
  }, [data, filteredSales, filterStore]);

  const visibleStoresForMatrix = useMemo(() => {
    return storeBreakdown.map((s) => ({ id: s.id, nombre: s.nombre, codigo: s.codigo, channel: s.channel }));
  }, [storeBreakdown]);

  const dailyMatrix = useMemo(() => {
    const daysInMonth = data?.daysInMonth || 30;
    const rows: Array<Record<string, any>> = [];
    for (let d = 1; d <= daysInMonth; d++) {
      const dateStr = `${month}-${String(d).padStart(2, '0')}`;
      const row: Record<string, any> = {
        day: d,
        label: String(d).padStart(2, '0'),
        date: dateStr,
        total: 0,
        dian: 0,
        nonDian: 0,
        online: 0,
        presencial: 0,
        count: 0,
      };
      for (const st of visibleStoresForMatrix) {
        row[st.id] = 0;
      }
      rows.push(row);
    }
    for (const s of filteredSales) {
      const idx = s.day - 1;
      if (!rows[idx]) continue;
      rows[idx].total += s.total;
      rows[idx].count += 1;
      if (s.dian) rows[idx].dian += s.total;
      else rows[idx].nonDian += s.total;
      if (s.channel === 'online') rows[idx].online += s.total;
      else rows[idx].presencial += s.total;
      if (rows[idx][s.store_id] !== undefined) {
        rows[idx][s.store_id] += s.total;
      }
    }
    return rows;
  }, [data, filteredSales, month, visibleStoresForMatrix]);

  const bestDay = useMemo(() => {
    let best: Record<string, any> | null = null;
    for (const r of dailyMatrix) {
      if (!best || r.total > best.total) best = r;
    }
    return best && best.total > 0 ? best : null;
  }, [dailyMatrix]);

  const paymentBreakdown = useMemo(() => {
    const map = new Map<string, { name: string; total: number; count: number }>();
    for (const s of filteredSales) {
      const key = s.payment_hint || 'Otro';
      const entry = map.get(key) || { name: key, total: 0, count: 0 };
      entry.total += s.total;
      entry.count += 1;
      map.set(key, entry);
    }
    return Array.from(map.values()).sort((a, b) => b.total - a.total);
  }, [filteredSales]);

  const topStore = storeBreakdown[0]?.total > 0 ? storeBreakdown[0] : null;

  const hasActiveFilters =
    filterStore !== 'all' ||
    filterChannel !== 'all' ||
    filterDian !== 'all' ||
    filterConcept !== 'all' ||
    searchQuery.trim() !== '';

  const resetFilters = () => {
    setFilterStore('all');
    setFilterChannel('all');
    setFilterDian('all');
    setFilterConcept('all');
    setSearchQuery('');
    setDetailPage(0);
  };

  const handleExportExcel = () => {
    const wb = XLSX.utils.book_new();

    // Sheet 1: Resumen Ejecutivo
    const resumenRows = [
      { Indicador: 'Mes del Reporte', Valor: getMonthLabel(month) },
      { Indicador: 'Ventas Totales del Mes (COP)', Valor: Math.round(kpis.total) },
      { Indicador: 'Cantidad de Tickets / Ventas', Valor: kpis.count },
      { Indicador: 'Ticket Promedio (COP)', Valor: Math.round(kpis.avgTicket) },
      { Indicador: 'Facturado DIAN (COP)', Valor: Math.round(kpis.dianTotal) },
      { Indicador: '% Facturado DIAN', Valor: `${kpis.dianPct.toFixed(1)}%` },
      { Indicador: 'Facturas DIAN (Cantidad)', Valor: kpis.dianCount },
      { Indicador: 'Sin Factura DIAN / Remisión (COP)', Valor: Math.round(kpis.nonDianTotal) },
      { Indicador: 'Ventas Online (COP)', Valor: Math.round(kpis.onlineTotal) },
      { Indicador: '% Ventas Online', Valor: `${kpis.onlinePct.toFixed(1)}%` },
      { Indicador: 'Ventas Presencial / Tiendas (COP)', Valor: Math.round(kpis.presencialTotal) },
      { Indicador: '% Ventas Presencial', Valor: `${kpis.presencialPct.toFixed(1)}%` },
      { Indicador: 'Promedio Diario (Días Activos)', Valor: Math.round(kpis.dailyAvg) },
      { Indicador: 'Mejor Día del Mes', Valor: bestDay ? `${bestDay.date} (${formatCOP(bestDay.total)})` : 'N/A' },
    ];
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(resumenRows), 'Resumen Ejecutivo');

    // Sheet 2: Diario por Punto
    const dailyRows = dailyMatrix.map((r) => {
      const obj: Record<string, any> = { Fecha: r.date, Día: r.day };
      for (const st of visibleStoresForMatrix) {
        obj[st.nombre] = Math.round(r[st.id] || 0);
      }
      obj['Online'] = Math.round(r.online);
      obj['Presencial'] = Math.round(r.presencial);
      obj['Facturado DIAN'] = Math.round(r.dian);
      obj['Total Día'] = Math.round(r.total);
      obj['Tickets'] = r.count;
      return obj;
    });
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(dailyRows), 'Diario por Punto');

    // Sheet 3: Por Tienda
    const storeRows = storeBreakdown.map((st) => ({
      Código: st.codigo,
      'Punto de Venta': st.nombre,
      Canal: st.channel === 'online' ? 'Online' : 'Presencial',
      'Total Ventas': Math.round(st.total),
      '% Participación': kpis.total > 0 ? `${((st.total / kpis.total) * 100).toFixed(1)}%` : '0%',
      Tickets: st.count,
      'Ticket Promedio': st.count > 0 ? Math.round(st.total / st.count) : 0,
      'Facturado DIAN': Math.round(st.dianTotal),
      '% DIAN': st.total > 0 ? `${((st.dianTotal / st.total) * 100).toFixed(1)}%` : '0%',
    }));
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(storeRows), 'Por Tienda');

    // Sheet 4: Detalle
    const detailRows = filteredSales.map((s) => ({
      Consecutivo: s.consecutive,
      Fecha: s.date,
      'Punto de Venta': s.store_name,
      Canal: s.channel === 'online' ? 'Online' : 'Presencial',
      Cliente: s.client_name,
      Documento: s.client_document,
      Vendedor: s.vendedor,
      Concepto: s.concepto_venta,
      'Facturado DIAN': s.dian ? 'SÍ' : 'NO',
      'No. Factura DIAN': s.dian_invoice || '',
      'Medio de Pago': s.payment_hint,
      Descuento: Math.round(s.descuento),
      Total: Math.round(s.total),
    }));
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(detailRows), 'Detalle Ventas');

    XLSX.writeFile(wb, `Reporte_Gerencial_Ventas_${month}.xlsx`);
  };

  const paginatedDetails = useMemo(() => {
    const start = detailPage * pageSize;
    return filteredSales.slice(start, start + pageSize);
  }, [filteredSales, detailPage]);

  const totalPages = Math.max(1, Math.ceil(filteredSales.length / pageSize));

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem', paddingBottom: '2.5rem' }}>
      {/* Executive Header */}
      <div
        className="card"
        style={{
          padding: '1.5rem 1.75rem',
          background: 'linear-gradient(135deg, #4a061c 0%, #74082a 55%, #9f1239 100%)',
          color: '#ffffff',
          border: 'none',
          borderRadius: '18px',
          boxShadow: '0 16px 36px -12px rgba(116, 8, 42, 0.45)',
          display: 'flex',
          flexWrap: 'wrap',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: '1rem',
        }}
      >
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.35rem' }}>
            <span
              style={{
                fontSize: '0.68rem',
                fontWeight: 800,
                letterSpacing: '0.08em',
                textTransform: 'uppercase',
                backgroundColor: 'rgba(255,255,255,0.18)',
                padding: '0.2rem 0.6rem',
                borderRadius: '999px',
              }}
            >
              Informe Gerencial
            </span>
            <span style={{ fontSize: '0.78rem', opacity: 0.9, fontWeight: 600 }}>
              {getMonthLabel(month)}
            </span>
          </div>
          <h1 style={{ margin: 0, fontSize: '1.75rem', fontWeight: 900, letterSpacing: '-0.02em', color: '#fff' }}>
            Reporte Ejecutivo de Ventas del Mes
          </h1>
          <p style={{ margin: '0.3rem 0 0', fontSize: '0.88rem', opacity: 0.9 }}>
            Consolidado total, facturación electrónica DIAN, desempeño diario por punto de venta y canales Online vs Presencial.
          </p>
        </div>

        {/* Month Picker & Action Tools */}
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.55rem' }}>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              backgroundColor: 'rgba(255,255,255,0.14)',
              border: '1px solid rgba(255,255,255,0.28)',
              borderRadius: '12px',
              padding: '0.25rem',
            }}
          >
            <button
              onClick={() => setMonth((m) => shiftMonth(m, -1))}
              title="Mes anterior"
              style={{
                background: 'transparent',
                border: 'none',
                color: '#fff',
                cursor: 'pointer',
                padding: '0.35rem 0.45rem',
                borderRadius: '8px',
                display: 'flex',
              }}
            >
              <ChevronLeft size={18} />
            </button>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', padding: '0 0.4rem' }}>
              <Calendar size={15} />
              <input
                type="month"
                value={month}
                onChange={(e) => e.target.value && setMonth(e.target.value)}
                style={{
                  background: 'transparent',
                  border: 'none',
                  color: '#fff',
                  fontWeight: 700,
                  fontSize: '0.86rem',
                  outline: 'none',
                  cursor: 'pointer',
                  colorScheme: 'dark',
                }}
              />
            </div>
            <button
              onClick={() => setMonth((m) => shiftMonth(m, 1))}
              title="Mes siguiente"
              style={{
                background: 'transparent',
                border: 'none',
                color: '#fff',
                cursor: 'pointer',
                padding: '0.35rem 0.45rem',
                borderRadius: '8px',
                display: 'flex',
              }}
            >
              <ChevronRight size={18} />
            </button>
          </div>

          <button
            onClick={fetchData}
            disabled={loading}
            title="Actualizar datos"
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '0.4rem',
              padding: '0.55rem 0.9rem',
              borderRadius: '10px',
              border: '1px solid rgba(255,255,255,0.3)',
              backgroundColor: 'rgba(255,255,255,0.14)',
              color: '#fff',
              fontWeight: 700,
              fontSize: '0.82rem',
              cursor: 'pointer',
            }}
          >
            <RefreshCw size={15} className={loading ? 'animate-spin' : ''} />
            Actualizar
          </button>

          <button
            onClick={handleExportExcel}
            disabled={loading || filteredSales.length === 0}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '0.4rem',
              padding: '0.55rem 0.95rem',
              borderRadius: '10px',
              border: 'none',
              backgroundColor: '#10b981',
              color: '#fff',
              fontWeight: 800,
              fontSize: '0.82rem',
              cursor: 'pointer',
              boxShadow: '0 4px 12px rgba(16,185,129,0.3)',
            }}
          >
            <Download size={15} />
            Excel
          </button>

          <button
            onClick={() => window.print()}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '0.4rem',
              padding: '0.55rem 0.95rem',
              borderRadius: '10px',
              border: 'none',
              backgroundColor: '#ffffff',
              color: '#74082a',
              fontWeight: 800,
              fontSize: '0.82rem',
              cursor: 'pointer',
            }}
          >
            <Printer size={15} />
            Imprimir / PDF
          </button>
        </div>
      </div>

      {/* Filters Toolbar */}
      <div
        className="card"
        style={{
          padding: '1rem 1.25rem',
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          gap: '0.75rem',
          borderRadius: '14px',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontWeight: 800, fontSize: '0.8rem', color: '#475569' }}>
          <Filter size={15} />
          Filtros:
        </div>

        <select
          value={filterStore}
          onChange={(e) => {
            setFilterStore(e.target.value);
            setDetailPage(0);
          }}
          style={{
            padding: '0.45rem 0.7rem',
            borderRadius: '9px',
            border: '1px solid #cbd5e1',
            fontSize: '0.82rem',
            fontWeight: 600,
            backgroundColor: '#f8fafc',
          }}
        >
          <option value="all">Todos los Puntos ({data?.stores?.length || 0})</option>
          {(data?.stores || []).map((st) => (
            <option key={st.id} value={st.id}>
              {st.nombre} ({st.codigo})
            </option>
          ))}
        </select>

        <select
          value={filterChannel}
          onChange={(e) => {
            setFilterChannel(e.target.value as any);
            setDetailPage(0);
          }}
          style={{
            padding: '0.45rem 0.7rem',
            borderRadius: '9px',
            border: '1px solid #cbd5e1',
            fontSize: '0.82rem',
            fontWeight: 600,
            backgroundColor: '#f8fafc',
          }}
        >
          <option value="all">Canal: Todos</option>
          <option value="online">Solo Online</option>
          <option value="presencial">Solo Presencial (Tiendas)</option>
        </select>

        <select
          value={filterDian}
          onChange={(e) => {
            setFilterDian(e.target.value as any);
            setDetailPage(0);
          }}
          style={{
            padding: '0.45rem 0.7rem',
            borderRadius: '9px',
            border: '1px solid #cbd5e1',
            fontSize: '0.82rem',
            fontWeight: 600,
            backgroundColor: '#f8fafc',
          }}
        >
          <option value="all">DIAN: Todos</option>
          <option value="dian">Solo Facturado DIAN</option>
          <option value="non_dian">Sin DIAN / Remisión</option>
        </select>

        <select
          value={filterConcept}
          onChange={(e) => {
            setFilterConcept(e.target.value);
            setDetailPage(0);
          }}
          style={{
            padding: '0.45rem 0.7rem',
            borderRadius: '9px',
            border: '1px solid #cbd5e1',
            fontSize: '0.82rem',
            fontWeight: 600,
            backgroundColor: '#f8fafc',
          }}
        >
          <option value="all">Concepto: Todos</option>
          {availableConcepts.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>

        <div style={{ position: 'relative', flex: '1 1 200px', minWidth: '180px' }}>
          <Search
            size={15}
            style={{ position: 'absolute', left: '0.65rem', top: '50%', transform: 'translateY(-50%)', color: '#94a3b8' }}
          />
          <input
            type="text"
            placeholder="Buscar cliente, factura, vendedor..."
            value={searchQuery}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              setDetailPage(0);
            }}
            style={{
              width: '100%',
              padding: '0.45rem 0.7rem 0.45rem 2.1rem',
              borderRadius: '9px',
              border: '1px solid #cbd5e1',
              fontSize: '0.82rem',
              backgroundColor: '#f8fafc',
            }}
          />
        </div>

        <label style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', fontSize: '0.78rem', fontWeight: 600, color: '#64748b', cursor: 'pointer' }}>
          <input
            type="checkbox"
            checked={includeTest}
            onChange={(e) => setIncludeTest(e.target.checked)}
          />
          Incluir PRUEBA
        </label>

        {hasActiveFilters && (
          <button
            onClick={resetFilters}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '0.3rem',
              padding: '0.42rem 0.7rem',
              borderRadius: '8px',
              border: '1px solid #fecdd3',
              backgroundColor: '#fff1f2',
              color: '#be123c',
              fontWeight: 700,
              fontSize: '0.78rem',
              cursor: 'pointer',
            }}
          >
            <RotateCcw size={13} />
            Limpiar
          </button>
        )}
      </div>

      {/* Loading / Error states */}
      {error && (
        <div
          className="card"
          style={{
            padding: '1.25rem',
            borderColor: '#fecaca',
            backgroundColor: '#fef2f2',
            color: '#991b1b',
            display: 'flex',
            alignItems: 'center',
            gap: '0.75rem',
          }}
        >
          <AlertCircle size={20} />
          <span style={{ fontWeight: 600 }}>{error}</span>
        </div>
      )}

      {loading && !data ? (
        <div className="card" style={{ padding: '4rem', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.75rem', color: '#64748b' }}>
          <Loader2 size={32} className="animate-spin" color="#74082a" />
          <span style={{ fontWeight: 700 }}>Consolidando ventas gerenciales de {getMonthLabel(month)}...</span>
        </div>
      ) : (
        <>
          {/* 4 Main Executive KPI Cards */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '1.15rem' }}>
            {/* Card 1: Ventas Totales del Mes */}
            <div
              className="card"
              style={{
                padding: '1.35rem 1.45rem',
                borderRadius: '16px',
                border: '1.5px solid #e2e8f0',
                background: 'linear-gradient(135deg, #ffffff 0%, #fff1f2 100%)',
                display: 'flex',
                flexDirection: 'column',
                gap: '0.7rem',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                <div>
                  <span style={{ fontSize: '0.72rem', fontWeight: 800, color: '#881337', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                    Ventas Totales del Mes
                  </span>
                  <div style={{ fontSize: '1.9rem', fontWeight: 950, color: '#0f172a', marginTop: '0.25rem', letterSpacing: '-0.03em' }}>
                    {formatCOP(kpis.total)}
                  </div>
                </div>
                <div style={{ width: 46, height: 46, borderRadius: '14px', backgroundColor: '#74082a', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <DollarSign size={22} />
                </div>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', paddingTop: '0.55rem', borderTop: '1px solid #ffe4e6', fontSize: '0.78rem' }}>
                <span style={{ color: '#475569', fontWeight: 700 }}>
                  {kpis.count.toLocaleString('es-CO')} tickets · Prom. {formatCOP(kpis.avgTicket)}
                </span>
                {kpis.momGrowth !== null && (
                  <span
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '0.2rem',
                      fontWeight: 800,
                      color: kpis.momGrowth >= 0 ? '#047857' : '#be123c',
                      backgroundColor: kpis.momGrowth >= 0 ? '#d1fae5' : '#ffe4e6',
                      padding: '0.15rem 0.45rem',
                      borderRadius: '999px',
                      fontSize: '0.72rem',
                    }}
                  >
                    {kpis.momGrowth >= 0 ? <TrendingUp size={12} /> : <TrendingDown size={12} />}
                    {kpis.momGrowth >= 0 ? '+' : ''}
                    {kpis.momGrowth.toFixed(1)}% vs mes ant.
                  </span>
                )}
              </div>
            </div>

            {/* Card 2: Facturado a la DIAN */}
            <div
              className="card"
              style={{
                padding: '1.35rem 1.45rem',
                borderRadius: '16px',
                border: '1.5px solid #d1fae5',
                background: 'linear-gradient(135deg, #ffffff 0%, #ecfdf5 100%)',
                display: 'flex',
                flexDirection: 'column',
                gap: '0.7rem',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                <div>
                  <span style={{ fontSize: '0.72rem', fontWeight: 800, color: '#065f46', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                    Facturado a la DIAN
                  </span>
                  <div style={{ fontSize: '1.9rem', fontWeight: 950, color: '#065f46', marginTop: '0.25rem', letterSpacing: '-0.03em' }}>
                    {formatCOP(kpis.dianTotal)}
                  </div>
                </div>
                <div style={{ width: 46, height: 46, borderRadius: '14px', backgroundColor: '#10b981', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <FileCheck2 size={22} />
                </div>
              </div>
              <div style={{ height: '7px', borderRadius: '999px', backgroundColor: '#d1fae5', overflow: 'hidden' }}>
                <div style={{ width: `${Math.min(100, kpis.dianPct)}%`, height: '100%', backgroundColor: '#059669', borderRadius: '999px' }} />
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.76rem', color: '#475569', fontWeight: 700 }}>
                <span>{kpis.dianPct.toFixed(1)}% del total ({kpis.dianCount} FE)</span>
                <span style={{ color: '#64748b' }}>Remisión: {formatCOP(kpis.nonDianTotal)}</span>
              </div>
            </div>

            {/* Card 3: Online vs Presencial */}
            <div
              className="card"
              style={{
                padding: '1.35rem 1.45rem',
                borderRadius: '16px',
                border: '1.5px solid #dbeafe',
                background: 'linear-gradient(135deg, #ffffff 0%, #eff6ff 100%)',
                display: 'flex',
                flexDirection: 'column',
                gap: '0.65rem',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontSize: '0.72rem', fontWeight: 800, color: '#1e40af', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                  Online vs Presencial
                </span>
                <div style={{ display: 'flex', gap: '0.35rem' }}>
                  <Globe size={16} color="#2563eb" />
                  <Store size={16} color="#74082a" />
                </div>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.65rem' }}>
                <div style={{ backgroundColor: '#ffffff', padding: '0.5rem 0.65rem', borderRadius: '10px', border: '1px solid #bfdbfe' }}>
                  <div style={{ fontSize: '0.68rem', fontWeight: 800, color: '#2563eb' }}>ONLINE ({kpis.onlinePct.toFixed(1)}%)</div>
                  <div style={{ fontSize: '1rem', fontWeight: 900, color: '#0f172a' }}>{formatCOP(kpis.onlineTotal)}</div>
                  <div style={{ fontSize: '0.68rem', color: '#64748b' }}>{kpis.onlineCount} ventas</div>
                </div>
                <div style={{ backgroundColor: '#ffffff', padding: '0.5rem 0.65rem', borderRadius: '10px', border: '1px solid #fecdd3' }}>
                  <div style={{ fontSize: '0.68rem', fontWeight: 800, color: '#74082a' }}>PRESENCIAL ({kpis.presencialPct.toFixed(1)}%)</div>
                  <div style={{ fontSize: '1rem', fontWeight: 900, color: '#0f172a' }}>{formatCOP(kpis.presencialTotal)}</div>
                  <div style={{ fontSize: '0.68rem', color: '#64748b' }}>{kpis.presencialCount} ventas</div>
                </div>
              </div>
              <div style={{ height: '7px', borderRadius: '999px', overflow: 'hidden', display: 'flex', backgroundColor: '#e2e8f0' }}>
                <div style={{ width: `${kpis.onlinePct}%`, backgroundColor: CHANNEL_COLORS.online }} />
                <div style={{ width: `${kpis.presencialPct}%`, backgroundColor: CHANNEL_COLORS.presencial }} />
              </div>
            </div>

            {/* Card 4: Punto Líder & Ritmo */}
            <div
              className="card"
              style={{
                padding: '1.35rem 1.45rem',
                borderRadius: '16px',
                border: '1.5px solid #e9d5ff',
                background: 'linear-gradient(135deg, #ffffff 0%, #faf5ff 100%)',
                display: 'flex',
                flexDirection: 'column',
                gap: '0.65rem',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                <div>
                  <span style={{ fontSize: '0.72rem', fontWeight: 800, color: '#6b21a8', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                    Punto Líder del Mes
                  </span>
                  <div style={{ fontSize: '1.25rem', fontWeight: 950, color: '#0f172a', marginTop: '0.25rem' }}>
                    {topStore ? topStore.nombre : 'Sin ventas'}
                  </div>
                  <div style={{ fontSize: '0.88rem', fontWeight: 800, color: '#7c3aed' }}>
                    {topStore ? formatCOP(topStore.total) : '$0'}
                  </div>
                </div>
                <div style={{ width: 46, height: 46, borderRadius: '14px', backgroundColor: '#7c3aed', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <Award size={22} />
                </div>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', paddingTop: '0.5rem', borderTop: '1px solid #f3e8ff', fontSize: '0.76rem', color: '#475569', fontWeight: 700 }}>
                <span>Prom. diario: {formatCOP(kpis.dailyAvg)}</span>
                <span>{kpis.activeDays} días activos</span>
              </div>
            </div>
          </div>

          {/* Análisis de IVA (19% incluido en precios de venta) */}
          <div
            className="card"
            style={{
              padding: '1.1rem 1.4rem',
              borderRadius: '14px',
              border: '1.5px solid #fed7aa',
              background: 'linear-gradient(135deg, #ffffff 0%, #fff7ed 100%)',
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
              gap: '1rem',
              alignItems: 'center',
            }}
          >
            <div>
              <span style={{ fontSize: '0.7rem', fontWeight: 800, color: '#9a3412', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                IVA Total Ventas (19% inc.)
              </span>
              <div style={{ fontSize: '1.45rem', fontWeight: 950, color: '#c2410c', marginTop: '0.15rem' }}>
                {formatCOP(kpis.ivaTotal)}
              </div>
              <div style={{ fontSize: '0.76rem', color: '#475569', fontWeight: 600 }}>
                Base gravable: <strong>{formatCOP(kpis.baseTotal)}</strong>
              </div>
            </div>

            <div style={{ borderLeft: '2px solid #ffedd5', paddingLeft: '1rem' }}>
              <span style={{ fontSize: '0.7rem', fontWeight: 800, color: '#065f46', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                IVA Facturado DIAN
              </span>
              <div style={{ fontSize: '1.25rem', fontWeight: 900, color: '#059669', marginTop: '0.15rem' }}>
                {formatCOP(kpis.ivaDian)}
              </div>
              <div style={{ fontSize: '0.76rem', color: '#475569', fontWeight: 600 }}>
                Base DIAN: <strong>{formatCOP(kpis.baseDian)}</strong>
              </div>
            </div>

            <div style={{ borderLeft: '2px solid #ffedd5', paddingLeft: '1rem' }}>
              <span style={{ fontSize: '0.7rem', fontWeight: 800, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                IVA Sin Factura DIAN / Remisión
              </span>
              <div style={{ fontSize: '1.25rem', fontWeight: 900, color: '#475569', marginTop: '0.15rem' }}>
                {formatCOP(kpis.ivaNonDian)}
              </div>
              <div style={{ fontSize: '0.76rem', color: '#475569', fontWeight: 600 }}>
                Base remisión: <strong>{formatCOP(kpis.baseNonDian)}</strong>
              </div>
            </div>
          </div>

          {/* Executive Insights Banner */}
          {filteredSales.length > 0 && (
            <div
              className="card"
              style={{
                padding: '0.9rem 1.25rem',
                backgroundColor: '#f8fafc',
                border: '1px solid #cbd5e1',
                borderRadius: '12px',
                display: 'flex',
                flexWrap: 'wrap',
                alignItems: 'center',
                gap: '0.75rem',
                fontSize: '0.82rem',
                color: '#334155',
              }}
            >
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', fontWeight: 800, color: '#74082a' }}>
                <Sparkles size={16} />
                Lectura Gerencial:
              </span>
              {bestDay && (
                <span>
                  Mejor día: <strong>{bestDay.date}</strong> ({formatCOP(bestDay.total)} en {bestDay.count} ventas)
                </span>
              )}
              <span>•</span>
              <span>
                Cumplimiento facturación DIAN: <strong>{kpis.dianPct.toFixed(1)}%</strong> ({kpis.dianCount} de {kpis.count} tickets)
              </span>
              <span>•</span>
              <span>
                Mezcla de canal: <strong>{kpis.onlinePct.toFixed(1)}% Online</strong> / <strong>{kpis.presencialPct.toFixed(1)}% Presencial</strong>
              </span>
              {kpis.descuentos > 0 && (
                <>
                  <span>•</span>
                  <span>
                    Descuentos otorgados: <strong>{formatCOP(kpis.descuentos)}</strong>
                  </span>
                </>
              )}
            </div>
          )}

          {/* Section Tabs */}
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            {[
              { id: 'resumen', label: 'Gráficas y Análisis', icon: BarChart3 },
              { id: 'diario', label: 'Ventas por Punto cada Día', icon: Layers },
              { id: 'detalle', label: `Detalle de Ventas (${filteredSales.length})`, icon: FileWarning },
            ].map((tab) => {
              const Icon = tab.icon;
              const active = activeSection === tab.id;
              return (
                <button
                  key={tab.id}
                  onClick={() => setActiveSection(tab.id as any)}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.45rem',
                    padding: '0.6rem 1.05rem',
                    borderRadius: '10px',
                    border: active ? '1.5px solid #74082a' : '1px solid #cbd5e1',
                    backgroundColor: active ? '#74082a' : '#ffffff',
                    color: active ? '#ffffff' : '#334155',
                    fontWeight: 800,
                    fontSize: '0.84rem',
                    cursor: 'pointer',
                  }}
                >
                  <Icon size={16} />
                  {tab.label}
                </button>
              );
            })}
          </div>

          {/* SECTION 1: CHARTS & STORE BREAKDOWN */}
          {activeSection === 'resumen' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(380px, 1fr))', gap: '1.25rem' }}>
                {/* Daily Stacked Bar by Store */}
                <div className="card" style={{ padding: '1.25rem', borderRadius: '16px' }}>
                  <h3 style={{ margin: '0 0 1rem', fontSize: '1rem', fontWeight: 900, color: '#0f172a' }}>
                    Ventas Diarias por Punto de Venta
                  </h3>
                  <div style={{ height: '300px' }}>
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={dailyMatrix}>
                        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                        <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#64748b' }} />
                        <YAxis tickFormatter={formatShortCOP} tick={{ fontSize: 11, fill: '#64748b' }} />
                        <Tooltip formatter={(val: any) => formatCOP(Number(val))} labelFormatter={(l) => `Día ${l}`} />
                        <Legend wrapperStyle={{ fontSize: '12px' }} />
                        {visibleStoresForMatrix.map((st, idx) => (
                          <Bar
                            key={st.id}
                            dataKey={st.id}
                            name={st.nombre}
                            stackId="a"
                            fill={STORE_COLORS[idx % STORE_COLORS.length]}
                            radius={idx === visibleStoresForMatrix.length - 1 ? [4, 4, 0, 0] : [0, 0, 0, 0]}
                          />
                        ))}
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                {/* Daily Trend: Total vs DIAN */}
                <div className="card" style={{ padding: '1.25rem', borderRadius: '16px' }}>
                  <h3 style={{ margin: '0 0 1rem', fontSize: '1rem', fontWeight: 900, color: '#0f172a' }}>
                    Tendencia Diaria: Total vs Facturado DIAN
                  </h3>
                  <div style={{ height: '300px' }}>
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart data={dailyMatrix}>
                        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                        <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#64748b' }} />
                        <YAxis tickFormatter={formatShortCOP} tick={{ fontSize: 11, fill: '#64748b' }} />
                        <Tooltip formatter={(val: any) => formatCOP(Number(val))} labelFormatter={(l) => `Día ${l}`} />
                        <Legend wrapperStyle={{ fontSize: '12px' }} />
                        <Area type="monotone" dataKey="total" name="Total Ventas" stroke="#74082a" fill="#74082a" fillOpacity={0.14} strokeWidth={2.5} />
                        <Area type="monotone" dataKey="dian" name="Facturado DIAN" stroke="#10b981" fill="#10b981" fillOpacity={0.22} strokeWidth={2.5} />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '1.25rem' }}>
                {/* Online vs Presencial Donut */}
                <div className="card" style={{ padding: '1.25rem', borderRadius: '16px' }}>
                  <h3 style={{ margin: '0 0 0.75rem', fontSize: '0.96rem', fontWeight: 900, color: '#0f172a' }}>
                    Distribución por Tipo de Venta
                  </h3>
                  <div style={{ height: '220px' }}>
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={[
                            { name: 'Online', value: kpis.onlineTotal },
                            { name: 'Presencial', value: kpis.presencialTotal },
                          ]}
                          dataKey="value"
                          nameKey="name"
                          cx="50%"
                          cy="50%"
                          innerRadius={55}
                          outerRadius={85}
                          paddingAngle={3}
                        >
                          <Cell fill={CHANNEL_COLORS.online} />
                          <Cell fill={CHANNEL_COLORS.presencial} />
                        </Pie>
                        <Tooltip formatter={(val: any) => formatCOP(Number(val))} />
                        <Legend wrapperStyle={{ fontSize: '12px' }} />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                {/* DIAN vs Remisión Donut */}
                <div className="card" style={{ padding: '1.25rem', borderRadius: '16px' }}>
                  <h3 style={{ margin: '0 0 0.75rem', fontSize: '0.96rem', fontWeight: 900, color: '#0f172a' }}>
                    Cumplimiento Facturación DIAN
                  </h3>
                  <div style={{ height: '220px' }}>
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={[
                            { name: 'Facturado DIAN', value: kpis.dianTotal },
                            { name: 'Sin DIAN / Remisión', value: kpis.nonDianTotal },
                          ]}
                          dataKey="value"
                          nameKey="name"
                          cx="50%"
                          cy="50%"
                          innerRadius={55}
                          outerRadius={85}
                          paddingAngle={3}
                        >
                          <Cell fill={DIAN_COLORS.dian} />
                          <Cell fill={DIAN_COLORS.nonDian} />
                        </Pie>
                        <Tooltip formatter={(val: any) => formatCOP(Number(val))} />
                        <Legend wrapperStyle={{ fontSize: '12px' }} />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                {/* Payment Methods Summary */}
                <div className="card" style={{ padding: '1.25rem', borderRadius: '16px' }}>
                  <h3 style={{ margin: '0 0 0.9rem', fontSize: '0.96rem', fontWeight: 900, color: '#0f172a', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                    <CreditCard size={17} color="#74082a" />
                    Medios de Pago (Referencia)
                  </h3>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
                    {paymentBreakdown.length === 0 ? (
                      <div style={{ color: '#94a3b8', fontSize: '0.84rem' }}>Sin datos</div>
                    ) : (
                      paymentBreakdown.map((pm) => {
                        const pct = kpis.total > 0 ? (pm.total / kpis.total) * 100 : 0;
                        return (
                          <div key={pm.name}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.8rem', fontWeight: 700, marginBottom: '0.25rem' }}>
                              <span>{pm.name}</span>
                              <span>{formatCOP(pm.total)} ({pct.toFixed(1)}%)</span>
                            </div>
                            <div style={{ height: '7px', borderRadius: '999px', backgroundColor: '#f1f5f9', overflow: 'hidden' }}>
                              <div style={{ width: `${pct}%`, height: '100%', backgroundColor: '#74082a', borderRadius: '999px' }} />
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              </div>

              {/* Store Summary Table */}
              <div className="card" style={{ padding: '1.25rem', borderRadius: '16px', overflowX: 'auto' }}>
                <h3 style={{ margin: '0 0 1rem', fontSize: '1rem', fontWeight: 900, color: '#0f172a' }}>
                  Desglose Gerencial por Punto de Venta
                </h3>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.84rem' }}>
                  <thead>
                    <tr style={{ backgroundColor: '#f8fafc', borderBottom: '2px solid #e2e8f0', textAlign: 'left' }}>
                      <th style={{ padding: '0.7rem 0.85rem' }}>Punto de Venta</th>
                      <th style={{ padding: '0.7rem 0.85rem' }}>Canal</th>
                      <th style={{ padding: '0.7rem 0.85rem', textAlign: 'right' }}>Ventas Totales</th>
                      <th style={{ padding: '0.7rem 0.85rem', textAlign: 'right' }}>% Part.</th>
                      <th style={{ padding: '0.7rem 0.85rem', textAlign: 'right' }}>Tickets</th>
                      <th style={{ padding: '0.7rem 0.85rem', textAlign: 'right' }}>Ticket Prom.</th>
                      <th style={{ padding: '0.7rem 0.85rem', textAlign: 'right' }}>Facturado DIAN</th>
                      <th style={{ padding: '0.7rem 0.85rem', textAlign: 'right' }}>% DIAN</th>
                    </tr>
                  </thead>
                  <tbody>
                    {storeBreakdown.map((st) => {
                      const share = kpis.total > 0 ? (st.total / kpis.total) * 100 : 0;
                      const dianPct = st.total > 0 ? (st.dianTotal / st.total) * 100 : 0;
                      return (
                        <tr key={st.id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                          <td style={{ padding: '0.7rem 0.85rem', fontWeight: 800, color: '#0f172a' }}>
                            {st.nombre} <span style={{ color: '#94a3b8', fontWeight: 600, fontSize: '0.74rem' }}>({st.codigo})</span>
                          </td>
                          <td style={{ padding: '0.7rem 0.85rem' }}>
                            <span
                              style={{
                                fontSize: '0.72rem',
                                fontWeight: 800,
                                padding: '0.18rem 0.55rem',
                                borderRadius: '999px',
                                backgroundColor: st.channel === 'online' ? '#dbeafe' : '#ffe4e6',
                                color: st.channel === 'online' ? '#1d4ed8' : '#881337',
                              }}
                            >
                              {st.channel === 'online' ? 'Online' : 'Presencial'}
                            </span>
                          </td>
                          <td style={{ padding: '0.7rem 0.85rem', textAlign: 'right', fontWeight: 800 }}>{formatCOP(st.total)}</td>
                          <td style={{ padding: '0.7rem 0.85rem', textAlign: 'right', color: '#475569' }}>{share.toFixed(1)}%</td>
                          <td style={{ padding: '0.7rem 0.85rem', textAlign: 'right' }}>{st.count}</td>
                          <td style={{ padding: '0.7rem 0.85rem', textAlign: 'right' }}>{formatCOP(st.count > 0 ? st.total / st.count : 0)}</td>
                          <td style={{ padding: '0.7rem 0.85rem', textAlign: 'right', color: '#059669', fontWeight: 700 }}>{formatCOP(st.dianTotal)}</td>
                          <td style={{ padding: '0.7rem 0.85rem', textAlign: 'right', fontWeight: 700, color: dianPct >= 50 ? '#059669' : '#64748b' }}>
                            {dianPct.toFixed(1)}%
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                  <tfoot>
                    <tr style={{ backgroundColor: '#f8fafc', borderTop: '2px solid #cbd5e1', fontWeight: 900 }}>
                      <td style={{ padding: '0.75rem 0.85rem' }} colSpan={2}>TOTAL CONSOLIDADO</td>
                      <td style={{ padding: '0.75rem 0.85rem', textAlign: 'right' }}>{formatCOP(kpis.total)}</td>
                      <td style={{ padding: '0.75rem 0.85rem', textAlign: 'right' }}>100%</td>
                      <td style={{ padding: '0.75rem 0.85rem', textAlign: 'right' }}>{kpis.count}</td>
                      <td style={{ padding: '0.75rem 0.85rem', textAlign: 'right' }}>{formatCOP(kpis.avgTicket)}</td>
                      <td style={{ padding: '0.75rem 0.85rem', textAlign: 'right', color: '#059669' }}>{formatCOP(kpis.dianTotal)}</td>
                      <td style={{ padding: '0.75rem 0.85rem', textAlign: 'right', color: '#059669' }}>{kpis.dianPct.toFixed(1)}%</td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            </div>
          )}

          {/* SECTION 2: DAILY MATRIX BY STORE */}
          {activeSection === 'diario' && (
            <div className="card" style={{ padding: '1.25rem', borderRadius: '16px', overflowX: 'auto' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem', flexWrap: 'wrap', gap: '0.5rem' }}>
                <h3 style={{ margin: 0, fontSize: '1rem', fontWeight: 900, color: '#0f172a' }}>
                  Matriz Diaria de Ventas por Punto — {getMonthLabel(month)}
                </h3>
                <span style={{ fontSize: '0.78rem', color: '#64748b' }}>
                  Valores en COP · Excluye ventas anuladas
                </span>
              </div>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.8rem' }}>
                <thead>
                  <tr style={{ backgroundColor: '#74082a', color: '#ffffff', textAlign: 'right' }}>
                    <th style={{ padding: '0.65rem 0.7rem', textAlign: 'left', position: 'sticky', left: 0, backgroundColor: '#74082a' }}>Día / Fecha</th>
                    {visibleStoresForMatrix.map((st) => (
                      <th key={st.id} style={{ padding: '0.65rem 0.7rem' }}>{st.nombre}</th>
                    ))}
                    <th style={{ padding: '0.65rem 0.7rem', backgroundColor: '#1e3a8a' }}>Online</th>
                    <th style={{ padding: '0.65rem 0.7rem', backgroundColor: '#5c0621' }}>Presencial</th>
                    <th style={{ padding: '0.65rem 0.7rem', backgroundColor: '#065f46' }}>DIAN</th>
                    <th style={{ padding: '0.65rem 0.7rem' }}>Total Día</th>
                  </tr>
                </thead>
                <tbody>
                  {dailyMatrix.map((r) => (
                    <tr
                      key={r.date}
                      style={{
                        borderBottom: '1px solid #f1f5f9',
                        backgroundColor: bestDay?.date === r.date ? '#fff1f2' : r.total === 0 ? '#fcfcfd' : '#ffffff',
                      }}
                    >
                      <td style={{ padding: '0.55rem 0.7rem', fontWeight: 700, whiteSpace: 'nowrap', color: '#0f172a' }}>
                        {r.date}{' '}
                        {bestDay?.date === r.date && (
                          <span style={{ fontSize: '0.65rem', fontWeight: 800, color: '#be123c', marginLeft: '0.25rem' }}>★ TOP</span>
                        )}
                      </td>
                      {visibleStoresForMatrix.map((st) => (
                        <td
                          key={st.id}
                          style={{
                            padding: '0.55rem 0.7rem',
                            textAlign: 'right',
                            color: r[st.id] > 0 ? '#0f172a' : '#cbd5e1',
                            fontWeight: r[st.id] > 0 ? 600 : 400,
                          }}
                        >
                          {r[st.id] > 0 ? formatCOP(r[st.id]) : '—'}
                        </td>
                      ))}
                      <td style={{ padding: '0.55rem 0.7rem', textAlign: 'right', color: r.online > 0 ? '#1d4ed8' : '#cbd5e1', fontWeight: 600 }}>
                        {r.online > 0 ? formatCOP(r.online) : '—'}
                      </td>
                      <td style={{ padding: '0.55rem 0.7rem', textAlign: 'right', color: r.presencial > 0 ? '#74082a' : '#cbd5e1', fontWeight: 600 }}>
                        {r.presencial > 0 ? formatCOP(r.presencial) : '—'}
                      </td>
                      <td style={{ padding: '0.55rem 0.7rem', textAlign: 'right', color: r.dian > 0 ? '#059669' : '#cbd5e1', fontWeight: 700 }}>
                        {r.dian > 0 ? formatCOP(r.dian) : '—'}
                      </td>
                      <td style={{ padding: '0.55rem 0.7rem', textAlign: 'right', fontWeight: 900, color: r.total > 0 ? '#0f172a' : '#cbd5e1' }}>
                        {r.total > 0 ? formatCOP(r.total) : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr style={{ backgroundColor: '#f1f5f9', borderTop: '2px solid #94a3b8', fontWeight: 900 }}>
                    <td style={{ padding: '0.7rem' }}>TOTAL MES</td>
                    {visibleStoresForMatrix.map((st) => {
                      const colSum = storeBreakdown.find((b) => b.id === st.id)?.total || 0;
                      return (
                        <td key={st.id} style={{ padding: '0.7rem', textAlign: 'right' }}>
                          {formatCOP(colSum)}
                        </td>
                      );
                    })}
                    <td style={{ padding: '0.7rem', textAlign: 'right', color: '#1d4ed8' }}>{formatCOP(kpis.onlineTotal)}</td>
                    <td style={{ padding: '0.7rem', textAlign: 'right', color: '#74082a' }}>{formatCOP(kpis.presencialTotal)}</td>
                    <td style={{ padding: '0.7rem', textAlign: 'right', color: '#059669' }}>{formatCOP(kpis.dianTotal)}</td>
                    <td style={{ padding: '0.7rem', textAlign: 'right' }}>{formatCOP(kpis.total)}</td>
                  </tr>
                </tfoot>
              </table>
            </div>
          )}

          {/* SECTION 3: DETAIL TABLE */}
          {activeSection === 'detalle' && (
            <div className="card" style={{ padding: '1.25rem', borderRadius: '16px', overflowX: 'auto' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.9rem' }}>
                <h3 style={{ margin: 0, fontSize: '1rem', fontWeight: 900, color: '#0f172a' }}>
                  Detalle de Transacciones ({filteredSales.length.toLocaleString('es-CO')})
                </h3>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.8rem' }}>
                  <button
                    onClick={() => setDetailPage((p) => Math.max(0, p - 1))}
                    disabled={detailPage === 0}
                    style={{ padding: '0.3rem 0.6rem', borderRadius: '6px', border: '1px solid #cbd5e1', background: '#fff', cursor: 'pointer' }}
                  >
                    Anterior
                  </button>
                  <span style={{ fontWeight: 700 }}>
                    Pág. {detailPage + 1} de {totalPages}
                  </span>
                  <button
                    onClick={() => setDetailPage((p) => Math.min(totalPages - 1, p + 1))}
                    disabled={detailPage >= totalPages - 1}
                    style={{ padding: '0.3rem 0.6rem', borderRadius: '6px', border: '1px solid #cbd5e1', background: '#fff', cursor: 'pointer' }}
                  >
                    Siguiente
                  </button>
                </div>
              </div>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.8rem' }}>
                <thead>
                  <tr style={{ backgroundColor: '#f8fafc', borderBottom: '2px solid #e2e8f0', textAlign: 'left' }}>
                    <th style={{ padding: '0.6rem 0.7rem' }}>#</th>
                    <th style={{ padding: '0.6rem 0.7rem' }}>Fecha</th>
                    <th style={{ padding: '0.6rem 0.7rem' }}>Punto</th>
                    <th style={{ padding: '0.6rem 0.7rem' }}>Canal</th>
                    <th style={{ padding: '0.6rem 0.7rem' }}>Cliente</th>
                    <th style={{ padding: '0.6rem 0.7rem' }}>DIAN</th>
                    <th style={{ padding: '0.6rem 0.7rem' }}>Medio</th>
                    <th style={{ padding: '0.6rem 0.7rem', textAlign: 'right' }}>Total</th>
                  </tr>
                </thead>
                <tbody>
                  {paginatedDetails.map((s) => (
                    <tr key={s.id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                      <td style={{ padding: '0.55rem 0.7rem', fontWeight: 700 }}>{s.consecutive}</td>
                      <td style={{ padding: '0.55rem 0.7rem', whiteSpace: 'nowrap' }}>{s.date}</td>
                      <td style={{ padding: '0.55rem 0.7rem', fontWeight: 600 }}>{s.store_name}</td>
                      <td style={{ padding: '0.55rem 0.7rem' }}>
                        <span
                          style={{
                            fontSize: '0.7rem',
                            fontWeight: 800,
                            padding: '0.15rem 0.45rem',
                            borderRadius: '999px',
                            backgroundColor: s.channel === 'online' ? '#dbeafe' : '#ffe4e6',
                            color: s.channel === 'online' ? '#1d4ed8' : '#881337',
                          }}
                        >
                          {s.channel === 'online' ? 'Online' : 'Presencial'}
                        </span>
                      </td>
                      <td style={{ padding: '0.55rem 0.7rem' }}>{s.client_name}</td>
                      <td style={{ padding: '0.55rem 0.7rem' }}>
                        {s.dian ? (
                          <span
                            style={{
                              fontSize: '0.7rem',
                              fontWeight: 800,
                              padding: '0.15rem 0.45rem',
                              borderRadius: '999px',
                              backgroundColor: '#d1fae5',
                              color: '#065f46',
                            }}
                          >
                            {s.dian_invoice || 'DIAN'}
                          </span>
                        ) : (
                          <span style={{ fontSize: '0.7rem', color: '#94a3b8' }}>Remisión</span>
                        )}
                      </td>
                      <td style={{ padding: '0.55rem 0.7rem', color: '#475569' }}>{s.payment_hint}</td>
                      <td style={{ padding: '0.55rem 0.7rem', textAlign: 'right', fontWeight: 800 }}>{formatCOP(s.total)}</td>
                    </tr>
                  ))}
                  {paginatedDetails.length === 0 && (
                    <tr>
                      <td colSpan={8} style={{ padding: '2rem', textAlign: 'center', color: '#94a3b8' }}>
                        No se encontraron ventas con los filtros aplicados.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </div>
  );
}
