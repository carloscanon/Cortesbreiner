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
  X
} from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';

const allMenuItems = [
  { icon: LayoutDashboard, label: 'Dashboard', href: '/', module: 'dashboard' },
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
      <aside className={`sidebar ${mobileOpen ? 'sidebar-mobile-open' : ''}`}>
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
    </aside>
    </>
  );
}
