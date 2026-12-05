'use client';

import React, { useEffect, useState } from 'react';
import { Users, Search, Edit2, Save, X, RefreshCw, Plus } from 'lucide-react';

interface Props {
  supabase: any;
}

export default function PosCustomersModule({ supabase }: Props) {
  const [customers, setCustomers] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [editing, setEditing] = useState<any | null>(null);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  const loadCustomers = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/store-admin/customers');
      const data = await res.json();
      if (data.ok && data.customers) {
        setCustomers(data.customers);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadCustomers();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const filtered = customers.filter(c => {
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return (
      (c.name || '').toLowerCase().includes(q) ||
      (c.identification || '').toLowerCase().includes(q) ||
      (c.email || '').toLowerCase().includes(q) ||
      (c.phone || '').toLowerCase().includes(q)
    );
  });

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    setSaving(true);
    setMsg(null);
    try {
      const res = await fetch('/api/store-admin/customers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: editing.id || undefined,
          identification: String(editing.identification || '').trim(),
          name: String(editing.name || '').trim(),
          email: String(editing.email || '').trim() || null,
          phone: String(editing.phone || '').trim() || null,
        })
      });
      const data = await res.json();
      if (!data.ok) throw new Error(data.error || 'Error al guardar cliente');

      setMsg('Cliente actualizado correctamente.');
      setEditing(null);
      await loadCustomers();
    } catch (err: any) {
      setMsg(`Error al guardar: ${err.message}`);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div style={{ backgroundColor: 'white', borderRadius: '14px', padding: '1.25rem', border: '1px solid #e2e8f0', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
          <div style={{ backgroundColor: '#80082E', color: 'white', padding: '0.5rem', borderRadius: '10px', display: 'flex' }}>
            <Users size={18} />
          </div>
          <div>
            <h2 style={{ margin: 0, fontSize: '1.05rem', fontWeight: '900', color: '#0f172a' }}>Directorio de Clientes POS</h2>
            <p style={{ margin: 0, fontSize: '0.75rem', color: '#64748b' }}>Consulta y edita los datos de los clientes registrados en el POS.</p>
          </div>
        </div>

        <div style={{ display: 'flex', gap: '0.5rem' }}>
          <button
            type="button"
            onClick={() => setEditing({ identification: '', name: '', email: '', phone: '' })}
            style={{
              display: 'inline-flex', alignItems: 'center', gap: '0.35rem',
              padding: '0.48rem 0.9rem', borderRadius: '8px', border: 'none',
              backgroundColor: '#80082E', color: 'white', fontSize: '0.75rem', fontWeight: '800', cursor: 'pointer'
            }}
          >
            <Plus size={14} /> Nuevo Cliente
          </button>
          <button
            type="button"
            onClick={loadCustomers}
            disabled={loading}
            style={{
              display: 'inline-flex', alignItems: 'center', gap: '0.35rem',
              padding: '0.48rem 0.85rem', borderRadius: '8px', border: '1px solid #cbd5e1',
              backgroundColor: 'white', color: '#0f172a', fontSize: '0.75rem', fontWeight: '800', cursor: 'pointer'
            }}
          >
            <RefreshCw size={14} className={loading ? 'animate-spin' : ''} /> Actualizar
          </button>
        </div>
      </div>

      {msg && (
        <div style={{ padding: '0.65rem 0.9rem', borderRadius: '8px', backgroundColor: msg.startsWith('Error') ? '#fef2f2' : '#f0fdf4', border: msg.startsWith('Error') ? '1px solid #fecaca' : '1px solid #bbf7d0', color: msg.startsWith('Error') ? '#991b1b' : '#166534', fontSize: '0.78rem', fontWeight: '700' }}>
          {msg}
        </div>
      )}

      <div style={{ position: 'relative', maxWidth: '380px' }}>
        <Search size={14} style={{ position: 'absolute', left: '0.65rem', top: '50%', transform: 'translateY(-50%)', color: '#94a3b8' }} />
        <input
          type="text"
          placeholder="Buscar por nombre, documento, correo o teléfono..."
          value={search}
          onChange={e => setSearch(e.target.value)}
          style={{ width: '100%', padding: '0.48rem 0.75rem 0.48rem 2rem', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.78rem' }}
        />
      </div>

      <div style={{ overflowX: 'auto' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.78rem' }}>
          <thead>
            <tr style={{ borderBottom: '1px solid #e2e8f0', color: '#64748b', textAlign: 'left' }}>
              <th style={{ padding: '0.55rem 0.4rem', fontWeight: '800' }}>Documento / NIT</th>
              <th style={{ padding: '0.55rem 0.4rem', fontWeight: '800' }}>Nombre</th>
              <th style={{ padding: '0.55rem 0.4rem', fontWeight: '800' }}>Correo</th>
              <th style={{ padding: '0.55rem 0.4rem', fontWeight: '800' }}>Teléfono</th>
              <th style={{ padding: '0.55rem 0.4rem', fontWeight: '800' }}>Ciudad / Dirección</th>
              <th style={{ padding: '0.55rem 0.4rem', fontWeight: '800', textAlign: 'right' }}>Acción</th>
            </tr>
          </thead>
          <tbody>
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={6} style={{ padding: '1.5rem', textAlign: 'center', color: '#94a3b8' }}>
                  {loading ? 'Cargando clientes...' : 'No se encontraron clientes.'}
                </td>
              </tr>
            ) : (
              filtered.slice(0, 100).map(c => (
                <tr key={c.id || c.identification} style={{ borderBottom: '1px solid #f1f5f9' }}>
                  <td style={{ padding: '0.6rem 0.4rem', fontWeight: '800', color: '#0f172a' }}>{c.identification}</td>
                  <td style={{ padding: '0.6rem 0.4rem', fontWeight: '700', color: '#334155' }}>{c.name}</td>
                  <td style={{ padding: '0.6rem 0.4rem', color: '#475569' }}>{c.email || '—'}</td>
                  <td style={{ padding: '0.6rem 0.4rem', color: '#475569' }}>{c.phone || '—'}</td>
                  <td style={{ padding: '0.6rem 0.4rem', color: '#475569' }}>{[c.city, c.address].filter(Boolean).join(' • ') || '—'}</td>
                  <td style={{ padding: '0.6rem 0.4rem', textAlign: 'right' }}>
                    <button
                      type="button"
                      onClick={() => setEditing({ ...c })}
                      style={{
                        display: 'inline-flex', alignItems: 'center', gap: '0.25rem',
                        padding: '0.32rem 0.65rem', borderRadius: '7px', border: '1px solid #cbd5e1',
                        backgroundColor: '#f8fafc', color: '#0f172a', fontSize: '0.72rem', fontWeight: '800', cursor: 'pointer'
                      }}
                    >
                      <Edit2 size={12} /> Editar
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Edit Modal */}
      {editing && (
        <div style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(15,23,42,0.5)', zIndex: 60, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '1rem' }}>
          <form onSubmit={handleSave} style={{ backgroundColor: 'white', borderRadius: '16px', padding: '1.35rem', width: '100%', maxWidth: '460px', display: 'flex', flexDirection: 'column', gap: '0.85rem', boxShadow: '0 20px 40px rgba(0,0,0,0.2)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h3 style={{ margin: 0, fontSize: '1rem', fontWeight: '900', color: '#0f172a' }}>
                {editing.id ? 'Editar Cliente POS' : 'Nuevo Cliente POS'}
              </h3>
              <button type="button" onClick={() => setEditing(null)} style={{ border: 'none', backgroundColor: '#f1f5f9', borderRadius: '8px', padding: '0.35rem', cursor: 'pointer' }}>
                <X size={16} />
              </button>
            </div>

            <label style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem', fontSize: '0.76rem' }}>
              <strong>Documento / NIT *</strong>
              <input required value={editing.identification || ''} onChange={e => setEditing({ ...editing, identification: e.target.value })} style={{ padding: '0.5rem', borderRadius: '8px', border: '1px solid #cbd5e1' }} />
            </label>

            <label style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem', fontSize: '0.76rem' }}>
              <strong>Nombre Completo *</strong>
              <input required value={editing.name || ''} onChange={e => setEditing({ ...editing, name: e.target.value })} style={{ padding: '0.5rem', borderRadius: '8px', border: '1px solid #cbd5e1' }} />
            </label>

            <label style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem', fontSize: '0.76rem' }}>
              <strong>Correo Electrónico</strong>
              <input type="email" value={editing.email || ''} onChange={e => setEditing({ ...editing, email: e.target.value })} style={{ padding: '0.5rem', borderRadius: '8px', border: '1px solid #cbd5e1' }} />
            </label>

            <label style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem', fontSize: '0.76rem' }}>
              <strong>Teléfono / Celular</strong>
              <input value={editing.phone || ''} onChange={e => setEditing({ ...editing, phone: e.target.value })} style={{ padding: '0.5rem', borderRadius: '8px', border: '1px solid #cbd5e1' }} />
            </label>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem', marginTop: '0.4rem' }}>
              <button type="button" onClick={() => setEditing(null)} style={{ padding: '0.5rem 0.9rem', borderRadius: '8px', border: '1px solid #cbd5e1', backgroundColor: 'white', fontSize: '0.76rem', fontWeight: '700', cursor: 'pointer' }}>
                Cancelar
              </button>
              <button type="submit" disabled={saving} style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', padding: '0.5rem 1rem', borderRadius: '8px', border: 'none', backgroundColor: '#80082E', color: 'white', fontSize: '0.76rem', fontWeight: '800', cursor: 'pointer' }}>
                <Save size={14} /> {saving ? 'Guardando...' : 'Guardar Cambios'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
