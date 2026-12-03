'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  LayoutDashboard, ShoppingCart, BookOpen, Boxes, GitBranch,
  ArrowLeftRight, Factory, ShieldCheck, ClipboardList, PackageCheck,
  Truck, Send, FileText, CreditCard, RotateCcw, Users, Plug,
  Activity, History, Settings, ShoppingBag, Sparkles, Globe
} from 'lucide-react';

const SHOP_NAV = [
  { href: '/shop', label: 'Torre de Control', icon: LayoutDashboard },
  { href: '/shop/orders', label: 'Pedidos', icon: ShoppingCart },
  { href: '/shop/catalog', label: 'Catálogo', icon: BookOpen },
  { href: '/shop/inventory', label: 'Inventario', icon: Boxes },
  { href: '/shop/sourcing', label: 'Abastecimiento', icon: GitBranch },
  { href: '/shop/transfers', label: 'Traslados', icon: ArrowLeftRight },
  { href: '/shop/production', label: 'Producción', icon: Factory },
  { href: '/shop/quality', label: 'Calidad', icon: ShieldCheck },
  { href: '/shop/picking', label: 'Picking', icon: ClipboardList },
  { href: '/shop/packing', label: 'Packing', icon: PackageCheck },
  { href: '/shop/carriers', label: 'Transportadoras', icon: Truck },
  { href: '/shop/shipping', label: 'Despachos', icon: Send },
  { href: '/shop/billing', label: 'Facturación', icon: FileText },
  { href: '/shop/payments', label: 'Pagos', icon: CreditCard },
  { href: '/shop/returns', label: 'Devoluciones', icon: RotateCcw },
  { href: '/shop/customers', label: 'Clientes', icon: Users },
  { href: '/shop/integrations', label: 'Shopify', icon: Plug },
  { href: '/shop/monitor', label: 'Monitor', icon: Activity },
  { href: '/shop/audit', label: 'Auditoría', icon: History },
  { href: '/shop/settings', label: 'Reglas', icon: Settings },
];

export default function ShopLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();

  return (
    <div style={{ minHeight: '100vh', background: 'linear-gradient(180deg, #f8fafc 0%, #f1f5f9 100%)', padding: '1.25rem 1.5rem' }}>
      <div style={{
        position: 'relative',
        overflow: 'hidden',
        background: 'linear-gradient(135deg, #0f172a 0%, #3b0718 52%, #80082E 100%)',
        borderRadius: '20px',
        padding: '1.35rem 1.5rem 1.1rem',
        color: 'white',
        marginBottom: '1.25rem',
        boxShadow: '0 20px 40px -15px rgba(128, 8, 46, 0.35)'
      }}>
        <div style={{
          position: 'absolute', top: '-40px', right: '-40px', width: '220px', height: '220px',
          borderRadius: '999px', background: 'radial-gradient(circle, rgba(255,255,255,0.14) 0%, transparent 70%)',
          pointerEvents: 'none'
        }} />

        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '1rem', marginBottom: '1rem', position: 'relative' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem' }}>
            <div style={{
              background: 'rgba(255,255,255,0.14)',
              backdropFilter: 'blur(8px)',
              border: '1px solid rgba(255,255,255,0.22)',
              padding: '0.65rem',
              borderRadius: '14px',
              display: 'flex'
            }}>
              <ShoppingBag size={24} />
            </div>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <h1 style={{ margin: 0, fontSize: '1.3rem', fontWeight: '900', letterSpacing: '0.02em' }}>
                  BRAINER SHOP
                </h1>
                <span style={{
                  display: 'inline-flex', alignItems: 'center', gap: '0.25rem',
                  fontSize: '0.66rem', fontWeight: '800', padding: '0.2rem 0.55rem',
                  borderRadius: '999px', backgroundColor: 'rgba(16, 185, 129, 0.22)',
                  border: '1px solid rgba(16, 185, 129, 0.45)', color: '#a7f3d0'
                }}>
                  <Sparkles size={11} /> E-COMMERCE HUB
                </span>
              </div>
              <p style={{ margin: '0.15rem 0 0', fontSize: '0.76rem', color: 'rgba(255,255,255,0.8)' }}>
                Canal Online Omnicanal • Sincronización Shopify • Operación en Tiempo Real
              </p>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
            <span style={{
              display: 'inline-flex', alignItems: 'center', gap: '0.35rem',
              fontSize: '0.72rem', fontWeight: '700',
              backgroundColor: 'rgba(255,255,255,0.12)',
              border: '1px solid rgba(255,255,255,0.18)',
              padding: '0.35rem 0.75rem',
              borderRadius: '999px'
            }}>
              <Globe size={13} /> 945748-3.myshopify.com
            </span>
          </div>
        </div>

        <div style={{ display: 'flex', gap: '0.4rem', overflowX: 'auto', paddingBottom: '0.25rem', position: 'relative' }}>
          {SHOP_NAV.map((item) => {
            const Icon = item.icon;
            const active = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.38rem',
                  padding: '0.45rem 0.85rem',
                  borderRadius: '10px',
                  fontSize: '0.74rem',
                  fontWeight: active ? '800' : '600',
                  whiteSpace: 'nowrap',
                  textDecoration: 'none',
                  backgroundColor: active ? 'white' : 'rgba(255,255,255,0.09)',
                  border: active ? '1px solid white' : '1px solid rgba(255,255,255,0.12)',
                  color: active ? '#80082E' : 'rgba(255,255,255,0.92)',
                  boxShadow: active ? '0 4px 12px rgba(0,0,0,0.15)' : 'none',
                  transition: 'all 0.15s ease'
                }}
              >
                <Icon size={14} />
                {item.label}
              </Link>
            );
          })}
        </div>
      </div>

      {children}
    </div>
  );
}
