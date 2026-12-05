'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Users, Search, RefreshCw, Download, MapPin, ShoppingBag, DollarSign, Repeat } from 'lucide-react';

export default function ShopCustomersPage() {
  const [loading, setLoading] = useState(true);
  const [customers, setCustomers] = useState<any[]>([]);
  const [kpis, setKpis] = useState<any>({});
  const [search, setSearch] = useState('');

  const loadCustomers = async (q = search) => {
    setLoading(true);
    try {
      const res = await fetch(`/api/shop/customers${q ? `?search=${encodeURIComponent(q)}` : ''}`);
      const data = await res.json();
      if (data.ok) {
        setCustomers(data.customers || []);
        setKpis(data.kpis || {});
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadCustomers('');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleExportCSV = () => {
    const headers = ['Nombre', 'Email', 'Ciudad', 'Departamento', 'Pedidos', 'Total_Comprado_COP', 'Pagado_COP', 'Ultimo_Pedido'];
    const rows = customers.map(c => [
      `"${c.name}"`,
      `"${c.email}"`,
      `"${c.city}"`,
      `"${c.department}"`,
      c.ordersCount,
      c.totalSpent,
      c.paidAmount,
      c.lastOrderNumber || ''
    ].join(','));
    const csv = [headers.join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `clientes_brainer_shop_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
          <div style={{ backgroundColor: '#80082E', color: 'white', padding: '0.55rem', borderRadius: '12px', display: 'flex' }}>
            <Users size={20} />
          </div>
          <div>
            <h1 style={{ margin: 0, fontSize: '1.25rem', fontWeight: '900', color: '#0f172a' }}>Clientes Online (Shopify)</h1>
            <p style={{ margin: 0, fontSize: '0.76rem', color: '#64748b' }}>
              Directorio consolidado de compradores desde pedidos sincronizados en Brainer Shop.
            </p>
          </div>
        </div>

        <div style={{ display: 'flex', gap: '0.5rem' }}>
          <button
            type="button"
            onClick={handleExportCSV}
            style={{
              display: 'inline-flex', alignItems: 'center', gap: '0.35rem',
              padding: '0.48rem 0.85rem', borderRadius: '9px', border: '1px solid #cbd5e1',
              backgroundColor: 'white', fontSize: '0.74rem', fontWeight: '800', cursor: 'pointer', color: '#0f172a'
            }}
          >
            <Download size={14} /> Exportar CSV
          </button>
          <button
            type="button"
            onClick={() => loadCustomers(search)}
            disabled={loading}
            style={{
              display: 'inline-flex', alignItems: 'center', gap: '0.35rem',
              padding: '0.48rem 0.95rem', borderRadius: '9px', border: 'none',
              backgroundColor: '#80082E', color: 'white', fontSize: '0.74rem', fontWeight: '800', cursor: 'pointer'
            }}
          >
            <RefreshCw size={14} className={loading ? 'animate-spin' : ''} /> Actualizar
          </button>
        </div>
      </div>

      {/* KPIs */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '0.75rem' }}>
        {[
          { label: 'Total Clientes', val: kpis.totalCustomers ?? 0, icon: Users, color: '#80082E' },
          { label: 'Clientes Recurrentes', val: kpis.repeatCustomers ?? 0, icon: Repeat, color: '#16a34a' },
          { label: 'Facturación Clientes', val: `COP $${Number(kpis.totalRevenue || 0).toLocaleString('es-CO')}`, icon: DollarSign, color: '#0284c7' },
          { label: 'Ticket / LTV Promedio', val: `COP $${Number(kpis.avgLtv || 0).toLocaleString('es-CO')}`, icon: ShoppingBag, color: '#7c3aed' },
        ].map(k => {
          const Icon = k.icon;
          return (
            <div key={k.label} style={{ backgroundColor: 'white', borderRadius: '14px', padding: '0.9rem 1rem', border: '1px solid #e2e8f0' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.72rem', fontWeight: '800', color: '#64748b', marginBottom: '0.3rem' }}>
                <span>{k.label}</span>
                <Icon size={15} color={k.color} />
              </div>
              <div style={{ fontSize: '1.15rem', fontWeight: '900', color: '#0f172a' }}>{loading ? '—' : k.val}</div>
            </div>
          );
        })}
      </div>

      {/* Search + Table */}
      <div style={{ backgroundColor: 'white', borderRadius: '16px', padding: '1.1rem 1.2rem', border: '1px solid #e2e8f0' }}>
        <div style={{ display: 'flex', gap: '0.5rem', marginBottom: '0.9rem' }}>
          <div style={{ position: 'relative', flex: 1, maxWidth: '360px' }}>
            <Search size={14} style={{ position: 'absolute', left: '0.65rem', top: '50%', transform: 'translateY(-50%)', color: '#94a3b8' }} />
            <input
              type="text"
              placeholder="Buscar por nombre, correo o ciudad..."
              value={search}
              onChange={e => setSearch(e.target.value)}
              onKeyDown={e => e.key === 'Enter' && loadCustomers(search)}
              style={{ width: '100%', padding: '0.48rem 0.75rem 0.48rem 2rem', borderRadius: '9px', border: '1px solid #cbd5e1', fontSize: '0.78rem' }}
            />
          </div>
          <button
            type="button"
            onClick={() => loadCustomers(search)}
            style={{ padding: '0.48rem 0.9rem', borderRadius: '9px', border: '1px solid #cbd5e1', backgroundColor: '#f8fafc', fontSize: '0.76rem', fontWeight: '800', cursor: 'pointer' }}
          >
            Buscar
          </button>
        </div>

        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.78rem' }}>
            <thead>
              <tr style={{ borderBottom: '1px solid #e2e8f0', color: '#64748b', textAlign: 'left' }}>
                <th style={{ padding: '0.55rem 0.4rem', fontWeight: '800' }}>Cliente</th>
                <th style={{ padding: '0.55rem 0.4rem', fontWeight: '800' }}>Correo</th>
                <th style={{ padding: '0.55rem 0.4rem', fontWeight: '800' }}>Ubicación</th>
                <th style={{ padding: '0.55rem 0.4rem', fontWeight: '800' }}>Pedidos</th>
                <th style={{ padding: '0.55rem 0.4rem', fontWeight: '800' }}>Total Comprado</th>
                <th style={{ padding: '0.55rem 0.4rem', fontWeight: '800' }}>Último Pedido</th>
              </tr>
            </thead>
            <tbody>
              {customers.length === 0 ? (
                <tr>
                  <td colSpan={6} style={{ padding: '1.5rem', textAlign: 'center', color: '#94a3b8' }}>
                    {loading ? 'Cargando clientes...' : 'No se encontraron clientes.'}
                  </td>
                </tr>
              ) : (
                customers.map(c => (
                  <tr key={c.key} style={{ borderBottom: '1px solid #f1f5f9' }}>
                    <td style={{ padding: '0.6rem 0.4rem', fontWeight: '800', color: '#0f172a' }}>{c.name}</td>
                    <td style={{ padding: '0.6rem 0.4rem', color: '#475569' }}>{c.email}</td>
                    <td style={{ padding: '0.6rem 0.4rem', color: '#334155' }}>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}>
                        <MapPin size={12} color="#e11d48" /> {c.city}, {c.department}
                      </span>
                    </td>
                    <td style={{ padding: '0.6rem 0.4rem', fontWeight: '800' }}>{c.ordersCount}</td>
                    <td style={{ padding: '0.6rem 0.4rem', fontWeight: '900', color: '#80082E' }}>
                      COP ${Number(c.totalSpent || 0).toLocaleString('es-CO')}
                    </td>
                    <td style={{ padding: '0.6rem 0.4rem' }}>
                      <Link
                        href={`/shop/orders?search=${encodeURIComponent(c.lastOrderNumber || '')}`}
                        style={{ color: '#0284c7', fontWeight: '800', textDecoration: 'none' }}
                      >
                        #{c.lastOrderNumber}
                      </Link>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
