'use client';

import { useEffect, useState } from 'react';
import { Send, RefreshCw, Search } from 'lucide-react';
import { supabase } from '@/lib/supabase';

export default function ShopShippingPage() {
  const [shipments, setShipments] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [trackingById, setTrackingById] = useState<Record<string, any>>({});
  const [trackingLoadingId, setTrackingLoadingId] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    try {
      const { data } = await supabase
        .from('shop_shipments')
        .select('*, shop_orders(order_number)')
        .order('created_at', { ascending: false })
        .limit(100);
      setShipments(data || []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const handleDispatch = async (id: string) => {
    await fetch(`/api/shop/shipments/${id}/dispatch`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    });
    await load();
  };

  const handleTrack = async (shipment: any) => {
    if (!shipment.tracking_number) return;
    setTrackingLoadingId(shipment.id);
    try {
      const res = await fetch('/api/shop/carriers/coordinadora/tracking', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ guia: String(shipment.tracking_number) }),
      });
      const data = await res.json();
      const info = data?.data?.data?.guias_consultadas?.[0];
      setTrackingById((prev) => ({
        ...prev,
        [shipment.id]: info || { error: data.error || 'Sin información de tracking' },
      }));
    } catch (err: any) {
      setTrackingById((prev) => ({
        ...prev,
        [shipment.id]: { error: err.message || 'Error consultando tracking' },
      }));
    } finally {
      setTrackingLoadingId(null);
    }
  };

  return (
    <div style={{ backgroundColor: 'white', borderRadius: '12px', padding: '1.25rem', border: '1px solid #e2e8f0' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
          <Send size={20} color="#80082E" />
          <div>
            <h2 style={{ margin: 0, fontSize: '1.05rem', fontWeight: '900', color: '#0f172a' }}>Despachos y Seguimiento</h2>
            <p style={{ margin: 0, fontSize: '0.75rem', color: '#64748b' }}>
              Confirmación física a transportadora, rastreo en vivo Coordinadora y sincronización outbox a Shopify.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={load}
          style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', padding: '0.45rem 0.9rem', borderRadius: '8px', border: '1px solid #cbd5e1', backgroundColor: 'white', fontSize: '0.76rem', fontWeight: '800', cursor: 'pointer' }}
        >
          <RefreshCw size={14} className={loading ? 'animate-spin' : ''} /> Actualizar
        </button>
      </div>
      {shipments.length === 0 ? (
        <p style={{ fontSize: '0.8rem', color: '#64748b' }}>{loading ? 'Cargando...' : 'Sin envíos registrados.'}</p>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
          {shipments.map((s) => {
            const tr = trackingById[s.id];
            return (
              <div key={s.id} style={{ padding: '0.75rem', borderRadius: '8px', border: '1px solid #e2e8f0', display: 'flex', flexDirection: 'column', gap: '0.45rem', fontSize: '0.8rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem' }}>
                  <span>
                    <strong>{s.shop_orders?.order_number || '—'}</strong> • {s.carrier_code} • Guía: <code>{s.tracking_number || 'Pendiente'}</code> ({s.status})
                  </span>
                  <div style={{ display: 'flex', gap: '0.4rem' }}>
                    {s.tracking_number && (
                      <button
                        type="button"
                        disabled={trackingLoadingId === s.id}
                        onClick={() => handleTrack(s)}
                        style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem', padding: '0.35rem 0.7rem', borderRadius: '6px', border: 'none', backgroundColor: '#14264A', color: 'white', fontSize: '0.74rem', fontWeight: '800', cursor: 'pointer' }}
                      >
                        <Search size={12} /> {trackingLoadingId === s.id ? 'Rastreando...' : 'Rastrear'}
                      </button>
                    )}
                    {s.status === 'label_created' && (
                      <button
                        type="button"
                        onClick={() => handleDispatch(s.id)}
                        style={{ padding: '0.35rem 0.75rem', borderRadius: '6px', border: 'none', backgroundColor: '#16a34a', color: 'white', fontSize: '0.74rem', fontWeight: '800', cursor: 'pointer' }}
                      >
                        Confirmar Despacho
                      </button>
                    )}
                  </div>
                </div>
                {tr && (
                  <div style={{ padding: '0.5rem 0.65rem', borderRadius: '6px', backgroundColor: tr.error ? '#FEF2F2' : '#ECFDF5', color: tr.error ? '#991B1B' : '#065F46', fontSize: '0.74rem' }}>
                    {tr.error ? (
                      tr.error
                    ) : (
                      <span>
                        <strong>{tr.estado_actual}</strong> · {tr.origen || '—'} ➔ {tr.destino || '—'}
                        {tr.estado?.[0] ? ` · ${tr.estado[0].fecha_estado} ${tr.estado[0].hora_estado}` : ''}
                      </span>
                    )}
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
