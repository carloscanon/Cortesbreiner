'use client';

import { useEffect, useState } from 'react';
import { History, RefreshCw } from 'lucide-react';
import { supabase } from '@/lib/supabase';

export default function ShopAuditPage() {
  const [logs, setLogs] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    try {
      const { data } = await supabase.from('shop_audit').select('*').order('created_at', { ascending: false }).limit(100);
      setLogs(data || []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, []);

  return (
    <div style={{ backgroundColor: 'white', borderRadius: '12px', padding: '1.25rem', border: '1px solid #e2e8f0' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
          <History size={20} color="#80082E" />
          <div>
            <h2 style={{ margin: 0, fontSize: '1.05rem', fontWeight: '900', color: '#0f172a' }}>Auditoría y Trazabilidad</h2>
            <p style={{ margin: 0, fontSize: '0.75rem', color: '#64748b' }}>Registro inmutable de operaciones automáticas y manuales.</p>
          </div>
        </div>
        <button type="button" onClick={load} style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', padding: '0.45rem 0.9rem', borderRadius: '8px', border: '1px solid #cbd5e1', backgroundColor: 'white', fontSize: '0.76rem', fontWeight: '800', cursor: 'pointer' }}>
          <RefreshCw size={14} className={loading ? 'animate-spin' : ''} /> Actualizar
        </button>
      </div>
      {logs.length === 0 ? (
        <p style={{ fontSize: '0.8rem', color: '#64748b' }}>{loading ? 'Cargando...' : 'Sin registros de auditoría aún.'}</p>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem', fontSize: '0.76rem' }}>
          {logs.map(l => (
            <div key={l.id} style={{ padding: '0.6rem', borderRadius: '6px', border: '1px solid #f1f5f9', display: 'flex', justifyContent: 'space-between' }}>
              <span><strong>{l.action}</strong> • {l.actor} ({l.origin})</span>
              <span style={{ color: '#64748b' }}>{new Date(l.created_at).toLocaleString('es-CO', { timeZone: 'America/Bogota' })}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
