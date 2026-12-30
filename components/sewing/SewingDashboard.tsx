'use client';

import React, { useMemo, useState } from 'react';
import { Factory, PackageCheck, Clock, Scissors, Search, RotateCcw, Download } from 'lucide-react';

interface SewingDashboardProps {
  sewingOrders: any[];
  workshops: any[];
  cortadasCount: number;
}

export default function SewingDashboard({
  sewingOrders,
  workshops,
  cortadasCount,
}: SewingDashboardProps) {
  const [filterWorkshopId, setFilterWorkshopId] = useState<string>('all');
  const [filterStatus, setFilterStatus] = useState<string>('all');
  const [dateFrom, setDateFrom] = useState<string>('');
  const [dateTo, setDateTo] = useState<string>('');
  const [query, setQuery] = useState<string>('');

  const filteredOrders = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (sewingOrders || []).filter((so) => {
      if (filterWorkshopId !== 'all' && String(so.workshop_id || '') !== filterWorkshopId) return false;

      const st = String(so.status || '').toLowerCase();
      const isDone = st.includes('terminad') || st.includes('completad') || st.includes('entregad');
      if (filterStatus === 'pending' && isDone) return false;
      if (filterStatus === 'done' && !isDone) return false;

      const createdDate = so.created_at ? new Date(so.created_at).toISOString().slice(0, 10) : '';
      if (dateFrom && createdDate && createdDate < dateFrom) return false;
      if (dateTo && createdDate && createdDate > dateTo) return false;

      if (q) {
        const code = String(so.confeccion_code || '').toLowerCase();
        const prod = String(so.products?.nombre_producto || '').toLowerCase();
        const ref = String(so.products?.codigo_referencia || '').toLowerCase();
        const ws = String(so.workshops?.nombre_taller || '').toLowerCase();
        if (!code.includes(q) && !prod.includes(q) && !ref.includes(q) && !ws.includes(q)) return false;
      }

      return true;
    });
  }, [sewingOrders, filterWorkshopId, filterStatus, dateFrom, dateTo, query]);

  const metrics = useMemo(() => {
    let planned = 0;
    let delivered = 0;
    let pending = 0;
    let activeOrders = 0;
    let completedOrders = 0;

    const byWorkshop: Record<string, { id: string; name: string; resp: string; orders: number; planned: number; delivered: number; pending: number }> = {};

    for (const so of filteredOrders) {
      const p = Number(so.cantidad_planeada || 0);
      const d = Number(so.cantidad_confeccionada || 0);
      const st = String(so.status || '').toLowerCase();
      const isDone = st.includes('terminad') || st.includes('completad') || st.includes('entregad');
      const rem = isDone ? 0 : Math.max(0, p - d);

      planned += p;
      delivered += d;
      pending += rem;
      if (isDone) completedOrders++;
      else activeOrders++;

      const wid = so.workshop_id || 'unassigned';
      const wName = so.workshops?.nombre_taller || 'Sin taller asignado';
      const wResp = so.workshops?.responsable || '—';
      if (!byWorkshop[wid]) {
        byWorkshop[wid] = { id: wid, name: wName, resp: wResp, orders: 0, planned: 0, delivered: 0, pending: 0 };
      }
      byWorkshop[wid].orders++;
      byWorkshop[wid].planned += p;
      byWorkshop[wid].delivered += d;
      byWorkshop[wid].pending += rem;
    }

    const workshopRows = Object.values(byWorkshop).sort((a, b) => b.pending - a.pending || b.planned - a.planned);
    return { planned, delivered, pending, activeOrders, completedOrders, workshopRows };
  }, [filteredOrders]);

  const tabular: React.CSSProperties = { fontVariantNumeric: 'tabular-nums' };

  const handleDownloadCsv = () => {
    const headers = [
      'Codigo Confeccion',
      'Fecha Creacion',
      'Taller Satelite',
      'Responsable',
      'Producto',
      'Codigo Referencia',
      'Cantidad Planeada',
      'Cantidad Entregada',
      'Prendas Por Entregar',
      'Estado',
    ];
    const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const rows = filteredOrders.map((so) => {
      const p = Number(so.cantidad_planeada || 0);
      const d = Number(so.cantidad_confeccionada || 0);
      const st = String(so.status || 'En Confección');
      const isDone = st.toLowerCase().includes('terminad') || st.toLowerCase().includes('completad') || st.toLowerCase().includes('entregad');
      const rem = isDone ? 0 : Math.max(0, p - d);
      const fecha = so.created_at ? new Date(so.created_at).toLocaleDateString('es-CO') : '';
      return [
        so.confeccion_code || so.id.slice(0, 8),
        fecha,
        so.workshops?.nombre_taller || 'Sin taller',
        so.workshops?.responsable || '',
        so.products?.nombre_producto || 'Prenda',
        so.products?.codigo_referencia || '',
        p,
        d,
        rem,
        st,
      ].map(esc).join(',');
    });
    const csv = '\uFEFF' + [headers.map(esc).join(','), ...rows].join('\r\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Reporte_Confeccion_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem', backgroundColor: '#ffffff', border: '1px solid #e2e8f0', borderRadius: '18px', padding: '1.25rem 1.5rem', boxShadow: '0 4px 16px rgba(15, 23, 42, 0.04)' }}>
      {/* Título + Filtros */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', flexWrap: 'wrap', gap: '1rem', borderBottom: '1px solid #f1f5f9', paddingBottom: '1rem' }}>
        <div>
          <span style={{ fontSize: '0.7rem', fontWeight: 800, color: '#80082E', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
            Tablero de Control en Tiempo Real
          </span>
          <h2 style={{ margin: '0.15rem 0 0', fontSize: '1.15rem', fontWeight: 900, color: '#0f172a' }}>
            Dashboard de Confección y Talleres Satélite
          </h2>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', alignItems: 'center' }}>
          <div style={{ position: 'relative' }}>
            <Search size={14} style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)', color: '#94a3b8' }} />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Buscar orden, prenda o taller..."
              style={{ padding: '0.45rem 0.65rem 0.45rem 2rem', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.76rem', width: '200px' }}
            />
          </div>

          <select
            value={filterWorkshopId}
            onChange={(e) => setFilterWorkshopId(e.target.value)}
            style={{ padding: '0.45rem 0.65rem', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.76rem', fontWeight: 700, backgroundColor: '#fff' }}
          >
            <option value="all">Todos los talleres ({workshops.length})</option>
            {workshops.map((w) => (
              <option key={w.id} value={w.id}>
                {w.nombre_taller}
              </option>
            ))}
          </select>

          <select
            value={filterStatus}
            onChange={(e) => setFilterStatus(e.target.value)}
            style={{ padding: '0.45rem 0.65rem', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.76rem', fontWeight: 700, backgroundColor: '#fff' }}
          >
            <option value="all">Todos los estados</option>
            <option value="pending">En Confección (Por entregar)</option>
            <option value="done">Terminadas / Entregadas</option>
          </select>

          <input
            type="date"
            value={dateFrom}
            onChange={(e) => setDateFrom(e.target.value)}
            title="Fecha desde"
            style={{ padding: '0.4rem 0.55rem', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.75rem' }}
          />
          <input
            type="date"
            value={dateTo}
            onChange={(e) => setDateTo(e.target.value)}
            title="Fecha hasta"
            style={{ padding: '0.4rem 0.55rem', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.75rem' }}
          />

          <button
            type="button"
            onClick={handleDownloadCsv}
            style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', padding: '0.45rem 0.85rem', borderRadius: '8px', border: 'none', backgroundColor: '#059669', color: '#ffffff', fontSize: '0.75rem', fontWeight: 800, cursor: 'pointer' }}
          >
            <Download size={13} /> Descargar Plano (.CSV)
          </button>

          {(filterWorkshopId !== 'all' || filterStatus !== 'all' || dateFrom || dateTo || query) && (
            <button
              type="button"
              onClick={() => {
                setFilterWorkshopId('all');
                setFilterStatus('all');
                setDateFrom('');
                setDateTo('');
                setQuery('');
              }}
              style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem', padding: '0.45rem 0.7rem', borderRadius: '8px', border: '1px solid #cbd5e1', backgroundColor: '#f8fafc', fontSize: '0.74rem', fontWeight: 700, cursor: 'pointer' }}
            >
              <RotateCcw size={12} /> Limpiar
            </button>
          )}
        </div>
      </div>

      {/* KPIs de Prendas */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '0.9rem' }}>
        <div style={{ padding: '1rem', borderRadius: '14px', backgroundColor: '#fff1f2', border: '1px solid #fecdd3' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', color: '#9f1239', fontSize: '0.74rem', fontWeight: 800 }}>
            <span>PRENDAS POR ENTREGAR</span>
            <Clock size={16} />
          </div>
          <div style={{ fontSize: '1.65rem', fontWeight: 950, color: '#881337', marginTop: '0.25rem', ...tabular }}>
            {metrics.pending.toLocaleString('es-CO')} uds
          </div>
          <div style={{ fontSize: '0.72rem', color: '#be123c' }}>{metrics.activeOrders} órdenes activas en taller</div>
        </div>

        <div style={{ padding: '1rem', borderRadius: '14px', backgroundColor: '#ecfdf5', border: '1px solid #a7f3d0' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', color: '#065f46', fontSize: '0.74rem', fontWeight: 800 }}>
            <span>PRENDAS ENTREGADAS</span>
            <PackageCheck size={16} />
          </div>
          <div style={{ fontSize: '1.65rem', fontWeight: 950, color: '#064e3b', marginTop: '0.25rem', ...tabular }}>
            {metrics.delivered.toLocaleString('es-CO')} uds
          </div>
          <div style={{ fontSize: '0.72rem', color: '#047857' }}>{metrics.completedOrders} órdenes terminadas</div>
        </div>

        <div style={{ padding: '1rem', borderRadius: '14px', backgroundColor: '#eff6ff', border: '1px solid #bfdbfe' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', color: '#1e40af', fontSize: '0.74rem', fontWeight: 800 }}>
            <span>TOTAL EN CONFECCIÓN</span>
            <Factory size={16} />
          </div>
          <div style={{ fontSize: '1.65rem', fontWeight: 950, color: '#1e3a8a', marginTop: '0.25rem', ...tabular }}>
            {metrics.planned.toLocaleString('es-CO')} uds
          </div>
          <div style={{ fontSize: '0.72rem', color: '#1d4ed8' }}>{metrics.workshopRows.length} talleres con carga</div>
        </div>

        <div style={{ padding: '1rem', borderRadius: '14px', backgroundColor: '#fffbeb', border: '1px solid #fde68a' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', color: '#92400e', fontSize: '0.74rem', fontWeight: 800 }}>
            <span>CORTADAS POR DESPACHAR</span>
            <Scissors size={16} />
          </div>
          <div style={{ fontSize: '1.65rem', fontWeight: 950, color: '#78350f', marginTop: '0.25rem', ...tabular }}>
            {cortadasCount} órdenes
          </div>
          <div style={{ fontSize: '0.72rem', color: '#b45309' }}>Listas para enviar a taller</div>
        </div>
      </div>

      {/* Carga por Taller + Detalle puntual */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '1rem' }}>
        {/* Resumen por Taller */}
        <div style={{ border: '1px solid #e2e8f0', borderRadius: '12px', overflow: 'hidden' }}>
          <div style={{ padding: '0.75rem 1rem', backgroundColor: '#f8fafc', borderBottom: '1px solid #e2e8f0', fontSize: '0.82rem', fontWeight: 800, color: '#0f172a' }}>
            Resumen por Taller Satélite ({metrics.workshopRows.length})
          </div>
          <div style={{ maxHeight: '280px', overflowY: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.76rem' }}>
              <thead>
                <tr style={{ backgroundColor: '#f8fafc', borderBottom: '1px solid #e2e8f0', color: '#475569', textAlign: 'left' }}>
                  <th style={{ padding: '0.55rem 0.75rem' }}>Taller</th>
                  <th style={{ padding: '0.55rem 0.5rem', textAlign: 'right' }}>Planeadas</th>
                  <th style={{ padding: '0.55rem 0.5rem', textAlign: 'right' }}>Entregadas</th>
                  <th style={{ padding: '0.55rem 0.75rem', textAlign: 'right' }}>Por Entregar</th>
                </tr>
              </thead>
              <tbody>
                {metrics.workshopRows.map((wr) => (
                  <tr key={wr.id} style={{ borderBottom: '1px solid #f1f5f9', cursor: 'pointer' }} onClick={() => setFilterWorkshopId(wr.id === 'unassigned' ? 'all' : wr.id)}>
                    <td style={{ padding: '0.55rem 0.75rem' }}>
                      <div style={{ fontWeight: 800, color: '#0f172a' }}>{wr.name}</div>
                      <div style={{ fontSize: '0.68rem', color: '#64748b' }}>{wr.orders} órdenes · Resp: {wr.resp}</div>
                    </td>
                    <td style={{ padding: '0.55rem 0.5rem', textAlign: 'right', ...tabular }}>{wr.planned.toLocaleString('es-CO')}</td>
                    <td style={{ padding: '0.55rem 0.5rem', textAlign: 'right', color: '#059669', fontWeight: 700, ...tabular }}>{wr.delivered.toLocaleString('es-CO')}</td>
                    <td style={{ padding: '0.55rem 0.75rem', textAlign: 'right', color: wr.pending > 0 ? '#be123c' : '#64748b', fontWeight: 900, ...tabular }}>{wr.pending.toLocaleString('es-CO')}</td>
                  </tr>
                ))}
                {metrics.workshopRows.length === 0 && (
                  <tr>
                    <td colSpan={4} style={{ padding: '1.5rem', textAlign: 'center', color: '#64748b' }}>Sin registros para los filtros seleccionados.</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Detalle puntual de órdenes en confección */}
        <div style={{ border: '1px solid #e2e8f0', borderRadius: '12px', overflow: 'hidden' }}>
          <div style={{ padding: '0.75rem 1rem', backgroundColor: '#f8fafc', borderBottom: '1px solid #e2e8f0', fontSize: '0.82rem', fontWeight: 800, color: '#0f172a' }}>
            Órdenes Puntuales ({filteredOrders.length})
          </div>
          <div style={{ maxHeight: '280px', overflowY: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.75rem' }}>
              <thead>
                <tr style={{ backgroundColor: '#f8fafc', borderBottom: '1px solid #e2e8f0', color: '#475569', textAlign: 'left' }}>
                  <th style={{ padding: '0.55rem 0.75rem' }}>Orden / Prenda</th>
                  <th style={{ padding: '0.55rem 0.5rem' }}>Taller</th>
                  <th style={{ padding: '0.55rem 0.5rem', textAlign: 'right' }}>Por Entregar</th>
                  <th style={{ padding: '0.55rem 0.75rem' }}>Estado</th>
                </tr>
              </thead>
              <tbody>
                {filteredOrders.slice(0, 60).map((so) => {
                  const p = Number(so.cantidad_planeada || 0);
                  const d = Number(so.cantidad_confeccionada || 0);
                  const st = String(so.status || 'En Confección');
                  const isDone = st.toLowerCase().includes('terminad') || st.toLowerCase().includes('completad');
                  const rem = isDone ? 0 : Math.max(0, p - d);
                  return (
                    <tr key={so.id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                      <td style={{ padding: '0.5rem 0.75rem' }}>
                        <div style={{ fontWeight: 800, color: '#0f172a' }}>{so.products?.nombre_producto || 'Prenda'}</div>
                        <div style={{ fontSize: '0.68rem', color: '#64748b' }}>
                          <code>{so.confeccion_code || so.id.slice(0, 6)}</code> · {so.created_at ? new Date(so.created_at).toLocaleDateString('es-CO') : '—'}
                        </div>
                      </td>
                      <td style={{ padding: '0.5rem 0.5rem', color: '#334155', fontWeight: 600 }}>{so.workshops?.nombre_taller || '—'}</td>
                      <td style={{ padding: '0.5rem 0.5rem', textAlign: 'right', fontWeight: 900, color: rem > 0 ? '#be123c' : '#059669', ...tabular }}>
                        {rem.toLocaleString('es-CO')} / {p.toLocaleString('es-CO')}
                      </td>
                      <td style={{ padding: '0.5rem 0.75rem' }}>
                        <span style={{
                          padding: '0.15rem 0.45rem',
                          borderRadius: '999px',
                          fontSize: '0.66rem',
                          fontWeight: 800,
                          backgroundColor: isDone ? '#d1fae5' : '#fef3c7',
                          color: isDone ? '#065f46' : '#92400e',
                        }}>
                          {st}
                        </span>
                      </td>
                    </tr>
                  );
                })}
                {filteredOrders.length === 0 && (
                  <tr>
                    <td colSpan={4} style={{ padding: '1.5rem', textAlign: 'center', color: '#64748b' }}>No hay órdenes que coincidan con el filtro.</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
