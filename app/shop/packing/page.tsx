'use client';

import { useEffect, useState } from 'react';
import { PackageCheck, QrCode, CheckCircle2 } from 'lucide-react';

export default function ShopPackingPage() {
  const [orders, setOrders] = useState<any[]>([]);
  const [selectedOrderId, setSelectedOrderId] = useState('');
  const [barcode, setBarcode] = useState('');
  const [msg, setMsg] = useState<string | null>(null);

  useEffect(() => {
    fetch('/api/shop/orders')
      .then(r => r.json())
      .then(d => {
        if (d.ok) setOrders(d.orders || []);
      });
  }, []);

  const handleScan = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedOrderId || !barcode.trim()) return;
    setMsg(null);
    const res = await fetch(`/api/shop/packing/${selectedOrderId}/scan`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ barcode: barcode.trim() })
    });
    const data = await res.json();
    if (data.ok) {
      setMsg(`Escaneada: ${data.garment.reference_name} (${data.garment.color_name} / ${data.garment.size_code})`);
      setBarcode('');
    } else {
      setMsg(`Error: ${data.error}`);
    }
  };

  const handleClose = async () => {
    if (!selectedOrderId) return;
    const res = await fetch(`/api/shop/packing/${selectedOrderId}/close`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ allowPartial: false })
    });
    const data = await res.json();
    setMsg(data.ok ? `Packing cerrado (${data.scannedValid}/${data.requiredQty}).` : `Error: ${data.error}`);
  };

  return (
    <div style={{ backgroundColor: 'white', borderRadius: '12px', padding: '1.25rem', border: '1px solid #e2e8f0', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
        <PackageCheck size={20} color="#80082E" />
        <div>
          <h2 style={{ margin: 0, fontSize: '1.05rem', fontWeight: '900', color: '#0f172a' }}>Packing y Validación de Empaque</h2>
          <p style={{ margin: 0, fontSize: '0.75rem', color: '#64748b' }}>Escaneo persistido por sesión con bloqueo de cierre incompleto.</p>
        </div>
      </div>

      <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap', alignItems: 'center' }}>
        <select value={selectedOrderId} onChange={e => setSelectedOrderId(e.target.value)} style={{ padding: '0.5rem', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.8rem', minWidth: '240px' }}>
          <option value="">Selecciona un pedido...</option>
          {orders.map(o => <option key={o.id} value={o.id}>{o.order_number} ({o.operational_status})</option>)}
        </select>

        <form onSubmit={handleScan} style={{ display: 'flex', gap: '0.5rem', flex: 1 }}>
          <input
            type="text"
            value={barcode}
            onChange={e => setBarcode(e.target.value)}
            placeholder="Escanea código de barras..."
            style={{ flex: 1, padding: '0.5rem 0.75rem', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.8rem' }}
          />
          <button type="submit" style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', padding: '0.5rem 1rem', borderRadius: '8px', border: 'none', backgroundColor: '#0f172a', color: 'white', fontSize: '0.78rem', fontWeight: '800', cursor: 'pointer' }}>
            <QrCode size={14} /> Escanear
          </button>
        </form>

        <button type="button" onClick={handleClose} style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', padding: '0.5rem 1rem', borderRadius: '8px', border: 'none', backgroundColor: '#80082E', color: 'white', fontSize: '0.78rem', fontWeight: '800', cursor: 'pointer' }}>
          <CheckCircle2 size={14} /> Cerrar Packing
        </button>
      </div>

      {msg && <div style={{ padding: '0.65rem', borderRadius: '8px', backgroundColor: '#f8fafc', border: '1px solid #cbd5e1', fontSize: '0.78rem', fontWeight: '700' }}>{msg}</div>}
    </div>
  );
}
