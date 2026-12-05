'use client';

import { useEffect, useState } from 'react';
import { Settings, Save, Palette, RotateCcw } from 'lucide-react';

const DEFAULT_THEME = {
  menuTheme: 'bordeaux_luxe' as 'obsidian_glass' | 'bordeaux_luxe' | 'arctic_minimal' | 'midnight_indigo' | 'aurora_neon',
  primaryColor: '#80082E',
  accentColor: '#e11d48',
  sidebarColor: '#4a0820',
  backgroundColor: '#f4f6f9',
  fontFamily: 'Inter, system-ui, sans-serif',
  fontSize: '14px',
  storeLogoUrl: '',
  borderRadius: '16px',
  density: 'comfortable' as 'compact' | 'comfortable'
};

const MENU_THEMES = [
  { id: 'obsidian_glass', name: 'Obsidian Glass', desc: 'Oscuro elegante con brillo cian', previewBg: 'linear-gradient(180deg, #090d16 0%, #111827 100%)', previewAccent: '#06b6d4' },
  { id: 'bordeaux_luxe', name: 'Bordeaux Luxe', desc: 'Vino profundo institucional', previewBg: 'linear-gradient(180deg, #2b0512 0%, #580a25 100%)', previewAccent: '#e11d48' },
  { id: 'arctic_minimal', name: 'Arctic Minimal', desc: 'Claro minimalista ultra limpio', previewBg: 'linear-gradient(180deg, #ffffff 0%, #f8fafc 100%)', previewAccent: '#80082E' },
  { id: 'midnight_indigo', name: 'Midnight Indigo', desc: 'Índigo espacial con acento violeta', previewBg: 'linear-gradient(180deg, #0f172a 0%, #1e1b4b 100%)', previewAccent: '#6366f1' },
  { id: 'aurora_neon', name: 'Aurora Neon', desc: 'Carbón con degradado magenta-ámbar', previewBg: 'linear-gradient(180deg, #0a0a0f 0%, #18181b 100%)', previewAccent: '#f43f5e' },
] as const;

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

  const [theme, setTheme] = useState(DEFAULT_THEME);
  const [themeMsg, setThemeMsg] = useState<string | null>(null);

  useEffect(() => {
    try {
      const saved = localStorage.getItem('brainer_shop_theme_v1');
      if (saved) setTheme({ ...DEFAULT_THEME, ...JSON.parse(saved) });
    } catch {}
  }, []);

  const handleSaveTheme = (e: React.FormEvent) => {
    e.preventDefault();
    try {
      localStorage.setItem('brainer_shop_theme_v1', JSON.stringify(theme));
      window.dispatchEvent(new Event('brainer-shop-theme-updated'));
      setThemeMsg('Tema y estilo aplicados en vivo correctamente.');
    } catch {
      setThemeMsg('No se pudo guardar el tema localmente.');
    }
  };

  const handleResetTheme = () => {
    setTheme(DEFAULT_THEME);
    try {
      localStorage.removeItem('brainer_shop_theme_v1');
      window.dispatchEvent(new Event('brainer-shop-theme-updated'));
    } catch {}
    setThemeMsg('Tema restablecido a los valores originales.');
  };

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
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.15rem' }}>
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

    {/* Módulo de Tema, Colores, Fuentes e Imagen de Tienda */}
    <form onSubmit={handleSaveTheme} style={{ backgroundColor: 'white', borderRadius: '12px', padding: '1.25rem', border: '1px solid #e2e8f0', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.6rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
          <Palette size={20} color="#80082E" />
          <div>
            <h2 style={{ margin: 0, fontSize: '1.05rem', fontWeight: '900', color: '#0f172a' }}>Tema, Colores, Fuentes e Imagen de Tienda</h2>
            <p style={{ margin: 0, fontSize: '0.75rem', color: '#64748b' }}>Personaliza la apariencia visual, paleta de colores, tipografía y logo de Brainer Shop.</p>
          </div>
        </div>
        <div style={{ display: 'flex', gap: '0.5rem' }}>
          <button type="button" onClick={handleResetTheme} style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', padding: '0.5rem 0.9rem', borderRadius: '8px', border: '1px solid #cbd5e1', backgroundColor: '#f8fafc', color: '#334155', fontSize: '0.76rem', fontWeight: '700', cursor: 'pointer' }}>
            <RotateCcw size={13} /> Restablecer
          </button>
          <button type="submit" style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', padding: '0.5rem 1.1rem', borderRadius: '8px', border: 'none', backgroundColor: theme.primaryColor, color: 'white', fontSize: '0.78rem', fontWeight: '800', cursor: 'pointer' }}>
            <Save size={14} /> Guardar Tema
          </button>
        </div>
      </div>

      {themeMsg && <div style={{ padding: '0.65rem', borderRadius: '8px', backgroundColor: '#f0fdf4', border: '1px solid #bbf7d0', color: '#166534', fontSize: '0.78rem', fontWeight: '700' }}>{themeMsg}</div>}

      {/* 5 Temas Modernos de Menú */}
      <div>
        <div style={{ fontSize: '0.8rem', fontWeight: '800', color: '#0f172a', marginBottom: '0.5rem' }}>
          Estilo del Menú Lateral (5 Temas de Última Generación)
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(155px, 1fr))', gap: '0.65rem' }}>
          {MENU_THEMES.map(mt => {
            const active = theme.menuTheme === mt.id;
            return (
              <button
                key={mt.id}
                type="button"
                onClick={() => setTheme({ ...theme, menuTheme: mt.id })}
                style={{
                  textAlign: 'left',
                  padding: '0.7rem',
                  borderRadius: '12px',
                  border: active ? `2px solid ${theme.primaryColor}` : '1px solid #cbd5e1',
                  backgroundColor: active ? '#fff1f2' : '#f8fafc',
                  cursor: 'pointer',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '0.4rem'
                }}
              >
                <div style={{ height: '26px', borderRadius: '7px', background: mt.previewBg, border: '1px solid rgba(0,0,0,0.1)', display: 'flex', alignItems: 'center', padding: '0 0.45rem' }}>
                  <span style={{ width: '28px', height: '8px', borderRadius: '999px', backgroundColor: mt.previewAccent }} />
                </div>
                <div style={{ fontSize: '0.76rem', fontWeight: '900', color: '#0f172a' }}>{mt.name}</div>
                <div style={{ fontSize: '0.66rem', color: '#64748b' }}>{mt.desc}</div>
              </button>
            );
          })}
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: '0.9rem', fontSize: '0.8rem' }}>
        <label style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
          <span><strong>Color Primario</strong></span>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <input type="color" value={theme.primaryColor} onChange={e => setTheme({ ...theme, primaryColor: e.target.value })} style={{ width: '40px', height: '34px', border: 'none', cursor: 'pointer', backgroundColor: 'transparent' }} />
            <input type="text" value={theme.primaryColor} onChange={e => setTheme({ ...theme, primaryColor: e.target.value })} style={{ flex: 1, padding: '0.45rem', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.78rem' }} />
          </div>
        </label>

        <label style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
          <span><strong>Color de Acento</strong></span>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <input type="color" value={theme.accentColor} onChange={e => setTheme({ ...theme, accentColor: e.target.value })} style={{ width: '40px', height: '34px', border: 'none', cursor: 'pointer', backgroundColor: 'transparent' }} />
            <input type="text" value={theme.accentColor} onChange={e => setTheme({ ...theme, accentColor: e.target.value })} style={{ flex: 1, padding: '0.45rem', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.78rem' }} />
          </div>
        </label>

        <label style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
          <span><strong>Color Menú Lateral</strong></span>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <input type="color" value={theme.sidebarColor} onChange={e => setTheme({ ...theme, sidebarColor: e.target.value })} style={{ width: '40px', height: '34px', border: 'none', cursor: 'pointer', backgroundColor: 'transparent' }} />
            <input type="text" value={theme.sidebarColor} onChange={e => setTheme({ ...theme, sidebarColor: e.target.value })} style={{ flex: 1, padding: '0.45rem', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.78rem' }} />
          </div>
        </label>

        <label style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
          <span><strong>Color de Fondo</strong></span>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <input type="color" value={theme.backgroundColor} onChange={e => setTheme({ ...theme, backgroundColor: e.target.value })} style={{ width: '40px', height: '34px', border: 'none', cursor: 'pointer', backgroundColor: 'transparent' }} />
            <input type="text" value={theme.backgroundColor} onChange={e => setTheme({ ...theme, backgroundColor: e.target.value })} style={{ flex: 1, padding: '0.45rem', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.78rem' }} />
          </div>
        </label>

        <label style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
          <span><strong>Tamaño de Fuente Base</strong></span>
          <select value={theme.fontSize} onChange={e => setTheme({ ...theme, fontSize: e.target.value })} style={{ padding: '0.5rem', borderRadius: '8px', border: '1px solid #cbd5e1' }}>
            <option value="13px">Compacto (13px)</option>
            <option value="14px">Estándar (14px)</option>
            <option value="15px">Cómodo (15px)</option>
            <option value="16px">Grande (16px)</option>
          </select>
        </label>

        <label style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
          <span><strong>Tipografía (Fuente)</strong></span>
          <select value={theme.fontFamily} onChange={e => setTheme({ ...theme, fontFamily: e.target.value })} style={{ padding: '0.5rem', borderRadius: '8px', border: '1px solid #cbd5e1' }}>
            <option value="Inter, system-ui, sans-serif">Inter (Moderna)</option>
            <option value="'Plus Jakarta Sans', sans-serif">Plus Jakarta Sans</option>
            <option value="Poppins, sans-serif">Poppins</option>
            <option value="Roboto, sans-serif">Roboto</option>
            <option value="system-ui, sans-serif">Sistema por defecto</option>
          </select>
        </label>

        <label style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
          <span><strong>Bordes de Tarjetas</strong></span>
          <select value={theme.borderRadius} onChange={e => setTheme({ ...theme, borderRadius: e.target.value })} style={{ padding: '0.5rem', borderRadius: '8px', border: '1px solid #cbd5e1' }}>
            <option value="10px">Sutil (10px)</option>
            <option value="16px">Redondeado (16px)</option>
            <option value="22px">Suave (22px)</option>
          </select>
        </label>

        <label style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
          <span><strong>URL Imagen / Logo Tienda</strong></span>
          <input
            type="url"
            placeholder="https://..."
            value={theme.storeLogoUrl}
            onChange={e => setTheme({ ...theme, storeLogoUrl: e.target.value })}
            style={{ padding: '0.5rem', borderRadius: '8px', border: '1px solid #cbd5e1' }}
          />
        </label>
      </div>
    </form>
    </div>
  );
}
