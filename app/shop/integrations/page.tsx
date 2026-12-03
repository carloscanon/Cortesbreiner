'use client';

import { useState, useEffect } from 'react';
import { Plug, CheckCircle2, XCircle, RefreshCw, Shield } from 'lucide-react';

export default function ShopIntegrationsPage() {
  const [testing, setTesting] = useState(false);
  const [result, setResult] = useState<any>(null);
  const [health, setHealth] = useState<any>(null);

  const loadHealth = async () => {
    try {
      const res = await fetch('/api/shop/health');
      const data = await res.json();
      setHealth(data);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    loadHealth();
  }, []);

  const handleTestConnection = async () => {
    setTesting(true);
    setResult(null);
    try {
      const res = await fetch('/api/shop/integrations/test', { method: 'POST' });
      const data = await res.json();
      setResult(data);
      await loadHealth();
    } catch (err: any) {
      setResult({ ok: false, error: err.message || 'Error de red' });
    } finally {
      setTesting(false);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
      <div style={{ backgroundColor: 'white', borderRadius: '12px', padding: '1.25rem', border: '1px solid #e2e8f0' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
            <Plug size={22} color="#80082E" />
            <div>
              <h2 style={{ margin: 0, fontSize: '1.05rem', fontWeight: '900', color: '#0f172a' }}>
                Conector Shopify (Client Credentials Grant)
              </h2>
              <p style={{ margin: '0.15rem 0 0', fontSize: '0.76rem', color: '#64748b' }}>
                Los secretos permanecen únicamente en el servidor. Ningún token se expone al navegador.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleTestConnection}
            disabled={testing}
            style={{
              display: 'inline-flex', alignItems: 'center', gap: '0.45rem',
              padding: '0.6rem 1.25rem', borderRadius: '8px', border: 'none',
              backgroundColor: '#80082E', color: 'white', fontSize: '0.8rem', fontWeight: '800',
              cursor: testing ? 'not-allowed' : 'pointer', opacity: testing ? 0.7 : 1
            }}
          >
            <RefreshCw size={15} className={testing ? 'animate-spin' : ''} />
            {testing ? 'Probando conexión...' : 'Probar Conexión Real'}
          </button>
        </div>

        <div style={{ marginTop: '1rem', padding: '0.85rem 1rem', borderRadius: '10px', backgroundColor: '#f8fafc', border: '1px solid #e2e8f0', fontSize: '0.8rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.35rem' }}>
            <Shield size={15} color="#0f172a" />
            <strong>Estado persistido en BD:</strong>{' '}
            {health?.connection ? `${health.connection.shop_domain} — ${health.connection.status}` : 'Sin registro aún (ejecuta Probar Conexión Real)'}
          </div>
          {health?.connection?.last_connected_at && (
            <div style={{ color: '#64748b', fontSize: '0.74rem' }}>
              Última conexión: {new Date(health.connection.last_connected_at).toLocaleString('es-CO', { timeZone: 'America/Bogota' })}
            </div>
          )}
        </div>

        {result && (
          <div style={{
            marginTop: '1rem', padding: '1rem', borderRadius: '10px',
            backgroundColor: result.ok ? '#f0fdf4' : '#fef2f2',
            border: result.ok ? '1px solid #bbf7d0' : '1px solid #fecaca',
            color: result.ok ? '#166534' : '#991b1b', fontSize: '0.8rem'
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontWeight: '800', marginBottom: '0.4rem' }}>
              {result.ok ? <CheckCircle2 size={18} /> : <XCircle size={18} />}
              {result.ok ? `Conectado a ${result.shop?.name} (${result.shop?.myshopifyDomain})` : 'Error de conexión'}
            </div>
            {result.ok ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.2rem', fontSize: '0.76rem' }}>
                <span><strong>Moneda:</strong> {result.shop?.currencyCode}</span>
                <span><strong>URL:</strong> {result.shop?.primaryDomain?.url}</span>
                <span><strong>API Version:</strong> {result.apiVersion}</span>
                <span><strong>Scopes:</strong> {result.scopes?.length ? result.scopes.join(', ') : 'No reportados'}</span>
                <span><strong>Persistido en shop_connections:</strong> {result.persisted ? 'Sí' : 'No (pendiente migración SQL)'}</span>
              </div>
            ) : (
              <div>{result.error}</div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
