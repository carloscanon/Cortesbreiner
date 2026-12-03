'use client';

import { useEffect, useState } from 'react';
import { Activity, RefreshCw } from 'lucide-react';
import { supabase } from '@/lib/supabase';

export default function ShopMonitorPage() {
  const [inbox, setInbox] = useState<any[]>([]);
  const [outbox, setOutbox] = useState<any[]>([]);
  const [errors, setErrors] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    try {
      const [iRes, oRes, eRes] = await Promise.all([
        supabase.from('shop_inbox').select('id, topic, status, attempts, received_at').order('received_at', { ascending: false }).limit(20),
        supabase.from('shop_outbox').select('id, operation, status, attempts, updated_at').order('updated_at', { ascending: false }).limit(20),
        supabase.from('shop_errors').select('id, domain, message, resolved, created_at').order('created_at', { ascending: false }).limit(20)
      ]);
      setInbox(iRes.data || []);
      setOutbox(oRes.data || []);
      setErrors(eRes.data || []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, []);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
      <div style={{ backgroundColor: 'white', borderRadius: '12px', padding: '1.25rem', border: '1px solid #e2e8f0' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
            <Activity size={20} color="#80082E" />
            <div>
              <h2 style={{ margin: 0, fontSize: '1.05rem', fontWeight: '900', color: '#0f172a' }}>Monitor de Sincronización</h2>
              <p style={{ margin: 0, fontSize: '0.75rem', color: '#64748b' }}>Colas `shop_inbox`, `shop_outbox` y `shop_errors`.</p>
            </div>
          </div>
          <button type="button" onClick={load} style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', padding: '0.45rem 0.9rem', borderRadius: '8px', border: '1px solid #cbd5e1', backgroundColor: 'white', fontSize: '0.76rem', fontWeight: '800', cursor: 'pointer' }}>
            <RefreshCw size={14} className={loading ? 'animate-spin' : ''} /> Actualizar
          </button>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '0.75rem', marginTop: '1rem', fontSize: '0.8rem' }}>
          <div style={{ padding: '0.85rem', borderRadius: '8px', backgroundColor: '#f8fafc', border: '1px solid #e2e8f0' }}>
            <strong>Inbox (Webhooks):</strong> {inbox.length} recientes
          </div>
          <div style={{ padding: '0.85rem', borderRadius: '8px', backgroundColor: '#f8fafc', border: '1px solid #e2e8f0' }}>
            <strong>Outbox (Salientes):</strong> {outbox.length} recientes
          </div>
          <div style={{ padding: '0.85rem', borderRadius: '8px', backgroundColor: '#f8fafc', border: '1px solid #e2e8f0' }}>
            <strong>Errores:</strong> {errors.length} registrados
          </div>
        </div>
      </div>
    </div>
  );
}
