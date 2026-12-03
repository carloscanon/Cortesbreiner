'use client';

import { useEffect, useState } from 'react';
import { ClipboardList, RefreshCw } from 'lucide-react';

export default function ShopPickingPage() {
  const [orders, setOrders] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/shop/orders?status=allocated');
      const data = await res.json();
      if (data.ok) setOrders(data.orders || []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, []);

  return (
    <div style={{ backgroundColor: 'white', borderRadius: '12px', padding: '1.25rem', border: '1px solid #e2e8f0' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
          <ClipboardList size={20} color="#80082E" />
          <div>
            <h2 style={{ margin: 0, fontSize: '1.05rem', fontWeight: '900', color: '#0f172a' }}>Picking y Alistamiento</h2>
            <p style={{ margin: 0, fontSize: '0.75rem', color: '#64748b' }}>Pedidos asignados listos para recolección en bodega.</p>
          </div>
        </div>
        <button type="button" onClick={load} style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', padding: '0.45rem 0.9rem', borderRadius: '8px', border: '1px solid #cbd5e1', backgroundColor: 'white', fontSize: '0.76rem', fontWeight: '800', cursor: 'pointer' }}>
          <RefreshCw size={14} className={loading ? 'animate-spin' : ''} /> Actualizar
        </button>
      </div>
      {orders.length === 0 ? (
        <p style={{ fontSize: '0.8rem', color: '#64748b' }}>{loading ? 'Cargando...' : 'No hay pedidos en estado allocated pendientes de picking.'}</p>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
          {orders.map(o => (
            <div key={o.id} style={{ padding: '0.75rem', borderRadius: '8px', border: '1px solid #e2e8f0', display: 'flex', justifyContent: 'space-between', fontSize: '0.8rem' }}>
              <strong>{o.order_number}</strong>
              <span>{(o.shop_order_items || []).length} líneas</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
