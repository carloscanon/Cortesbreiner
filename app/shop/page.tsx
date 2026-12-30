'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  RefreshCw, AlertTriangle, CheckCircle2, Database, Plug,
  ShoppingCart, Boxes, Factory, Send, BookOpen,
  GitBranch, PackageCheck, DollarSign, TrendingUp, ClipboardList,
  ArrowRight, ChevronRight, Eye, ShoppingBag, Clock, Zap, Bell,
  ShieldCheck, Layers
} from 'lucide-react';
import ColombiaSalesMap from '@/components/shop/ColombiaSalesMap';

const CACHE_KEY = 'brainer_shop_health_cache_v1';

const OP_STATUS_META: Record<string, { label: string; bg: string; color: string; dot: string }> = {
  new: { label: 'Nuevo', bg: '#eff6ff', color: '#1d4ed8', dot: '#3b82f6' },
  sourcing: { label: 'En abastecimiento', bg: '#fffbeb', color: '#b45309', dot: '#f59e0b' },
  allocated: { label: 'Asignado', bg: '#eef2ff', color: '#4338ca', dot: '#6366f1' },
  picking: { label: 'En alistamiento', bg: '#f5f3ff', color: '#6d28d9', dot: '#8b5cf6' },
  packing: { label: 'En empacado', bg: '#fdf2f8', color: '#be185d', dot: '#ec4899' },
  ready_to_ship: { label: 'Listo despacho', bg: '#f0fdfa', color: '#0f766e', dot: '#14b8a6' },
  shipped: { label: 'Despachado', bg: '#ecfdf5', color: '#047857', dot: '#10b981' },
  delivered: { label: 'Entregado', bg: '#f0fdf4', color: '#15803d', dot: '#22c55e' },
  cancelled: { label: 'Cancelado', bg: '#fef2f2', color: '#b91c1c', dot: '#ef4444' },
  exception: { label: 'Con novedad', bg: '#fef2f2', color: '#b91c1c', dot: '#ef4444' },
};

function MiniSparkline({ values, color }: { values: number[]; color: string }) {
  const pts = values.length > 1 ? values : [0, 0, 0, 0];
  const max = Math.max(1, ...pts);
  const w = 64;
  const h = 22;
  const coords = pts
    .map((v, i) => {
      const x = (i / (pts.length - 1)) * w;
      const y = h - (v / max) * (h - 4) - 2;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');
  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} style={{ overflow: 'visible', flexShrink: 0 }}>
      <polyline
        fill="none"
        stroke={color}
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        points={coords}
      />
    </svg>
  );
}

export default function BrainerShopDashboard() {
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [health, setHealth] = useState<any>(null);
  const [orderTab, setOrderTab] = useState<'all' | 'new' | 'in_progress' | 'ready' | 'shipped'>('all');
  const [ordersPage, setOrdersPage] = useState(1);
  const ORDERS_PER_PAGE = 10;

  const loadHealth = async (background = false) => {
    if (background) setRefreshing(true);
    else setLoading(true);
    try {
      const res = await fetch('/api/shop/health', { cache: 'no-store' });
      const data = await res.json();
      setHealth(data);
      try {
        sessionStorage.setItem(CACHE_KEY, JSON.stringify(data));
      } catch {}
    } catch {
      if (!health) setHealth({ ok: false, error: 'Error al consultar /api/shop/health' });
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    loadHealth(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const kpis = health?.kpis || {};
  const stages = kpis.stageCounts || {};
  const dailySeries: Array<{ date: string; label: string; count: number; revenue: number }> = kpis.dailySeries || [];
  const recentOrders: any[] = health?.recentOrders || [];
  const maxRevenue = Math.max(1, ...dailySeries.map(d => d.revenue));
  const sparkCounts = dailySeries.map(d => d.count);
  const sparkRevs = dailySeries.map(d => d.revenue);

  const todayDelta = kpis.yesterdayOrders > 0
    ? Math.round(((kpis.todayOrders - kpis.yesterdayOrders) / kpis.yesterdayOrders) * 100)
    : null;

  const inProgressCount =
    (stages.sourcing || 0) + (stages.allocated || 0) + (stages.picking || 0) + (stages.packing || 0);
  const dispatchedCount = (stages.shipped || 0) + (stages.delivered || 0);

  const pipeline = [
    { key: 'new', label: 'Nuevos', count: stages.new || 0, color: '#e11d48', bg: '#fff1f2', icon: ShoppingCart, href: '/shop/orders?status=new' },
    { key: 'sourcing', label: 'Abastecimiento', count: stages.sourcing || 0, color: '#0284c7', bg: '#f0f9ff', icon: GitBranch, href: '/shop/orders?status=sourcing' },
    { key: 'allocated', label: 'Asignados', count: stages.allocated || 0, color: '#4f46e5', bg: '#eef2ff', icon: Layers, href: '/shop/orders?status=allocated' },
    { key: 'picking', label: 'Alistamiento', count: stages.picking || 0, color: '#7c3aed', bg: '#f5f3ff', icon: ClipboardList, href: '/shop/orders?status=picking' },
    { key: 'packing', label: 'Empacado', count: stages.packing || 0, color: '#d97706', bg: '#fffbeb', icon: PackageCheck, href: '/shop/orders?status=packing' },
    { key: 'ready_to_ship', label: 'Listo Despacho', count: stages.ready_to_ship || 0, color: '#0d9488', bg: '#f0fdfa', icon: ShieldCheck, href: '/shop/orders?status=ready_to_ship' },
    { key: 'shipped', label: 'Despachados', count: stages.shipped || 0, color: '#16a34a', bg: '#f0fdf4', icon: Send, href: '/shop/orders?status=shipped' },
  ];

  const kpiCards = [
    {
      label: 'Pedidos hoy',
      value: `${kpis.todayOrders ?? 0}`,
      delta: todayDelta,
      href: '/shop/orders?datePreset=today',
      icon: ShoppingCart,
      accent: '#e11d48',
      bg: '#fff1f2',
      spark: sparkCounts
    },
    {
      label: 'En proceso',
      value: `${inProgressCount}`,
      delta: null,
      href: '/shop/orders?status=sourcing',
      icon: Boxes,
      accent: '#0284c7',
      bg: '#f0f9ff',
      spark: sparkCounts
    },
    {
      label: 'Por despachar',
      value: `${kpis.readyToShip ?? 0}`,
      delta: null,
      href: '/shop/orders?status=ready_to_ship',
      icon: PackageCheck,
      accent: '#d97706',
      bg: '#fffbeb',
      spark: sparkCounts
    },
    {
      label: 'Despachados',
      value: `${dispatchedCount}`,
      delta: null,
      href: '/shop/orders?status=shipped',
      icon: CheckCircle2,
      accent: '#16a34a',
      bg: '#f0fdf4',
      spark: sparkCounts
    },
    {
      label: 'Ventas del día',
      value: `COP $${Number(kpis.todayRevenue || 0).toLocaleString('es-CO')}`,
      delta: null,
      href: '/shop/orders?financial=paid',
      icon: DollarSign,
      accent: '#7c3aed',
      bg: '#f5f3ff',
      spark: sparkRevs
    }
  ];

  const filteredOrders = useMemo(() => {
    if (orderTab === 'all') return recentOrders;
    if (orderTab === 'new') return recentOrders.filter(o => o.operational_status === 'new');
    if (orderTab === 'in_progress') {
      return recentOrders.filter(o =>
        ['sourcing', 'allocated', 'picking', 'packing'].includes(o.operational_status)
      );
    }
    if (orderTab === 'ready') return recentOrders.filter(o => o.operational_status === 'ready_to_ship');
    return recentOrders.filter(o => ['shipped', 'delivered'].includes(o.operational_status));
  }, [recentOrders, orderTab]);

  const totalOrderPages = Math.max(1, Math.ceil(filteredOrders.length / ORDERS_PER_PAGE));
  const safeOrdersPage = Math.min(ordersPage, totalOrderPages);
  const paginatedOrders = useMemo(() => {
    const start = (safeOrdersPage - 1) * ORDERS_PER_PAGE;
    return filteredOrders.slice(start, start + ORDERS_PER_PAGE);
  }, [filteredOrders, safeOrdersPage]);

  const alerts = [
    {
      label: 'SKU sin homologar',
      count: kpis.pendingVariants || 0,
      href: '/shop/catalog',
      severity: 'high'
    },
    {
      label: 'Unidades en producción pendiente',
      count: kpis.productionPendingUnits || 0,
      href: '/shop/production',
      severity: 'medium'
    },
    {
      label: 'Errores operativos sin resolver',
      count: kpis.unresolvedErrors || 0,
      href: '/shop/integrations',
      severity: 'info'
    }
  ];
  const totalAlerts = alerts.reduce((acc, a) => acc + (a.count > 0 ? 1 : 0), 0);

  const lastSyncLabel = health?.lastOrderSyncedAt
    ? new Date(health.lastOrderSyncedAt).toLocaleString('es-CO', {
        timeZone: 'America/Bogota',
        hour: '2-digit',
        minute: '2-digit',
        day: '2-digit',
        month: 'short'
      })
    : 'Sin sincronizaciones';

  const isConnected = health?.connection?.status === 'connected';

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
      {/* Hero Banner */}
      <div
        style={{
          position: 'relative',
          overflow: 'hidden',
          borderRadius: '18px',
          padding: '1.4rem 1.65rem',
          background: 'linear-gradient(125deg, #6d0729 0%, #9d0b3d 55%, #d61f69 100%)',
          color: '#ffffff',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '1rem',
          boxShadow: '0 12px 28px rgba(157, 11, 61, 0.24)'
        }}
      >
        <div style={{ position: 'relative', zIndex: 1 }}>
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.74rem', fontWeight: '800', color: '#ffe4e6', marginBottom: '0.25rem', letterSpacing: '0.02em' }}>
            <ShoppingBag size={14} color="#ffe4e6" /> TORRE DE CONTROL
          </div>
          <h1 style={{ margin: 0, fontSize: '1.55rem', fontWeight: '900', letterSpacing: '-0.02em', color: '#ffffff' }}>
            Bienvenido a Brainer Shop
          </h1>
          <p style={{ margin: '0.25rem 0 0', fontSize: '0.8rem', color: 'rgba(255,255,255,0.92)', fontWeight: '500' }}>
            Gestiona tus pedidos online, inventario, abastecimiento, producción y despachos en un solo lugar.
          </p>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', flexWrap: 'wrap', position: 'relative', zIndex: 1 }}>
          <Link
            href="/shop/integrations"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.45rem',
              padding: '0.5rem 0.9rem',
              borderRadius: '999px',
              backgroundColor: 'rgba(255,255,255,0.14)',
              border: '1px solid rgba(255,255,255,0.22)',
              color: 'white',
              fontSize: '0.75rem',
              fontWeight: '800',
              textDecoration: 'none',
              backdropFilter: 'blur(6px)'
            }}
          >
            <span
              style={{
                width: '8px',
                height: '8px',
                borderRadius: '50%',
                backgroundColor: isConnected ? '#4ade80' : '#f87171'
              }}
            />
            {isConnected ? 'Shopify Conectado' : 'Shopify sin conectar'}
          </Link>

          <button
            type="button"
            onClick={() => loadHealth(true)}
            disabled={refreshing}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.5rem',
              padding: '0.45rem 0.95rem',
              borderRadius: '999px',
              backgroundColor: 'rgba(255,255,255,0.12)',
              border: '1px solid rgba(255,255,255,0.24)',
              color: 'white',
              fontSize: '0.72rem',
              fontWeight: '700',
              cursor: 'pointer',
              textAlign: 'left'
            }}
          >
            <RefreshCw size={14} className={refreshing ? 'animate-spin' : ''} />
            <span>
              <span style={{ display: 'block', opacity: 0.8, fontSize: '0.64rem' }}>Última sincronización</span>
              <span>{lastSyncLabel}</span>
            </span>
          </button>
        </div>
      </div>

      {health && !health.migrated && (
        <div
          style={{
            padding: '0.9rem 1.2rem',
            borderRadius: '12px',
            backgroundColor: '#fffbeb',
            border: '1px solid #fde68a',
            color: '#92400e',
            display: 'flex',
            alignItems: 'center',
            gap: '0.75rem',
            fontSize: '0.8rem'
          }}
        >
          <Database size={18} />
          <span>
            <strong>Migración pendiente:</strong> Ejecuta <code>supabase/migrations/20261203_brainer_shop_foundation.sql</code>.
          </span>
        </div>
      )}

      {/* Top 5 KPI Cards */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(185px, 1fr))', gap: '0.85rem' }}>
        {kpiCards.map(c => {
          const Icon = c.icon;
          return (
            <Link
              key={c.label}
              href={c.href}
              style={{
                backgroundColor: 'white',
                borderRadius: '16px',
                padding: '1rem 1.1rem',
                border: '1px solid #e2e8f0',
                textDecoration: 'none',
                color: '#0f172a',
                display: 'flex',
                flexDirection: 'column',
                gap: '0.5rem',
                boxShadow: '0 2px 10px rgba(15,23,42,0.03)',
                transition: 'transform 0.15s ease, box-shadow 0.15s ease'
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem' }}>
                <div style={{ backgroundColor: c.bg, padding: '0.45rem', borderRadius: '10px', display: 'flex' }}>
                  <Icon size={16} color={c.accent} />
                </div>
                <span style={{ fontSize: '0.76rem', fontWeight: '700', color: '#475569' }}>{c.label}</span>
              </div>
              <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', gap: '0.4rem' }}>
                <div>
                  <div style={{ fontSize: loading ? '1.35rem' : (String(c.value).length > 10 ? '1.95rem' : '2.45rem'), fontWeight: '950', color: '#0f172a', lineHeight: 1.05, letterSpacing: '-0.03em', fontVariantNumeric: 'tabular-nums' }}>
                    {loading ? '—' : c.value}
                  </div>
                  {c.delta !== null && (
                    <span
                      style={{
                        fontSize: '0.7rem',
                        fontWeight: '800',
                        color: c.delta >= 0 ? '#16a34a' : '#dc2626'
                      }}
                    >
                      {c.delta >= 0 ? `↑ +${c.delta}%` : `↓ ${c.delta}%`}
                    </span>
                  )}
                </div>
                <MiniSparkline values={c.spark} color={c.accent} />
              </div>
            </Link>
          );
        })}
      </div>

      {/* Main 2-column grid */}
      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) 330px', gap: '1rem', alignItems: 'start' }}>
        {/* Left Column: Pipeline + Recent Orders */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          {/* Flujo operativo de pedidos */}
          <div style={{ backgroundColor: 'white', borderRadius: '16px', padding: '1.15rem 1.25rem', border: '1px solid #e2e8f0' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.85rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <ShoppingCart size={16} color="#80082E" />
                <h2 style={{ margin: 0, fontSize: '0.92rem', fontWeight: '900', color: '#0f172a' }}>
                  Flujo operativo de pedidos
                </h2>
              </div>
              <span style={{ fontSize: '0.72rem', fontWeight: '700', color: '#64748b' }}>
                Total: {kpis.totalOrders ?? 0}
              </span>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(128px, 1fr))', gap: '0.75rem' }}>
              {pipeline.map((st) => {
                const Icon = st.icon;
                return (
                  <Link
                    key={st.key}
                    href={st.href}
                    style={{
                      padding: '1.1rem 0.85rem',
                      borderRadius: '14px',
                      backgroundColor: st.bg,
                      border: `1.5px solid ${st.color}25`,
                      textDecoration: 'none',
                      color: '#0f172a',
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                      textAlign: 'center',
                      gap: '0.4rem',
                      boxShadow: '0 2px 8px rgba(15,23,42,0.03)'
                    }}
                  >
                    <Icon size={22} color={st.color} />
                    <span style={{ fontSize: '0.78rem', fontWeight: '800', color: '#334155' }}>{st.label}</span>
                    <span style={{ fontSize: '2.05rem', fontWeight: '950', color: st.color, lineHeight: 1.05, letterSpacing: '-0.03em', fontVariantNumeric: 'tabular-nums' }}>
                      {st.count}
                    </span>
                  </Link>
                );
              })}
            </div>
          </div>

          {/* Pedidos recientes */}
          <div style={{ backgroundColor: 'white', borderRadius: '16px', padding: '1.15rem 1.25rem', border: '1px solid #e2e8f0' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.6rem', marginBottom: '0.8rem' }}>
              <h2 style={{ margin: 0, fontSize: '0.95rem', fontWeight: '900', color: '#0f172a' }}>
                Pedidos recientes
              </h2>
              <Link
                href="/shop/orders"
                style={{
                  fontSize: '0.74rem',
                  fontWeight: '800',
                  color: '#80082E',
                  textDecoration: 'none',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.25rem'
                }}
              >
                Ver todos <ArrowRight size={13} />
              </Link>
            </div>

            {/* Filter Pills */}
            <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap', marginBottom: '0.85rem' }}>
              {[
                { key: 'all', label: `Todos (${recentOrders.length})` },
                { key: 'new', label: `Nuevos (${stages.new || 0})` },
                { key: 'in_progress', label: `En proceso (${inProgressCount})` },
                { key: 'ready', label: `Por despachar (${kpis.readyToShip || 0})` },
                { key: 'shipped', label: `Despachados (${dispatchedCount})` }
              ].map(t => {
                const active = orderTab === t.key;
                return (
                  <button
                    key={t.key}
                    type="button"
                    onClick={() => { setOrderTab(t.key as any); setOrdersPage(1); }}
                    style={{
                      padding: '0.35rem 0.8rem',
                      borderRadius: '999px',
                      border: active ? 'none' : '1px solid #e2e8f0',
                      backgroundColor: active ? '#80082E' : '#f8fafc',
                      color: active ? 'white' : '#475569',
                      fontSize: '0.72rem',
                      fontWeight: '800',
                      cursor: 'pointer'
                    }}
                  >
                    {t.label}
                  </button>
                );
              })}
            </div>

            {/* Table */}
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.76rem' }}>
                <thead>
                  <tr style={{ borderBottom: '1px solid #e2e8f0', color: '#64748b', textAlign: 'left' }}>
                    <th style={{ padding: '0.5rem 0.4rem', fontWeight: '800' }}>Pedido</th>
                    <th style={{ padding: '0.5rem 0.4rem', fontWeight: '800' }}>Fecha</th>
                    <th style={{ padding: '0.5rem 0.4rem', fontWeight: '800' }}>Cliente</th>
                    <th style={{ padding: '0.5rem 0.4rem', fontWeight: '800' }}>Total</th>
                    <th style={{ padding: '0.5rem 0.4rem', fontWeight: '800' }}>Estado operativo</th>
                    <th style={{ padding: '0.5rem 0.4rem', fontWeight: '800', textAlign: 'right' }}>Acción</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredOrders.length === 0 ? (
                    <tr>
                      <td colSpan={6} style={{ padding: '1.75rem 1rem', textAlign: 'center', color: '#64748b' }}>
                        {loading ? (
                          'Cargando pedidos...'
                        ) : (
                          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.6rem' }}>
                            <span>No hay pedidos en esta categoría.</span>
                            {recentOrders.length === 0 && (
                              <Link
                                href="/shop/orders"
                                style={{
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: '0.35rem',
                                  padding: '0.45rem 0.9rem',
                                  borderRadius: '8px',
                                  backgroundColor: '#80082E',
                                  color: 'white',
                                  fontSize: '0.74rem',
                                  fontWeight: '800',
                                  textDecoration: 'none'
                                }}
                              >
                                <RefreshCw size={13} /> Ir a sincronizar pedidos de Shopify
                              </Link>
                            )}
                          </div>
                        )}
                      </td>
                    </tr>
                  ) : (
                    paginatedOrders.map(o => {
                      const st = OP_STATUS_META[o.operational_status || 'new'] || OP_STATUS_META.new;
                      const dateStr = o.placed_at
                        ? new Date(o.placed_at).toLocaleString('es-CO', {
                            timeZone: 'America/Bogota',
                            day: '2-digit',
                            month: 'short',
                            hour: '2-digit',
                            minute: '2-digit'
                          })
                        : '—';
                      return (
                        <tr key={o.id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                          <td style={{ padding: '0.6rem 0.4rem', fontWeight: '900', color: '#0f172a' }}>
                            #{o.order_number || o.id?.slice(0, 6)}
                          </td>
                          <td style={{ padding: '0.6rem 0.4rem', color: '#64748b', whiteSpace: 'nowrap' }}>{dateStr}</td>
                          <td style={{ padding: '0.6rem 0.4rem', fontWeight: '600', color: '#334155' }}>
                            {o.customer_name || 'Cliente Shopify'}
                          </td>
                          <td style={{ padding: '0.6rem 0.4rem', fontWeight: '800', color: '#0f172a', whiteSpace: 'nowrap' }}>
                            COP ${Number(o.total_amount || 0).toLocaleString('es-CO')}
                          </td>
                          <td style={{ padding: '0.6rem 0.4rem' }}>
                            <span
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '0.35rem',
                                padding: '0.2rem 0.55rem',
                                borderRadius: '999px',
                                backgroundColor: st.bg,
                                color: st.color,
                                fontSize: '0.69rem',
                                fontWeight: '800',
                                whiteSpace: 'nowrap'
                              }}
                            >
                              <span style={{ width: '6px', height: '6px', borderRadius: '50%', backgroundColor: st.dot }} />
                              {st.label}
                            </span>
                          </td>
                          <td style={{ padding: '0.6rem 0.4rem', textAlign: 'right' }}>
                            <Link
                              href={`/shop/orders?search=${encodeURIComponent(o.order_number || '')}`}
                              title="Ver pedido"
                              style={{ color: '#64748b', display: 'inline-flex', padding: '0.2rem' }}
                            >
                              <Eye size={15} />
                            </Link>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            {filteredOrders.length > 0 && (
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  flexWrap: 'wrap',
                  gap: '0.6rem',
                  marginTop: '0.85rem',
                  paddingTop: '0.75rem',
                  borderTop: '1px solid #f1f5f9',
                  fontSize: '0.73rem',
                  color: '#64748b'
                }}
              >
                <span style={{ fontWeight: '600' }}>
                  Mostrando{' '}
                  <strong style={{ color: '#0f172a' }}>
                    {(safeOrdersPage - 1) * ORDERS_PER_PAGE + 1}–{Math.min(safeOrdersPage * ORDERS_PER_PAGE, filteredOrders.length)}
                  </strong>{' '}
                  de <strong style={{ color: '#0f172a' }}>{filteredOrders.length}</strong> pedidos
                </span>
                {totalOrderPages > 1 && (
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                    <button
                      type="button"
                      disabled={safeOrdersPage <= 1}
                      onClick={() => setOrdersPage(p => Math.max(1, p - 1))}
                      style={{
                        padding: '0.32rem 0.7rem',
                        borderRadius: '8px',
                        border: '1px solid #e2e8f0',
                        backgroundColor: safeOrdersPage <= 1 ? '#f8fafc' : 'white',
                        color: safeOrdersPage <= 1 ? '#94a3b8' : '#334155',
                        fontSize: '0.72rem',
                        fontWeight: '700',
                        cursor: safeOrdersPage <= 1 ? 'not-allowed' : 'pointer'
                      }}
                    >
                      Anterior
                    </button>
                    <span style={{ fontWeight: '800', color: '#0f172a', padding: '0 0.25rem' }}>
                      {safeOrdersPage} / {totalOrderPages}
                    </span>
                    <button
                      type="button"
                      disabled={safeOrdersPage >= totalOrderPages}
                      onClick={() => setOrdersPage(p => Math.min(totalOrderPages, p + 1))}
                      style={{
                        padding: '0.32rem 0.7rem',
                        borderRadius: '8px',
                        border: '1px solid #80082E',
                        backgroundColor: safeOrdersPage >= totalOrderPages ? '#f8fafc' : '#80082E',
                        color: safeOrdersPage >= totalOrderPages ? '#94a3b8' : 'white',
                        borderColor: safeOrdersPage >= totalOrderPages ? '#e2e8f0' : '#80082E',
                        fontSize: '0.72rem',
                        fontWeight: '700',
                        cursor: safeOrdersPage >= totalOrderPages ? 'not-allowed' : 'pointer'
                      }}
                    >
                      Siguiente
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Alcance Nacional en Colombia */}
          <ColombiaSalesMap geoSummary={health?.geoSummary || []} />
        </div>

        {/* Right Sidebar: Alerts + Quick Actions + 7-Day Chart */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          {/* Alertas operativas */}
          <div style={{ backgroundColor: 'white', borderRadius: '16px', padding: '1.1rem 1.2rem', border: '1px solid #e2e8f0' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.7rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                <Bell size={16} color="#e11d48" />
                <h3 style={{ margin: 0, fontSize: '0.9rem', fontWeight: '900', color: '#0f172a' }}>Alertas operativas</h3>
              </div>
              {totalAlerts > 0 && (
                <span
                  style={{
                    backgroundColor: '#e11d48',
                    color: 'white',
                    fontSize: '0.68rem',
                    fontWeight: '900',
                    padding: '0.12rem 0.48rem',
                    borderRadius: '999px'
                  }}
                >
                  {totalAlerts}
                </span>
              )}
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem' }}>
              {alerts.map(a => (
                <Link
                  key={a.label}
                  href={a.href}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: '0.55rem 0.65rem',
                    borderRadius: '10px',
                    backgroundColor: '#f8fafc',
                    textDecoration: 'none',
                    color: '#334155',
                    fontSize: '0.75rem',
                    fontWeight: '700'
                  }}
                >
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem' }}>
                    <AlertTriangle size={14} color={a.count > 0 ? '#f59e0b' : '#94a3b8'} />
                    {a.label}
                  </span>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.2rem', fontWeight: '900', color: a.count > 0 ? '#dc2626' : '#64748b' }}>
                    {a.count} <ChevronRight size={14} />
                  </span>
                </Link>
              ))}
            </div>
          </div>

          {/* Rendimiento últimos 7 días */}
          <div style={{ backgroundColor: 'white', borderRadius: '16px', padding: '1.1rem 1.2rem', border: '1px solid #e2e8f0' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.85rem' }}>
              <div>
                <h3 style={{ margin: 0, fontSize: '0.9rem', fontWeight: '900', color: '#0f172a' }}>Rendimiento 7 días</h3>
                <p style={{ margin: '0.1rem 0 0', fontSize: '0.7rem', color: '#64748b' }}>Pedidos y ventas diarias (COP)</p>
              </div>
              <TrendingUp size={16} color="#80082E" />
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: '0.4rem', alignItems: 'end', height: '125px' }}>
              {dailySeries.map(d => {
                const pct = Math.max(8, Math.round((d.revenue / maxRevenue) * 100));
                return (
                  <div key={d.date} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.25rem', height: '100%', justifyContent: 'flex-end' }}>
                    <span style={{ fontSize: '0.64rem', fontWeight: '800', color: '#0f172a' }}>{d.count}</span>
                    <div
                      title={`${d.label}: ${d.count} pedidos • COP $${d.revenue.toLocaleString('es-CO')}`}
                      style={{
                        width: '100%',
                        maxWidth: '28px',
                        height: `${pct}%`,
                        borderRadius: '6px 6px 2px 2px',
                        background: d.count > 0 ? 'linear-gradient(180deg, #80082E 0%, #e11d48 100%)' : '#e2e8f0'
                      }}
                    />
                    <span style={{ fontSize: '0.6rem', color: '#64748b', fontWeight: '700', whiteSpace: 'nowrap' }}>{d.label}</span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Accesos rápidos */}
          <div style={{ backgroundColor: 'white', borderRadius: '16px', padding: '1.1rem 1.2rem', border: '1px solid #e2e8f0' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', marginBottom: '0.75rem' }}>
              <Zap size={16} color="#e11d48" />
              <h3 style={{ margin: 0, fontSize: '0.9rem', fontWeight: '900', color: '#0f172a' }}>Accesos rápidos</h3>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '0.55rem' }}>
              {[
                { title: 'Centro de Pedidos', href: '/shop/orders', icon: ShoppingCart, bg: '#fff1f2', color: '#e11d48' },
                { title: 'Abastecimiento', href: '/shop/sourcing', icon: GitBranch, bg: '#f0f9ff', color: '#0284c7' },
                { title: 'Estación Picking', href: '/shop/picking', icon: ClipboardList, bg: '#f5f3ff', color: '#7c3aed' },
                { title: 'Estación Packing', href: '/shop/packing', icon: PackageCheck, bg: '#ecfdf5', color: '#16a34a' },
                { title: 'Catálogo & SKU', href: '/shop/catalog', icon: BookOpen, bg: '#fffbeb', color: '#d97706' },
                { title: 'Despachos', href: '/shop/shipping', icon: Send, bg: '#f0fdfa', color: '#0d9488' }
              ].map(q => {
                const Icon = q.icon;
                return (
                  <Link
                    key={q.title}
                    href={q.href}
                    style={{
                      padding: '0.7rem 0.6rem',
                      borderRadius: '12px',
                      backgroundColor: q.bg,
                      textDecoration: 'none',
                      color: '#0f172a',
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                      textAlign: 'center',
                      gap: '0.35rem',
                      fontSize: '0.72rem',
                      fontWeight: '800'
                    }}
                  >
                    <Icon size={17} color={q.color} />
                    <span>{q.title}</span>
                  </Link>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
