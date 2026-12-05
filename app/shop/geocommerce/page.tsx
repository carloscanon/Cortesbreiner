'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import {
  Globe2, RefreshCw, Download, Image as ImageIcon, RotateCcw,
  MapPin, ShoppingCart, Package, DollarSign, TrendingUp, Award,
  Users, X, ExternalLink, AlertTriangle, Search
} from 'lucide-react';
import GeoCommerceMap, {
  GeoCityMetric,
  METRIC_LABELS,
  MetricKey,
  formatMetricValue
} from '@/components/shop/GeoCommerceMap';

export default function GeoCommercePage() {
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<any>(null);
  const [metric, setMetric] = useState<MetricKey>('sales');

  // Intelligent Filters
  const [datePreset, setDatePreset] = useState('90d');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [department, setDepartment] = useState('all');
  const [financialStatus, setFinancialStatus] = useState('all');
  const [fulfillmentStatus, setFulfillmentStatus] = useState('all');
  const [search, setSearch] = useState('');

  // Ranking & Territorial Panel
  const [rankingTab, setRankingTab] = useState<'cities' | 'departments'>('cities');
  const [selectedCity, setSelectedCity] = useState<GeoCityMetric | null>(null);
  const [detailData, setDetailData] = useState<any>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);

  const svgRef = useRef<SVGSVGElement | null>(null);

  const buildQuery = (extraCity?: string) => {
    const params = new URLSearchParams();
    params.set('datePreset', datePreset);
    if (datePreset === 'custom' && startDate && endDate) {
      params.set('startDate', startDate);
      params.set('endDate', endDate);
    }
    if (department !== 'all') params.set('department', department);
    if (financialStatus !== 'all') params.set('financialStatus', financialStatus);
    if (fulfillmentStatus !== 'all') params.set('fulfillmentStatus', fulfillmentStatus);
    if (search.trim()) params.set('search', search.trim());
    if (extraCity) params.set('detailCity', extraCity);
    return params.toString();
  };

  const loadGeo = async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/shop/geocommerce?${buildQuery()}`);
      const json = await res.json();
      setData(json);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadGeo();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [datePreset, startDate, endDate, department, financialStatus, fulfillmentStatus]);

  const handleSelectCity = async (c: GeoCityMetric) => {
    setSelectedCity(c);
    setLoadingDetail(true);
    try {
      const res = await fetch(`/api/shop/geocommerce?${buildQuery(c.city)}`);
      const json = await res.json();
      setDetailData(json.detail || null);
    } finally {
      setLoadingDetail(false);
    }
  };

  const handleResetFilters = () => {
    setDatePreset('all');
    setStartDate('');
    setEndDate('');
    setDepartment('all');
    setFinancialStatus('all');
    setFulfillmentStatus('all');
    setSearch('');
  };

  const handleExportCSV = () => {
    const cities: GeoCityMetric[] = data?.cities || [];
    const headers = ['Ciudad', 'Departamento', 'DIVIPOLA', 'Pedidos', 'Prendas', 'Ventas_COP', 'Recaudado_COP', 'Ticket_Promedio', 'Participacion_%', 'Clientes_Unicos', 'Despachados', 'Pendientes'];
    const rows = cities.map(c => [
      `"${c.city}"`,
      `"${c.department}"`,
      c.divipolaCode || '',
      c.orders,
      c.units,
      c.sales,
      c.collected,
      c.avgTicket,
      c.sharePct,
      c.uniqueCustomers,
      c.dispatched,
      c.pendingDispatch
    ].join(','));
    const csv = [headers.join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `brainer_geocommerce_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleExportMapImage = () => {
    if (!svgRef.current) return;
    const serializer = new XMLSerializer();
    const svgStr = serializer.serializeToString(svgRef.current);
    const blob = new Blob([svgStr], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `mapa_colombia_brainer_${new Date().toISOString().slice(0, 10)}.svg`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const kpis = data?.nationalKpis || {};
  const cities: GeoCityMetric[] = data?.cities || [];
  const departments: any[] = data?.departments || [];
  const unmatched: any[] = data?.unmatchedLocations || [];

  const sortedCities = [...cities].sort((a, b) => Number(b[metric] || 0) - Number(a[metric] || 0));

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
          <div style={{ backgroundColor: '#80082E', color: 'white', padding: '0.55rem', borderRadius: '12px', display: 'flex' }}>
            <Globe2 size={20} />
          </div>
          <div>
            <h1 style={{ margin: 0, fontSize: '1.3rem', fontWeight: '900', color: '#0f172a' }}>
              Brainer GeoCommerce — Inteligencia Geográfica
            </h1>
            <p style={{ margin: '0.1rem 0 0', fontSize: '0.75rem', color: '#64748b' }}>
              Distribución territorial de ventas Shopify en Colombia • Homologación DIVIPOLA DANE
              {data?.lastUpdatedAt && ` • Última actualización: ${new Date(data.lastUpdatedAt).toLocaleString('es-CO', { timeZone: 'America/Bogota' })}`}
            </p>
          </div>
        </div>

        <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
          <button
            type="button"
            onClick={handleExportCSV}
            style={{
              display: 'inline-flex', alignItems: 'center', gap: '0.35rem',
              padding: '0.48rem 0.85rem', borderRadius: '9px', border: '1px solid #cbd5e1',
              backgroundColor: 'white', fontSize: '0.74rem', fontWeight: '800', cursor: 'pointer', color: '#0f172a'
            }}
          >
            <Download size={14} /> Exportar CSV
          </button>
          <button
            type="button"
            onClick={handleExportMapImage}
            style={{
              display: 'inline-flex', alignItems: 'center', gap: '0.35rem',
              padding: '0.48rem 0.85rem', borderRadius: '9px', border: '1px solid #cbd5e1',
              backgroundColor: 'white', fontSize: '0.74rem', fontWeight: '800', cursor: 'pointer', color: '#0f172a'
            }}
          >
            <ImageIcon size={14} /> Imagen Mapa
          </button>
          <button
            type="button"
            onClick={async () => {
              setLoading(true);
              try {
                await fetch('/api/shop/orders/sync', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({ mode: '90d' })
                });
              } catch {}
              if (datePreset !== '90d') setDatePreset('90d');
              else await loadGeo();
            }}
            disabled={loading}
            title="Sincronizar y actualizar ventas de los últimos 3 meses"
            style={{
              display: 'inline-flex', alignItems: 'center', gap: '0.35rem',
              padding: '0.48rem 0.95rem', borderRadius: '9px', border: 'none',
              backgroundColor: '#80082E', color: 'white', fontSize: '0.74rem', fontWeight: '800', cursor: 'pointer'
            }}
          >
            <RefreshCw size={14} className={loading ? 'animate-spin' : ''} /> Actualizar (3 meses)
          </button>
        </div>
      </div>

      {/* National Executive KPIs */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: '0.7rem' }}>
        {[
          { label: 'Ventas nacionales', val: `COP $${Number(kpis.totalSales || 0).toLocaleString('es-CO')}`, icon: DollarSign, color: '#80082E' },
          { label: 'Prendas vendidas', val: Number(kpis.totalUnits || 0).toLocaleString('es-CO'), icon: Package, color: '#0284c7' },
          { label: 'Total pedidos', val: Number(kpis.totalOrders || 0).toLocaleString('es-CO'), icon: ShoppingCart, color: '#7c3aed' },
          { label: 'Cobertura territorial', val: `${kpis.departmentsCount || 0} deptos • ${kpis.citiesCount || 0} ciud.`, icon: MapPin, color: '#16a34a' },
          { label: 'Ciudad #1 Facturación', val: kpis.topRevenueCity ? `${kpis.topRevenueCity.city}` : '—', icon: Award, color: '#d97706' },
          { label: 'Ticket promedio', val: `COP $${Number(kpis.avgTicket || 0).toLocaleString('es-CO')}`, icon: TrendingUp, color: '#e11d48' },
        ].map(k => {
          const Icon = k.icon;
          return (
            <div
              key={k.label}
              style={{
                backgroundColor: 'white', borderRadius: '14px', padding: '0.85rem 1rem',
                border: '1px solid #e2e8f0', display: 'flex', flexDirection: 'column', gap: '0.3rem'
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.7rem', fontWeight: '800', color: '#64748b' }}>
                <span>{k.label}</span>
                <Icon size={14} color={k.color} />
              </div>
              <div style={{ fontSize: '1.05rem', fontWeight: '900', color: '#0f172a' }}>{loading ? '—' : k.val}</div>
            </div>
          );
        })}
      </div>

      {/* Intelligent Filters Bar */}
      <div
        style={{
          backgroundColor: 'white', borderRadius: '14px', padding: '0.85rem 1rem',
          border: '1px solid #e2e8f0', display: 'flex', flexWrap: 'wrap', gap: '0.6rem', alignItems: 'center'
        }}
      >
        <select
          value={datePreset}
          onChange={e => setDatePreset(e.target.value)}
          style={{ padding: '0.42rem 0.65rem', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.75rem', fontWeight: '700' }}
        >
          <option value="90d">Últimos 3 meses</option>
          <option value="all">Histórico completo</option>
          <option value="today">Hoy</option>
          <option value="yesterday">Ayer</option>
          <option value="7d">Últimos 7 días</option>
          <option value="30d">Últimos 30 días</option>
          <option value="this_month">Mes actual</option>
          <option value="last_month">Mes anterior</option>
          <option value="this_year">Año actual</option>
          <option value="custom">Rango personalizado</option>
        </select>

        {datePreset === 'custom' && (
          <>
            <input type="date" value={startDate} onChange={e => setStartDate(e.target.value)} style={{ padding: '0.38rem', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.75rem' }} />
            <input type="date" value={endDate} onChange={e => setEndDate(e.target.value)} style={{ padding: '0.38rem', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.75rem' }} />
          </>
        )}

        <select
          value={department}
          onChange={e => setDepartment(e.target.value)}
          style={{ padding: '0.42rem 0.65rem', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.75rem', fontWeight: '700' }}
        >
          <option value="all">Todos los departamentos</option>
          {departments.map(d => (
            <option key={d.department} value={d.department}>{d.department}</option>
          ))}
        </select>

        <select
          value={financialStatus}
          onChange={e => setFinancialStatus(e.target.value)}
          style={{ padding: '0.42rem 0.65rem', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.75rem', fontWeight: '700' }}
        >
          <option value="all">Estado financiero: Todos</option>
          <option value="PAID">Pagados</option>
          <option value="PENDING">Pendientes de pago</option>
        </select>

        <select
          value={fulfillmentStatus}
          onChange={e => setFulfillmentStatus(e.target.value)}
          style={{ padding: '0.42rem 0.65rem', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.75rem', fontWeight: '700' }}
        >
          <option value="all">Estado logístico: Todos</option>
          <option value="FULFILLED">Despachados</option>
          <option value="UNFULFILLED">Pendientes de despacho</option>
        </select>

        <select
          value={metric}
          onChange={e => setMetric(e.target.value as MetricKey)}
          style={{ padding: '0.42rem 0.65rem', borderRadius: '8px', border: '1px solid #80082E', backgroundColor: '#fff1f2', color: '#80082E', fontSize: '0.75rem', fontWeight: '800' }}
        >
          {Object.entries(METRIC_LABELS).map(([k, label]) => (
            <option key={k} value={k}>Métrica: {label}</option>
          ))}
        </select>

        <div style={{ display: 'flex', alignItems: 'center', gap: '0.3rem', marginLeft: 'auto' }}>
          <div style={{ position: 'relative' }}>
            <Search size={13} style={{ position: 'absolute', left: '0.55rem', top: '50%', transform: 'translateY(-50%)', color: '#94a3b8' }} />
            <input
              type="text"
              placeholder="Buscar producto, SKU, ciudad..."
              value={search}
              onChange={e => setSearch(e.target.value)}
              onKeyDown={e => e.key === 'Enter' && loadGeo()}
              style={{ padding: '0.42rem 0.65rem 0.42rem 1.8rem', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.75rem', width: '190px' }}
            />
          </div>
          <button
            type="button"
            onClick={handleResetFilters}
            title="Restablecer filtros"
            style={{ padding: '0.42rem 0.6rem', borderRadius: '8px', border: '1px solid #cbd5e1', backgroundColor: '#f8fafc', cursor: 'pointer', display: 'flex', alignItems: 'center' }}
          >
            <RotateCcw size={14} color="#475569" />
          </button>
        </div>
      </div>

      {/* Main 70% Map + 30% Ranking / Territorial Intelligence */}
      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 7fr) minmax(320px, 3fr)', gap: '1rem', alignItems: 'start' }}>
        <GeoCommerceMap
          cities={cities}
          metric={metric}
          selectedCity={selectedCity}
          onSelectCity={handleSelectCity}
          svgRef={svgRef}
        />

        {/* Right Panel: Territorial Intelligence OR Ranking */}
        <div style={{ backgroundColor: 'white', borderRadius: '16px', border: '1px solid #e2e8f0', padding: '1rem 1.1rem', height: '540px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '0.8rem' }}>
          {selectedCity ? (
            <>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', borderBottom: '1px solid #e2e8f0', paddingBottom: '0.65rem' }}>
                <div>
                  <div style={{ fontSize: '0.68rem', fontWeight: '800', color: '#80082E', textTransform: 'uppercase' }}>
                    Inteligencia Territorial • {selectedCity.department}
                  </div>
                  <h3 style={{ margin: '0.1rem 0 0', fontSize: '1.05rem', fontWeight: '900', color: '#0f172a' }}>
                    {selectedCity.city}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => { setSelectedCity(null); setDetailData(null); }}
                  style={{ border: 'none', backgroundColor: '#f1f5f9', borderRadius: '8px', padding: '0.35rem', cursor: 'pointer' }}
                >
                  <X size={15} color="#475569" />
                </button>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.5rem', fontSize: '0.73rem' }}>
                <div style={{ padding: '0.55rem', borderRadius: '10px', backgroundColor: '#f8fafc' }}>
                  <div style={{ color: '#64748b', fontWeight: '700' }}>Ventas totales</div>
                  <div style={{ fontWeight: '900', color: '#0f172a' }}>COP ${selectedCity.sales.toLocaleString('es-CO')}</div>
                </div>
                <div style={{ padding: '0.55rem', borderRadius: '10px', backgroundColor: '#f8fafc' }}>
                  <div style={{ color: '#64748b', fontWeight: '700' }}>Pedidos / Prendas</div>
                  <div style={{ fontWeight: '900', color: '#0f172a' }}>{selectedCity.orders} ped. / {selectedCity.units} uds</div>
                </div>
                <div style={{ padding: '0.55rem', borderRadius: '10px', backgroundColor: '#f8fafc' }}>
                  <div style={{ color: '#64748b', fontWeight: '700' }}>Participación nacional</div>
                  <div style={{ fontWeight: '900', color: '#80082E' }}>{selectedCity.sharePct}%</div>
                </div>
                <div style={{ padding: '0.55rem', borderRadius: '10px', backgroundColor: '#f8fafc' }}>
                  <div style={{ color: '#64748b', fontWeight: '700' }}>Clientes únicos</div>
                  <div style={{ fontWeight: '900', color: '#0f172a', display: 'flex', alignItems: 'center', gap: '0.25rem' }}>
                    <Users size={13} /> {selectedCity.uniqueCustomers}
                  </div>
                </div>
              </div>

              {loadingDetail ? (
                <div style={{ padding: '1.5rem', textAlign: 'center', color: '#64748b', fontSize: '0.78rem' }}>Cargando inteligencia territorial...</div>
              ) : detailData && (
                <>
                  <div>
                    <div style={{ fontSize: '0.74rem', fontWeight: '900', color: '#0f172a', marginBottom: '0.4rem' }}>Productos más vendidos</div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
                      {(detailData.topProducts || []).slice(0, 4).map((p: any) => (
                        <div key={p.sku + p.title} style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.72rem', padding: '0.35rem 0.5rem', backgroundColor: '#f8fafc', borderRadius: '8px' }}>
                          <span style={{ fontWeight: '700', color: '#334155', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: '180px' }}>{p.title}</span>
                          <span style={{ fontWeight: '900', color: '#80082E' }}>{p.units} uds</span>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div>
                    <div style={{ fontSize: '0.74rem', fontWeight: '900', color: '#0f172a', marginBottom: '0.4rem' }}>Pedidos asociados (Order 360°)</div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
                      {(detailData.orders || []).slice(0, 8).map((o: any) => (
                        <Link
                          key={o.id}
                          href={`/shop/orders?orderId=${o.id}`}
                          style={{
                            display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                            padding: '0.45rem 0.55rem', borderRadius: '8px', backgroundColor: '#f8fafc',
                            border: '1px solid #e2e8f0', textDecoration: 'none', color: '#0f172a', fontSize: '0.72rem'
                          }}
                        >
                          <span><strong>#{o.order_number}</strong> • {o.customer_name}</span>
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.25rem', fontWeight: '800', color: '#80082E' }}>
                            ${Number(o.total_amount || 0).toLocaleString('es-CO')} <ExternalLink size={11} />
                          </span>
                        </Link>
                      ))}
                    </div>
                  </div>
                </>
              )}
            </>
          ) : (
            <>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <h3 style={{ margin: 0, fontSize: '0.92rem', fontWeight: '900', color: '#0f172a' }}>Ranking Geográfico</h3>
                <div style={{ display: 'flex', gap: '0.25rem' }}>
                  {(['cities', 'departments'] as const).map(t => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => setRankingTab(t)}
                      style={{
                        padding: '0.25rem 0.6rem', borderRadius: '999px', border: 'none',
                        backgroundColor: rankingTab === t ? '#80082E' : '#f1f5f9',
                        color: rankingTab === t ? 'white' : '#475569',
                        fontSize: '0.7rem', fontWeight: '800', cursor: 'pointer'
                      }}
                    >
                      {t === 'cities' ? 'Ciudades' : 'Deptos'}
                    </button>
                  ))}
                </div>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem' }}>
                {rankingTab === 'cities' ? (
                  sortedCities.map((c, idx) => (
                    <button
                      key={c.key}
                      type="button"
                      onClick={() => handleSelectCity(c)}
                      style={{
                        textAlign: 'left', padding: '0.55rem 0.65rem', borderRadius: '10px',
                        border: '1px solid #e2e8f0', backgroundColor: '#f8fafc', cursor: 'pointer',
                        display: 'flex', flexDirection: 'column', gap: '0.25rem'
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.76rem', fontWeight: '800', color: '#0f172a' }}>
                        <span>{idx + 1}. {c.city}</span>
                        <span style={{ color: '#80082E' }}>{formatMetricValue(Number(c[metric] || 0), metric)}</span>
                      </div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.68rem', color: '#64748b' }}>
                        <span>{c.department} • {c.orders} ped. • {c.units} uds</span>
                        <span>{c.sharePct}%</span>
                      </div>
                    </button>
                  ))
                ) : (
                  departments.map((d, idx) => (
                    <div
                      key={d.department}
                      style={{
                        padding: '0.55rem 0.65rem', borderRadius: '10px',
                        border: '1px solid #e2e8f0', backgroundColor: '#f8fafc',
                        display: 'flex', justifyContent: 'space-between', fontSize: '0.76rem'
                      }}
                    >
                      <span style={{ fontWeight: '800', color: '#0f172a' }}>{idx + 1}. {d.department}</span>
                      <span style={{ fontWeight: '800', color: '#80082E' }}>COP ${Number(d.sales || 0).toLocaleString('es-CO')}</span>
                    </div>
                  ))
                )}
              </div>

              {unmatched.length > 0 && (
                <div style={{ marginTop: 'auto', padding: '0.65rem', borderRadius: '10px', backgroundColor: '#fffbeb', border: '1px solid #fde68a', fontSize: '0.72rem', color: '#92400e', display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                  <AlertTriangle size={15} />
                  <span><strong>{unmatched.length}</strong> ubicaciones pendientes de homologación DIVIPOLA.</span>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
