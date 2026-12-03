'use client';

import { useEffect, useState } from 'react';
import { GitBranch, Play, RefreshCw } from 'lucide-react';

export default function ShopSourcingPage() {
  const [orders, setOrders] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [runningId, setRunningId] = useState<string | null>(null);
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

  const handleAllocate = async (orderId: string, orderNumber: string) => {
    setRunningId(orderId);
    setMsg(null);
    try {
      const res = await fetch(`/api/shop/orders/${orderId}/allocate`, { method: 'POST' });
      const data = await res.json();
      if (!data.ok) throw new Error(data.error || 'Error al abastecer');
      setMsg(`Pedido ${orderNumber}: Reservadas ${data.allocatedTotal}, Faltante producción ${data.shortageTotal}, Bloqueadas SKU ${data.blockedLines}.`);
      await loadOrders();
    } catch (err: any) {
      setMsg(`Error: ${err.message}`);
    } finally {
      setRunningId(null);
    }
  };

  return (
    <div style={{ backgroundColor: 'white', borderRadius: '12px', padding: '1.25rem', border: '1px solid #e2e8f0' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
          <GitBranch size={20} color="#80082E" />
          <div>
            <h2 style={{ margin: 0, fontSize: '1.05rem', fontWeight: '900', color: '#0f172a' }}>Motor de Abastecimiento</h2>
            <p style={{ margin: '0.1rem 0 0', fontSize: '0.75rem', color: '#64748b' }}>
              Prioriza bodega principal, luego locales elegibles y consolida faltantes netos a producción.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={loadOrders}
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

      {msg && (
        <div style={{ marginTop: '0.85rem', padding: '0.65rem 0.9rem', borderRadius: '8px', backgroundColor: '#f8fafc', border: '1px solid #cbd5e1', fontSize: '0.78rem', fontWeight: '700' }}>
          {msg}
        </div>
      )}

      <div style={{ overflowX: 'auto', marginTop: '1rem' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.78rem' }}>
          <thead>
            <tr style={{ backgroundColor: '#f8fafc', textAlign: 'left', borderBottom: '1px solid #e2e8f0' }}>
              <th style={{ padding: '0.6rem' }}>Pedido</th>
              <th style={{ padding: '0.6rem' }}>Estado Operativo</th>
              <th style={{ padding: '0.6rem' }}>Líneas</th>
              <th style={{ padding: '0.6rem' }}>Acción</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan={4} style={{ padding: '1rem', textAlign: 'center', color: '#64748b' }}>Cargando...</td></tr>
            ) : orders.length === 0 ? (
              <tr><td colSpan={4} style={{ padding: '1rem', textAlign: 'center', color: '#64748b' }}>Sin pedidos para abastecer.</td></tr>
            ) : orders.map(o => (
              <tr key={o.id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                <td style={{ padding: '0.6rem', fontWeight: '800' }}>{o.order_number}</td>
                <td style={{ padding: '0.6rem' }}>{o.operational_status}</td>
                <td style={{ padding: '0.6rem' }}>{(o.shop_order_items || []).length}</td>
                <td style={{ padding: '0.6rem' }}>
                  <button
                    type="button"
                    onClick={() => handleAllocate(o.id, o.order_number)}
                    disabled={runningId === o.id}
                    style={{
                      display: 'inline-flex', alignItems: 'center', gap: '0.35rem',
                      padding: '0.35rem 0.75rem', borderRadius: '6px', border: 'none',
                      backgroundColor: '#0f172a', color: 'white', fontSize: '0.72rem', fontWeight: '800', cursor: 'pointer'
                    }}
                  >
                    <Play size={12} />
                    {runningId === o.id ? 'Evaluando...' : 'Ejecutar Abastecimiento'}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
