'use client';

import { useEffect, useMemo, useState } from 'react';
import {
  ClipboardList,
  RefreshCw,
  CheckCircle2,
  Package,
  Search,
  QrCode,
  Warehouse,
  AlertTriangle,
  Shirt,
  ChevronRight,
  Layers,
  Zap,
} from 'lucide-react';

const PALETTE = {
  bg: '#F4F7FB',
  surface: '#FFFFFF',
  navy: '#14264A',
  blue: '#2563EB',
  violet: '#7257F5',
  cyan: '#06B6D4',
  success: '#0BA77A',
  warning: '#F59E0B',
  error: '#EF4444',
  text: '#172033',
  muted: '#64748B',
  border: '#E3E9F1',
};

export default function ShopAlistamientoPage() {
  const [orders, setOrders] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [selectedOrderId, setSelectedOrderId] = useState<string>('');
  const [searchQueue, setSearchQueue] = useState<string>('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'picking' | 'allocated'>('all');
  const [expertMode, setExpertMode] = useState<boolean>(false);
  const [expandedWhItemId, setExpandedWhItemId] = useState<string | null>(null);
  const [pickedQtyByItem, setPickedQtyByItem] = useState<Record<string, number>>({});
  const [scanBarcode, setScanBarcode] = useState<string>('');
  const [scanning, setScanning] = useState<boolean>(false);
  const [showConfirmModal, setShowConfirmModal] = useState<boolean>(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const load = async () => {
    setLoading(true);
    try {
      const [resPick, resAlloc] = await Promise.all([
        fetch('/api/shop/orders?status=picking&pageSize=100', { cache: 'no-store' }),
        fetch('/api/shop/orders?status=allocated&pageSize=100', { cache: 'no-store' }),
      ]);
      const [dPick, dAlloc] = await Promise.all([resPick.json(), resAlloc.json()]);
      const merged = [
        ...(dPick.ok ? dPick.orders || [] : []),
        ...(dAlloc.ok ? dAlloc.orders || [] : []),
      ];
      const unique = Array.from(new Map(merged.map((o: any) => [o.id, o])).values());
      const enriched = await Promise.all(
        unique.map(async (o: any) => {
          try {
            const detRes = await fetch(`/api/shop/orders/${o.id}`, { cache: 'no-store' });
            const det = await detRes.json();
            if (det.ok && det.order) {
              return { ...det.order, _warehouses: det.warehouses || [] };
            }
          } catch {}
          return o;
        })
      );
      setOrders(enriched);
      if (enriched.length > 0 && !enriched.some((o) => o.id === selectedOrderId)) {
        setSelectedOrderId(enriched[0].id);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const filteredQueue = useMemo(() => {
    const q = searchQueue.trim().toLowerCase();
    return orders.filter((o) => {
      if (statusFilter !== 'all' && o.operational_status !== statusFilter) return false;
      if (!q) return true;
      const num = String(o.order_number || '').toLowerCase();
      const cust = String(o.customer_name || `${o.customer_snapshot?.firstName || ''} ${o.customer_snapshot?.lastName || ''}`).toLowerCase();
      const itemsText = (o.shop_order_items || []).map((i: any) => `${i.title || ''} ${i.sku || ''}`).join(' ').toLowerCase();
      return num.includes(q) || cust.includes(q) || itemsText.includes(q);
    });
  }, [orders, searchQueue, statusFilter]);

  const activeOrder = useMemo(
    () => orders.find((o) => o.id === selectedOrderId) || filteredQueue[0] || null,
    [orders, selectedOrderId, filteredQueue]
  );

  const kpis = useMemo(() => {
    let pickingCount = 0;
    let allocatedCount = 0;
    let totalUnits = 0;
    let collectedUnits = 0;
    for (const o of orders) {
      if (o.operational_status === 'picking') pickingCount++;
      if (o.operational_status === 'allocated') allocatedCount++;
      for (const it of o.shop_order_items || []) {
        const req = Number(it.quantity || 1);
        totalUnits += req;
        collectedUnits += Math.min(req, Number(pickedQtyByItem[it.id] || 0));
      }
    }
    return { pickingCount, allocatedCount, totalUnits, collectedUnits };
  }, [orders, pickedQtyByItem]);

  const activeStats = useMemo(() => {
    if (!activeOrder) return { totalRefs: 0, doneRefs: 0, totalUnits: 0, collectedUnits: 0, pct: 0 };
    const items = activeOrder.shop_order_items || [];
    let totalUnits = 0;
    let collectedUnits = 0;
    let doneRefs = 0;
    for (const it of items) {
      const req = Number(it.quantity || 1);
      const got = Math.min(req, Number(pickedQtyByItem[it.id] || 0));
      totalUnits += req;
      collectedUnits += got;
      if (got >= req) doneRefs++;
    }
    const pct = totalUnits > 0 ? Math.round((collectedUnits / totalUnits) * 100) : 0;
    return { totalRefs: items.length, doneRefs, totalUnits, collectedUnits, pct };
  }, [activeOrder, pickedQtyByItem]);

  const handleChangeWarehouse = async (orderId: string, warehouseId: string, itemId?: string) => {
    setBusyId(orderId);
    setMsg(null);
    try {
      const res = await fetch(`/api/shop/orders/${orderId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ warehouseId, itemId, actor: 'Operador Alistamiento' }),
      });
      const data = await res.json();
      if (!data.ok) throw new Error(data.error || 'No se pudo cambiar la bodega');
      setMsg({ ok: true, text: `Origen actualizado a ${data.warehouse_name}.` });
      setExpandedWhItemId(null);
      await load();
    } catch (err: any) {
      setMsg({ ok: false, text: err.message });
    } finally {
      setBusyId(null);
    }
  };

  const singleWarehouseConcentration = useMemo(() => {
    const items = activeOrder?.shop_order_items || [];
    if (items.length === 0) return null;

    // Todos los ítems deben tener stock en al menos una bodega
    const allHaveAnyStock = items.every((it: any) =>
      (it.stock_by_warehouse || []).some((sw: any) => Number(sw.available || 0) > 0)
    );
    if (!allHaveAnyStock) return null;

    // 1. Si todos apuntan actualmente a la misma bodega activa y tienen stock allí
    const activeIds = new Set<string>();
    let activeName = '';
    let allActiveHaveStock = true;
    for (const it of items) {
      const currentAlloc = it.allocations?.[0];
      const whId = currentAlloc?.warehouse_id || it.default_warehouse_id || '';
      if (!whId) {
        allActiveHaveStock = false;
        break;
      }
      activeIds.add(whId);
      activeName = currentAlloc?.warehouse_name || it.default_warehouse_name || 'Bodega';
      const st = (it.stock_by_warehouse || []).find((s: any) => s.warehouse_id === whId);
      if (!st || Number(st.available || 0) <= 0) {
        allActiveHaveStock = false;
      }
    }
    if (allActiveHaveStock && activeIds.size === 1) {
      return { warehouseId: [...activeIds][0], warehouseName: activeName };
    }

    // 2. Buscar una única bodega que concentre stock para todas las referencias del pedido
    const candidateWarehouses = items[0]?.stock_by_warehouse || [];
    const fullMatch = candidateWarehouses.find((cand: any) =>
      items.every((it: any) => {
        const req = Number(it.quantity || 1);
        const found = (it.stock_by_warehouse || []).find((s: any) => s.warehouse_id === cand.warehouse_id);
        return Number(found?.available || 0) >= req;
      })
    );
    if (fullMatch) {
      return { warehouseId: fullMatch.warehouse_id, warehouseName: fullMatch.warehouse_name };
    }

    const partialMatch = candidateWarehouses.find((cand: any) =>
      items.every((it: any) => {
        const found = (it.stock_by_warehouse || []).find((s: any) => s.warehouse_id === cand.warehouse_id);
        return Number(found?.available || 0) > 0;
      })
    );
    if (partialMatch) {
      return { warehouseId: partialMatch.warehouse_id, warehouseName: partialMatch.warehouse_name };
    }

    return null;
  }, [activeOrder]);

  const handleFulfillmentAction = async (
    orderId: string,
    action: 'send_to_production' | 'reserve_and_transfer' | 'reserve_and_transfer_all',
    item: any,
    warehouseId?: string
  ) => {
    setBusyId(orderId);
    setMsg(null);
    try {
      const res = await fetch(`/api/shop/orders/${orderId}/fulfillment-actions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action,
          itemId: item?.id,
          warehouseId,
          quantity: item ? Number(item.quantity || 1) : undefined,
        }),
      });
      const data = await res.json();
      if (!data.ok) throw new Error(data.error || 'Error ejecutando acción');
      setMsg({ ok: true, text: data.message });
      await load();
    } catch (err: any) {
      setMsg({ ok: false, text: err.message });
    } finally {
      setBusyId(null);
    }
  };

  const handleScanBarcode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeOrder || !scanBarcode.trim()) return;
    setScanning(true);
    setMsg(null);
    try {
      const res = await fetch(`/api/shop/packing/${activeOrder.id}/scan`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ barcode: scanBarcode.trim(), operatorName: 'Operador Alistamiento' }),
      });
      const data = await res.json();
      if (!data.ok) {
        setMsg({ ok: false, text: data.error || 'Código no válido para alistamiento.' });
        return;
      }
      const gRef = String(data.garment?.reference_name || '').toLowerCase();
      const matchedItem = (activeOrder.shop_order_items || []).find((it: any) => {
        const req = Number(it.quantity || 1);
        const got = Number(pickedQtyByItem[it.id] || 0);
        if (got >= req) return false;
        const t = String(it.title || '').toLowerCase();
        const erpName = String(it.erp_product?.nombre_producto || '').toLowerCase();
        return (erpName && gRef.includes(erpName.replace(/\s*premium\s*/gi, '').trim())) ||
          gRef.split(/[\s\-_]+/).some((w) => w.length >= 3 && t.includes(w));
      });
      if (matchedItem) {
        setPickedQtyByItem((prev) => ({
          ...prev,
          [matchedItem.id]: Math.min(Number(matchedItem.quantity || 1), Number(prev[matchedItem.id] || 0) + 1),
        }));
        setMsg({ ok: true, text: `✓ Recolectada: ${data.garment.reference_name} (${data.garment.color_name || ''} ${data.garment.size_code || ''})` });
      } else {
        setMsg({ ok: false, text: `Prenda escaneada (${data.garment?.reference_name}) no coincide con líneas pendientes del pedido.` });
      }
      setScanBarcode('');
    } finally {
      setScanning(false);
    }
  };

  const handleCompleteAlistamiento = async () => {
    if (!activeOrder) return;
    setBusyId(activeOrder.id);
    setMsg(null);
    try {
      const res = await fetch('/api/shop/orders/bulk', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'mark_packing', orderIds: [activeOrder.id] }),
      });
      const data = await res.json();
      if (!data.ok) throw new Error(data.error || 'No se pudo enviar a empaque');
      setMsg({ ok: true, text: `✓ Pedido ${activeOrder.order_number} alistado y enviado a Empaque.` });
      setShowConfirmModal(false);
      setOrders((prev) => prev.filter((o) => o.id !== activeOrder.id));
    } catch (err: any) {
      setMsg({ ok: false, text: err.message });
    } finally {
      setBusyId(null);
    }
  };

  const tabular: React.CSSProperties = { fontVariantNumeric: 'tabular-nums' };

  return (
    <div style={{ backgroundColor: PALETTE.bg, minHeight: '85vh', borderRadius: '18px', overflow: 'hidden', border: `1px solid ${PALETTE.border}`, display: 'flex', flexDirection: 'column', fontFamily: 'Inter, system-ui, sans-serif' }}>
      {/* 1. ENCABEZADO COMMAND CENTER (Colores del tema Shop #80082E) */}
      <div style={{ backgroundColor: '#FFFFFF', borderBottom: `2px solid #80082E`, padding: '1.15rem 1.5rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.85rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.95rem' }}>
          <div style={{ width: '46px', height: '46px', borderRadius: '12px', backgroundColor: '#80082E', display: 'flex', alignItems: 'center', justifyContent: 'center', boxShadow: '0 4px 12px rgba(128, 8, 46, 0.25)' }}>
            <ClipboardList size={24} color="#FFFFFF" />
          </div>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem', flexWrap: 'wrap' }}>
              <span style={{ fontSize: '0.72rem', fontWeight: 900, letterSpacing: '0.08em', color: '#80082E', textTransform: 'uppercase' }}>
                BRAINER WMS · FULFILLMENT COMMAND CENTER
              </span>
              <span style={{ fontSize: '0.72rem', fontWeight: 800, backgroundColor: '#FDF2F8', color: '#80082E', border: '1px solid #FBCFE8', padding: '2px 10px', borderRadius: '999px' }}>
                {orders.length} pedidos activos
              </span>
            </div>
            <h1 style={{ margin: '2px 0 2px', fontSize: '1.45rem', fontWeight: 950, color: '#0F172A', lineHeight: 1.15 }}>Alistamiento</h1>
            <p style={{ margin: 0, fontSize: '0.82rem', fontWeight: 600, color: '#475569' }}>
              Prepara cada pedido con precisión, trazabilidad y control de inventario multibodega.
            </p>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          <button
            type="button"
            onClick={() => setExpertMode((v) => !v)}
            style={{ backgroundColor: expertMode ? '#80082E' : '#F8FAFC', color: expertMode ? '#FFFFFF' : '#0F172A', border: `1px solid ${expertMode ? '#80082E' : '#CBD5E1'}`, borderRadius: '8px', padding: '0.5rem 0.9rem', fontSize: '0.76rem', fontWeight: 800, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}
          >
            <Zap size={14} /> {expertMode ? 'Modo Experto ON' : 'Modo Experto'}
          </button>
          <button
            type="button"
            onClick={load}
            disabled={loading}
            style={{ backgroundColor: '#0F172A', color: '#FFFFFF', border: 'none', borderRadius: '8px', padding: '0.5rem 0.95rem', fontSize: '0.76rem', fontWeight: 800, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}
          >
            <RefreshCw size={14} className={loading ? 'animate-spin' : ''} /> Actualizar
          </button>
        </div>
      </div>

      {/* 2. CENTRO DE INDICADORES KPI COMPACTO */}
      <div style={{ padding: '0.65rem 1.5rem 0', display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(175px, 1fr))', gap: '0.65rem' }}>
        {[
          { label: 'Pedidos por Alistar', value: kpis.allocatedCount, sub: 'Asignados listos', color: PALETTE.blue, icon: Layers, filter: 'allocated' as const },
          { label: 'En Alistamiento', value: kpis.pickingCount, sub: 'En proceso', color: PALETTE.violet, icon: ClipboardList, filter: 'picking' as const },
          { label: 'Unidades Pendientes', value: Math.max(0, kpis.totalUnits - kpis.collectedUnits), sub: `De ${kpis.totalUnits} totales`, color: PALETTE.warning, icon: Package, filter: 'all' as const },
          { label: 'Unidades Recolectadas', value: kpis.collectedUnits, sub: 'Verificadas', color: PALETTE.success, icon: CheckCircle2, filter: 'all' as const },
        ].map((k) => {
          const Icon = k.icon;
          return (
            <button
              key={k.label}
              type="button"
              onClick={() => setStatusFilter(k.filter)}
              style={{ textAlign: 'left', backgroundColor: PALETTE.surface, borderRadius: '12px', padding: '0.65rem 0.85rem', border: `1px solid ${PALETTE.border}`, cursor: 'pointer', display: 'flex', justifyContent: 'space-between', alignItems: 'center', boxShadow: '0 2px 6px rgba(20,38,74,0.03)' }}
            >
              <div>
                <div style={{ fontSize: '0.7rem', fontWeight: 700, color: PALETTE.muted }}>{k.label}</div>
                <div style={{ fontSize: '2.1rem', fontWeight: 950, color: PALETTE.text, lineHeight: 1.05, letterSpacing: '-0.03em', margin: '2px 0', ...tabular }}>{k.value}</div>
                <div style={{ fontSize: '0.66rem', color: PALETTE.muted }}>{k.sub}</div>
              </div>
              <div style={{ width: '32px', height: '32px', borderRadius: '9px', backgroundColor: `${k.color}15`, color: k.color, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <Icon size={16} />
              </div>
            </button>
          );
        })}
      </div>

      {msg && (
        <div style={{ margin: '0.85rem 1.5rem 0', padding: '0.65rem 1rem', borderRadius: '10px', fontSize: '0.78rem', fontWeight: 700, backgroundColor: msg.ok ? '#ECFDF5' : '#FEF2F2', color: msg.ok ? '#065F46' : '#991B1B', border: `1px solid ${msg.ok ? '#A7F3D0' : '#FECACA'}` }}>
          {msg.text}
        </div>
      )}

      {/* 3. WORKSPACE 3 COLUMNAS */}
      <div style={{ padding: '1rem 1.5rem 1.5rem', display: 'grid', gridTemplateColumns: 'minmax(250px, 0.9fr) minmax(420px, 1.85fr) minmax(260px, 0.9fr)', gap: '1rem', alignItems: 'start', flex: 1 }}>
        {/* COLUMNA IZQUIERDA: COLA INTELIGENTE */}
        <div style={{ backgroundColor: PALETTE.surface, borderRadius: '14px', border: `1px solid ${PALETTE.border}`, padding: '0.9rem', display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
          <div style={{ fontSize: '0.82rem', fontWeight: 800, color: PALETTE.navy }}>
            Cola de Alistamiento ({filteredQueue.length})
          </div>
          <div style={{ position: 'relative' }}>
            <Search size={14} style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)', color: PALETTE.muted }} />
            <input
              type="text"
              value={searchQueue}
              onChange={(e) => setSearchQueue(e.target.value)}
              placeholder="Buscar pedido, cliente o SKU..."
              style={{ width: '100%', padding: '0.45rem 0.6rem 0.45rem 2rem', borderRadius: '8px', border: `1px solid ${PALETTE.border}`, fontSize: '0.75rem' }}
            />
          </div>

          <div style={{ display: 'flex', gap: '0.35rem' }}>
            {(['all', 'picking', 'allocated'] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                style={{ flex: 1, padding: '0.35rem', borderRadius: '7px', fontSize: '0.68rem', fontWeight: 700, cursor: 'pointer', border: `1px solid ${statusFilter === st ? PALETTE.blue : PALETTE.border}`, backgroundColor: statusFilter === st ? '#EFF6FF' : '#F8FAFC', color: statusFilter === st ? PALETTE.blue : PALETTE.muted }}
              >
                {st === 'all' ? 'Todos' : st === 'picking' ? 'Alistando' : 'Asignados'}
              </button>
            ))}
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', maxHeight: '520px', overflowY: 'auto' }}>
            {filteredQueue.length === 0 ? (
              <div style={{ padding: '1.5rem 0.5rem', textAlign: 'center', fontSize: '0.76rem', color: PALETTE.muted }}>
                {loading ? 'Cargando pedidos...' : 'Todo al día. No hay pedidos pendientes.'}
              </div>
            ) : (
              filteredQueue.map((o) => {
                const isSelected = activeOrder?.id === o.id;
                const items = o.shop_order_items || [];
                const reqUds = items.reduce((s: number, it: any) => s + Number(it.quantity || 1), 0);
                const gotUds = items.reduce((s: number, it: any) => s + Math.min(Number(it.quantity || 1), Number(pickedQtyByItem[it.id] || 0)), 0);
                const pct = reqUds > 0 ? Math.round((gotUds / reqUds) * 100) : 0;
                const cust = o.customer_name || `${o.customer_snapshot?.firstName || ''} ${o.customer_snapshot?.lastName || ''}`.trim() || 'Cliente Shopify';
                return (
                  <button
                    key={o.id}
                    type="button"
                    onClick={() => setSelectedOrderId(o.id)}
                    style={{
                      textAlign: 'left',
                      padding: '0.75rem',
                      borderRadius: '10px',
                      border: `1.5px solid ${isSelected ? PALETTE.blue : PALETTE.border}`,
                      backgroundColor: isSelected ? '#EFF6FF' : '#F8FAFC',
                      cursor: 'pointer',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '0.35rem',
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <strong style={{ fontSize: '0.88rem', color: PALETTE.navy }}>{o.order_number}</strong>
                      <span style={{ fontSize: '0.64rem', fontWeight: 800, padding: '2px 7px', borderRadius: '999px', backgroundColor: o.operational_status === 'picking' ? '#F5F3FF' : '#E0F2FE', color: o.operational_status === 'picking' ? '#6D28D9' : '#0369A1' }}>
                        {o.operational_status === 'picking' ? 'EN ALISTAMIENTO' : 'ASIGNADO'}
                      </span>
                    </div>
                    <div style={{ fontSize: '0.74rem', fontWeight: 600, color: PALETTE.text }}>{cust}</div>
                    <div style={{ fontSize: '0.68rem', color: PALETTE.muted, display: 'flex', justifyContent: 'space-between', ...tabular }}>
                      <span>{items.length} refs · {reqUds} uds</span>
                      <span style={{ fontWeight: 800, color: pct === 100 ? PALETTE.success : PALETTE.blue }}>{pct}%</span>
                    </div>
                    <div style={{ width: '100%', height: '5px', backgroundColor: '#E2E8F0', borderRadius: '999px', overflow: 'hidden' }}>
                      <div style={{ width: `${pct}%`, height: '100%', backgroundColor: pct === 100 ? PALETTE.success : PALETTE.blue, transition: 'width 0.2s ease' }} />
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* COLUMNA CENTRAL: ESTACIÓN DE ALISTAMIENTO */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.9rem' }}>
          {!activeOrder ? (
            <div style={{ backgroundColor: PALETTE.surface, borderRadius: '14px', border: `1px solid ${PALETTE.border}`, padding: '3rem 1.5rem', textAlign: 'center', color: PALETTE.muted }}>
              <ClipboardList size={36} style={{ margin: '0 auto 0.5rem', opacity: 0.4 }} />
              <div style={{ fontWeight: 800, color: PALETTE.text }}>Selecciona un pedido de la cola</div>
              <div style={{ fontSize: '0.78rem' }}>Aquí verás las prendas con fotografía, color, talla y bodega de origen.</div>
            </div>
          ) : (
            <>
              {/* Encabezado pedido activo + Escáner */}
              <div style={{ backgroundColor: PALETTE.surface, borderRadius: '14px', border: `1px solid ${PALETTE.border}`, padding: '1rem 1.15rem', display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem' }}>
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                      <h2 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 900, color: PALETTE.navy }}>Pedido {activeOrder.order_number}</h2>
                      <span style={{ fontSize: '0.7rem', fontWeight: 700, color: PALETTE.muted }}>
                        · {activeOrder.customer_name || `${activeOrder.customer_snapshot?.firstName || ''} ${activeOrder.customer_snapshot?.lastName || ''}`.trim() || 'Cliente'}
                        {activeOrder.shipping_city ? ` · ${activeOrder.shipping_city}` : ''}
                      </span>
                    </div>
                    <div style={{ fontSize: '0.74rem', color: PALETTE.muted, marginTop: '2px', ...tabular }}>
                      <strong>{activeStats.collectedUnits} de {activeStats.totalUnits}</strong> unidades recolectadas — <strong>{activeStats.pct}%</strong>
                    </div>
                  </div>
                  {singleWarehouseConcentration && (
                    <button
                      type="button"
                      disabled={busyId === activeOrder.id}
                      onClick={() =>
                        handleFulfillmentAction(
                          activeOrder.id,
                          'reserve_and_transfer_all',
                          null,
                          singleWarehouseConcentration.warehouseId
                        )
                      }
                      style={{
                        border: '1px solid #059669',
                        backgroundColor: '#059669',
                        color: '#FFFFFF',
                        borderRadius: '9px',
                        padding: '0.45rem 0.85rem',
                        fontSize: '0.74rem',
                        fontWeight: 800,
                        cursor: busyId === activeOrder.id ? 'not-allowed' : 'pointer',
                        opacity: busyId === activeOrder.id ? 0.65 : 1,
                        whiteSpace: 'nowrap',
                      }}
                    >
                      📦 Traslado General ({singleWarehouseConcentration.warehouseName})
                    </button>
                  )}
                </div>

                {/* Escáner de alta velocidad */}
                <form onSubmit={handleScanBarcode} style={{ display: 'flex', gap: '0.5rem' }}>
                  <div style={{ position: 'relative', flex: 1 }}>
                    <QrCode size={15} style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)', color: PALETTE.blue }} />
                    <input
                      type="text"
                      value={scanBarcode}
                      onChange={(e) => setScanBarcode(e.target.value)}
                      placeholder="Escanea código de barras de la prenda..."
                      style={{ width: '100%', padding: '0.55rem 0.75rem 0.55rem 2.1rem', borderRadius: '9px', border: `1.5px solid ${PALETTE.border}`, fontSize: '0.8rem', fontWeight: 600 }}
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={scanning || !scanBarcode.trim()}
                    style={{ backgroundColor: PALETTE.navy, color: '#fff', border: 'none', borderRadius: '9px', padding: '0.55rem 1.1rem', fontSize: '0.78rem', fontWeight: 800, cursor: 'pointer', opacity: scanning ? 0.6 : 1 }}
                  >
                    {scanning ? 'Validando...' : 'Escanear'}
                  </button>
                </form>
              </div>

              {/* Tarjetas de Producto Compactas (Vista Única) */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem' }}>
                {(activeOrder.shop_order_items || []).map((it: any) => {
                  const req = Number(it.quantity || 1);
                  const got = Math.min(req, Number(pickedQtyByItem[it.id] || 0));
                  const isDone = got >= req;
                  const currentAlloc = it.allocations?.[0];
                  const activeWhId = currentAlloc?.warehouse_id || it.default_warehouse_id || '';
                  const activeWhName = currentAlloc?.warehouse_name || it.default_warehouse_name || 'Bodega 101 Principal';
                  const activeStock = (it.stock_by_warehouse || []).find((s: any) => s.warehouse_id === activeWhId)?.available;
                  const totalStockAllWh = (it.stock_by_warehouse || []).reduce((s: number, w: any) => s + Number(w.available || 0), 0);
                  const isExpanded = expandedWhItemId === it.id;

                  return (
                    <div
                      key={it.id}
                      style={{
                        backgroundColor: PALETTE.surface,
                        borderRadius: '10px',
                        border: `1.5px solid ${isDone ? '#A7F3D0' : PALETTE.border}`,
                        padding: expertMode ? '0.45rem 0.65rem' : '0.55rem 0.8rem',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '0.45rem',
                        boxShadow: '0 1px 4px rgba(20,38,74,0.03)',
                      }}
                    >
                      <div style={{ display: 'flex', gap: '0.7rem', alignItems: 'center', flexWrap: 'wrap' }}>
                        {/* Foto compacta */}
                        {it.erp_product?.imagen_url ? (
                          <img
                            src={it.erp_product.imagen_url}
                            alt={it.title}
                            style={{ width: '44px', height: '44px', borderRadius: '8px', objectFit: 'cover', border: `1px solid ${PALETTE.border}`, flexShrink: 0 }}
                          />
                        ) : (
                          <div style={{ width: '44px', height: '44px', borderRadius: '8px', backgroundColor: '#F1F5F9', border: `1px solid ${PALETTE.border}`, display: 'flex', alignItems: 'center', justifyContent: 'center', color: PALETTE.muted, flexShrink: 0 }}>
                            <Shirt size={19} />
                          </div>
                        )}

                        {/* Info de Moda en 2 líneas compactas */}
                        <div style={{ flex: 1, minWidth: '200px' }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', flexWrap: 'wrap' }}>
                            <span style={{ fontSize: '0.84rem', fontWeight: 800, color: PALETTE.text }}>
                              {it.title || it.product_title || 'Prenda'}
                            </span>
                            {it.erp_color?.nombre_color && (
                              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.25rem', fontSize: '0.7rem', fontWeight: 700, color: PALETTE.text }}>
                                <span style={{ width: '10px', height: '10px', borderRadius: '999px', backgroundColor: it.erp_color?.hex_color || '#64748B', border: '1px solid rgba(0,0,0,0.15)' }} />
                                {it.erp_color.nombre_color}
                              </span>
                            )}
                            <span style={{ backgroundColor: '#EEF2FF', color: '#3730A3', padding: '0px 6px', borderRadius: '5px', fontSize: '0.68rem', fontWeight: 800 }}>
                              {it.erp_size?.codigo_talla || it.variant_title || 'Única'}
                            </span>
                            {it.sku && (
                              <span style={{ fontSize: '0.68rem', color: PALETTE.muted }}>
                                SKU: <code style={{ color: PALETTE.text, fontWeight: 700 }}>{it.sku}</code>
                              </span>
                            )}
                          </div>

                          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.5rem', marginTop: '0.2rem', fontSize: '0.7rem' }}>
                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.25rem', fontWeight: 700, color: PALETTE.navy }}>
                              <Warehouse size={12} color={PALETTE.blue} />
                              {activeWhName}
                              {typeof activeStock === 'number' && (
                                <span style={{ color: activeStock >= req ? PALETTE.success : PALETTE.warning, fontWeight: 800 }}>
                                  ({activeStock} uds)
                                </span>
                              )}
                            </span>
                            <button
                              type="button"
                              onClick={() => setExpandedWhItemId(isExpanded ? null : it.id)}
                              style={{ border: `1px solid ${PALETTE.border}`, backgroundColor: '#F8FAFC', color: PALETTE.blue, borderRadius: '5px', padding: '1px 6px', fontSize: '0.66rem', fontWeight: 700, cursor: 'pointer' }}
                            >
                              {isExpanded ? 'Ocultar' : 'Cambiar bodega'}
                            </button>
                            {totalStockAllWh <= 0 ? (
                              <button
                                type="button"
                                disabled={busyId === activeOrder.id}
                                onClick={() => handleFulfillmentAction(activeOrder.id, 'send_to_production', it)}
                                style={{ border: '1px solid #DC2626', backgroundColor: '#FEF2F2', color: '#B91C1C', borderRadius: '5px', padding: '2px 8px', fontSize: '0.68rem', fontWeight: 800, cursor: 'pointer' }}
                              >
                                🧵 Sin stock · Enviar a Confeccionar
                              </button>
                            ) : (
                              <>
                                <button
                                  type="button"
                                  disabled={busyId === activeOrder.id}
                                  onClick={() => handleFulfillmentAction(activeOrder.id, 'reserve_and_transfer', it, activeWhId)}
                                  style={{ border: '1px solid #A7F3D0', backgroundColor: '#ECFDF5', color: '#065F46', borderRadius: '5px', padding: '1px 7px', fontSize: '0.66rem', fontWeight: 800, cursor: 'pointer' }}
                                >
                                  📦 Apartar y Crear Traslado
                                </button>
                                {totalStockAllWh < req && (
                                  <button
                                    type="button"
                                    disabled={busyId === activeOrder.id}
                                    onClick={() =>
                                      handleFulfillmentAction(activeOrder.id, 'send_to_production', {
                                        ...it,
                                        quantity: req - totalStockAllWh,
                                      })
                                    }
                                    style={{ border: '1px solid #F59E0B', backgroundColor: '#FFFBEB', color: '#B45309', borderRadius: '5px', padding: '1px 7px', fontSize: '0.66rem', fontWeight: 800, cursor: 'pointer' }}
                                  >
                                    🧵 Enviar faltante ({req - totalStockAllWh}) a Confeccionar
                                  </button>
                                )}
                              </>
                            )}
                          </div>
                        </div>

                        {/* Estado + Stepper en línea */}
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem' }}>
                          <span style={{ fontSize: '0.62rem', fontWeight: 800, padding: '2px 7px', borderRadius: '999px', backgroundColor: isDone ? '#ECFDF5' : got > 0 ? '#EFF6FF' : '#FFFBEB', color: isDone ? PALETTE.success : got > 0 ? PALETTE.blue : '#B45309' }}>
                            {isDone ? 'LISTO' : got > 0 ? 'PARCIAL' : 'PENDIENTE'}
                          </span>
                          <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem', backgroundColor: '#F8FAFC', border: `1px solid ${PALETTE.border}`, borderRadius: '8px', padding: '0.15rem 0.3rem' }}>
                            <button
                              type="button"
                              onClick={() => setPickedQtyByItem((prev) => ({ ...prev, [it.id]: Math.max(0, got - 1) }))}
                              style={{ width: '22px', height: '22px', borderRadius: '5px', border: `1px solid ${PALETTE.border}`, backgroundColor: '#fff', fontWeight: 800, cursor: 'pointer', fontSize: '0.75rem' }}
                            >
                              −
                            </button>
                            <span style={{ minWidth: '38px', textAlign: 'center', fontWeight: 900, fontSize: '0.8rem', color: PALETTE.navy, ...tabular }}>
                              {got}/{req}
                            </span>
                            <button
                              type="button"
                              onClick={() => setPickedQtyByItem((prev) => ({ ...prev, [it.id]: Math.min(req, got + 1) }))}
                              style={{ width: '22px', height: '22px', borderRadius: '5px', border: 'none', backgroundColor: PALETTE.blue, color: '#fff', fontWeight: 800, cursor: 'pointer', fontSize: '0.75rem' }}
                            >
                              +
                            </button>
                          </div>
                        </div>
                      </div>

                      {/* Panel desplegable de bodegas disponibles */}
                      {isExpanded && (
                        <div style={{ borderTop: `1px solid ${PALETTE.border}`, paddingTop: '0.6rem', display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                          <div style={{ fontSize: '0.7rem', fontWeight: 800, color: PALETTE.muted }}>
                            Disponibilidad por bodega (clic para seleccionar origen):
                          </div>
                          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem' }}>
                            {(it.stock_by_warehouse || []).map((sw: any) => {
                              const isCurrent = activeWhId === sw.warehouse_id;
                              return (
                                <button
                                  key={sw.warehouse_id}
                                  type="button"
                                  disabled={busyId === activeOrder.id}
                                  onClick={() => handleChangeWarehouse(activeOrder.id, sw.warehouse_id, it.id)}
                                  style={{ padding: '0.35rem 0.65rem', borderRadius: '8px', fontSize: '0.72rem', fontWeight: 700, cursor: 'pointer', border: `1.5px solid ${isCurrent ? PALETTE.blue : PALETTE.border}`, backgroundColor: isCurrent ? '#EFF6FF' : '#FFFFFF', color: isCurrent ? PALETTE.blue : PALETTE.text }}
                                >
                                  {sw.warehouse_name}: <strong>{sw.available} uds</strong>
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </div>

        {/* COLUMNA DERECHA: CONTROL DE ALISTAMIENTO Y VALIDACIONES */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.9rem' }}>
          <div style={{ backgroundColor: PALETTE.surface, borderRadius: '14px', border: `1px solid ${PALETTE.border}`, padding: '1rem', display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
            <div style={{ fontSize: '0.82rem', fontWeight: 800, color: PALETTE.navy }}>Control de alistamiento</div>
            <div style={{ fontSize: '2rem', fontWeight: 950, color: activeStats.pct === 100 ? PALETTE.success : PALETTE.navy, lineHeight: 1, ...tabular }}>
              {activeStats.pct}% <span style={{ fontSize: '0.8rem', fontWeight: 700, color: PALETTE.muted }}>completado</span>
            </div>
            <div style={{ width: '100%', height: '8px', backgroundColor: '#E2E8F0', borderRadius: '999px', overflow: 'hidden' }}>
              <div style={{ width: `${activeStats.pct}%`, height: '100%', backgroundColor: activeStats.pct === 100 ? PALETTE.success : PALETTE.blue, transition: 'width 0.25s ease' }} />
            </div>
            <div style={{ fontSize: '0.74rem', color: PALETTE.muted, display: 'flex', flexDirection: 'column', gap: '0.35rem', borderTop: `1px solid ${PALETTE.border}`, paddingTop: '0.65rem', ...tabular }}>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span>Referencias completadas</span>
                <strong>{activeStats.doneRefs} / {activeStats.totalRefs}</strong>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span>Unidades recolectadas</span>
                <strong>{activeStats.collectedUnits} / {activeStats.totalUnits}</strong>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span>Unidades faltantes</span>
                <strong style={{ color: activeStats.totalUnits - activeStats.collectedUnits > 0 ? PALETTE.warning : PALETTE.success }}>
                  {Math.max(0, activeStats.totalUnits - activeStats.collectedUnits)}
                </strong>
              </div>
            </div>
          </div>

          {/* Validaciones del pedido */}
          <div style={{ backgroundColor: PALETTE.surface, borderRadius: '14px', border: `1px solid ${PALETTE.border}`, padding: '1rem', display: 'flex', flexDirection: 'column', gap: '0.55rem' }}>
            <div style={{ fontSize: '0.82rem', fontWeight: 800, color: PALETTE.navy }}>Validaciones del pedido</div>
            <div style={{ fontSize: '0.74rem', display: 'flex', alignItems: 'center', gap: '0.45rem', color: activeOrder ? PALETTE.success : PALETTE.muted, fontWeight: 600 }}>
              <span>{activeOrder ? '✓' : '○'}</span> Pedido activo seleccionado
            </div>
            <div style={{ fontSize: '0.74rem', display: 'flex', alignItems: 'center', gap: '0.45rem', color: PALETTE.success, fontWeight: 600 }}>
              <span>✓</span> Bodega origen asignada (101 Principal por defecto)
            </div>
            <div style={{ fontSize: '0.74rem', display: 'flex', alignItems: 'center', gap: '0.45rem', color: activeStats.pct === 100 && activeStats.totalUnits > 0 ? PALETTE.success : PALETTE.warning, fontWeight: 600 }}>
              <span>{activeStats.pct === 100 && activeStats.totalUnits > 0 ? '✓' : '○'}</span>
              {activeStats.pct === 100 && activeStats.totalUnits > 0 ? 'Todas las unidades recolectadas' : `Faltan ${Math.max(0, activeStats.totalUnits - activeStats.collectedUnits)} unidades`}
            </div>
          </div>

          {/* Acción hacia Empaque */}
          {activeOrder && (
            <button
              type="button"
              disabled={busyId === activeOrder.id}
              onClick={() => setShowConfirmModal(true)}
              style={{
                width: '100%',
                backgroundColor: activeStats.pct === 100 ? PALETTE.success : PALETTE.blue,
                color: '#FFFFFF',
                border: 'none',
                borderRadius: '12px',
                padding: '0.85rem 1rem',
                fontSize: '0.82rem',
                fontWeight: 800,
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '0.4rem',
                boxShadow: '0 4px 12px rgba(37, 99, 235, 0.22)',
              }}
            >
              <span>Finalizar alistamiento y enviar a empaque</span>
              <ChevronRight size={16} />
            </button>
          )}
        </div>
      </div>

      {/* Modal de Confirmación hacia Empaque */}
      {showConfirmModal && activeOrder && (
        <div style={{ position: 'fixed', inset: 0, zIndex: 9999, backgroundColor: 'rgba(20, 38, 74, 0.65)', backdropFilter: 'blur(4px)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '16px' }}>
          <div style={{ width: '100%', maxWidth: '430px', backgroundColor: '#FFFFFF', borderRadius: '16px', padding: '1.35rem', boxShadow: '0 24px 48px rgba(0,0,0,0.28)' }}>
            <h3 style={{ margin: '0 0 0.4rem', fontSize: '1.05rem', fontWeight: 800, color: PALETTE.navy }}>¿Finalizar el alistamiento?</h3>
            <p style={{ margin: '0 0 1rem', fontSize: '0.78rem', color: PALETTE.muted }}>
              El pedido <strong>{activeOrder.order_number}</strong> pasará a la etapa de Empaque.
            </p>
            {activeStats.pct < 100 && (
              <div style={{ marginBottom: '0.9rem', padding: '0.6rem 0.75rem', borderRadius: '8px', backgroundColor: '#FFFBEB', border: '1px solid #FDE68A', color: '#92400E', fontSize: '0.74rem', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                <AlertTriangle size={15} />
                <span>Aún tienes {activeStats.totalUnits - activeStats.collectedUnits} unidades sin confirmar en el stepper.</span>
              </div>
            )}
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
              <button type="button" onClick={() => setShowConfirmModal(false)} style={{ padding: '0.5rem 0.9rem', borderRadius: '8px', border: `1px solid ${PALETTE.border}`, backgroundColor: '#fff', fontSize: '0.76rem', fontWeight: 700, cursor: 'pointer' }}>
                Volver a revisar
              </button>
              <button type="button" disabled={busyId === activeOrder.id} onClick={handleCompleteAlistamiento} style={{ padding: '0.5rem 1rem', borderRadius: '8px', border: 'none', backgroundColor: PALETTE.success, color: '#fff', fontSize: '0.76rem', fontWeight: 800, cursor: 'pointer' }}>
                {busyId === activeOrder.id ? 'Enviando...' : 'Confirmar y enviar a empaque'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
