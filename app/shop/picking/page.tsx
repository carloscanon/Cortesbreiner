'use client';

import { useEffect, useState } from 'react';
import { ClipboardList, RefreshCw, CheckCircle2, Package } from 'lucide-react';

export default function ShopPickingPage() {
  const [orders, setOrders] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    try {
      const [resPick, resAlloc] = await Promise.all([
        fetch('/api/shop/orders?status=picking'),
        fetch('/api/shop/orders?status=allocated')
      ]);
      const [dPick, dAlloc] = await Promise.all([resPick.json(), resAlloc.json()]);
      const merged = [
        ...(dPick.ok ? dPick.orders || [] : []),
        ...(dAlloc.ok ? dAlloc.orders || [] : [])
      ];
      const unique = Array.from(new Map(merged.map((o: any) => [o.id, o])).values());
      setOrders(unique);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, []);

  const handleCompletePicking = async (order: any) => {
    setBusyId(order.id);
    setMsg(null);
    try {
      const res = await fetch('/api/shop/orders/bulk', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'mark_packing', orderIds: [order.id] })
      });
      const data = await res.json();
      if (!data.ok) throw new Error(data.error || 'No se pudo actualizar el pedido');
      setMsg(`✓ Pedido ${order.order_number} alistado y enviado a Empaque.`);
      setOrders(prev => prev.filter(o => o.id !== order.id));
    } catch (err: any) {
      setMsg(`Error: ${err.message}`);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div style={{ backgroundColor: 'white', borderRadius: '12px', padding: '1.25rem', border: '1px solid #e2e8f0' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem', flexWrap: 'wrap', gap: '0.75rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
          <ClipboardList size={20} color="#80082E" />
          <div>
            <h2 style={{ margin: 0, fontSize: '1.05rem', fontWeight: '900', color: '#0f172a' }}>
              Picking y Alistamiento ({orders.length})
            </h2>
            <p style={{ margin: 0, fontSize: '0.75rem', color: '#64748b' }}>
              Pedidos en alistamiento o asignados listos para recolección en bodega.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={load}
          disabled={loading}
          style={{
            display: 'inline-flex', alignItems: 'center', gap: '0.4rem',
            padding: '0.45rem 0.9rem', borderRadius: '8px', border: '1px solid #cbd5e1',
            backgroundColor: 'white', fontSize: '0.76rem', fontWeight: '800', cursor: 'pointer'
          }}
        >
          <RefreshCw size={14} className={loading ? 'animate-spin' : ''} /> Actualizar
        </button>
      </div>

      {msg && (
        <div style={{
          marginBottom: '0.85rem', padding: '0.6rem 0.85rem', borderRadius: '8px',
          fontSize: '0.78rem', fontWeight: '700',
          backgroundColor: msg.startsWith('Error') ? '#fef2f2' : '#f0fdf4',
          color: msg.startsWith('Error') ? '#991b1b' : '#166534',
          border: msg.startsWith('Error') ? '1px solid #fecaca' : '1px solid #bbf7d0'
        }}>
          {msg}
        </div>
      )}

      {orders.length === 0 ? (
        <p style={{ fontSize: '0.82rem', color: '#64748b', padding: '1.5rem 0', textAlign: 'center' }}>
          {loading ? 'Cargando pedidos...' : 'No hay pedidos en picking o asignados pendientes de alistamiento.'}
        </p>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
          {orders.map(o => {
            const items = o.shop_order_items || [];
            const isPicking = o.operational_status === 'picking';
            return (
              <div
                key={o.id}
                style={{
                  padding: '0.9rem 1rem', borderRadius: '10px', border: '1px solid #e2e8f0',
                  backgroundColor: '#f8fafc', display: 'flex', flexDirection: 'column', gap: '0.65rem'
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap' }}>
                    <strong style={{ fontSize: '0.92rem', color: '#80082E' }}>{o.order_number}</strong>
                    <span style={{
                      fontSize: '0.68rem', fontWeight: '800', padding: '0.18rem 0.55rem', borderRadius: '999px',
                      backgroundColor: isPicking ? '#fef3c7' : '#e0f2fe',
                      color: isPicking ? '#b45309' : '#0369a1'
                    }}>
                      {isPicking ? 'EN PICKING' : 'ASIGNADO'}
                    </span>
                    <span style={{ fontSize: '0.78rem', fontWeight: '700', color: '#334155' }}>
                      {o.customer_name || 'Cliente'}
                    </span>
                    {o.shipping_city && (
                      <span style={{ fontSize: '0.74rem', color: '#64748b' }}>• {o.shipping_city}</span>
                    )}
                  </div>

                  <button
                    type="button"
                    disabled={busyId === o.id}
                    onClick={() => handleCompletePicking(o)}
                    style={{
                      display: 'inline-flex', alignItems: 'center', gap: '0.35rem',
                      padding: '0.45rem 0.9rem', borderRadius: '8px', border: 'none',
                      backgroundColor: '#059669', color: 'white', fontSize: '0.75rem',
                      fontWeight: '800', cursor: busyId === o.id ? 'not-allowed' : 'pointer'
                    }}
                  >
                    <CheckCircle2 size={14} />
                    {busyId === o.id ? 'Procesando...' : 'Completar Picking → Empaque'}
                  </button>
                </div>

                {items.length > 0 && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.3rem', paddingTop: '0.4rem', borderTop: '1px solid #e2e8f0' }}>
                    {items.map((it: any, idx: number) => (
                      <div key={it.id || idx} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.76rem', color: '#334155' }}>
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
                          <Package size={12} color="#64748b" />
                          <strong>{it.title || it.product_title || 'Prenda'}</strong>
                          {it.variant_title ? ` (${it.variant_title})` : ''}
                          {it.sku ? <span style={{ color: '#64748b' }}>• SKU: {it.sku}</span> : null}
                        </span>
                        <span style={{ fontWeight: '800', color: '#0f172a' }}>x{it.quantity || 1}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
