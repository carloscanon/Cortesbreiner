'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  LayoutDashboard, ShoppingCart, BookOpen, Boxes, GitBranch,
  ArrowLeftRight, Factory, ShieldCheck, ClipboardList, PackageCheck,
  Truck, Send, FileText, CreditCard, RotateCcw, Users, Plug,
  Activity, History, Settings, ShoppingBag, Search, Bell,
  PanelLeftClose, PanelLeftOpen, LogOut, ChevronDown, Globe, Palette,
  CheckCircle2, AlertTriangle, X, Layers, Building2, Command
} from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/lib/supabase';
import { StyleTokens } from '@/lib/brainer-style-studio';

interface NavItem {
  href: string;
  label: string;
  icon: any;
  badgeKey?: 'newPending' | 'allocated' | 'packing' | 'readyToShip' | 'unresolvedErrors' | 'pendingVariants';
}

interface NavDomain {
  domain: string;
  items: NavItem[];
}

const SHOP_DOMAINS: NavDomain[] = [
  {
    domain: 'Dirección',
    items: [
      { href: '/shop', label: 'Torre de Control', icon: LayoutDashboard },
      { href: '/shop/geocommerce', label: 'GeoCommerce', icon: Globe },
    ]
  },
  {
    domain: 'Comercio Electrónico',
    items: [
      { href: '/shop/orders', label: 'Pedidos Shopify', icon: ShoppingCart, badgeKey: 'newPending' },
      { href: '/shop/catalog', label: 'Catálogo & SKU', icon: BookOpen, badgeKey: 'pendingVariants' },
      { href: '/shop/customers', label: 'Clientes', icon: Users },
      { href: '/shop/returns', label: 'Devoluciones', icon: RotateCcw },
    ]
  },
  {
    domain: 'Abastecimiento',
    items: [
      { href: '/shop/inventory', label: 'Inventario Omnicanal', icon: Boxes },
      { href: '/shop/sourcing', label: 'Abastecimiento', icon: GitBranch, badgeKey: 'newPending' },
      { href: '/shop/transfers', label: 'Traslados Internos', icon: ArrowLeftRight },
    ]
  },
  {
    domain: 'Logística',
    items: [
      { href: '/shop/picking', label: 'Alistamiento', icon: ClipboardList, badgeKey: 'allocated' },
      { href: '/shop/packing', label: 'Empacado', icon: PackageCheck, badgeKey: 'packing' },
      { href: '/shop/carriers', label: 'Transportadoras', icon: Truck },
      { href: '/shop/carriers-pro', label: 'Transportadoras Pro', icon: Truck },
      { href: '/shop/shipping', label: 'Despachos', icon: Send, badgeKey: 'readyToShip' },
    ]
  },
  {
    domain: 'Administración',
    items: [
      { href: '/shop/integrations', label: 'Conector Shopify', icon: Plug },
      { href: '/shop/monitor', label: 'Monitor & Colas', icon: Activity, badgeKey: 'unresolvedErrors' },
      { href: '/shop/audit', label: 'Auditoría', icon: History },
      { href: '/shop/settings/appearance', label: 'Brainer Style Studio', icon: Palette },
    ]
  }
];

export default function ShopLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { user, profile, signOut } = useAuth();
  const [logoUrl, setLogoUrl] = useState('');
  const [menuSearch, setMenuSearch] = useState('');
  const [openDomains, setOpenDomains] = useState<Record<string, boolean>>({
    'Dirección': true,
    'Comercio Electrónico': true,
    'Abastecimiento': false,
    'Logística': false,
    'Administración': false
  });
  useEffect(() => {
    const activeGroup = SHOP_DOMAINS.find(g => g.items.some(it => pathname === it.href));
    if (activeGroup) {
      setOpenDomains(prev => ({ ...prev, [activeGroup.domain]: true }));
    }
  }, [pathname]);
  const [studioTokens, setStudioTokens] = useState<StyleTokens | null>(null);
  const [shopTheme, setShopTheme] = useState({
    menuTheme: 'bordeaux_luxe',
    primaryColor: '#80082E',
    accentColor: '#e11d48',
    sidebarColor: '#4a0820',
    backgroundColor: '#f4f6f9',
    fontFamily: 'Inter, system-ui, sans-serif',
    fontSize: '14px',
    storeLogoUrl: ''
  });

  useEffect(() => {
    const loadTheme = () => {
      try {
        const saved = localStorage.getItem('brainer_shop_theme_v1');
        if (saved) setShopTheme(prev => ({ ...prev, ...JSON.parse(saved) }));
        else setShopTheme({
          menuTheme: 'bordeaux_luxe',
          primaryColor: '#80082E',
          accentColor: '#e11d48',
          sidebarColor: '#4a0820',
          backgroundColor: '#f4f6f9',
          fontFamily: 'Inter, system-ui, sans-serif',
          fontSize: '14px',
          storeLogoUrl: ''
        });
      } catch {}
    };
    loadTheme();
    fetch('/api/shop/style-studio')
      .then(r => r.json())
      .then(d => {
        if (d?.ok && d.activeTokens) {
          setStudioTokens(d.activeTokens);
        }
      })
      .catch(() => {});

    const onStudioUpdate = (e: any) => {
      const t = e?.detail;
      if (t) {
        setStudioTokens(t);
      }
    };

    window.addEventListener('brainer-shop-theme-updated', loadTheme);
    window.addEventListener('brainer-shop-style-updated', onStudioUpdate);
    window.addEventListener('storage', loadTheme);
    return () => {
      window.removeEventListener('brainer-shop-theme-updated', loadTheme);
      window.removeEventListener('brainer-shop-style-updated', onStudioUpdate);
      window.removeEventListener('storage', loadTheme);
    };
  }, []);

  useEffect(() => {
    try {
      const cachedLogo = sessionStorage.getItem('brainer_logo_url');
      if (cachedLogo) setLogoUrl(cachedLogo);
    } catch {}
    supabase
      .from('system_config')
      .select('logo_url')
      .limit(1)
      .maybeSingle()
      .then(({ data }) => {
        if (data?.logo_url) {
          setLogoUrl(data.logo_url);
          try { sessionStorage.setItem('brainer_logo_url', data.logo_url); } catch {}
        }
      });
  }, []);

  const [collapsed, setCollapsed] = useState(false);
  const [health, setHealth] = useState<any>(null);
  const [showPortalMenu, setShowPortalMenu] = useState(false);
  const [showNotifs, setShowNotifs] = useState(false);

  // Global Ctrl+K Search
  const [cmdOpen, setCmdOpen] = useState(false);
  const [cmdQuery, setCmdQuery] = useState('');
  const [cmdResults, setCmdResults] = useState<any>({ orders: [], products: [], variants: [] });
  const [cmdLoading, setCmdLoading] = useState(false);
  const cmdInputRef = useRef<HTMLInputElement>(null);

  const roleNameLower = (profile?.roles?.name || '').toLowerCase();
  const isSuperAdmin = roleNameLower.includes('super') || roleNameLower.includes('admin master');

  const loadHealthAndPrefs = async () => {
    try {
      const [hRes, pRes] = await Promise.all([
        fetch('/api/shop/health'),
        fetch('/api/shop/preferences')
      ]);
      const hData = await hRes.json();
      if (hData?.ok) setHealth(hData);
      const pData = await pRes.json();
      if (pData?.ok && typeof pData.preferences?.sidebarCollapsed === 'boolean') {
        setCollapsed(pData.preferences.sidebarCollapsed);
      }
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    loadHealthAndPrefs();
  }, [pathname]);

  const toggleSidebar = async () => {
    const next = !collapsed;
    setCollapsed(next);
    fetch('/api/shop/preferences', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ preferences: { sidebarCollapsed: next } })
    }).catch(() => {});
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCmdOpen(prev => !prev);
      } else if (e.key === 'Escape') {
        setCmdOpen(false);
        setShowNotifs(false);
        setShowPortalMenu(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  useEffect(() => {
    if (cmdOpen) {
      setTimeout(() => cmdInputRef.current?.focus(), 40);
    } else {
      setCmdQuery('');
    }
  }, [cmdOpen]);

  useEffect(() => {
    if (!cmdOpen || cmdQuery.trim().length < 2) {
      setCmdResults({ orders: [], products: [], variants: [] });
      return;
    }
    const timer = setTimeout(async () => {
      setCmdLoading(true);
      try {
        const res = await fetch(`/api/shop/search?q=${encodeURIComponent(cmdQuery.trim())}`);
        const data = await res.json();
        if (data.ok) setCmdResults(data.results);
      } finally {
        setCmdLoading(false);
      }
    }, 180);
    return () => clearTimeout(timer);
  }, [cmdQuery, cmdOpen]);

  const kpis = health?.kpis || {};
  const conn = health?.connection;
  const unresolvedErrors = kpis.unresolvedErrors || 0;
  const recentErrors: any[] = health?.recentErrors || [];

  const menuBgMap: Record<string, { bg: string; text: string; border: string }> = {
    obsidian_glass: { bg: 'linear-gradient(180deg, #090d16 0%, #111827 100%)', text: '#f8fafc', border: 'rgba(255,255,255,0.08)' },
    bordeaux_luxe: { bg: `linear-gradient(180deg, ${shopTheme.sidebarColor} 0%, #1a0610 100%)`, text: '#ffffff', border: 'rgba(255,255,255,0.08)' },
    arctic_minimal: { bg: 'linear-gradient(180deg, #ffffff 0%, #f8fafc 100%)', text: '#0f172a', border: '#e2e8f0' },
    midnight_indigo: { bg: 'linear-gradient(180deg, #0f172a 0%, #1e1b4b 100%)', text: '#f8fafc', border: 'rgba(255,255,255,0.08)' },
    aurora_neon: { bg: 'linear-gradient(180deg, #0a0a0f 0%, #18181b 100%)', text: '#ffffff', border: 'rgba(255,255,255,0.08)' },
  };
  const activeMenuPalette = studioTokens
    ? { bg: studioTokens.bgPrimary, text: studioTokens.textPrimary, border: studioTokens.borderColor }
    : (menuBgMap[shopTheme.menuTheme] || menuBgMap.bordeaux_luxe);

  return (
    <div style={{ display: 'flex', minHeight: '100vh', backgroundColor: shopTheme.backgroundColor, color: '#0f172a', fontFamily: shopTheme.fontFamily, fontSize: shopTheme.fontSize }}>
      {/* SIDEBAR INTELIGENTE POR DOMINIOS */}
      <aside
        style={{
          width: collapsed ? '74px' : '256px',
          flexShrink: 0,
          background: activeMenuPalette.bg,
          color: activeMenuPalette.text,
          display: 'flex',
          flexDirection: 'column',
          borderRight: `1px solid ${activeMenuPalette.border}`,
          transition: 'width 0.18s ease',
          position: 'sticky',
          top: 0,
          height: '100vh',
          zIndex: 30
        }}
      >
        {/* Brand + Collapse */}
        <div style={{
          padding: collapsed ? '0.9rem 0.65rem' : '0.95rem 1rem',
          borderBottom: '1px solid rgba(255,255,255,0.08)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: collapsed ? 'center' : 'space-between',
          gap: '0.5rem'
        }}>
          {!collapsed && (
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', minWidth: 0 }}>
              {(shopTheme.storeLogoUrl || logoUrl) ? (
                <div style={{
                  backgroundColor: 'rgba(255,255,255,0.94)',
                  borderRadius: '10px',
                  padding: '0.28rem 0.55rem',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  boxShadow: '0 4px 12px rgba(0,0,0,0.18)'
                }}>
                  <img
                    src={shopTheme.storeLogoUrl || logoUrl}
                    alt="Brainer"
                    style={{ height: '26px', width: 'auto', objectFit: 'contain', display: 'block' }}
                  />
                </div>
              ) : (
                <div style={{
                  width: '34px', height: '34px', borderRadius: '10px',
                  background: 'linear-gradient(135deg, #be185d 0%, #f43f5e 100%)',
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  boxShadow: '0 4px 12px rgba(244,63,94,0.35)', flexShrink: 0
                }}>
                  <ShoppingBag size={18} color="white" />
                </div>
              )}
              <div style={{ minWidth: 0 }}>
                <div style={{ fontSize: '0.84rem', fontWeight: '900', letterSpacing: '0.03em', whiteSpace: 'nowrap', color: activeMenuPalette.text }}>
                  BRAINER SHOP
                </div>
                <div style={{ fontSize: '0.62rem', color: studioTokens?.textSecondary || 'rgba(255,255,255,0.75)', fontWeight: '700' }}>
                  Command Center
                </div>
              </div>
            </div>
          )}

          <button
            type="button"
            onClick={toggleSidebar}
            title={collapsed ? 'Expandir barra lateral' : 'Colapsar barra lateral'}
            style={{
              background: 'rgba(255,255,255,0.08)',
              border: '1px solid rgba(255,255,255,0.12)',
              borderRadius: '8px',
              padding: '0.4rem',
              color: 'rgba(255,255,255,0.85)',
              cursor: 'pointer',
              display: 'flex'
            }}
          >
            {collapsed ? <PanelLeftOpen size={16} /> : <PanelLeftClose size={16} />}
          </button>
        </div>

        {/* Domain Navigation */}
        <style>{`
          .shop-nav-item {
            transition: all 0.2s cubic-bezier(0.4, 0, 0.2, 1);
          }
          .shop-nav-item:hover {
            transform: translateX(4px);
            background: ${studioTokens?.hoverBg || 'rgba(255, 255, 255, 0.11)'} !important;
            color: ${studioTokens?.hoverText || '#ffffff'} !important;
          }
          .shop-nav-item:hover .shop-nav-icon {
            transform: scale(1.12);
          }
          .shop-nav-icon {
            transition: transform 0.2s ease;
          }
        `}</style>
        <nav style={{ flex: 1, overflowY: 'auto', padding: '0.5rem 0.6rem 1rem', display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
          {!collapsed && (
            <div style={{ position: 'relative', marginBottom: '0.2rem' }}>
              <Search size={13} style={{ position: 'absolute', left: '0.65rem', top: '50%', transform: 'translateY(-50%)', color: 'rgba(255,255,255,0.5)' }} />
              <input
                type="text"
                value={menuSearch}
                onChange={e => setMenuSearch(e.target.value)}
                placeholder="Buscar en Shop..."
                style={{
                  width: '100%',
                  padding: '0.42rem 0.65rem 0.42rem 2rem',
                  borderRadius: '10px',
                  border: '1px solid rgba(255,255,255,0.16)',
                  backgroundColor: 'rgba(255,255,255,0.08)',
                  color: 'white',
                  fontSize: '0.74rem',
                  outline: 'none'
                }}
              />
            </div>
          )}
          {SHOP_DOMAINS.map(group => {
            const q = menuSearch.trim().toLowerCase();
            const filteredItems = q
              ? group.items.filter(it => it.label.toLowerCase().includes(q) || group.domain.toLowerCase().includes(q))
              : group.items;
            if (q && filteredItems.length === 0) return null;
            const isOpen = collapsed || Boolean(q) || openDomains[group.domain] !== false;
            return (
            <div key={group.domain}>
              {!collapsed && (
                <button
                  type="button"
                  onClick={() => setOpenDomains(prev => ({ ...prev, [group.domain]: !isOpen }))}
                  style={{
                    width: '100%',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    background: 'transparent',
                    border: 'none',
                    cursor: 'pointer',
                    fontSize: '0.64rem',
                    fontWeight: '800',
                    textTransform: 'uppercase',
                    letterSpacing: '0.08em',
                    color: studioTokens?.categoryColor || 'rgba(255,255,255,0.58)',
                    padding: '0.25rem 0.55rem 0.35rem'
                  }}
                >
                  <span>{group.domain}</span>
                  <ChevronDown size={13} style={{ transform: isOpen ? 'rotate(0deg)' : 'rotate(-90deg)', transition: 'transform 0.2s ease' }} />
                </button>
              )}
              {isOpen && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.18rem' }}>
                {filteredItems.map(item => {
                  const Icon = item.icon;
                  const active = pathname === item.href;
                  const badgeCount = item.badgeKey ? Number(kpis[item.badgeKey] || 0) : 0;
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      title={collapsed ? item.label : undefined}
                      className="shop-nav-item"
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: collapsed ? 'center' : 'space-between',
                        gap: '0.55rem',
                        padding: collapsed ? '0.55rem' : '0.46rem 0.65rem',
                        borderRadius: studioTokens ? `${studioTokens.borderRadius}px` : '9px',
                        fontSize: studioTokens ? `${studioTokens.fontSize}px` : '0.76rem',
                        fontWeight: active ? '800' : (studioTokens?.fontWeight || 600),
                        textDecoration: 'none',
                        color: active ? (studioTokens?.activeText || 'white') : (studioTokens?.textPrimary || 'rgba(255,255,255,0.76)'),
                        background: active
                          ? (studioTokens?.activeBg || 'linear-gradient(90deg, #80082E 0%, rgba(190,24,93,0.75) 100%)')
                          : 'transparent',
                        boxShadow: active ? '0 4px 12px rgba(0,0,0,0.18)' : 'none',
                        transition: 'background 0.12s ease'
                      }}
                    >
                      <span style={{ display: 'flex', alignItems: 'center', gap: '0.55rem', minWidth: 0 }}>
                        <Icon size={15} color={active ? (studioTokens?.activeIcon || 'white') : (studioTokens?.iconColor || 'currentColor')} style={{ flexShrink: 0 }} />
                        {!collapsed && <span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{item.label}</span>}
                      </span>
                      {!collapsed && badgeCount > 0 && (
                        <span style={{
                          fontSize: '0.64rem',
                          fontWeight: '900',
                          padding: '0.08rem 0.42rem',
                          borderRadius: '999px',
                          backgroundColor: item.badgeKey === 'unresolvedErrors' ? '#ef4444' : 'rgba(255,255,255,0.16)',
                          color: 'white'
                        }}>
                          {badgeCount}
                        </span>
                      )}
                    </Link>
                  );
                })}
              </div>
              )}
            </div>
            );
          })}
        </nav>

        {/* Footer User + Logout */}
        <div style={{
          padding: '0.7rem 0.75rem',
          borderTop: '1px solid rgba(255,255,255,0.08)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: collapsed ? 'center' : 'space-between',
          gap: '0.5rem'
        }}>
          {!collapsed && (
            <div style={{ minWidth: 0 }}>
              <div style={{ fontSize: '0.74rem', fontWeight: '800', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                {profile?.full_name || user?.email || 'SuperAdmin'}
              </div>
              <div style={{ fontSize: '0.64rem', color: 'rgba(255,255,255,0.55)' }}>
                {profile?.roles?.name || 'Brainer Shop'}
              </div>
            </div>
          )}
          <button
            type="button"
            onClick={() => signOut()}
            title="Cerrar sesión"
            style={{
              background: 'rgba(255,255,255,0.08)',
              border: '1px solid rgba(255,255,255,0.12)',
              borderRadius: '8px',
              padding: '0.4rem',
              color: '#fda4af',
              cursor: 'pointer',
              display: 'flex'
            }}
          >
            <LogOut size={15} />
          </button>
        </div>
      </aside>

      {/* MAIN VIEWPORT */}
      <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column' }}>
        {/* Compact Global Command Header */}
        <header style={{
          height: '58px',
          backgroundColor: 'rgba(255,255,255,0.92)',
          backdropFilter: 'blur(8px)',
          borderBottom: '1px solid #e2e8f0',
          padding: '0 1.25rem',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '0.85rem',
          position: 'sticky',
          top: 0,
          zIndex: 20
        }}>
          {/* Global Search Trigger Ctrl+K */}
          <button
            type="button"
            onClick={() => setCmdOpen(true)}
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '0.75rem',
              width: '100%',
              maxWidth: '400px',
              padding: '0.42rem 0.75rem',
              borderRadius: '10px',
              border: '1px solid #cbd5e1',
              backgroundColor: '#f8fafc',
              color: '#64748b',
              fontSize: '0.78rem',
              cursor: 'pointer'
            }}
          >
            <span style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
              <Search size={14} />
              Buscar pedido, cliente, referencia o SKU...
            </span>
            <span style={{
              display: 'inline-flex', alignItems: 'center', gap: '0.2rem',
              fontSize: '0.66rem', fontWeight: '800', color: '#475569',
              backgroundColor: 'white', border: '1px solid #cbd5e1',
              padding: '0.1rem 0.4rem', borderRadius: '6px'
            }}>
              <Command size={11} /> K
            </span>
          </button>

          {/* Right Status Cluster */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', flexShrink: 0 }}>
            {/* Shopify Status + Last Sync */}
            <Link
              href="/shop/integrations"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.45rem',
                padding: '0.32rem 0.7rem',
                borderRadius: '999px',
                fontSize: '0.72rem',
                fontWeight: '800',
                textDecoration: 'none',
                backgroundColor: conn?.status === 'connected' ? '#ecfdf5' : '#fef2f2',
                color: conn?.status === 'connected' ? '#065f46' : '#991b1b',
                border: conn?.status === 'connected' ? '1px solid #a7f3d0' : '1px solid #fecaca'
              }}
            >
              {conn?.status === 'connected' ? <CheckCircle2 size={13} /> : <AlertTriangle size={13} />}
              <Globe size={12} />
              <span>{conn?.shop_domain || 'Shopify'}</span>
              {health?.lastOrderSyncedAt && (
                <span style={{ opacity: 0.75, fontWeight: '600' }}>
                  • Sync {new Date(health.lastOrderSyncedAt).toLocaleTimeString('es-CO', { timeZone: 'America/Bogota', hour: '2-digit', minute: '2-digit' })}
                </span>
              )}
            </Link>

            {/* Notifications */}
            <div style={{ position: 'relative' }}>
              <button
                type="button"
                onClick={() => setShowNotifs(p => !p)}
                style={{
                  position: 'relative',
                  padding: '0.45rem',
                  borderRadius: '10px',
                  border: '1px solid #e2e8f0',
                  backgroundColor: 'white',
                  cursor: 'pointer',
                  display: 'flex',
                  color: '#334155'
                }}
              >
                <Bell size={16} />
                {(unresolvedErrors > 0 || (kpis.newPending || 0) > 0) && (
                  <span style={{
                    position: 'absolute', top: '-3px', right: '-3px',
                    width: '9px', height: '9px', borderRadius: '999px',
                    backgroundColor: unresolvedErrors > 0 ? '#ef4444' : '#80082E'
                  }} />
                )}
              </button>

              {showNotifs && (
                <div style={{
                  position: 'absolute',
                  right: 0,
                  top: '100%',
                  marginTop: '0.4rem',
                  width: '320px',
                  backgroundColor: 'white',
                  border: '1px solid #e2e8f0',
                  borderRadius: '12px',
                  padding: '0.85rem',
                  boxShadow: '0 16px 32px rgba(15,23,42,0.14)',
                  zIndex: 50
                }}>
                  <div style={{ fontSize: '0.8rem', fontWeight: '900', marginBottom: '0.5rem', color: '#0f172a' }}>
                    Alertas Operativas
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem', fontSize: '0.74rem' }}>
                    <div style={{ padding: '0.5rem', borderRadius: '8px', backgroundColor: '#f8fafc', border: '1px solid #e2e8f0' }}>
                      <strong>{kpis.newPending || 0}</strong> pedidos por abastecer
                    </div>
                    <div style={{ padding: '0.5rem', borderRadius: '8px', backgroundColor: '#f8fafc', border: '1px solid #e2e8f0' }}>
                      <strong>{kpis.pendingVariants || 0}</strong> variantes pendientes de homologación
                    </div>
                    {recentErrors.slice(0, 3).map(er => (
                      <div key={er.id} style={{ padding: '0.5rem', borderRadius: '8px', backgroundColor: '#fef2f2', border: '1px solid #fecaca', color: '#991b1b' }}>
                        <strong>{er.domain}:</strong> {er.message}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Main Content */}
        <div style={{ padding: '1.25rem 1.4rem', flex: 1 }}>
          {children}
        </div>
      </div>

      {/* GLOBAL SEARCH MODAL (Ctrl+K) */}
      {cmdOpen && (
        <div
          onClick={() => setCmdOpen(false)}
          style={{
            position: 'fixed', inset: 0, backgroundColor: 'rgba(15,23,42,0.55)',
            backdropFilter: 'blur(4px)', zIndex: 100,
            display: 'flex', alignItems: 'flex-start', justifyContent: 'center', paddingTop: '10vh'
          }}
        >
          <div
            onClick={e => e.stopPropagation()}
            style={{
              width: '100%', maxWidth: '620px', backgroundColor: 'white',
              borderRadius: '16px', overflow: 'hidden',
              boxShadow: '0 24px 48px rgba(15,23,42,0.28)', border: '1px solid #e2e8f0'
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', padding: '0.85rem 1rem', borderBottom: '1px solid #e2e8f0' }}>
              <Search size={18} color="#80082E" />
              <input
                ref={cmdInputRef}
                type="text"
                value={cmdQuery}
                onChange={e => setCmdQuery(e.target.value)}
                placeholder="Buscar #pedido, nombre/email de cliente, referencia o SKU..."
                style={{ flex: 1, border: 'none', outline: 'none', fontSize: '0.9rem', fontWeight: '600' }}
              />
              <button type="button" onClick={() => setCmdOpen(false)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#94a3b8' }}>
                <X size={18} />
              </button>
            </div>

            <div style={{ maxHeight: '380px', overflowY: 'auto', padding: '0.75rem 1rem', fontSize: '0.8rem' }}>
              {cmdLoading ? (
                <div style={{ color: '#64748b', padding: '1rem', textAlign: 'center' }}>Buscando en Brainer DB...</div>
              ) : cmdQuery.trim().length < 2 ? (
                <div style={{ color: '#64748b', padding: '0.75rem', fontSize: '0.76rem' }}>
                  Escribe al menos 2 caracteres para buscar pedidos, clientes, referencias o SKU.
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
                  {cmdResults.orders?.length > 0 && (
                    <div>
                      <div style={{ fontSize: '0.68rem', fontWeight: '900', color: '#64748b', textTransform: 'uppercase', marginBottom: '0.35rem' }}>
                        Pedidos Shopify ({cmdResults.orders.length})
                      </div>
                      {cmdResults.orders.map((o: any) => (
                        <button
                          key={o.id}
                          type="button"
                          onClick={() => { setCmdOpen(false); router.push(`/shop/orders?orderId=${o.id}`); }}
                          style={{
                            width: '100%', textAlign: 'left', padding: '0.5rem 0.65rem', borderRadius: '8px',
                            border: 'none', backgroundColor: '#f8fafc', marginBottom: '0.25rem',
                            display: 'flex', justifyContent: 'space-between', cursor: 'pointer'
                          }}
                        >
                          <span><strong>{o.order_number}</strong> — {`${o.customer_snapshot?.firstName || ''} ${o.customer_snapshot?.lastName || ''}`.trim() || o.customer_snapshot?.email || 'Cliente'}</span>
                          <span style={{ fontWeight: '800', color: '#80082E' }}>{o.currency} {Number(o.total_amount || 0).toLocaleString('es-CO')}</span>
                        </button>
                      ))}
                    </div>
                  )}

                  {cmdResults.products?.length > 0 && (
                    <div>
                      <div style={{ fontSize: '0.68rem', fontWeight: '900', color: '#64748b', textTransform: 'uppercase', marginBottom: '0.35rem' }}>
                        Referencias ERP ({cmdResults.products.length})
                      </div>
                      {cmdResults.products.map((p: any) => (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => { setCmdOpen(false); router.push('/shop/inventory'); }}
                          style={{
                            width: '100%', textAlign: 'left', padding: '0.5rem 0.65rem', borderRadius: '8px',
                            border: 'none', backgroundColor: '#f8fafc', marginBottom: '0.25rem',
                            display: 'flex', justifyContent: 'space-between', cursor: 'pointer'
                          }}
                        >
                          <span><strong>{p.codigo_referencia}</strong> — {p.nombre_producto}</span>
                          <span style={{ color: '#64748b' }}>COP ${Number(p.precio || 0).toLocaleString('es-CO')}</span>
                        </button>
                      ))}
                    </div>
                  )}

                  {cmdResults.variants?.length > 0 && (
                    <div>
                      <div style={{ fontSize: '0.68rem', fontWeight: '900', color: '#64748b', textTransform: 'uppercase', marginBottom: '0.35rem' }}>
                        Variantes Shopify ({cmdResults.variants.length})
                      </div>
                      {cmdResults.variants.map((v: any) => (
                        <button
                          key={v.id}
                          type="button"
                          onClick={() => { setCmdOpen(false); router.push('/shop/catalog'); }}
                          style={{
                            width: '100%', textAlign: 'left', padding: '0.5rem 0.65rem', borderRadius: '8px',
                            border: 'none', backgroundColor: '#f8fafc', marginBottom: '0.25rem',
                            display: 'flex', justifyContent: 'space-between', cursor: 'pointer'
                          }}
                        >
                          <span>SKU: <strong>{v.shopify_sku || '—'}</strong> • Cod: {v.shopify_barcode || '—'}</span>
                          <span style={{ fontWeight: '800' }}>{v.mapping_status}</span>
                        </button>
                      ))}
                    </div>
                  )}

                  {!cmdResults.orders?.length && !cmdResults.products?.length && !cmdResults.variants?.length && (
                    <div style={{ color: '#64748b', textAlign: 'center', padding: '1rem' }}>
                      Sin coincidencias para "{cmdQuery}".
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function StoreIcon(props: any) {
  return <ShoppingBag {...props} />;
}
