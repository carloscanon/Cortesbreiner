'use client';

import { useEffect, useState } from 'react';
import { Factory, RefreshCw } from 'lucide-react';
import { supabase } from '@/lib/supabase';

export default function ShopProductionPage() {
  const [reqs, setReqs] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const loadReqs = async () => {
    setLoading(true);
    try {
      const { data } = await supabase
        .from('shop_production_requirements')
        .select('*')
        .order('cutoff_date', { ascending: false })
        .limit(200);
      setReqs(data || []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadReqs();
  }, []);

  return (
    <div style={{ backgroundColor: 'white', borderRadius: '12px', padding: '1.25rem', border: '1px solid #e2e8f0' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
          <Factory size={20} color="#80082E" />
          <div>
            <h2 style={{ margin: 0, fontSize: '1.05rem', fontWeight: '900', color: '#0f172a' }}>Producción por Demanda</h2>
            <p style={{ margin: '0.1rem 0 0', fontSize: '0.75rem', color: '#64748b' }}>
              Consolidado diario de faltantes netos por referencia, talla y color sin duplicidad.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={loadReqs}
          disabled={loading}
          style={{
            display: 'inline-flex', alignItems: 'center', gap: '0.4rem',
            padding: '0.5rem 1rem', borderRadius: '8px', border: '1px solid #cbd5e1',
            backgroundColor: 'white', fontSize: '0.78rem', fontWeight: '800', cursor: 'pointer'
          }}
        >
          <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
          Actualizar
        </button>
      </div>

      <div style={{ overflowX: 'auto', marginTop: '1rem' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.78rem' }}>
          <thead>
            <tr style={{ backgroundColor: '#f8fafc', textAlign: 'left', borderBottom: '1px solid #e2e8f0' }}>
              <th style={{ padding: '0.6rem' }}>Fecha Corte</th>
              <th style={{ padding: '0.6rem' }}>SKU</th>
              <th style={{ padding: '0.6rem' }}>Cantidad Neta</th>
              <th style={{ padding: '0.6rem' }}>Estado</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan={4} style={{ padding: '1rem', textAlign: 'center', color: '#64748b' }}>Cargando...</td></tr>
            ) : reqs.length === 0 ? (
              <tr><td colSpan={4} style={{ padding: '1rem', textAlign: 'center', color: '#64748b' }}>Sin requerimientos de producción pendientes.</td></tr>
            ) : reqs.map(r => (
              <tr key={r.id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                <td style={{ padding: '0.6rem' }}>{r.cutoff_date}</td>
                <td style={{ padding: '0.6rem', fontWeight: '700', fontFamily: 'monospace' }}>{r.sku || '—'}</td>
                <td style={{ padding: '0.6rem', fontWeight: '800', color: '#80082E' }}>{r.net_quantity}</td>
                <td style={{ padding: '0.6rem' }}>{r.status}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
