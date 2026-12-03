'use client';

import { useEffect, useState } from 'react';
import { Settings, Save } from 'lucide-react';

export default function ShopSettingsPage() {
  const [warehouses, setWarehouses] = useState<any[]>([]);
  const [form, setForm] = useState({
    portal_enabled: false,
    primary_warehouse_id: '',
    safety_stock_default: 0,
    allow_oversell: false,
    allow_partial_dispatch: false,
    auto_production_enabled: false,
    production_cutoff_time: '17:00',
    sync_prices_enabled: false
  });
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  useEffect(() => {
    fetch('/api/shop/settings')
      .then(r => r.json())
      .then(d => {
        if (d.ok) {
          setWarehouses(d.warehouses || []);
          if (d.settings) {
            setForm({
              portal_enabled: Boolean(d.settings.portal_enabled),
              primary_warehouse_id: d.settings.primary_warehouse_id || '',
              safety_stock_default: Number(d.settings.safety_stock_default || 0),
              allow_oversell: Boolean(d.settings.allow_oversell),
              allow_partial_dispatch: Boolean(d.settings.allow_partial_dispatch),
              auto_production_enabled: Boolean(d.settings.auto_production_enabled),
              production_cutoff_time: d.settings.production_cutoff_time || '17:00',
              sync_prices_enabled: Boolean(d.settings.sync_prices_enabled)
            });
          }
        }
      });
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setMsg(null);
    try {
      const res = await fetch('/api/shop/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form)
      });
      const data = await res.json();
      setMsg(data.ok ? 'Reglas guardadas correctamente.' : `Error: ${data.error}`);
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSave} style={{ backgroundColor: 'white', borderRadius: '12px', padding: '1.25rem', border: '1px solid #e2e8f0', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
          <Settings size={20} color="#80082E" />
          <div>
            <h2 style={{ margin: 0, fontSize: '1.05rem', fontWeight: '900', color: '#0f172a' }}>Configuración y Reglas Operativas</h2>
            <p style={{ margin: 0, fontSize: '0.75rem', color: '#64748b' }}>Reglas persistidas en `shop_settings` sin constantes rígidas.</p>
          </div>
        </div>
        <button type="submit" disabled={saving} style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', padding: '0.55rem 1.15rem', borderRadius: '8px', border: 'none', backgroundColor: '#80082E', color: 'white', fontSize: '0.78rem', fontWeight: '800', cursor: 'pointer' }}>
          <Save size={14} /> {saving ? 'Guardando...' : 'Guardar Reglas'}
        </button>
      </div>

      {msg && <div style={{ padding: '0.65rem', borderRadius: '8px', backgroundColor: '#f8fafc', border: '1px solid #cbd5e1', fontSize: '0.78rem', fontWeight: '700' }}>{msg}</div>}

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '0.85rem', fontSize: '0.8rem' }}>
        <label style={{ display: 'flex', flexDirection: 'column', gap: '0.3rem' }}>
          <span><strong>Bodega Principal</strong></span>
          <select value={form.primary_warehouse_id} onChange={e => setForm({ ...form, primary_warehouse_id: e.target.value })} style={{ padding: '0.5rem', borderRadius: '8px', border: '1px solid #cbd5e1' }}>
            <option value="">Selecciona una bodega...</option>
            {warehouses.map(w => <option key={w.id} value={w.id}>{w.nombre_bodega}</option>)}
          </select>
        </label>

        <label style={{ display: 'flex', flexDirection: 'column', gap: '0.3rem' }}>
          <span><strong>Stock de Seguridad</strong></span>
          <input type="number" min={0} value={form.safety_stock_default} onChange={e => setForm({ ...form, safety_stock_default: Number(e.target.value) })} style={{ padding: '0.5rem', borderRadius: '8px', border: '1px solid #cbd5e1' }} />
        </label>

        <label style={{ display: 'flex', flexDirection: 'column', gap: '0.3rem' }}>
          <span><strong>Hora de Corte Producción</strong></span>
          <input type="time" value={form.production_cutoff_time} onChange={e => setForm({ ...form, production_cutoff_time: e.target.value })} style={{ padding: '0.5rem', borderRadius: '8px', border: '1px solid #cbd5e1' }} />
        </label>
      </div>

      <div style={{ display: 'flex', gap: '1.25rem', flexWrap: 'wrap', fontSize: '0.8rem' }}>
        <label style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem' }}>
          <input type="checkbox" checked={form.portal_enabled} onChange={e => setForm({ ...form, portal_enabled: e.target.checked })} />
          Portal Habilitado
        </label>
        <label style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem' }}>
          <input type="checkbox" checked={form.allow_partial_dispatch} onChange={e => setForm({ ...form, allow_partial_dispatch: e.target.checked })} />
          Permitir Despacho Parcial
        </label>
        <label style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem' }}>
          <input type="checkbox" checked={form.auto_production_enabled} onChange={e => setForm({ ...form, auto_production_enabled: e.target.checked })} />
          Producción Automática
        </label>
        <label style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem' }}>
          <input type="checkbox" checked={form.sync_prices_enabled} onChange={e => setForm({ ...form, sync_prices_enabled: e.target.checked })} />
          Sincronizar Precios
        </label>
      </div>
    </form>
  );
}
