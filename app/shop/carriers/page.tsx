'use client';

import { Truck } from 'lucide-react';

export default function ShopCarriersPage() {
  return (
    <div style={{ backgroundColor: 'white', borderRadius: '12px', padding: '1.25rem', border: '1px solid #e2e8f0' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', marginBottom: '0.75rem' }}>
        <Truck size={20} color="#80082E" />
        <div>
          <h2 style={{ margin: 0, fontSize: '1.05rem', fontWeight: '900', color: '#0f172a' }}>Transportadoras y Guías</h2>
          <p style={{ margin: 0, fontSize: '0.75rem', color: '#64748b' }}>Adaptadores por proveedor, generación de guías e impresión de etiquetas.</p>
        </div>
      </div>
      <p style={{ fontSize: '0.8rem', color: '#475569', margin: 0 }}>
        Configura credenciales de transportadoras en variables de servidor para habilitar emisión automática de guías.
      </p>
    </div>
  );
}
