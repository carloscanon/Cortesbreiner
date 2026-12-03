'use client';
import { Users } from 'lucide-react';
export default function ShopCustomersPage() {
  return (
    <div style={{ backgroundColor: 'white', borderRadius: '12px', padding: '1.25rem', border: '1px solid #e2e8f0' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', marginBottom: '0.5rem' }}>
        <Users size={20} color="#80082E" />
        <h2 style={{ margin: 0, fontSize: '1.05rem', fontWeight: '900', color: '#0f172a' }}>Clientes Online</h2>
      </div>
      <p style={{ margin: 0, fontSize: '0.8rem', color: '#64748b' }}>
        Homologación con el maestro de clientes ERP preservando el snapshot histórico de dirección de cada pedido.
      </p>
    </div>
  );
}
