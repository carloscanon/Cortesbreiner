'use client';

import { useEffect, useState } from 'react';
import { Boxes, RefreshCw, Search } from 'lucide-react';

export default function ShopInventoryPage() {
  const [items, setItems] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');

  const loadInventory = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/shop/inventory');
      const data = await res.json();
      if (data.ok) setItems(data.items || []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadInventory();
  }, []);

  const filtered = items.filter(i => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      i.product.toLowerCase().includes(q) ||
      i.sku.toLowerCase().includes(q) ||
      i.color.toLowerCase().includes(q) ||
      i.warehouse.toLowerCase().includes(q)
    );
  });

  return (
    <div style={{ backgroundColor: 'white', borderRadius: '12px', padding: '1.25rem', border: '1px solid #e2e8f0' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
          <Boxes size={20} color="#80082E" />
          <div>
            <h2 style={{ margin: 0, fontSize: '1.05rem', fontWeight: '900', color: '#0f172a' }}>Inventario Omnicanal</h2>
            <p style={{ margin: '0.1rem 0 0', fontSize: '0.75rem', color: '#64748b' }}>
              Stock consolidado desde ERP (`finished_goods_stock`) diferenciando disponible, reservado, tránsito y calidad.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={loadInventory}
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

      <div style={{ position: 'relative', marginTop: '1rem', maxWidth: '420px' }}>
        <Search size={15} style={{ position: 'absolute', left: '0.75rem', top: '50%', transform: 'translateY(-50%)', color: '#94a3b8' }} />
        <input
          type="text"
          value={search}
          onChange={e => setSearch(e.target.value)}
          placeholder="Buscar por bodega, SKU, referencia o color..."
          style={{ width: '100%', padding: '0.5rem 0.75rem 0.5rem 2.2rem', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.78rem' }}
        />
      </div>

      <div style={{ overflowX: 'auto', marginTop: '1rem' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.78rem' }}>
          <thead>
            <tr style={{ backgroundColor: '#f8fafc', textAlign: 'left', borderBottom: '1px solid #e2e8f0' }}>
              <th style={{ padding: '0.6rem' }}>Bodega / Local</th>
              <th style={{ padding: '0.6rem' }}>SKU</th>
              <th style={{ padding: '0.6rem' }}>Producto</th>
              <th style={{ padding: '0.6rem' }}>Color / Talla</th>
              <th style={{ padding: '0.6rem' }}>Disponible</th>
              <th style={{ padding: '0.6rem' }}>Reservado ERP</th>
              <th style={{ padding: '0.6rem' }}>Tránsito</th>
              <th style={{ padding: '0.6rem' }}>Calidad</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan={8} style={{ padding: '1rem', textAlign: 'center', color: '#64748b' }}>Cargando...</td></tr>
            ) : filtered.length === 0 ? (
              <tr><td colSpan={8} style={{ padding: '1rem', textAlign: 'center', color: '#64748b' }}>Sin existencias encontradas.</td></tr>
            ) : filtered.map(i => (
              <tr key={i.id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                <td style={{ padding: '0.6rem', fontWeight: '700' }}>{i.warehouse}</td>
                <td style={{ padding: '0.6rem', fontFamily: 'monospace' }}>{i.sku}</td>
                <td style={{ padding: '0.6rem' }}>{i.product}</td>
                <td style={{ padding: '0.6rem' }}>{i.color} / {i.size}</td>
                <td style={{ padding: '0.6rem', fontWeight: '800', color: '#16a34a' }}>{i.available}</td>
                <td style={{ padding: '0.6rem' }}>{i.erp_reserved}</td>
                <td style={{ padding: '0.6rem' }}>{i.in_transit}</td>
                <td style={{ padding: '0.6rem', color: i.quality_blocked > 0 ? '#dc2626' : '#64748b' }}>{i.quality_blocked}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
