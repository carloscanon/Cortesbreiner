'use client';

import { useEffect, useState } from 'react';
import { RefreshCw, ShoppingCart, Search } from 'lucide-react';

export default function ShopOrdersPage() {
  const [orders, setOrders] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [search, setSearch] = useState('');
  const [msg, setMsg] = useState<string | null>(null);

  const loadOrders = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/shop/orders');
      const data = await res.json();
      if (data.ok) setOrders(data.orders || []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadOrders();
  }, []);

  const handleSync = async () => {
    setSyncing(true);
    setMsg(null);
    try {
      const res = await fetch('/api/shop/orders/sync', { method: 'POST' });
      const data = await res.json();
      if (!data.ok) throw new Error(data.error || 'Error al sincronizar');
      setMsg(`Sincronizados ${data.syncedCount} pedidos desde Shopify.`);
      await loadOrders();
    } catch (err: any) {
      setMsg(`Error: ${err.message}`);
    } finally {
      setSyncing(false);
    }
  };

  const filtered = orders.filter(o => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    const cust = `${o.customer_snapshot?.firstName || ''} ${o.customer_snapshot?.lastName || ''} ${o.customer_snapshot?.email || ''}`.toLowerCase();
    const skus = (o.shop_order_items || []).map((i: any) => i.sku || '').join(' ').toLowerCase();
    return (o.order_number || '').toLowerCase().includes(q) || cust.includes(q) || skus.includes(q);
  });

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
      <div style={{ backgroundColor: 'white', borderRadius: '12px', padding: '1.25rem', border: '1px solid #e2e8f0' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
            <ShoppingCart size={20} color="#80082E" />
            <div>
              <h2 style={{ margin: 0, fontSize: '1.05rem', fontWeight: '900', color: '#0f172a' }}>Centro de Pedidos Shopify</h2>
              <p style={{ margin: '0.1rem 0 0', fontSize: '0.75rem', color: '#64748b' }}>
                Pedidos reales deduplicados por ID externo con valores y líneas originales.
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
            {syncing ? 'Sincronizando...' : 'Sincronizar Pedidos Shopify'}
          </button>
        </div>

        {msg && (
          <div style={{ marginTop: '0.85rem', padding: '0.65rem 0.9rem', borderRadius: '8px', backgroundColor: '#f8fafc', border: '1px solid #cbd5e1', fontSize: '0.78rem', fontWeight: '700' }}>
            {msg}
          </div>
        )}

        <div style={{ position: 'relative', marginTop: '1rem', maxWidth: '420px' }}>
          <Search size={15} style={{ position: 'absolute', left: '0.75rem', top: '50%', transform: 'translateY(-50%)', color: '#94a3b8' }} />
          <input
            type="text"
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="Buscar por número (#1001), cliente o SKU..."
            style={{ width: '100%', padding: '0.5rem 0.75rem 0.5rem 2.2rem', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.78rem' }}
          />
        </div>

        <div style={{ overflowX: 'auto', marginTop: '1rem' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.78rem' }}>
            <thead>
              <tr style={{ backgroundColor: '#f8fafc', textAlign: 'left', borderBottom: '1px solid #e2e8f0' }}>
                <th style={{ padding: '0.6rem' }}>Pedido</th>
                <th style={{ padding: '0.6rem' }}>Fecha</th>
                <th style={{ padding: '0.6rem' }}>Cliente</th>
                <th style={{ padding: '0.6rem' }}>Líneas</th>
                <th style={{ padding: '0.6rem' }}>Total</th>
                <th style={{ padding: '0.6rem' }}>Financiero / Logístico</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={6} style={{ padding: '1rem', textAlign: 'center', color: '#64748b' }}>Cargando...</td></tr>
              ) : filtered.length === 0 ? (
                <tr><td colSpan={6} style={{ padding: '1rem', textAlign: 'center', color: '#64748b' }}>Sin pedidos registrados.</td></tr>
              ) : filtered.map(o => (
                <tr key={o.id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                  <td style={{ padding: '0.6rem', fontWeight: '800' }}>{o.order_number}</td>
                  <td style={{ padding: '0.6rem', color: '#64748b' }}>
                    {new Date(o.placed_at).toLocaleString('es-CO', { timeZone: 'America/Bogota' })}
                  </td>
                  <td style={{ padding: '0.6rem' }}>
                    {`${o.customer_snapshot?.firstName || ''} ${o.customer_snapshot?.lastName || ''}`.trim() || o.customer_snapshot?.email || '—'}
                  </td>
                  <td style={{ padding: '0.6rem' }}>{(o.shop_order_items || []).length}</td>
                  <td style={{ padding: '0.6rem', fontWeight: '800' }}>
                    {o.currency} {Number(o.total_amount || 0).toLocaleString('es-CO')}
                  </td>
                  <td style={{ padding: '0.6rem', fontSize: '0.72rem' }}>
                    {o.financial_status || '—'} / {o.fulfillment_status || '—'}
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
