'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  RefreshCw, AlertTriangle, CheckCircle2, Database, Plug,
  ShoppingCart, Boxes, Factory, Send, ArrowUpRight, BookOpen, GitBranch, PackageCheck
} from 'lucide-react';

export default function BrainerShopDashboard() {
  const [loading, setLoading] = useState(true);
  const [health, setHealth] = useState<any>(null);

  const loadHealth = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/shop/health');
      const data = await res.json();
      setHealth(data);
    } catch {
      setHealth({ ok: false, error: 'Error al consultar /api/shop/health' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadHealth();
  }, []);

  const kpis = health?.kpis || {};

  const cards = [
    { label: 'Nuevos / Abastecimiento', value: kpis.newPending ?? 0, href: '/shop/orders', icon: ShoppingCart, accent: '#0ea5e9', bg: '#f0f9ff' },
    { label: 'Asignados / Picking', value: (kpis.allocated ?? 0) + (kpis.picking ?? 0), href: '/shop/picking', icon: Boxes, accent: '#8b5cf6', bg: '#f5f3ff' },
    { label: 'Pendientes Packing', value: kpis.packing ?? 0, href: '/shop/packing', icon: Factory, accent: '#f59e0b', bg: '#fffbeb' },
    { label: 'Listos / Despachados', value: (kpis.readyToShip ?? 0) + (kpis.shipped ?? 0), href: '/shop/shipping', icon: Send, accent: '#10b981', bg: '#ecfdf5' },
    { label: 'Excepciones / Errores', value: (kpis.exceptions ?? 0) + (kpis.unresolvedErrors ?? 0), href: '/shop/monitor', icon: AlertTriangle, accent: '#ef4444', bg: '#fef2f2' },
  ];

  const quickActions = [
    { title: 'Sincronizar Catálogo', desc: 'Homologar variantes Shopify con maestros ERP', href: '/shop/catalog', icon: BookOpen },
    { title: 'Importar Pedidos', desc: 'Consultar órdenes recientes desde Shopify', href: '/shop/orders', icon: ShoppingCart },
    { title: 'Motor de Abastecimiento', desc: 'Reservar stock y consolidar faltantes', href: '/shop/sourcing', icon: GitBranch },
    { title: 'Estación de Packing', desc: 'Validar prendas con lector de barras', href: '/shop/packing', icon: PackageCheck },
  ];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.15rem' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem' }}>
        <div>
          <h2 style={{ margin: 0, fontSize: '1.2rem', fontWeight: '900', color: '#0f172a' }}>
            Torre de Control — Ventas Online
          </h2>
          <p style={{ margin: '0.15rem 0 0', fontSize: '0.78rem', color: '#64748b' }}>
            Visibilidad omnicanal en tiempo real sobre pedidos, inventario, colas y despachos.
          </p>
        </div>
        <button
          type="button"
          onClick={loadHealth}
          disabled={loading}
          style={{
            display: 'inline-flex', alignItems: 'center', gap: '0.45rem',
            padding: '0.55rem 1.1rem', borderRadius: '10px', border: '1px solid #cbd5e1',
            backgroundColor: 'white', fontSize: '0.78rem', fontWeight: '800', cursor: 'pointer', color: '#0f172a',
            boxShadow: '0 2px 6px rgba(15,23,42,0.04)'
          }}
        >
          <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
          Actualizar
        </button>
      </div>

      {health && !health.migrated && (
        <div style={{
          padding: '1rem 1.25rem', borderRadius: '14px', backgroundColor: '#fffbeb',
          border: '1px solid #fde68a', color: '#92400e', display: 'flex', alignItems: 'center', gap: '0.75rem'
        }}>
          <Database size={20} />
          <div style={{ fontSize: '0.82rem' }}>
            <strong>Migración P0 pendiente:</strong> Ejecuta <code>supabase/migrations/20261203_brainer_shop_foundation.sql</code>.
          </div>
        </div>
      )}

      {health?.migrated && (
        <div style={{
          padding: '0.9rem 1.25rem', borderRadius: '14px', backgroundColor: 'white',
          border: '1px solid #e2e8f0', display: 'flex', alignItems: 'center', justifyContent: 'space-between',
          flexWrap: 'wrap', gap: '0.75rem', boxShadow: '0 2px 8px rgba(15,23,42,0.03)'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', fontSize: '0.82rem' }}>
            {health.connection?.status === 'connected' ? <CheckCircle2 size={18} color="#16a34a" /> : <Plug size={18} color="#64748b" />}
            <span>
              <strong>Tienda conectada:</strong>{' '}
              {health.connection ? `${health.connection.shop_domain} (${health.connection.status})` : 'Sin tienda configurada'}
            </span>
          </div>
          <Link href="/shop/integrations" style={{ display: 'inline-flex', alignItems: 'center', gap: '0.25rem', fontSize: '0.78rem', fontWeight: '800', color: '#80082E', textDecoration: 'none' }}>
            Conector Shopify <ArrowUpRight size={14} />
          </Link>
        </div>
      )}

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: '0.9rem' }}>
        {cards.map((c) => {
          const Icon = c.icon;
          return (
            <Link
              key={c.label}
              href={c.href}
              style={{
                backgroundColor: 'white', borderRadius: '16px', padding: '1.15rem 1.25rem',
                border: '1px solid #e2e8f0', textDecoration: 'none', color: '#0f172a',
                display: 'flex', flexDirection: 'column', gap: '0.65rem',
                boxShadow: '0 4px 12px rgba(15,23,42,0.04)'
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontSize: '0.75rem', fontWeight: '700', color: '#64748b' }}>{c.label}</span>
                <div style={{ backgroundColor: c.bg, padding: '0.45rem', borderRadius: '10px', display: 'flex' }}>
                  <Icon size={17} color={c.accent} />
                </div>
              </div>
              <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between' }}>
                <span style={{ fontSize: '1.75rem', fontWeight: '900', color: '#0f172a' }}>{c.value}</span>
                <ArrowUpRight size={15} color="#94a3b8" />
              </div>
            </Link>
          );
        })}
      </div>

      <div style={{ backgroundColor: 'white', borderRadius: '16px', padding: '1.25rem', border: '1px solid #e2e8f0', boxShadow: '0 4px 12px rgba(15,23,42,0.03)' }}>
        <h3 style={{ margin: '0 0 0.85rem', fontSize: '0.92rem', fontWeight: '900', color: '#0f172a' }}>
          Accesos Rápidos de Operación
        </h3>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '0.75rem' }}>
          {quickActions.map((qa) => {
            const Icon = qa.icon;
            return (
              <Link
                key={qa.title}
                href={qa.href}
                style={{
                  padding: '0.9rem 1rem', borderRadius: '12px', backgroundColor: '#f8fafc',
                  border: '1px solid #e2e8f0', textDecoration: 'none', color: '#0f172a',
                  display: 'flex', alignItems: 'flex-start', gap: '0.7rem'
                }}
              >
                <div style={{ backgroundColor: 'white', padding: '0.45rem', borderRadius: '10px', border: '1px solid #e2e8f0', display: 'flex' }}>
                  <Icon size={17} color="#80082E" />
                </div>
                <div>
                  <div style={{ fontSize: '0.82rem', fontWeight: '800' }}>{qa.title}</div>
                  <div style={{ fontSize: '0.72rem', color: '#64748b', marginTop: '0.15rem' }}>{qa.desc}</div>
                </div>
              </Link>
            );
          })}
        </div>
      </div>
    </div>
  );
}
