'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import { 
  LayoutDashboard, 
  Database, 
  Package, 
  Scissors, 
  Truck, 
  Settings, 
  HelpCircle, 
  LogOut,
  Layers,
  Factory,
  ShieldCheck,
  Calculator,
  DollarSign,
  CreditCard,
  Building2,
  Activity,
  AlertTriangle,
  ShoppingBag,
  History,
  X,
  Home,
  Palette,
  ShoppingCart,
  Store,
  BarChart3,
  Users,
  ChevronDown,
  ChevronUp,
  ChevronRight
} from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';

const allMenuItems = [
  { icon: LayoutDashboard, label: 'Dashboard', href: '/', module: 'dashboard' },
  { icon: BarChart3, label: 'Reporte Gerencial Ventas', href: '/analytics/monthly-sales', module: 'dashboard' },
  { icon: Scissors, label: 'Órdenes', href: '/orders', module: 'orders' },
  { icon: Layers, label: 'Mesa de Tendido', href: '/cutting', module: 'cutting' },
  { icon: Scissors, label: 'Proceso de Corte', href: '/corte', module: 'cutting' },
  { icon: Truck, label: 'Confección', href: '/sewing', module: 'sewing' },
  { icon: Package, label: 'Inventario General', href: '/inventory', module: 'inventory' },
  { icon: Building2, label: 'Inventario & Bodegas WMS', href: '/inventory-finished', module: 'inventory' },
  { icon: LayoutDashboard, label: 'Punto de Venta (POS)', href: '/pos', module: 'pos' },
  { icon: Database, label: 'Administración de Tiendas POS', href: '/store-admin', module: 'store_admin' },
  { icon: Calculator, label: 'Costos', href: '/costs', module: 'costs' },
  { icon: Layers, label: 'Seguimiento', href: '/tracking', module: 'tracking' },
  { icon: ShieldCheck, label: 'Calidad', href: '/quality', module: 'quality' },
  { icon: AlertTriangle, label: 'Bodega de Rechazos', href: '/inventory/rejections', module: 'quality' },
  { icon: CreditCard, label: 'Pagos Talleres', href: '/payments', module: 'payments' },
  { icon: DollarSign, label: 'Módulo Financiero', href: '/financial', module: 'financial' },
  { icon: ShoppingBag, label: 'Brainer Shop', href: '/shop', module: 'shop' },
  { icon: History, label: 'Históricos', href: '/history', module: 'inventory' },
];

const allBottomItems = [
  { icon: Activity, label: 'Central de Atención y Casos', href: '/service-desk', module: 'quality' },
  { icon: Settings, label: 'Ajustes', href: '/settings', module: 'settings' },
  { icon: ShieldCheck, label: 'Super Admin', href: '/super-admin', module: 'super_admin' },
  { icon: HelpCircle, label: 'Ayuda', href: '/help', module: 'help' },
];

export default function Sidebar() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { signOut, user, profile, config } = useAuth();
  const [allowedModules, setAllowedModules] = useState<string[]>([]);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [breiner2, setBreiner2] = useState(false);
  const [prodOpen, setProdOpen] = useState(true);
  const [menuCfg, setMenuCfg] = useState({ topOffset: 24, panelColor: '#480c42', panelOpacity: 0.56, imgBrightness: 1.38, logoSize: 78, logoBrightness: 1.35, logoHue: 0, logoTitle: 'Brainer', logoTag: 'ERP', logoSubtitle: 'Moda · Producción · Retail' });

  useEffect(() => {
    supabase
      .from('company_params')
      .select('name, value')
      .in('name', ['quality_modern_view', 'brainer2_menu_config'])
      .then(({ data }) => {
        const modern = data?.find((p: any) => p.name === 'quality_modern_view');
        setBreiner2(modern?.value === 'true');
        const cfg = data?.find((p: any) => p.name === 'brainer2_menu_config');
        if (cfg?.value) {
          try { setMenuCfg(prev => ({ ...prev, ...JSON.parse(cfg.value) })); } catch (e) {}
        }
      });
    const onSwitchChange = (e: Event) => setBreiner2(Boolean((e as CustomEvent<boolean>).detail));
    const onMenuCfgChange = (e: Event) => setMenuCfg(prev => ({ ...prev, ...((e as CustomEvent<any>).detail || {}) }));
    window.addEventListener('quality-modern-view-changed', onSwitchChange);
    window.addEventListener('brainer2-menu-config-changed', onMenuCfgChange);
    return () => {
      window.removeEventListener('quality-modern-view-changed', onSwitchChange);
      window.removeEventListener('brainer2-menu-config-changed', onMenuCfgChange);
    };
  }, []);

  useEffect(() => {
    const handleToggle = () => setMobileOpen(prev => !prev);
    const handleClose = () => setMobileOpen(false);
    window.addEventListener('toggle-mobile-sidebar', handleToggle);
    window.addEventListener('close-mobile-sidebar', handleClose);
    return () => {
      window.removeEventListener('toggle-mobile-sidebar', handleToggle);
      window.removeEventListener('close-mobile-sidebar', handleClose);
    };
  }, []);

  useEffect(() => {
    setMobileOpen(false);
  }, [pathname, searchParams]);

  useEffect(() => {
    const fetchPermissions = async () => {
      if (profile?.role_id) {
        try {
          const { data: rolePerms } = await supabase
            .from('role_permissions')
            .select('permissions(module)')
            .eq('role_id', profile.role_id);

          if (rolePerms) {
            const modules = rolePerms.map((rp: any) => rp.permissions?.module).filter(Boolean);
            setAllowedModules(modules);
          }
        } catch (err) {
          console.error('Error fetching sidebar permissions:', err);
        }
      }
    };

    fetchPermissions();

    const handleRoleUpdate = () => {
      fetchPermissions();
    };
    window.addEventListener('roles-permissions-updated', handleRoleUpdate);
    window.addEventListener('storage', handleRoleUpdate);
    return () => {
      window.removeEventListener('roles-permissions-updated', handleRoleUpdate);
      window.removeEventListener('storage', handleRoleUpdate);
    };
  }, [profile]);

  const isTaller = profile?.roles?.name === 'Taller';
  const roleNameLower = profile?.roles?.name?.toLowerCase() || '';
  const isStrictPOS = (
    roleNameLower.includes('pos') || 
    roleNameLower.includes('post') || 
    roleNameLower.includes('punto') || 
    roleNameLower.includes('tienda') || 
    roleNameLower.includes('vendedor') || 
    roleNameLower.includes('cajero') ||
    !!user?.user_metadata?.pos_role_id
  ) && !allowedModules.some(m => ['payments', 'financial', 'orders', 'cutting', 'sewing', 'quality', 'inventory'].includes(m));

  const isSuperAdmin = roleNameLower.includes('super');
  const isShopUser = roleNameLower.includes('shop');

  const shopMenuItems = [
    { icon: ShoppingBag, label: 'Torre de Control', href: '/shop', module: 'shop' },
    { icon: Package, label: 'Pedidos Shopify', href: '/shop/orders', module: 'shop' },
    { icon: Layers, label: 'Catálogo', href: '/shop/catalog', module: 'shop' },
    { icon: Building2, label: 'Inventario Omnicanal', href: '/shop/inventory', module: 'shop' },
    { icon: Truck, label: 'Abastecimiento', href: '/shop/sourcing', module: 'shop' },
    { icon: ShieldCheck, label: 'Packing', href: '/shop/packing', module: 'shop' },
    { icon: Activity, label: 'Despachos', href: '/shop/shipping', module: 'shop' },
    { icon: Database, label: 'Conector Shopify', href: '/shop/integrations', module: 'shop' },
    { icon: Settings, label: 'Reglas', href: '/shop/settings', module: 'shop' },
  ];

  const tallerMenuItems = [
    { icon: LayoutDashboard, label: 'Dashboard', href: '/', module: 'dashboard' },
  { icon: BarChart3, label: 'Reporte Gerencial Ventas', href: '/analytics/monthly-sales', module: 'dashboard' },
    { icon: Scissors, label: 'Órdenes', href: '/?tab=orders', module: 'orders' },
    { icon: Truck, label: 'Entrega y Pagos', href: '/?tab=payments', module: 'sewing' },
  ];

  const posMenuItems = [
    { icon: LayoutDashboard, label: 'Punto de Venta (POS)', href: '/pos', module: 'pos' },
    { icon: Database, label: 'Inventario de Tienda', href: '/store-admin', module: 'store_admin' },
  ];

  const filteredMenuItems = isTaller
    ? tallerMenuItems
    : isStrictPOS
      ? posMenuItems
      : isShopUser
        ? shopMenuItems
        : isSuperAdmin
          ? allMenuItems
        : allMenuItems.filter(item => {
            if (item.module === 'shop') return false;
            if (item.module === 'inventory') {
              return allowedModules.includes('inventory') || allowedModules.includes('inventory_finished');
            }
            return allowedModules.includes(item.module) || item.module === 'dashboard';
          });

  const isPlatformAdmin = roleNameLower.includes('admin') || roleNameLower.includes('super');

  const filteredBottomItems = allBottomItems.filter(item => {
    if (item.module === 'super_admin') return isSuperAdmin;
    if (item.module === 'settings') return isPlatformAdmin;
    if (isTaller) return item.module === 'help';
    if (isSuperAdmin) return true;
    return allowedModules.includes(item.module) || item.module === 'help';
  });

  const logoUrl = config?.logo_url || '';
  const logoWidth = config?.logo_width || '150';
  const mobileAppImg = config?.mobile_app_image_url || '';

  const currentTab = searchParams.get('tab') || 'dashboard';

  if (pathname?.startsWith('/pos') || pathname?.startsWith('/scanner')) return null;

  return (
    <>
      {mobileOpen && (
        <div 
          className="sidebar-backdrop" 
          onClick={() => setMobileOpen(false)} 
        />
      )}
      <aside
        className={`sidebar ${mobileOpen ? 'sidebar-mobile-open' : ''}`}
        style={breiner2 ? {
          width: '285px',
          minWidth: '285px',
          padding: '0.9rem 0.45rem 3.8rem 6.2rem',
          position: 'relative',
          color: 'white',
          borderRight: '1px solid rgba(255,255,255,0.08)',
          boxShadow: '6px 0 32px rgba(24, 3, 18, 0.4)',
          overflow: 'hidden'
        } : undefined}
      >
        {breiner2 ? (
          <div style={{ display: 'flex', flexDirection: 'column', height: '100%', position: 'relative', zIndex: 1 }}>
            {/* Fondo vibrante sin opacidad oscura sobre el maniquí y metro */}
            <div style={{
              position: 'fixed',
              top: 0,
              left: 0,
              width: '285px',
              height: '100vh',
              backgroundImage: 'url(/images/brainer2-sidebar-atelier.jpg)',
              backgroundSize: 'cover',
              backgroundPosition: 'left center',
              filter: `brightness(${menuCfg.imgBrightness}) contrast(1.18) saturate(1.32)`,
              zIndex: -1,
              pointerEvents: 'none'
            }} />
            {/* Header Logo Brainer ERP */}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1.5rem', marginTop: '0.35rem', marginLeft: '-5.2rem' }}>
              <div style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                  <img
                    src="/images/brainer-2-logo.jpg"
                    alt="Brainer ERP 2.0"
                    style={{
                      width: `${menuCfg.logoSize || 78}px`,
                      height: `${menuCfg.logoSize || 78}px`,
                      objectFit: 'contain',
                      mixBlendMode: 'screen',
                      borderRadius: '12px',
                      flexShrink: 0,
                      filter: `brightness(${menuCfg.logoBrightness || 1.35}) contrast(1.18) saturate(1.25) hue-rotate(${menuCfg.logoHue || 0}deg) drop-shadow(0 4px 12px rgba(219, 39, 119, 0.45))`
                    }}
                  />
                  <div style={{ display: 'flex', flexDirection: 'column', lineHeight: 0.92 }}>
                    <span style={{ fontSize: '1.75rem', fontWeight: '800', color: 'white', letterSpacing: '-0.025em' }}>{menuCfg.logoTitle ?? 'Brainer'}</span>
                    <span style={{ fontSize: '0.82rem', fontWeight: '600', color: 'rgba(255,255,255,0.88)', letterSpacing: '0.14em', alignSelf: 'flex-end', marginTop: '3px' }}>{menuCfg.logoTag ?? 'ERP'}</span>
                  </div>
                </div>
                <span style={{ fontSize: '0.73rem', fontWeight: '500', color: 'rgba(255,255,255,0.88)', marginTop: '0.4rem', letterSpacing: '0.03em' }}>
                  {menuCfg.logoSubtitle ?? 'Moda · Producción · Retail'}
                </span>
              </div>
              <button
                type="button"
                className="sidebar-mobile-close-btn"
                onClick={() => setMobileOpen(false)}
                title="Cerrar menú"
                aria-label="Cerrar menú"
                style={{ color: 'white' }}
              >
                <X size={18} />
              </button>
            </div>

            {/* Panel flotante glassmorphic del menú */}
            <nav style={{
              flex: '0 0 auto',
              marginTop: `${menuCfg.topOffset}px`,
              maxHeight: `calc(100vh - ${120 + menuCfg.topOffset}px)`,
              overflowY: 'auto',
              backgroundColor: (() => {
                const hex = (menuCfg.panelColor || '#480c42').replace('#', '');
                const r = parseInt(hex.slice(0, 2), 16) || 72;
                const g = parseInt(hex.slice(2, 4), 16) || 12;
                const b = parseInt(hex.slice(4, 6), 16) || 66;
                return `rgba(${r}, ${g}, ${b}, ${menuCfg.panelOpacity})`;
              })(),
              backdropFilter: 'blur(10px)',
              borderRadius: '18px',
              border: '1px solid rgba(255, 255, 255, 0.2)',
              padding: '0.55rem 0.45rem',
              boxShadow: '0 14px 34px rgba(0, 0, 0, 0.35)',
              display: 'flex',
              flexDirection: 'column',
              gap: '0.18rem'
            }}>
              {[
                { icon: Home, label: 'Inicio', href: '/', module: 'dashboard', hasChevron: false },
                { icon: BarChart3, label: 'Informes Gerenciales', href: '/analytics/monthly-sales', module: 'dashboard', hasChevron: false },
                { icon: Palette, label: 'Diseño y Desarrollo', href: '/orders/design', module: 'orders', hasChevron: true },
              ].filter(it => isSuperAdmin || allowedModules.includes(it.module) || allowedModules.length === 0).map(item => {
                const active = pathname === item.href;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setMobileOpen(false)}
                    style={{
                      display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                      padding: '0.58rem 0.78rem', borderRadius: '12px',
                      textDecoration: 'none', fontSize: '0.82rem', fontWeight: active ? '700' : '500',
                      color: 'white',
                      background: active ? 'linear-gradient(90deg, #7e22ce 0%, #be185d 100%)' : 'transparent',
                      boxShadow: active ? '0 4px 14px rgba(190, 24, 93, 0.4), inset 0 0 0 1px rgba(255,255,255,0.22)' : 'none',
                      transition: 'all 0.16s ease'
                    }}
                  >
                    <span style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
                      <item.icon size={17} style={{ opacity: active ? 1 : 0.9, flexShrink: 0 }} />
                      <span>{item.label}</span>
                    </span>
                    {item.hasChevron && <ChevronDown size={14} style={{ opacity: 0.75 }} />}
                  </Link>
                );
              })}

              {/* Grupo Producción desplegable */}
              {(() => {
                const prodSubs = [
                  { label: 'Órdenes de Producción', href: '/orders', module: 'orders' },
                  { label: 'Planeación', href: '/cutting', module: 'cutting' },
                  { label: 'Corte y Confección', href: '/sewing', module: 'sewing' },
                  { label: 'Talleres y Satélites', href: '/tracking', module: 'tracking' },
                  { label: 'Control de Calidad', href: '/quality', module: 'quality' },
                  { label: 'Textile Intelligence', href: '/textile-intelligence', module: 'orders' },
                ].filter(it => isSuperAdmin || allowedModules.includes(it.module) || allowedModules.length === 0);

                if (prodSubs.length === 0) return null;
                const anyProdActive = prodSubs.some(s => pathname === s.href);
                return (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.18rem' }}>
                    <button
                      type="button"
                      onClick={() => setProdOpen(p => !p)}
                      style={{
                        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                        width: '100%', padding: '0.58rem 0.78rem', borderRadius: '12px',
                        border: 'none', cursor: 'pointer', fontSize: '0.82rem', fontWeight: '700',
                        color: 'white',
                        background: anyProdActive || prodOpen
                          ? 'linear-gradient(90deg, #db2777 0%, #581c87 100%)'
                          : 'transparent',
                        boxShadow: anyProdActive || prodOpen ? '0 4px 14px rgba(219, 39, 119, 0.35), inset 0 0 0 1px rgba(255,255,255,0.22)' : 'none'
                      }}
                    >
                      <span style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
                        <Scissors size={17} />
                        <span>Producción</span>
                      </span>
                      {prodOpen ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
                    </button>

                    {prodOpen && (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.14rem', paddingLeft: '0.75rem', marginTop: '0.12rem', marginBottom: '0.2rem' }}>
                        {prodSubs.map(sub => {
                          const subActive = pathname === sub.href;
                          return (
                            <Link
                              key={sub.href}
                              href={sub.href}
                              onClick={() => setMobileOpen(false)}
                              style={{
                                display: 'flex', alignItems: 'center', gap: '0.55rem',
                                padding: '0.46rem 0.75rem', borderRadius: '11px',
                                textDecoration: 'none', fontSize: '0.79rem',
                                fontWeight: subActive ? '700' : '500',
                                color: subActive ? 'white' : 'rgba(255,255,255,0.86)',
                                background: subActive ? 'linear-gradient(90deg, rgba(219, 39, 119, 0.85) 0%, rgba(131, 24, 67, 0.45) 100%)' : 'transparent',
                                boxShadow: subActive ? '0 3px 12px rgba(219, 39, 119, 0.35), inset 0 0 0 1px rgba(255,255,255,0.2)' : 'none',
                                transition: 'all 0.15s ease'
                              }}
                            >
                              <span style={{
                                width: '5px', height: '5px', borderRadius: '50%',
                                backgroundColor: subActive ? '#f9a8d4' : 'rgba(255,255,255,0.85)',
                                flexShrink: 0
                              }} />
                              <span>{sub.label}</span>
                            </Link>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })()}

              {[
                { icon: Package, label: 'Inventarios y WMS', href: '/inventory-finished', module: 'inventory' },
                { icon: ShoppingCart, label: 'Compras y Proveedores', href: '/inventory', module: 'inventory' },
                { icon: ShoppingBag, label: 'Ventas y Pedidos', href: '/store-admin', module: 'store_admin' },
                { icon: Store, label: 'POS y Retail', href: '/pos', module: 'pos' },
                { icon: Layers, label: 'E-Commerce (Shopify)', href: '/shop', module: 'shop' },
                { icon: DollarSign, label: 'Financiero', href: '/financial', module: 'financial' },
                { icon: History, label: 'Archivo', href: '/history', module: 'inventory' },
                { icon: Users, label: 'Administración', href: '/payments', module: 'payments' },
                { icon: Settings, label: 'Configuración', href: '/settings', module: 'settings' },
              ].filter(it => {
                if (isTaller || isStrictPOS || isShopUser) return false;
                if (isSuperAdmin) return true;
                return allowedModules.length === 0 || allowedModules.includes(it.module);
              }).map(item => {
                const active = pathname === item.href;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setMobileOpen(false)}
                    style={{
                      display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                      padding: '0.5rem 0.78rem', borderRadius: '11px',
                      textDecoration: 'none', fontSize: '0.8rem', fontWeight: active ? '700' : '500',
                      color: active ? 'white' : 'rgba(255,255,255,0.9)',
                      background: active ? 'linear-gradient(90deg, rgba(219, 39, 119, 0.85) 0%, rgba(157, 23, 77, 0.5) 100%)' : 'transparent',
                      boxShadow: active ? '0 3px 12px rgba(219, 39, 119, 0.3), inset 0 0 0 1px rgba(255,255,255,0.2)' : 'none',
                      transition: 'all 0.15s ease'
                    }}
                  >
                    <span style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
                      <item.icon size={16} style={{ opacity: 0.92, flexShrink: 0 }} />
                      <span>{item.label}</span>
                    </span>
                    <ChevronDown size={14} style={{ opacity: 0.7 }} />
                  </Link>
                );
              })}

              <button
                type="button"
                onClick={() => { setMobileOpen(false); signOut(); }}
                style={{
                  marginTop: '0.25rem',
                  display: 'flex', alignItems: 'center', gap: '0.65rem',
                  padding: '0.5rem 0.78rem', borderRadius: '11px',
                  border: 'none', background: 'transparent', cursor: 'pointer',
                  fontSize: '0.8rem', fontWeight: '600', color: '#fda4af'
                }}
              >
                <LogOut size={16} />
                <span>Cerrar Sesión</span>
              </button>
            </nav>
          </div>
        ) : (
        <>
        <div style={{ 
          marginBottom: '2rem', 
          display: 'flex', 
          alignItems: 'center', 
          justifyContent: 'space-between',
          minHeight: '70px',
          width: '100%',
          position: 'relative'
        }}>
          <div style={{ 
            flex: 1, 
            display: 'flex', 
            justifyContent: 'center',
            alignItems: 'center'
          }}>
            {logoUrl ? (
              <img 
                src={logoUrl} 
                alt="Logo" 
                style={{ 
                  maxWidth: '100%', 
                  maxHeight: '100px', 
                  width: `${logoWidth}px`,
                  height: 'auto', 
                  objectFit: 'contain',
                  transition: 'width 0.3s ease'
                }} 
              />
            ) : (
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                <div style={{ 
                  width: '40px', height: '40px', backgroundColor: 'var(--primary)', 
                  borderRadius: '8px', display: 'flex', alignItems: 'center', 
                  justifyContent: 'center', color: 'white', fontWeight: '700' 
                }}>B</div>
                <h2 style={{ fontSize: '1.25rem', color: 'var(--primary)', fontWeight: '700' }}>Breiner</h2>
              </div>
            )}
          </div>
          <button
            type="button"
            className="sidebar-mobile-close-btn"
            onClick={() => setMobileOpen(false)}
            title="Cerrar menú"
            aria-label="Cerrar menú"
          >
            <X size={18} />
          </button>
        </div>

      <nav style={{ flex: 1 }}>
        <p style={{ fontSize: '0.75rem', fontWeight: '600', color: 'var(--text-muted)', marginBottom: '1rem', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Menú</p>
        <ul style={{ listStyle: 'none', display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
          {filteredMenuItems.map((item) => {
            let isActive = false;
            if (isTaller) {
              if (item.module === 'dashboard' && currentTab === 'dashboard') isActive = true;
              else if (item.module === 'orders' && currentTab === 'orders') isActive = true;
              else if (item.module === 'sewing' && currentTab === 'payments') isActive = true;
            } else {
              isActive = pathname === item.href;
            }
            return (
              <li key={item.label}>
                <Link 
                  href={item.href}
                  onClick={() => setMobileOpen(false)}
                  className="btn"
                  style={{ 
                    width: '100%', 
                    justifyContent: 'flex-start',
                    background: isActive ? 'linear-gradient(135deg, #80082E, #D81B60)' : 'transparent',
                    color: isActive ? 'white' : 'var(--text)',
                    padding: '0.75rem 1rem',
                    transition: 'all 0.2s ease',
                  }}
                  onMouseEnter={e => {
                    if (!isActive) {
                      e.currentTarget.style.backgroundColor = 'rgba(128,8,46,0.06)';
                      e.currentTarget.style.color = '#80082E';
                    }
                  }}
                  onMouseLeave={e => {
                    if (!isActive) {
                      e.currentTarget.style.backgroundColor = 'transparent';
                      e.currentTarget.style.color = 'var(--text)';
                    }
                  }}
                >
                  <item.icon size={20} style={{ color: isActive ? 'white' : '#80082E' }} />
                  {item.label}
                </Link>
              </li>
            );
          })}
        </ul>

        <p style={{ fontSize: '0.75rem', fontWeight: '600', color: 'var(--text-muted)', margin: '2rem 0 1rem 0', textTransform: 'uppercase', letterSpacing: '0.05em' }}>General</p>
        <ul style={{ listStyle: 'none', display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
          {filteredBottomItems.map((item) => (
            <li key={item.label}>
              <Link 
                href={item.href}
                onClick={() => setMobileOpen(false)}
                className="btn"
                style={{ 
                  width: '100%', 
                  justifyContent: 'flex-start',
                  color: 'var(--text)',
                  padding: '0.75rem 1rem'
                }}
              >
                <item.icon size={20} />
                {item.label}
              </Link>
            </li>
          ))}
          <li>
            <button 
              onClick={() => { setMobileOpen(false); signOut(); }}
              className="btn"
              style={{ 
                width: '100%', 
                justifyContent: 'flex-start',
                color: '#ef4444',
                padding: '0.75rem 1rem'
              }}
            >
              <LogOut size={20} />
              Cerrar Sesión
            </button>
          </li>
        </ul>
      </nav>

      <div className="card" style={{ 
        marginTop: '2rem', 
        padding: '1.25rem', 
        backgroundColor: 'var(--primary)', 
        color: 'white', 
        border: 'none',
        position: 'relative',
        overflow: 'hidden',
        minHeight: '160px',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'flex-end'
      }}>
        {mobileAppImg && (
          <div style={{ 
            position: 'absolute', 
            top: 0, 
            left: 0, 
            right: 0, 
            bottom: 0, 
            opacity: 0.3,
            zIndex: 0
          }}>
            <img src={mobileAppImg} alt="App" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
          </div>
        )}
        <div style={{ position: 'relative', zIndex: 1 }}>
          <p style={{ fontSize: '0.875rem', fontWeight: '700', marginBottom: '0.25rem' }}>App Móvil</p>
          <p style={{ fontSize: '0.75rem', opacity: 0.9, marginBottom: '1rem', lineHeight: '1.4' }}>Gestiona tu producción desde cualquier lugar.</p>
          <button className="btn" style={{ 
            width: '100%', 
            backgroundColor: 'white', 
            color: 'var(--primary)', 
            fontSize: '0.75rem',
            fontWeight: '700',
            border: 'none'
          }}>Descargar Ahora</button>
        </div>
      </div>
      <div className="card" style={{ 
        marginTop: '2rem', 
        padding: '1.25rem', 
        backgroundColor: 'var(--primary)', 
        color: 'white', 
        border: 'none',
        position: 'relative',
        overflow: 'hidden',
        minHeight: '160px',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'flex-end'
      }}>
        {mobileAppImg && (
          <div style={{ 
            position: 'absolute', 
            top: 0, 
            left: 0, 
            right: 0, 
            bottom: 0, 
            opacity: 0.3,
            zIndex: 0
          }}>
            <img src={mobileAppImg} alt="App" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
          </div>
        )}
        <div style={{ position: 'relative', zIndex: 1 }}>
          <p style={{ fontSize: '0.875rem', fontWeight: '700', marginBottom: '0.25rem' }}>App Móvil</p>
          <p style={{ fontSize: '0.75rem', opacity: 0.9, marginBottom: '1rem', lineHeight: '1.4' }}>Gestiona tu producción desde cualquier lugar.</p>
          <button className="btn" style={{ 
            width: '100%', 
            backgroundColor: 'white', 
            color: 'var(--primary)', 
            fontSize: '0.75rem',
            fontWeight: '700',
            border: 'none'
          }}>Descargar Ahora</button>
        </div>
      </div>
      </>
      )}
    </aside>
    </>
  );
}
