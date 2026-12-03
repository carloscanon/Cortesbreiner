'use client';

import { useEffect, useState } from 'react';
import { RefreshCw, BookOpen, CheckCircle2, AlertTriangle, Clock } from 'lucide-react';

export default function ShopCatalogPage() {
  const [items, setItems] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [filter, setFilter] = useState<'all' | 'mapped' | 'pending' | 'ambiguous'>('all');
  const [msg, setMsg] = useState<string | null>(null);

  const loadCatalog = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/shop/catalog');
      const data = await res.json();
      if (data.ok) setItems(data.items || []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadCatalog();
  }, []);

  const handleSync = async () => {
    setSyncing(true);
    setMsg(null);
    try {
      const res = await fetch('/api/shop/catalog/sync', { method: 'POST' });
      const data = await res.json();
      if (!data.ok) throw new Error(data.error || 'Error al sincronizar');
      setMsg(`Sincronizadas ${data.totalSynced} variantes (Homologadas: ${data.mapped}, Pendientes: ${data.pending}, Ambiguas: ${data.ambiguous}).`);
      await loadCatalog();
    } catch (err: any) {
      setMsg(`Error: ${err.message}`);
    } finally {
      setSyncing(false);
    }
  };

  const filtered = items.filter(i => filter === 'all' || i.mapping_status === filter);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
      <div style={{ backgroundColor: 'white', borderRadius: '12px', padding: '1.25rem', border: '1px solid #e2e8f0' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
            <BookOpen size={20} color="#80082E" />
            <div>
              <h2 style={{ margin: 0, fontSize: '1.05rem', fontWeight: '900', color: '#0f172a' }}>Catálogo y Homologación</h2>
              <p style={{ margin: '0.1rem 0 0', fontSize: '0.75rem', color: '#64748b' }}>
                Variantes Shopify vinculadas a maestros ERP sin duplicar productos.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleSync}
            disabled={syncing}
            style={{
              display: 'inline-flex', alignItems: 'center', gap: '0.4rem',
              padding: '0.55rem 1.15rem', borderRadius: '8px', border: 'none',
              backgroundColor: '#80082E', color: 'white', fontSize: '0.78rem', fontWeight: '800',
              cursor: syncing ? 'not-allowed' : 'pointer', opacity: syncing ? 0.7 : 1
            }}
          >
            <RefreshCw size={14} className={syncing ? 'animate-spin' : ''} />
            {syncing ? 'Sincronizando...' : 'Sincronizar Catálogo Shopify'}
          </button>
        </div>

        {msg && (
          <div style={{ marginTop: '0.85rem', padding: '0.65rem 0.9rem', borderRadius: '8px', backgroundColor: '#f8fafc', border: '1px solid #cbd5e1', fontSize: '0.78rem', fontWeight: '700' }}>
            {msg}
          </div>
        )}

        <div style={{ display: 'flex', gap: '0.4rem', marginTop: '1rem', flexWrap: 'wrap' }}>
          {(['all', 'mapped', 'pending', 'ambiguous'] as const).map(f => (
            <button
              key={f}
              type="button"
              onClick={() => setFilter(f)}
              style={{
                padding: '0.35rem 0.8rem', borderRadius: '8px', fontSize: '0.74rem', fontWeight: '800',
                border: '1px solid #cbd5e1', cursor: 'pointer',
                backgroundColor: filter === f ? '#0f172a' : 'white',
                color: filter === f ? 'white' : '#334155'
              }}
            >
              {f === 'all' ? `Todas (${items.length})` : f.toUpperCase()}
            </button>
          ))}
        </div>

        <div style={{ overflowX: 'auto', marginTop: '1rem' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.78rem' }}>
            <thead>
              <tr style={{ backgroundColor: '#f8fafc', textAlign: 'left', borderBottom: '1px solid #e2e8f0' }}>
                <th style={{ padding: '0.6rem' }}>SKU Shopify</th>
                <th style={{ padding: '0.6rem' }}>Código Barras</th>
                <th style={{ padding: '0.6rem' }}>Producto ERP</th>
                <th style={{ padding: '0.6rem' }}>Color / Talla ERP</th>
                <th style={{ padding: '0.6rem' }}>Estado</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={5} style={{ padding: '1rem', textAlign: 'center', color: '#64748b' }}>Cargando...</td></tr>
              ) : filtered.length === 0 ? (
                <tr><td colSpan={5} style={{ padding: '1rem', textAlign: 'center', color: '#64748b' }}>Sin variantes registradas.</td></tr>
              ) : filtered.map(item => (
                <tr key={item.id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                  <td style={{ padding: '0.6rem', fontWeight: '700' }}>{item.shopify_sku || '—'}</td>
                  <td style={{ padding: '0.6rem', fontFamily: 'monospace' }}>{item.shopify_barcode || '—'}</td>
                  <td style={{ padding: '0.6rem' }}>{item.erp_product?.nombre_producto || 'Sin homologar'}</td>
                  <td style={{ padding: '0.6rem' }}>
                    {(item.erp_color?.nombre_color || '—')} / {(item.erp_size?.codigo_talla || '—')}
                  </td>
                  <td style={{ padding: '0.6rem' }}>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.25rem', fontWeight: '800', fontSize: '0.72rem' }}>
                      {item.mapping_status === 'mapped' && <CheckCircle2 size={14} color="#16a34a" />}
                      {item.mapping_status === 'pending' && <Clock size={14} color="#f59e0b" />}
                      {item.mapping_status === 'ambiguous' && <AlertTriangle size={14} color="#dc2626" />}
                      {item.mapping_status}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
