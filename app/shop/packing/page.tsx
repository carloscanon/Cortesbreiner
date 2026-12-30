'use client';

import { useEffect, useState } from 'react';
import { PackageCheck, QrCode, CheckCircle2, Warehouse, RefreshCw } from 'lucide-react';

export default function ShopPackingPage() {
  const [orders, setOrders] = useState<any[]>([]);
  const [selectedOrderId, setSelectedOrderId] = useState('');
  const [orderDetail, setOrderDetail] = useState<any | null>(null);
  const [warehouses, setWarehouses] = useState<any[]>([]);
  const [scanEvents, setScanEvents] = useState<any[]>([]);
  const [selectedWarehouseId, setSelectedWarehouseId] = useState('');
  const [loadingOrder, setLoadingOrder] = useState(false);
  const [changingWh, setChangingWh] = useState(false);
  const [barcode, setBarcode] = useState('');
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    fetch('/api/shop/orders?status=packing&pageSize=100', { cache: 'no-store' })
      .then((r) => r.json())
      .then((d) => {
        if (d.ok) {
          const list = d.orders || [];
          setOrders(list);
          if (list.length > 0 && !selectedOrderId) {
            setSelectedOrderId(list[0].id);
          }
        }
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const loadOrderDetail = async (orderId: string) => {
    if (!orderId) {
      setOrderDetail(null);
      setScanEvents([]);
      return;
    }
    setLoadingOrder(true);
    try {
      const res = await fetch(`/api/shop/orders/${orderId}`);
      const d = await res.json();
      if (d.ok) {
        setOrderDetail(d.order);
        setWarehouses(d.warehouses || []);
        setScanEvents(d.scanEvents || []);
        const firstAllocWh = d.order?.shop_order_items?.[0]?.allocations?.[0]?.warehouse_id || '';
        setSelectedWarehouseId(firstAllocWh);
      }
    } finally {
      setLoadingOrder(false);
    }
  };

  useEffect(() => {
    loadOrderDetail(selectedOrderId);
  }, [selectedOrderId]);

  const handleChangeWarehouse = async (targetWhId: string, itemId?: string) => {
    if (!selectedOrderId || !targetWhId) return;
    setChangingWh(true);
    setMsg(null);
    try {
      const res = await fetch(`/api/shop/orders/${selectedOrderId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ warehouseId: targetWhId, itemId }),
      });
      const data = await res.json();
      if (data.ok) {
        setMsg({ ok: true, text: `Bodega de despacho actualizada a: ${data.warehouse_name}` });
        await loadOrderDetail(selectedOrderId);
      } else {
        setMsg({ ok: false, text: `Error: ${data.error}` });
      }
    } finally {
      setChangingWh(false);
    }
  };

  const handleScan = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedOrderId || !barcode.trim()) return;
    setMsg(null);
    const res = await fetch(`/api/shop/packing/${selectedOrderId}/scan`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ barcode: barcode.trim() }),
    });
    const data = await res.json();
    if (data.ok) {
      const whLabel = data.garment.warehouse_name ? ` · Bodega: ${data.garment.warehouse_name}` : '';
      setMsg({
        ok: true,
        text: `Escaneada: ${data.garment.reference_name} (${data.garment.color_name} / ${data.garment.size_code})${whLabel}`,
      });
      setBarcode('');
      loadOrderDetail(selectedOrderId);
    } else {
      setMsg({ ok: false, text: `Error: ${data.error}` });
    }
  };

  const handleClose = async () => {
    if (!selectedOrderId) return;
    const res = await fetch(`/api/shop/packing/${selectedOrderId}/close`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ allowPartial: false }),
    });
    const data = await res.json();
    setMsg({
      ok: Boolean(data.ok),
      text: data.ok ? `Packing cerrado (${data.scannedValid}/${data.requiredQty}).` : `Error: ${data.error}`,
    });
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
      <div style={{ backgroundColor: 'white', borderRadius: '12px', padding: '1.25rem', border: '1px solid #e2e8f0', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
          <PackageCheck size={20} color="#80082E" />
          <div>
            <h2 style={{ margin: 0, fontSize: '1.05rem', fontWeight: '900', color: '#0f172a' }}>Empacado y Correlación con Bodega</h2>
            <p style={{ margin: 0, fontSize: '0.75rem', color: '#64748b' }}>
              Revisa de qué bodega sale el pedido, consulta existencias reales por bodega y cambia la bodega si es necesario.
            </p>
          </div>
        </div>

        <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap', alignItems: 'center' }}>
          <select
            value={selectedOrderId}
            onChange={(e) => setSelectedOrderId(e.target.value)}
            style={{ padding: '0.5rem', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.8rem', minWidth: '250px' }}
          >
            <option value="">Selecciona un pedido...</option>
            {orders.map((o) => (
              <option key={o.id} value={o.id}>
                {o.order_number} ({o.operational_status})
              </option>
            ))}
          </select>

          <form onSubmit={handleScan} style={{ display: 'flex', gap: '0.5rem', flex: 1 }}>
            <input
              type="text"
              value={barcode}
              onChange={(e) => setBarcode(e.target.value)}
              placeholder="Escanea código de barras..."
              style={{ flex: 1, padding: '0.5rem 0.75rem', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.8rem' }}
            />
            <button
              type="submit"
              style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', padding: '0.5rem 1rem', borderRadius: '8px', border: 'none', backgroundColor: '#0f172a', color: 'white', fontSize: '0.78rem', fontWeight: '800', cursor: 'pointer' }}
            >
              <QrCode size={14} /> Escanear
            </button>
          </form>

          <button
            type="button"
            onClick={handleClose}
            style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', padding: '0.5rem 1rem', borderRadius: '8px', border: 'none', backgroundColor: '#80082E', color: 'white', fontSize: '0.78rem', fontWeight: '800', cursor: 'pointer' }}
          >
            <CheckCircle2 size={14} /> Cerrar Packing
          </button>
        </div>

        {msg && (
          <div
            style={{
              padding: '0.65rem 0.85rem',
              borderRadius: '8px',
              backgroundColor: msg.ok ? '#ecfdf5' : '#fef2f2',
              border: `1px solid ${msg.ok ? '#a7f3d0' : '#fecaca'}`,
              color: msg.ok ? '#065f46' : '#991b1b',
              fontSize: '0.78rem',
              fontWeight: '700',
            }}
          >
            {msg.text}
          </div>
        )}
      </div>

      {/* Detalle de bodegas y correlación de prendas */}
      {loadingOrder && (
        <div style={{ backgroundColor: 'white', borderRadius: '12px', padding: '1rem', border: '1px solid #e2e8f0', fontSize: '0.8rem', color: '#64748b' }}>
          Cargando correlación de bodegas e ítems del pedido...
        </div>
      )}

      {orderDetail && !loadingOrder && (
        <div style={{ backgroundColor: 'white', borderRadius: '12px', padding: '1.25rem', border: '1px solid #e2e8f0', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem', borderBottom: '1px solid #f1f5f9', paddingBottom: '0.75rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <Warehouse size={18} color="#4f46e5" />
              <div>
                <div style={{ fontSize: '0.9rem', fontWeight: '800', color: '#0f172a' }}>
                  Origen de Despacho — Pedido {orderDetail.order_number}
                </div>
                <div style={{ fontSize: '0.72rem', color: '#64748b' }}>
                  Cambia la bodega global del pedido o revisa el stock real de cada prenda por bodega.
                </div>
              </div>
            </div>

            <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
              <select
                value={selectedWarehouseId}
                onChange={(e) => setSelectedWarehouseId(e.target.value)}
                style={{ padding: '0.45rem 0.65rem', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.78rem', fontWeight: '700' }}
              >
                <option value="">Seleccionar bodega...</option>
                {warehouses.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.nombre_bodega || w.id}
                  </option>
                ))}
              </select>
              <button
                type="button"
                disabled={!selectedWarehouseId || changingWh}
                onClick={() => handleChangeWarehouse(selectedWarehouseId)}
                style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', padding: '0.48rem 0.85rem', borderRadius: '8px', border: 'none', backgroundColor: '#4f46e5', color: 'white', fontSize: '0.76rem', fontWeight: '800', cursor: 'pointer', opacity: !selectedWarehouseId || changingWh ? 0.5 : 1 }}
              >
                <RefreshCw size={13} /> {changingWh ? 'Cambiando...' : 'Cambiar Bodega'}
              </button>
            </div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
            {(orderDetail.shop_order_items || []).map((item: any) => {
              const currentAlloc = item.allocations?.[0];
              return (
                <div key={item.id} style={{ padding: '0.85rem', borderRadius: '10px', backgroundColor: '#f8fafc', border: '1px solid #e2e8f0', display: 'flex', flexDirection: 'column', gap: '0.45rem' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem' }}>
                    <div>
                      <span style={{ fontWeight: '800', fontSize: '0.85rem', color: '#0f172a' }}>{item.title}</span>
                      <span style={{ marginLeft: '0.5rem', fontSize: '0.72rem', color: '#64748b' }}>
                        {item.variant_title || 'Única'} · Cant: <strong>{item.quantity}</strong>
                      </span>
                    </div>
                    <span style={{ fontSize: '0.72rem', fontWeight: '800', padding: '0.2rem 0.6rem', borderRadius: '999px', backgroundColor: currentAlloc?.warehouse_name ? '#e0e7ff' : '#fef3c7', color: currentAlloc?.warehouse_name ? '#3730a3' : '#92400e' }}>
                      Sale de: {currentAlloc?.warehouse_name || 'Sin bodega asignada'}
                    </span>
                  </div>

                  {item.stock_by_warehouse?.length > 0 ? (
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem', alignItems: 'center' }}>
                      <span style={{ fontSize: '0.7rem', fontWeight: '700', color: '#475569' }}>Stock real en bodegas:</span>
                      {item.stock_by_warehouse.map((sw: any) => {
                        const isAssigned = currentAlloc?.warehouse_id === sw.warehouse_id;
                        return (
                          <button
                            key={sw.warehouse_id}
                            type="button"
                            onClick={() => handleChangeWarehouse(sw.warehouse_id, item.id)}
                            title="Clic para asignar esta bodega a este ítem"
                            style={{
                              fontSize: '0.7rem',
                              fontWeight: '700',
                              padding: '0.2rem 0.55rem',
                              borderRadius: '6px',
                              border: `1px solid ${isAssigned ? '#4f46e5' : '#cbd5e1'}`,
                              backgroundColor: isAssigned ? '#eef2ff' : 'white',
                              color: isAssigned ? '#3730a3' : '#334155',
                              cursor: 'pointer',
                            }}
                          >
                            {sw.warehouse_name}: <strong>{sw.available}</strong> uds
                          </button>
                        );
                      })}
                    </div>
                  ) : (
                    <div style={{ fontSize: '0.7rem', color: '#b45309' }}>
                      No se encontraron prendas aprobadas en bodegas para esta referencia (verifica homologación ERP).
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {scanEvents.length > 0 && (
            <div style={{ borderTop: '1px solid #f1f5f9', paddingTop: '0.75rem' }}>
              <div style={{ fontSize: '0.78rem', fontWeight: '800', color: '#0f172a', marginBottom: '0.4rem' }}>
                Últimos escaneos ({scanEvents.length})
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
                {scanEvents.slice(0, 8).map((ev: any) => (
                  <div key={ev.id} style={{ fontSize: '0.72rem', color: ev.is_valid ? '#065f46' : '#991b1b', display: 'flex', justifyContent: 'space-between' }}>
                    <span><code>{ev.barcode}</code> — {ev.is_valid ? 'Válido' : ev.error_reason}</span>
                    <span style={{ color: '#64748b' }}>{new Date(ev.scanned_at).toLocaleTimeString('es-CO')}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
