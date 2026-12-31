'use client';

import { useEffect, useMemo, useState } from 'react';
import {
  Palette, CheckCircle2, AlertTriangle, Sparkles, Save, Copy,
  History, LayoutDashboard, ShoppingCart, Boxes, GitBranch, Send,
  Settings, ShoppingBag, Monitor, Smartphone, RotateCcw
} from 'lucide-react';
import {
  ActiveItemStyle,
  DensityLevel,
  PROTECTED_TEMPLATES,
  StyleTemplate,
  StyleTokens,
  evaluateContrast,
  optimizeContrast
} from '@/lib/brainer-style-studio';
import {
  CarriersProThemeConfig,
  DEFAULT_CARRIERS_PRO_THEME,
} from '@/lib/carriers-pro-theme';

type StudioTab = 'gallery' | 'colors' | 'typography' | 'accessibility' | 'versions' | 'carriers_pro';

export default function BrainerStyleStudioPage() {
  const [activeTab, setActiveTab] = useState<StudioTab>('gallery');
  const [templates, setTemplates] = useState<StyleTemplate[]>(PROTECTED_TEMPLATES);
  const [versions, setVersions] = useState<any[]>([]);
  const [selectedTemplateId, setSelectedTemplateId] = useState<string>('bordeaux-luxury');
  const [draftTokens, setDraftTokens] = useState<StyleTokens>(PROTECTED_TEMPLATES[2].tokens);
  const [previewCollapsed, setPreviewCollapsed] = useState(false);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [carriersTheme, setCarriersTheme] = useState<CarriersProThemeConfig>(DEFAULT_CARRIERS_PRO_THEME);
  const [savingCarriers, setSavingCarriers] = useState(false);

  const loadStudio = async () => {
    try {
      const [res, prefRes] = await Promise.all([
        fetch('/api/shop/style-studio'),
        fetch('/api/shop/preferences'),
      ]);
      const data = await res.json();
      if (data.ok) {
        setTemplates(data.templates || PROTECTED_TEMPLATES);
        setVersions(data.versions || []);
        if (data.activeTemplateId) setSelectedTemplateId(data.activeTemplateId);
        if (data.activeTokens) setDraftTokens(data.activeTokens);
      }
      const prefData = await prefRes.json();
      if (prefData?.ok && prefData.preferences?.carriers_pro_theme) {
        setCarriersTheme({ ...DEFAULT_CARRIERS_PRO_THEME, ...prefData.preferences.carriers_pro_theme });
      }
    } catch {}
  };

  useEffect(() => {
    loadStudio();
  }, []);

  const contrast = useMemo(() => evaluateContrast(draftTokens), [draftTokens]);

  const handleSelectTemplate = (tpl: StyleTemplate) => {
    setSelectedTemplateId(tpl.id);
    setDraftTokens({ ...tpl.tokens });
    setMsg(null);
  };

  const handleOptimizeContrast = () => {
    setDraftTokens(prev => optimizeContrast(prev));
    setMsg({ type: 'ok', text: 'Contraste optimizado automáticamente para cumplir WCAG 2.2 AA.' });
  };

  const handleSaveCarriersTheme = async (nextConfig = carriersTheme) => {
    setSavingCarriers(true);
    setMsg(null);
    try {
      const res = await fetch('/api/shop/preferences', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ preferences: { carriers_pro_theme: nextConfig } }),
      });
      const d = await res.json();
      if (!d.ok) throw new Error(d.error || 'Error guardando colores');
      window.dispatchEvent(new CustomEvent('brainer-carriers-theme-updated', { detail: nextConfig }));
      setMsg({ type: 'ok', text: 'Colores de Transportadoras Pro guardados en Administración.' });
    } catch (e: any) {
      setMsg({ type: 'err', text: e.message });
    } finally {
      setSavingCarriers(false);
    }
  };

  const handlePublish = async () => {
    setSaving(true);
    setMsg(null);
    try {
      const tpl = templates.find(t => t.id === selectedTemplateId);
      const res = await fetch('/api/shop/style-studio', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'publish',
          templateId: selectedTemplateId,
          templateName: tpl?.name || 'Estilo Personalizado',
          tokens: draftTokens
        })
      });
      const data = await res.json();
      if (!data.ok) {
        setMsg({ type: 'err', text: data.error });
        return;
      }
      window.dispatchEvent(new CustomEvent('brainer-shop-style-updated', { detail: draftTokens }));
      setMsg({ type: 'ok', text: 'Estilo publicado en Brainer Shop correctamente.' });
      await loadStudio();
    } finally {
      setSaving(false);
    }
  };

  const handleSaveCopy = async () => {
    const name = prompt('Nombre de la nueva plantilla personalizada:', 'Mi Estilo Brainer');
    if (!name?.trim()) return;
    setSaving(true);
    try {
      const res = await fetch('/api/shop/style-studio', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'save_copy',
          templateName: name.trim(),
          tokens: draftTokens
        })
      });
      const data = await res.json();
      if (data.ok) {
        setMsg({ type: 'ok', text: `Plantilla "${name.trim()}" guardada.` });
        await loadStudio();
      }
    } finally {
      setSaving(false);
    }
  };

  const handleRestoreVersion = async (versionId: string) => {
    setSaving(true);
    try {
      const res = await fetch('/api/shop/style-studio', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'restore_version', versionId })
      });
      const data = await res.json();
      if (data.ok && data.studio?.activeTokens) {
        setDraftTokens(data.studio.activeTokens);
        window.dispatchEvent(new CustomEvent('brainer-shop-style-updated', { detail: data.studio.activeTokens }));
        setMsg({ type: 'ok', text: `Versión ${versionId} restaurada y publicada.` });
        await loadStudio();
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
          <div style={{ backgroundColor: '#80082E', color: 'white', padding: '0.55rem', borderRadius: '12px', display: 'flex' }}>
            <Palette size={20} />
          </div>
          <div>
            <h1 style={{ margin: 0, fontSize: '1.25rem', fontWeight: '900', color: '#0f172a' }}>
              Brainer Style Studio
            </h1>
            <p style={{ margin: 0, fontSize: '0.75rem', color: '#64748b' }}>
              Administrador visual de plantillas, tokens de diseño y accesibilidad WCAG 2.2 AA para Brainer Shop.
            </p>
          </div>
        </div>

        <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
          <button
            type="button"
            onClick={handleOptimizeContrast}
            style={{
              display: 'inline-flex', alignItems: 'center', gap: '0.35rem',
              padding: '0.48rem 0.85rem', borderRadius: '9px', border: '1px solid #cbd5e1',
              backgroundColor: 'white', fontSize: '0.74rem', fontWeight: '800', cursor: 'pointer', color: '#0f172a'
            }}
          >
            <Sparkles size={14} color="#80082E" /> Optimizar contraste
          </button>
          <button
            type="button"
            onClick={handleSaveCopy}
            disabled={saving}
            style={{
              display: 'inline-flex', alignItems: 'center', gap: '0.35rem',
              padding: '0.48rem 0.85rem', borderRadius: '9px', border: '1px solid #cbd5e1',
              backgroundColor: 'white', fontSize: '0.74rem', fontWeight: '800', cursor: 'pointer', color: '#0f172a'
            }}
          >
            <Copy size={14} /> Guardar copia
          </button>
          <button
            type="button"
            onClick={handlePublish}
            disabled={saving || !contrast.isValidAA}
            style={{
              display: 'inline-flex', alignItems: 'center', gap: '0.35rem',
              padding: '0.48rem 1rem', borderRadius: '9px', border: 'none',
              backgroundColor: contrast.isValidAA ? '#80082E' : '#94a3b8',
              color: 'white', fontSize: '0.74rem', fontWeight: '800',
              cursor: contrast.isValidAA ? 'pointer' : 'not-allowed'
            }}
          >
            <Save size={14} /> {saving ? 'Publicando...' : 'Publicar Estilo'}
          </button>
        </div>
      </div>

      {msg && (
        <div
          style={{
            padding: '0.65rem 0.9rem', borderRadius: '10px', fontSize: '0.78rem', fontWeight: '700',
            backgroundColor: msg.type === 'ok' ? '#f0fdf4' : '#fef2f2',
            border: msg.type === 'ok' ? '1px solid #bbf7d0' : '1px solid #fecaca',
            color: msg.type === 'ok' ? '#166534' : '#991b1b'
          }}
        >
          {msg.text}
        </div>
      )}

      {/* Split-Screen Editor: Left Controls + Right Live Preview */}
      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) 320px', gap: '1rem', alignItems: 'start' }}>
        {/* Left: Specialized Tabs */}
        <div style={{ backgroundColor: 'white', borderRadius: '16px', border: '1px solid #e2e8f0', padding: '1.1rem' }}>
          <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap', borderBottom: '1px solid #e2e8f0', paddingBottom: '0.75rem', marginBottom: '1rem' }}>
            {[
              { id: 'gallery', label: 'Galería (12+)' },
              { id: 'colors', label: 'Colores y Fondos' },
              { id: 'typography', label: 'Tipografía y Estructura' },
              { id: 'accessibility', label: `WCAG AA (${contrast.isValidAA ? 'OK' : 'Alerta'})` },
              { id: 'versions', label: 'Versiones' },
              { id: 'carriers_pro', label: 'Transportadoras Pro' },
            ].map(t => (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveTab(t.id as StudioTab)}
                style={{
                  padding: '0.4rem 0.8rem', borderRadius: '999px', border: 'none',
                  backgroundColor: activeTab === t.id ? '#80082E' : '#f1f5f9',
                  color: activeTab === t.id ? 'white' : '#475569',
                  fontSize: '0.74rem', fontWeight: '800', cursor: 'pointer'
                }}
              >
                {t.label}
              </button>
            ))}
          </div>

          {activeTab === 'carriers_pro' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
              <div style={{ fontSize: '0.8rem', color: '#475569' }}>
                Parametriza los colores de textos, líneas, bordes y botones para el módulo <strong>Transportadoras Pro</strong> (`/shop/carriers-pro`).
              </div>

              <label style={{ fontSize: '0.76rem', fontWeight: 700, color: '#0f172a', display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                Modo por defecto:
                <select
                  value={carriersTheme.defaultMode}
                  onChange={(e) => setCarriersTheme((p) => ({ ...p, defaultMode: e.target.value as 'dark' | 'light' }))}
                  style={{ padding: '0.38rem 0.6rem', borderRadius: '7px', border: '1px solid #cbd5e1', fontSize: '0.78rem', fontWeight: 700 }}
                >
                  <option value="dark">Oscuro (Command Center)</option>
                  <option value="light">Blanco (Claro)</option>
                </select>
              </label>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(210px, 1fr))', gap: '0.65rem' }}>
                {[
                  { key: 'darkText', label: 'Texto principal (Oscuro)' },
                  { key: 'darkSubText', label: 'Texto secundario (Oscuro)' },
                  { key: 'darkLineColor', label: 'Líneas y bordes (Oscuro)' },
                  { key: 'darkButtonBg', label: 'Fondo botones (Oscuro)' },
                  { key: 'darkButtonText', label: 'Texto botones (Oscuro)' },
                  { key: 'lightText', label: 'Texto principal (Blanco)' },
                  { key: 'lightSubText', label: 'Texto secundario (Blanco)' },
                  { key: 'lightLineColor', label: 'Líneas y bordes (Blanco)' },
                  { key: 'accentColor', label: 'Color de acento / ruta' },
                ].map((f) => (
                  <label key={f.key} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0.5rem 0.65rem', borderRadius: '9px', border: '1px solid #e2e8f0', backgroundColor: '#f8fafc', fontSize: '0.74rem', fontWeight: 700 }}>
                    <span>{f.label}</span>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
                      <code style={{ fontSize: '0.68rem' }}>{(carriersTheme as any)[f.key]}</code>
                      <input
                        type="color"
                        value={(carriersTheme as any)[f.key]}
                        onChange={(e) => setCarriersTheme((p) => ({ ...p, [f.key]: e.target.value }))}
                        style={{ width: '28px', height: '24px', border: 'none', background: 'transparent', cursor: 'pointer' }}
                      />
                    </span>
                  </label>
                ))}
              </div>

              <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                <button
                  type="button"
                  disabled={savingCarriers}
                  onClick={() => handleSaveCarriersTheme(carriersTheme)}
                  style={{ padding: '0.5rem 1rem', borderRadius: '8px', border: 'none', backgroundColor: '#80082E', color: '#FFFFFF', fontSize: '0.78rem', fontWeight: 800, cursor: 'pointer' }}
                >
                  {savingCarriers ? 'Guardando...' : 'Guardar Colores de Transportadoras Pro'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setCarriersTheme(DEFAULT_CARRIERS_PRO_THEME);
                    handleSaveCarriersTheme(DEFAULT_CARRIERS_PRO_THEME);
                  }}
                  style={{ padding: '0.5rem 0.9rem', borderRadius: '8px', border: '1px solid #cbd5e1', backgroundColor: '#FFFFFF', color: '#0f172a', fontSize: '0.78rem', fontWeight: 700, cursor: 'pointer' }}
                >
                  Restaurar por Defecto
                </button>
              </div>
            </div>
          )}

          {activeTab === 'gallery' && (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(175px, 1fr))', gap: '0.75rem' }}>
              {templates.map(tpl => {
                const isSel = selectedTemplateId === tpl.id;
                const t = tpl.tokens;
                return (
                  <button
                    key={tpl.id}
                    type="button"
                    onClick={() => handleSelectTemplate(tpl)}
                    style={{
                      textAlign: 'left', padding: '0.6rem', borderRadius: '14px',
                      border: isSel ? '2px solid #80082E' : '1px solid #e2e8f0',
                      backgroundColor: 'white', cursor: 'pointer',
                      display: 'flex', flexDirection: 'column', gap: '0.5rem',
                      boxShadow: isSel ? '0 6px 16px rgba(128,8,46,0.12)' : 'none'
                    }}
                  >
                    {/* Mini Sidebar Thumbnail */}
                    <div style={{ backgroundColor: t.bgPrimary, borderRadius: '10px', padding: '0.55rem', border: `1px solid ${t.borderColor}`, display: 'flex', flexDirection: 'column', gap: '0.28rem' }}>
                      <div style={{ fontSize: '0.65rem', fontWeight: '900', color: t.textPrimary, marginBottom: '0.15rem' }}>Brainer SHOP</div>
                      <div style={{ fontSize: '0.55rem', color: t.textSecondary, padding: '0.15rem 0.3rem' }}>Torre de control</div>
                      <div style={{ fontSize: '0.58rem', fontWeight: '800', backgroundColor: t.activeBg, color: t.activeText, padding: '0.2rem 0.35rem', borderRadius: '5px' }}>Pedidos Shopify</div>
                      <div style={{ fontSize: '0.55rem', color: t.textSecondary, padding: '0.15rem 0.3rem' }}>Inventarios</div>
                    </div>
                    <div>
                      <div style={{ fontSize: '0.78rem', fontWeight: '900', color: '#0f172a' }}>{tpl.name}</div>
                      <div style={{ fontSize: '0.66rem', color: '#64748b' }}>{tpl.category}</div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          {activeTab === 'colors' && (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: '0.8rem', fontSize: '0.76rem' }}>
              {[
                { key: 'bgPrimary', label: 'Fondo principal' },
                { key: 'bgSecondary', label: 'Fondo secundario' },
                { key: 'textPrimary', label: 'Texto principal' },
                { key: 'textSecondary', label: 'Texto secundario' },
                { key: 'iconColor', label: 'Color de iconos' },
                { key: 'activeBg', label: 'Fondo seleccionado' },
                { key: 'activeText', label: 'Texto seleccionado' },
                { key: 'hoverBg', label: 'Fondo hover' },
                { key: 'borderColor', label: 'Bordes y separadores' },
                { key: 'badgeBg', label: 'Fondo contadores' },
              ].map(f => (
                <label key={f.key} style={{ display: 'flex', flexDirection: 'column', gap: '0.3rem' }}>
                  <strong>{f.label}</strong>
                  <div style={{ display: 'flex', gap: '0.4rem', alignItems: 'center' }}>
                    <input
                      type="color"
                      value={(draftTokens as any)[f.key]}
                      onChange={e => setDraftTokens({ ...draftTokens, [f.key]: e.target.value })}
                      style={{ width: '36px', height: '30px', border: 'none', backgroundColor: 'transparent', cursor: 'pointer' }}
                    />
                    <input
                      type="text"
                      value={(draftTokens as any)[f.key]}
                      onChange={e => setDraftTokens({ ...draftTokens, [f.key]: e.target.value })}
                      style={{ flex: 1, padding: '0.38rem', borderRadius: '7px', border: '1px solid #cbd5e1', fontSize: '0.74rem' }}
                    />
                  </div>
                </label>
              ))}
            </div>
          )}

          {activeTab === 'typography' && (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '0.85rem', fontSize: '0.76rem' }}>
              <label style={{ display: 'flex', flexDirection: 'column', gap: '0.3rem' }}>
                <strong>Familia tipográfica</strong>
                <select value={draftTokens.fontFamily} onChange={e => setDraftTokens({ ...draftTokens, fontFamily: e.target.value })} style={{ padding: '0.45rem', borderRadius: '8px', border: '1px solid #cbd5e1' }}>
                  <option value="Inter, system-ui, sans-serif">Inter</option>
                  <option value="'Plus Jakarta Sans', sans-serif">Plus Jakarta Sans</option>
                  <option value="Poppins, sans-serif">Poppins</option>
                  <option value="system-ui, sans-serif">System UI</option>
                </select>
              </label>

              <label style={{ display: 'flex', flexDirection: 'column', gap: '0.3rem' }}>
                <strong>Estilo de opción activa</strong>
                <select value={draftTokens.activeStyle} onChange={e => setDraftTokens({ ...draftTokens, activeStyle: e.target.value as ActiveItemStyle })} style={{ padding: '0.45rem', borderRadius: '8px', border: '1px solid #cbd5e1' }}>
                  <option value="pill">Cápsula redondeada</option>
                  <option value="solid">Fondo sólido</option>
                  <option value="left_bar">Indicador vertical lateral</option>
                  <option value="gradient">Degradado corporativo</option>
                  <option value="outline">Borde perimetral</option>
                </select>
              </label>

              <label style={{ display: 'flex', flexDirection: 'column', gap: '0.3rem' }}>
                <strong>Densidad visual</strong>
                <select value={draftTokens.density} onChange={e => setDraftTokens({ ...draftTokens, density: e.target.value as DensityLevel })} style={{ padding: '0.45rem', borderRadius: '8px', border: '1px solid #cbd5e1' }}>
                  <option value="compact">Compacta</option>
                  <option value="standard">Estándar</option>
                  <option value="comfortable">Confortable</option>
                </select>
              </label>

              <label style={{ display: 'flex', flexDirection: 'column', gap: '0.3rem' }}>
                <strong>Tamaño texto ({draftTokens.fontSize}px)</strong>
                <input type="range" min={11} max={16} value={draftTokens.fontSize} onChange={e => setDraftTokens({ ...draftTokens, fontSize: Number(e.target.value) })} />
              </label>

              <label style={{ display: 'flex', flexDirection: 'column', gap: '0.3rem' }}>
                <strong>Ancho expandido ({draftTokens.expandedWidth}px)</strong>
                <input type="range" min={220} max={300} value={draftTokens.expandedWidth} onChange={e => setDraftTokens({ ...draftTokens, expandedWidth: Number(e.target.value) })} />
              </label>

              <label style={{ display: 'flex', flexDirection: 'column', gap: '0.3rem' }}>
                <strong>Radio de bordes ({draftTokens.borderRadius}px)</strong>
                <input type="range" min={0} max={18} value={draftTokens.borderRadius} onChange={e => setDraftTokens({ ...draftTokens, borderRadius: Number(e.target.value) })} />
              </label>
            </div>
          )}

          {activeTab === 'accessibility' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem', fontSize: '0.78rem' }}>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: '0.65rem' }}>
                {[
                  { label: 'Texto / Fondo', ratio: contrast.textOnBg, min: 4.5 },
                  { label: 'Secundario / Fondo', ratio: contrast.secondaryOnBg, min: 3.0 },
                  { label: 'Texto Activo / Fondo Activo', ratio: contrast.activeTextOnActiveBg, min: 4.5 },
                ].map(c => (
                  <div key={c.label} style={{ padding: '0.7rem', borderRadius: '10px', backgroundColor: '#f8fafc', border: '1px solid #e2e8f0' }}>
                    <div style={{ color: '#64748b', fontSize: '0.7rem', fontWeight: '700' }}>{c.label}</div>
                    <div style={{ fontSize: '1.15rem', fontWeight: '900', color: c.ratio >= c.min ? '#16a34a' : '#dc2626' }}>
                      {c.ratio}:1 {c.ratio >= c.min ? '✓ AA' : '✗ Bajo'}
                    </div>
                  </div>
                ))}
              </div>
              {contrast.warnings.length > 0 && (
                <div style={{ padding: '0.75rem', borderRadius: '10px', backgroundColor: '#fffbeb', border: '1px solid #fde68a', color: '#92400e', display: 'flex', flexDirection: 'column', gap: '0.3rem' }}>
                  {contrast.warnings.map((w, i) => (
                    <span key={i} style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
                      <AlertTriangle size={14} /> {w}
                    </span>
                  ))}
                </div>
              )}
            </div>
          )}

          {activeTab === 'versions' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', fontSize: '0.76rem' }}>
              {versions.length === 0 ? (
                <div style={{ padding: '1.25rem', textAlign: 'center', color: '#94a3b8' }}>Aún no hay versiones publicadas.</div>
              ) : (
                versions.map(v => (
                  <div key={v.versionId} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '0.6rem 0.75rem', borderRadius: '10px', backgroundColor: '#f8fafc', border: '1px solid #e2e8f0' }}>
                    <div>
                      <strong>{v.versionId}</strong> • {v.templateName}
                      <div style={{ fontSize: '0.68rem', color: '#64748b' }}>
                        {new Date(v.publishedAt).toLocaleString('es-CO')} • {v.publishedBy}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleRestoreVersion(v.versionId)}
                      style={{ display: 'inline-flex', alignItems: 'center', gap: '0.25rem', padding: '0.35rem 0.7rem', borderRadius: '8px', border: '1px solid #cbd5e1', backgroundColor: 'white', fontSize: '0.72rem', fontWeight: '800', cursor: 'pointer' }}
                    >
                      <RotateCcw size={12} /> Restaurar
                    </button>
                  </div>
                ))
              )}
            </div>
          )}
        </div>

        {/* Right: Realistic Live Sidebar Preview */}
        <div style={{ backgroundColor: 'white', borderRadius: '16px', border: '1px solid #e2e8f0', padding: '1rem', display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: '0.82rem', fontWeight: '900', color: '#0f172a' }}>Vista Previa en Vivo</span>
            <button
              type="button"
              onClick={() => setPreviewCollapsed(v => !v)}
              style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem', padding: '0.28rem 0.6rem', borderRadius: '8px', border: '1px solid #cbd5e1', backgroundColor: '#f8fafc', fontSize: '0.7rem', fontWeight: '700', cursor: 'pointer' }}
            >
              {previewCollapsed ? <Monitor size={12} /> : <Smartphone size={12} />}
              {previewCollapsed ? 'Expandido' : 'Colapsado'}
            </button>
          </div>

          <div
            style={{
              width: previewCollapsed ? `${draftTokens.collapsedWidth}px` : '100%',
              margin: '0 auto',
              backgroundColor: draftTokens.bgPrimary,
              color: draftTokens.textPrimary,
              borderRadius: '14px',
              border: `1px solid ${draftTokens.borderColor}`,
              padding: '0.85rem 0.65rem',
              fontFamily: draftTokens.fontFamily,
              fontSize: `${draftTokens.fontSize}px`,
              transition: 'all 0.18s ease',
              display: 'flex',
              flexDirection: 'column',
              gap: '0.65rem'
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', paddingBottom: '0.5rem', borderBottom: `1px solid ${draftTokens.borderColor}` }}>
              <ShoppingBag size={18} color={draftTokens.iconColor} />
              {!previewCollapsed && <strong style={{ fontSize: '0.86rem' }}>{draftTokens.portalTitle}</strong>}
            </div>

            {[
              { label: 'Torre de Control', icon: LayoutDashboard, active: false },
              { label: 'Pedidos Shopify', icon: ShoppingCart, active: true, badge: '12' },
              { label: 'Inventario', icon: Boxes, active: false },
              { label: 'Abastecimiento', icon: GitBranch, active: false },
              { label: 'Despachos', icon: Send, active: false },
              { label: 'Style Studio', icon: Settings, active: false },
            ].map(item => {
              const Icon = item.icon;
              return (
                <div
                  key={item.label}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: previewCollapsed ? 'center' : 'space-between',
                    height: `${draftTokens.itemHeight}px`,
                    padding: '0 0.65rem',
                    borderRadius: `${draftTokens.borderRadius}px`,
                    backgroundColor: item.active ? draftTokens.activeBg : 'transparent',
                    color: item.active ? draftTokens.activeText : draftTokens.textPrimary,
                    fontWeight: item.active ? 800 : draftTokens.fontWeight,
                    borderLeft: item.active && draftTokens.activeStyle === 'left_bar' ? `3px solid ${draftTokens.indicatorColor}` : undefined
                  }}
                >
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.5rem' }}>
                    <Icon size={15} color={item.active ? draftTokens.activeIcon : draftTokens.iconColor} />
                    {!previewCollapsed && <span>{item.label}</span>}
                  </span>
                  {!previewCollapsed && item.badge && (
                    <span style={{ backgroundColor: draftTokens.badgeBg, color: draftTokens.badgeText, fontSize: '0.64rem', fontWeight: '900', padding: '0.1rem 0.45rem', borderRadius: '999px' }}>
                      {item.badge}
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
