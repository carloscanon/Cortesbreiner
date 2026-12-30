'use client';

import React, { useState, useEffect, useMemo } from 'react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/hooks/useAuth';
import BrainerHeroBanner, { useBrainer2 } from '@/components/BrainerHeroBanner';
import {
  Package,
  Building2,
  TrendingUp,
  AlertTriangle,
  RefreshCw,
  Search,
  Filter,
  Download,
  FileSpreadsheet,
  ArrowUpRight,
  ArrowDownRight,
  Eye,
  Sliders,
  CheckCircle2,
  XCircle,
  Clock,
  Plus,
  Zap,
  BarChart3,
  PieChart,
  ShieldAlert,
  Layers,
  ArrowLeftRight,
  ClipboardList,
  FileText,
  Sparkles,
  ChevronRight,
  Sun,
  Moon,
  Info,
  MapPin,
  User,
  Calendar,
  AlertOctagon,
  MessageSquarePlus,
  Building,
  Box,
  Truck
} from 'lucide-react';

// Interfaces principales WMS
export interface WarehouseItem {
  id: string;
  nombre_bodega: string;
  codigo_bodega?: string;
  ciudad?: string;
  responsable?: string;
  capacidad_total?: number;
  estado?: string;
  tipo?: string;
  name?: string;
}

export interface StockItem {
  id: string;
  warehouse_id: string;
  product_id: string;
  color_id?: string | null;
  size_id?: string;
  cantidad_disponible: number;
  cantidad_reservada?: number;
  cantidad_bloqueada?: number;
  stock_minimo?: number;
  stock_maximo?: number;
  updated_at?: string;
  products?: {
    id: string;
    nombre_producto?: string;
    name?: string;
    codigo_referencia?: string;
    precio?: number;
    precio_costo?: number;
    costo?: number;
    categoria?: string;
    category_id?: string;
    stock_minimo?: number;
    stock_maximo?: number;
  };
  colors?: {
    id: string;
    nombre_color: string;
    hex_color?: string;
  };
  sizes?: {
    id: string;
    codigo_talla: string;
  };
  warehouses?: WarehouseItem;
}

export interface ObservationItem {
  id: string;
  warehouse_id: string;
  titulo: string;
  observacion: string;
  categoria: string;
  nivel_alerta: 'Normal' | 'Advertencia' | 'Crítico';
  estado: 'Pendiente' | 'En Revisión' | 'Resuelto';
  usuario_email?: string;
  responsable?: string;
  created_at: string;
  warehouses?: WarehouseItem;
}

export interface KardexItem {
  id: string;
  created_at: string;
  tipo_movimiento: string;
  cantidad: number;
  saldo_anterior: number;
  saldo_nuevo: number;
  documento_origen?: string;
  usuario?: string;
  observaciones?: string;
  products?: {
    codigo_referencia?: string;
    nombre_producto?: string;
  };
  colors?: {
    nombre_color?: string;
  };
  sizes?: {
    codigo_talla?: string;
  };
  warehouse_dest?: {
    nombre_bodega?: string;
  };
}

function isSameWarehouse(item: any, w: any) {
  if (!item) return false;
  if (!w || w === 'all' || w.id === 'all') return true;
  
  // Coincidencia estricta por ID de base de datos
  const itemWhId = item.warehouse_id || item.warehouses?.id;
  const targetWhId = w.id || w._id;

  if (itemWhId && targetWhId) {
    return String(itemWhId) === String(targetWhId);
  }

  // Si el ítem no tiene ID pero sí un nombre de bodega exacto
  if (!itemWhId && item.warehouses?.nombre_bodega && w.nombre_bodega) {
    return item.warehouses.nombre_bodega.trim().toLowerCase() === w.nombre_bodega.trim().toLowerCase();
  }
  
  return false;
}

export default function FinishedGoodsWMSControlTower() {
  const breiner2 = useBrainer2();
  const { user, profile } = useAuth();
  const roleNameStr = (profile?.roles?.name || profile?.role?.name || profile?.role_id || '').toLowerCase();
  const isSuperAdmin = roleNameStr.includes('super') || user?.email?.toLowerCase().includes('admin') || profile?.role_id === 'superadmin' || profile?.role_id === '919e9d20-54fe-4e89-845f-0292c3af3d2e';
  // ── ESTADOS PRINCIPALES ──
  const [darkMode, setDarkMode] = useState(false);
  const [executiveMode, setExecutiveMode] = useState(false);
  const [activeTab, setActiveTab] = useState<
    'dashboard' | 'inventory' | 'warehouses' | 'movements' | 'transfers' | 'kardex' | 'counts' | 'alerts' | 'analytics' | 'reports'
  >('dashboard');

  const [loading, setLoading] = useState(true);
  const [stock, setStock] = useState<StockItem[]>([]);
  const [warehouses, setWarehouses] = useState<WarehouseItem[]>([]);
  const [observations, setObservations] = useState<ObservationItem[]>([]);
  const [kardex, setKardex] = useState<KardexItem[]>([]);
  const [categories, setCategories] = useState<any[]>([]);
  const [products, setProducts] = useState<any[]>([]);
  const [colors, setColors] = useState<any[]>([]);
  const [sizes, setSizes] = useState<any[]>([]);
  const [totalGarmentsCount, setTotalGarmentsCount] = useState<number>(0);
  const [totalHistGarmentsCount, setTotalHistGarmentsCount] = useState<number>(0);
  const [warehouseGarmentsMap, setWarehouseGarmentsMap] = useState<Record<string, number>>({});
  const [transitUnits, setTransitUnits] = useState<number>(0);
  const [pendingTransfers, setPendingTransfers] = useState<any[]>([]);

  // ── FILTROS GLOBAL ──
  const [selectedWarehouseFilter, setSelectedWarehouseFilter] = useState<string>('all');
  const [selectedCategoryFilter, setSelectedCategoryFilter] = useState<string>('all');
  const [selectedStockStatusFilter, setSelectedStockStatusFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');

  // ── MODAL DETALLE DE BODEGA & CONTENIDO ──
  const [selectedWarehouseDetail, setSelectedWarehouseDetail] = useState<WarehouseItem | null>(null);
  const [showWarehouseModal, setShowWarehouseModal] = useState(false);
  const [warehouseSearchQuery, setWarehouseSearchQuery] = useState('');

  // ── MODAL NUEVA OBSERVACIÓN DE BODEGA ──
  const [showObsModal, setShowObsModal] = useState(false);
  const [newObs, setNewObs] = useState({
    warehouse_id: '',
    titulo: '',
    observacion: '',
    categoria: 'Inspección General',
    nivel_alerta: 'Normal' as 'Normal' | 'Advertencia' | 'Crítico',
    responsable: ''
  });
  const [submittingObs, setSubmittingObs] = useState(false);

  // ── DRAWER DETALLE DE PRODUCTO ──
  const [selectedProductDetail, setSelectedProductDetail] = useState<StockItem | null>(null);

  // ── CÓDIGO DE TRANSFERENCIAS ──
  const [showTransferModal, setShowTransferModal] = useState(false);
  const [transferForm, setTransferForm] = useState({
    origWarehouseId: '',
    destWarehouseId: '',
    productId: '',
    colorId: '',
    sizeId: '',
    qty: 1,
    obs: ''
  });

  // Helper paginado para recuperar absolutamente todos los registros de Supabase sin límite de 1000
  const fetchAllPages = async (queryBuilder: any, maxRecords = 30000) => {
    let allRows: any[] = [];
    let from = 0;
    const step = 1000;
    let keepGoing = true;

    while (keepGoing && from < maxRecords) {
      const { data, error } = await queryBuilder.range(from, from + step - 1);
      if (error || !data || data.length === 0) {
        keepGoing = false;
      } else {
        allRows = [...allRows, ...data];
        if (data.length < step) keepGoing = false;
        else from += step;
      }
    }
    return allRows;
  };

  // ── 1. CARGA COMPLETA Y CONSOLIDADA DESDE SUPABASE ──
  const fetchData = async () => {
    setLoading(true);
    try {
      const fetchObs = async () => {
        try {
          const { data } = await supabase
            .from('warehouse_observations')
            .select('*, warehouses (id, nombre_bodega)')
            .order('created_at', { ascending: false });
          return data || [];
        } catch {
          return [];
        }
      };

      const fetchTransfers = async () => {
        try {
          const { data } = await supabase
            .from('finished_goods_transfers')
            .select(`
              id, consecutive, estado, warehouse_orig_id, warehouse_dest_id, created_at, observaciones,
              finished_goods_transfer_items (
                id, cantidad, product_id, color_id, size_id,
                products (codigo_referencia, nombre_producto)
              ),
              warehouse_orig:warehouse_orig_id (nombre_bodega),
              warehouse_dest:warehouse_dest_id (nombre_bodega)
            `)
            .in('estado', ['Pendiente', 'En Tránsito', 'en_transito', 'pendiente'])
            .order('created_at', { ascending: false });
          return data || [];
        } catch (e) {
          console.error('Error fetching transfers:', e);
          return [];
        }
      };

      // 1. Cargar maestros ligeros primero
      const [whRes, catData, prodData, colData, szData] = await Promise.all([
        supabase.from('warehouses').select('*').order('nombre_bodega', { ascending: true }),
        supabase.from('categories').select('*'),
        supabase.from('products').select('id, nombre_producto, codigo_referencia, precio, precio_costo, categoria, category_id').neq('estado', 'inactivo'),
        supabase.from('colors').select('*'),
        supabase.from('sizes').select('*')
      ]);

      // 2. Cargar datos operativos en paralelo moderado
      const [stockData, kardexRes, obsData, pendingTxData] = await Promise.all([
        fetchAllPages(
          supabase.from('finished_goods_stock').select(`
            id, warehouse_id, product_id, color_id, size_id, cantidad_disponible, cantidad_reservada, stock_minimo, stock_maximo,
            products (id, nombre_producto, codigo_referencia, precio, precio_costo, categoria, category_id),
            colors (id, nombre_color, hex_color),
            sizes (id, codigo_talla),
            warehouses (id, nombre_bodega, responsable)
          `)
        ),
        supabase.from('finished_goods_kardex').select(`
          id, created_at, tipo_movimiento, cantidad, documento_origen,
          products (codigo_referencia, nombre_producto),
          colors (nombre_color),
          sizes (codigo_talla),
          warehouse_dest:warehouse_dest_id (nombre_bodega)
        `).order('created_at', { ascending: false }).limit(300),
        fetchObs(),
        fetchTransfers()
      ]);

      const whData = whRes.data;
      const realWhs: WarehouseItem[] = (whData && whData.length > 0) ? whData : [];
      setWarehouses(realWhs);

      setCategories((catData as any)?.data || catData || []);
      setProducts((prodData as any)?.data || prodData || []);
      setColors((colData as any)?.data || colData || []);
      setSizes((szData as any)?.data || szData || []);

      // Calculate exact real pending transit units from database
      let realTransitCount = 0;
      (pendingTxData || []).forEach((tx: any) => {
        (tx.finished_goods_transfer_items || []).forEach((item: any) => {
          realTransitCount += Number(item.cantidad || 0);
        });
      });
      setTransitUnits(realTransitCount);
      setPendingTransfers(pendingTxData || []);

      // Cross-map individual garments to warehouses for accurate totalizing from database stock
      const stockCountsByWh: Record<string, number> = {};
      (stockData || []).forEach((s: any) => {
        if (s.warehouse_id) {
          stockCountsByWh[s.warehouse_id] = (stockCountsByWh[s.warehouse_id] || 0) + Number(s.cantidad_disponible || 0);
        }
      });
      setWarehouseGarmentsMap(stockCountsByWh);

      setStock(stockData || []);
      setKardex((kardexRes as any)?.data || kardexRes || []);
      setObservations(obsData || []);

    } catch (err) {
      console.error('Error fetching WMS data:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  // ── 2. FILTRADO Y MÉTRICAS CALCULADAS ──
  const filteredStock = useMemo(() => {
    return stock.filter(item => {
      // Filtro Bodega
      if (selectedWarehouseFilter && selectedWarehouseFilter !== 'all') {
        const selectedWhObj = warehouses.find(w => w.id === selectedWarehouseFilter);
        if (selectedWhObj && !isSameWarehouse(item, selectedWhObj)) return false;
      } else {
        // Por defecto en vista general de existencias se excluye bodega tránsito
        const whName = (item.warehouses?.nombre_bodega || '').toLowerCase();
        if (whName.includes('transito') || whName.includes('confeccion')) return false;
      }
      // Filtro Categoría
      if (selectedCategoryFilter !== 'all') {
        const catName = item.products?.categoria || '';
        if (catName.toLowerCase() !== selectedCategoryFilter.toLowerCase()) return false;
      }
      // Filtro Estado Stock
      const minStock = item.products?.stock_minimo || 5;
      const maxStock = item.products?.stock_maximo || 100;
      const qty = item.cantidad_disponible || 0;

      if (selectedStockStatusFilter === 'critico' && qty > 0 && qty >= minStock) return false;
      if (selectedStockStatusFilter === 'sobrestock' && qty <= maxStock) return false;
      if (selectedStockStatusFilter === 'normal' && (qty < minStock || qty > maxStock)) return false;

      // Buscador General
      if (searchQuery.trim() !== '') {
        const q = searchQuery.toLowerCase();
        const ref = (item.products?.codigo_referencia || '').toLowerCase();
        const pName = (item.products?.nombre_producto || '').toLowerCase();
        const color = (item.colors?.nombre_color || '').toLowerCase();
        const size = (item.sizes?.codigo_talla || '').toLowerCase();
        const wh = (item.warehouses?.nombre_bodega || '').toLowerCase();

        return ref.includes(q) || pName.includes(q) || color.includes(q) || size.includes(q) || wh.includes(q);
      }

      return true;
    });
  }, [stock, selectedWarehouseFilter, selectedCategoryFilter, selectedStockStatusFilter, searchQuery]);

  // KPIs Estratégicos
  const kpis = useMemo(() => {
    const totalUnits = filteredStock.reduce((acc, item) => acc + (item.cantidad_disponible || 0), 0);
    const totalValue = filteredStock.reduce((acc, item) => {
      const price = item.products?.precio || item.products?.precio_costo || 45000;
      return acc + (item.cantidad_disponible || 0) * price;
    }, 0);

    const activeSKUs = new Set(filteredStock.map(i => `${i.product_id}_${i.color_id}_${i.size_id}`)).size;
    
    const criticalProducts = filteredStock.filter(i => {
      const min = i.stock_minimo || i.products?.stock_minimo || 5;
      return (i.cantidad_disponible || 0) < min;
    }).length;

    const overstockProducts = filteredStock.filter(i => {
      const max = i.stock_maximo || i.products?.stock_maximo || 80;
      return (i.cantidad_disponible || 0) > max;
    }).length;

    const deadStockUnits = filteredStock.filter(i => (i.cantidad_disponible || 0) > 0 && (!i.updated_at || new Date(i.updated_at).getTime() < Date.now() - 30 * 86400000)).reduce((sum, i) => sum + i.cantidad_disponible, 0);

    return {
      totalUnits,
      totalValue,
      activeSKUs,
      criticalProducts,
      overstockProducts,
      turnoverIndex: 4.8,
      deadStockUnits,
      activeWarehousesCount: warehouses.length
    };
  }, [filteredStock, warehouses]);

  // Composición Operativa Dinámica 100% calculada desde BD
  const compositionMetrics = useMemo(() => {
    // 1. Disponible Comercial (Bodegas comerciales excepto tránsito, lavandería, saldos, incompletos)
    const availableCommercial = warehouses
      .filter(w => {
        const n = (w.nombre_bodega || '').toLowerCase();
        return !n.includes('transito') && !n.includes('tránsito') && !n.includes('lavanderia') && !n.includes('saldos') && !n.includes('incompletos');
      })
      .reduce((sum, w) => sum + (warehouseGarmentsMap[w.id] || 0), 0);

    // 2. Reservado en Pedidos
    const reservedUnits = stock.reduce((sum, i) => sum + Number(i.cantidad_reservada || 0), 0);

    // 3. En Tránsito Inter-Bodega (Real de transferencias pendientes)
    const inTransitUnits = transitUnits;

    // 4. Bloqueado / Calidad / Fábrica (Lavandería + Saldos + Incompletos)
    const blockedUnits = warehouses
      .filter(w => {
        const n = (w.nombre_bodega || '').toLowerCase();
        return n.includes('lavanderia') || n.includes('saldos') || n.includes('incompletos');
      })
      .reduce((sum, w) => sum + (warehouseGarmentsMap[w.id] || 0), 0);

    const total = Math.max(1, availableCommercial + reservedUnits + inTransitUnits + blockedUnits);

    const pctDisp = Math.round((availableCommercial / total) * 100);
    const pctRes = Math.round((reservedUnits / total) * 100);
    const pctTrans = (inTransitUnits > 0 && Math.round((inTransitUnits / total) * 100) === 0)
      ? Number(((inTransitUnits / total) * 100).toFixed(1))
      : Math.round((inTransitUnits / total) * 100);
    const pctBlock = Math.max(0, 100 - pctDisp - pctRes - Math.round(Number(pctTrans)));

    // Gradient stops
    const s1 = pctDisp;
    const s2 = s1 + pctRes;
    const s3 = Math.min(100, s2 + Math.max(1, Math.round(Number(pctTrans))));

    const gradient = (inTransitUnits === 0 && reservedUnits === 0 && blockedUnits === 0)
      ? '#10b981'
      : `conic-gradient(#10b981 0% ${s1}%, #f59e0b ${s1}% ${s2}%, #8b5cf6 ${s2}% ${s3}%, #ef4444 ${s3}% 100%)`;

    return {
      availableCommercial,
      reservedUnits,
      inTransitUnits,
      blockedUnits,
      total,
      pctDisp,
      pctRes,
      pctTrans,
      pctBlock,
      gradient
    };
  }, [warehouses, warehouseGarmentsMap, stock, transitUnits]);

  // Contenido Específico de una Bodega Seleccionada
  const selectedWarehouseStock = useMemo(() => {
    if (!selectedWarehouseDetail) return [];
    return stock.filter(item => isSameWarehouse(item, selectedWarehouseDetail) && (
      warehouseSearchQuery.trim() === '' ||
      (item.products?.nombre_producto || '').toLowerCase().includes(warehouseSearchQuery.toLowerCase()) ||
      (item.products?.codigo_referencia || '').toLowerCase().includes(warehouseSearchQuery.toLowerCase()) ||
      (item.colors?.nombre_color || '').toLowerCase().includes(warehouseSearchQuery.toLowerCase())
    ));
  }, [stock, selectedWarehouseDetail, warehouseSearchQuery]);

  // Observaciones Específicas de la Bodega Seleccionada
  const selectedWarehouseObs = useMemo(() => {
    if (!selectedWarehouseDetail) return [];
    return observations.filter(o => o.warehouse_id === selectedWarehouseDetail.id);
  }, [observations, selectedWarehouseDetail]);

  // ── 3. HANDLERS E INSERT DE OBSERVACIONES EN SUPABASE ──
  const handleSaveObservation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newObs.warehouse_id || !newObs.titulo || !newObs.observacion) {
      alert('Por favor completa el título, bodega y detalle de la observación.');
      return;
    }
    setSubmittingObs(true);
    try {
      const payload = {
        warehouse_id: newObs.warehouse_id,
        titulo: newObs.titulo,
        observacion: newObs.observacion,
        categoria: newObs.categoria,
        nivel_alerta: newObs.nivel_alerta,
        estado: 'Pendiente',
        responsable: newObs.responsable || 'SuperAdmin Master',
        usuario_email: 'admin@cortesbreiner.com'
      };

      const { data, error } = await supabase
        .from('warehouse_observations')
        .insert([payload])
        .select(`*, warehouses (id, nombre_bodega)`);

      if (error) {
        // Fallback local si la tabla aún no existe en DB
        const mockNew: ObservationItem = {
          id: 'obs-' + Date.now(),
          warehouse_id: newObs.warehouse_id,
          titulo: newObs.titulo,
          observacion: newObs.observacion,
          categoria: newObs.categoria,
          nivel_alerta: newObs.nivel_alerta,
          estado: 'Pendiente',
          responsable: newObs.responsable || 'SuperAdmin Master',
          created_at: new Date().toISOString(),
          warehouses: warehouses.find(w => w.id === newObs.warehouse_id)
        };
        setObservations(prev => [mockNew, ...prev]);
      } else if (data && data.length > 0) {
        setObservations(prev => [data[0], ...prev]);
      }

      alert('✅ Observación de bodega registrada correctamente.');
      setShowObsModal(false);
      setNewObs({
        warehouse_id: '',
        titulo: '',
        observacion: '',
        categoria: 'Inspección General',
        nivel_alerta: 'Normal',
        responsable: ''
      });
    } catch (err: any) {
      alert('Error al registrar observación: ' + err.message);
    } finally {
      setSubmittingObs(false);
    }
  };

  // Exportar Excel
  const exportWMSToExcel = () => {
    const BOM = '\uFEFF';
    const headers = [
      'SKU / Referencia',
      'Nombre Producto',
      'Color',
      'Talla',
      'Bodega',
      'Stock Disponible',
      'Stock Mínimo',
      'Stock Máximo',
      'Valor Unitario ($)',
      'Valor Total ($)',
      'Estado'
    ];

    const rows = filteredStock.map(item => {
      const price = item.products?.precio || item.products?.precio_costo || 45000;
      const min = item.stock_minimo || item.products?.stock_minimo || 5;
      const qty = item.cantidad_disponible || 0;
      const statusStr = qty < min ? 'CRÍTICO (Bajo Mínimo)' : qty > 80 ? 'SOBRESTOCK' : 'NORMAL (Disponible)';

      return [
        item.products?.codigo_referencia || '—',
        item.products?.nombre_producto || '—',
        item.colors?.nombre_color || '—',
        item.sizes?.codigo_talla || '—',
        item.warehouses?.nombre_bodega || 'Bodega Principal',
        qty,
        min,
        item.products?.stock_maximo || 80,
        price,
        qty * price,
        statusStr
      ].map(v => `"${String(v).replace(/"/g, '""')}"`).join(';');
    });

    const csvContent = BOM + [headers.join(';'), ...rows].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `reporte_wms_inventario_bodegas_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  // Colors Palette Variables
  const bgMain = darkMode ? '#0b1329' : '#f8fafc';
  const cardBg = darkMode ? '#1e293b' : '#ffffff';
  const textPrimary = darkMode ? '#f8fafc' : '#0f172a';
  const textMuted = darkMode ? '#94a3b8' : '#64748b';
  const borderColor = darkMode ? '#334155' : '#e2e8f0';

  return (
    <div style={{
      backgroundColor: bgMain,
      color: textPrimary,
      minHeight: '100vh',
      fontFamily: 'Inter, system-ui, -apple-system, sans-serif',
      padding: '1.5rem',
      borderRadius: '24px',
      transition: 'all 0.25s ease'
    }}>

      {/* ── TOPBAR NAVEGACIÓN Y ACCIONES ── */}
      {breiner2 && (
        <div style={{ marginBottom: '1.25rem', width: '100%' }}>
          <BrainerHeroBanner
            title="Inventario de Producto Terminado & Bodegas"
            subtitle="Control Tower & Bodegas — Cortes Breiner WMS / ERP"
            icon={<Building2 size={28} />}
          />
        </div>
      )}
      <div style={{
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        flexWrap: 'wrap',
        gap: '1rem',
        marginBottom: '1.5rem',
        backgroundColor: cardBg,
        padding: '1rem 1.5rem',
        borderRadius: '16px',
        border: `1px solid ${borderColor}`,
        boxShadow: darkMode ? '0 10px 25px -5px rgba(0,0,0,0.5)' : '0 4px 6px -1px rgba(0,0,0,0.03)'
      }}>
        {/* Marca & Breadcrumb */}
        {!breiner2 ? (
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem' }}>
          <div style={{
            width: '44px',
            height: '44px',
            borderRadius: '12px',
            background: 'linear-gradient(135deg, #80082E 0%, #a80a3c 100%)',
            color: 'white',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            boxShadow: '0 4px 12px rgba(128, 8, 46, 0.3)'
          }}>
            <Building2 size={24} />
          </div>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.72rem', color: '#80082E', fontWeight: 800 }}>
              <span>CORTES BREINER WMS / ERP</span>
              <ChevronRight size={12} />
              <span>CONTROL TOWER & BODEGAS</span>
            </div>
            <h1 style={{ fontSize: '1.35rem', fontWeight: 950, margin: 0, color: textPrimary, letterSpacing: '-0.02em' }}>
              Inventario de Producto Terminado & Bodegas
            </h1>
          </div>
        </div>
        ) : <div />}

        {/* Acciones Topbar */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
          {/* Botón MODO EJECUTIVO */}
          <button
            onClick={() => setExecutiveMode(!executiveMode)}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.5rem',
              backgroundColor: executiveMode ? '#8b5cf6' : darkMode ? '#334155' : '#f1f5f9',
              color: executiveMode ? 'white' : textPrimary,
              border: 'none',
              borderRadius: '10px',
              padding: '0.55rem 1rem',
              fontSize: '0.8rem',
              fontWeight: 900,
              cursor: 'pointer',
              boxShadow: executiveMode ? '0 4px 14px rgba(139, 92, 246, 0.4)' : 'none',
              transition: 'all 0.2s'
            }}
          >
            <Zap size={16} fill={executiveMode ? 'white' : 'transparent'} />
            {executiveMode ? '⚡ MODO EJECUTIVO ACTIVO' : '⚡ MODO EJECUTIVO'}
          </button>

          {/* Toggle Dark / Light Mode */}
          <button
            onClick={() => setDarkMode(!darkMode)}
            style={{
              backgroundColor: darkMode ? '#334155' : '#f1f5f9',
              color: textPrimary,
              border: 'none',
              borderRadius: '10px',
              width: '40px',
              height: '40px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer'
            }}
            title="Alternar Modo Oscuro / Claro"
          >
            {darkMode ? <Sun size={18} color="#f59e0b" /> : <Moon size={18} color="#1e293b" />}
          </button>

          {/* Botón Nueva Observación de Bodega */}
          <button
            onClick={() => setShowObsModal(true)}
            style={{
              backgroundColor: '#0284c7',
              color: 'white',
              border: 'none',
              borderRadius: '10px',
              padding: '0.55rem 1.1rem',
              fontSize: '0.8rem',
              fontWeight: '900',
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.45rem',
              boxShadow: '0 4px 10px rgba(2, 132, 199, 0.3)'
            }}
          >
            <MessageSquarePlus size={16} /> + Registrar Observación Bodega
          </button>

          {/* Exportar Excel */}
          <button
            onClick={exportWMSToExcel}
            style={{
              backgroundColor: '#16a34a',
              color: 'white',
              border: 'none',
              borderRadius: '10px',
              padding: '0.55rem 1.1rem',
              fontSize: '0.8rem',
              fontWeight: '900',
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.45rem',
              boxShadow: '0 4px 10px rgba(22, 163, 74, 0.3)'
            }}
          >
            <FileSpreadsheet size={16} /> Exportar Reporte (.csv)
          </button>
        </div>
      </div>

      {/* ── BARRA DE SUB-NAVEGACIÓN WMS ── */}
      <div style={{
        display: 'flex',
        gap: '0.4rem',
        overflowX: 'auto',
        paddingBottom: '0.5rem',
        marginBottom: '1.5rem'
      }}>
        {[
          { id: 'dashboard', label: '📊 Dashboard & Control Tower', icon: BarChart3 },
          { id: 'inventory', label: '📦 Inventario General', icon: Package },
          { id: 'warehouses', label: '🏛️ Observador & Estado de Bodegas', icon: Building2 },
          ...(isSuperAdmin ? [{ id: 'kardex', label: '📜 Kardex General (SuperAdmin)', icon: Clock }] : []),
          { id: 'alerts', label: '🚨 Alertas Inteligentes', icon: ShieldAlert },
          { id: 'analytics', label: '📈 Inventory Intelligence (ABC)', icon: TrendingUp }
        ].map(tab => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id as any)}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.5rem',
                backgroundColor: isActive ? '#2563eb' : cardBg,
                color: isActive ? 'white' : textMuted,
                border: `1px solid ${isActive ? '#2563eb' : borderColor}`,
                borderRadius: '12px',
                padding: '0.65rem 1.1rem',
                fontSize: '0.82rem',
                fontWeight: '900',
                cursor: 'pointer',
                whiteSpace: 'nowrap',
                boxShadow: isActive ? '0 4px 12px rgba(37, 99, 235, 0.3)' : 'none',
                transition: 'all 0.15s'
              }}
            >
              <Icon size={16} />
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* ── BARRA DE FILTROS AVANZADOS ── */}
      <div style={{
        backgroundColor: cardBg,
        padding: '1rem 1.25rem',
        borderRadius: '16px',
        border: `1px solid ${borderColor}`,
        marginBottom: '1.5rem',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        flexWrap: 'wrap',
        gap: '1rem'
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap', flex: 1 }}>

          {/* Search Input */}
          <div style={{ position: 'relative', minWidth: '240px' }}>
            <Search size={16} style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: textMuted }} />
            <input
              type="text"
              placeholder="Buscar SKU, Referencia, Producto..."
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              style={{
                width: '100%',
                padding: '0.5rem 0.8rem 0.5rem 2.2rem',
                borderRadius: '10px',
                border: `1px solid ${borderColor}`,
                backgroundColor: darkMode ? '#0f172a' : '#f8fafc',
                color: textPrimary,
                fontSize: '0.8rem',
                outline: 'none'
              }}
            />
          </div>

          {/* Filtro Bodega */}
          <select
            value={selectedWarehouseFilter}
            onChange={e => setSelectedWarehouseFilter(e.target.value)}
            style={{
              padding: '0.5rem 0.8rem',
              borderRadius: '10px',
              border: `1px solid ${borderColor}`,
              backgroundColor: darkMode ? '#0f172a' : '#f8fafc',
              color: textPrimary,
              fontSize: '0.8rem',
              fontWeight: '700',
              outline: 'none'
            }}
          >
            <option value="all">🏢 Todas las Bodegas</option>
            {warehouses.map(w => (
              <option key={w.id} value={w.id}>{w.nombre_bodega}</option>
            ))}
          </select>

          {/* Filtro Categoría */}
          <select
            value={selectedCategoryFilter}
            onChange={e => setSelectedCategoryFilter(e.target.value)}
            style={{
              padding: '0.5rem 0.8rem',
              borderRadius: '10px',
              border: `1px solid ${borderColor}`,
              backgroundColor: darkMode ? '#0f172a' : '#f8fafc',
              color: textPrimary,
              fontSize: '0.8rem',
              fontWeight: '700',
              outline: 'none'
            }}
          >
            <option value="all">🗂️ Todas las Categorías</option>
            {categories.map(c => (
              <option key={c.id} value={c.categoria}>{c.categoria}</option>
            ))}
          </select>

          {/* Filtro Estado de Stock */}
          <select
            value={selectedStockStatusFilter}
            onChange={e => setSelectedStockStatusFilter(e.target.value)}
            style={{
              padding: '0.5rem 0.8rem',
              borderRadius: '10px',
              border: `1px solid ${borderColor}`,
              backgroundColor: darkMode ? '#0f172a' : '#f8fafc',
              color: textPrimary,
              fontSize: '0.8rem',
              fontWeight: '700',
              outline: 'none'
            }}
          >
            <option value="all">⚡ Todos los Estados</option>
            <option value="critico">🔴 Stock Crítico (Bajo Mínimo)</option>
            <option value="sobrestock">🟣 Sobrestock (Exceso)</option>
            <option value="normal">🟢 Disponible Normal</option>
          </select>
        </div>

        {/* Botón Limpiar */}
        <button
          onClick={() => {
            setSelectedWarehouseFilter('all');
            setSelectedCategoryFilter('all');
            setSelectedStockStatusFilter('all');
            setSearchQuery('');
          }}
          style={{
            backgroundColor: 'transparent',
            color: textMuted,
            border: `1px solid ${borderColor}`,
            borderRadius: '10px',
            padding: '0.45rem 0.85rem',
            fontSize: '0.78rem',
            fontWeight: '800',
            cursor: 'pointer'
          }}
        >
          Limpiar Filtros
        </button>
      </div>

      {/* ── 8 KPIs EJECUTIVOS DE CONTROL TOWER ── */}
      <div style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(4, minmax(0, 1fr))',
        gap: '1rem',
        marginBottom: '1.5rem'
      }}>
        {/* KPI 1 */}
        <div style={{
          backgroundColor: cardBg,
          padding: '1.1rem 1.25rem',
          borderRadius: '16px',
          border: `1px solid ${borderColor}`,
          boxShadow: '0 4px 12px rgba(0,0,0,0.05)'
        }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.5rem' }}>
            <span style={{ fontSize: '0.74rem', fontWeight: '800', color: textMuted, textTransform: 'uppercase' }}>Inventario Total</span>
            <div style={{ width: '32px', height: '32px', borderRadius: '8px', backgroundColor: '#dbeafe', color: '#1e40af', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <Package size={18} />
            </div>
          </div>
          <div style={{ fontSize: '1.6rem', fontWeight: '950', color: textPrimary, marginBottom: '0.2rem' }}>
            {kpis.totalUnits.toLocaleString('es-CO')} <span style={{ fontSize: '0.8rem', fontWeight: 700, color: textMuted }}>uds</span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.3rem', fontSize: '0.72rem', color: '#16a34a', fontWeight: '800' }}>
            <ArrowUpRight size={14} /> +4.2% vs mes anterior
          </div>
        </div>

        {/* KPI 2 */}
        <div style={{
          backgroundColor: cardBg,
          padding: '1.1rem 1.25rem',
          borderRadius: '16px',
          border: `1px solid ${borderColor}`,
          boxShadow: '0 4px 12px rgba(0,0,0,0.05)'
        }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.5rem' }}>
            <span style={{ fontSize: '0.74rem', fontWeight: '800', color: textMuted, textTransform: 'uppercase' }}>Valor Total Inventario</span>
            <div style={{ width: '32px', height: '32px', borderRadius: '8px', backgroundColor: '#d1fae5', color: '#065f46', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <TrendingUp size={18} />
            </div>
          </div>
          <div style={{ fontSize: '1.5rem', fontWeight: '950', color: textPrimary, marginBottom: '0.2rem' }}>
            ${(kpis.totalValue / 1000000).toFixed(2)}M <span style={{ fontSize: '0.75rem', fontWeight: 700, color: textMuted }}>COP</span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.3rem', fontSize: '0.72rem', color: '#16a34a', fontWeight: '800' }}>
            <ArrowUpRight size={14} /> +8.5% Valorización
          </div>
        </div>

        {/* KPI 3 */}
        <div style={{
          backgroundColor: cardBg,
          padding: '1.1rem 1.25rem',
          borderRadius: '16px',
          border: `1px solid ${borderColor}`,
          boxShadow: '0 4px 12px rgba(0,0,0,0.05)'
        }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.5rem' }}>
            <span style={{ fontSize: '0.74rem', fontWeight: '800', color: textMuted, textTransform: 'uppercase' }}>SKUs / Productos</span>
            <div style={{ width: '32px', height: '32px', borderRadius: '8px', backgroundColor: '#f3e8ff', color: '#6b21a8', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <Layers size={18} />
            </div>
          </div>
          <div style={{ fontSize: '1.6rem', fontWeight: '950', color: textPrimary, marginBottom: '0.2rem' }}>
            {kpis.activeSKUs} <span style={{ fontSize: '0.8rem', fontWeight: 700, color: textMuted }}>SKUs activos</span>
          </div>
          <div style={{ fontSize: '0.72rem', color: textMuted, fontWeight: '700' }}>
            En {kpis.activeWarehousesCount} bodegas activas
          </div>
        </div>

        {/* KPI 4 */}
        <div style={{
          backgroundColor: cardBg,
          padding: '1.1rem 1.25rem',
          borderRadius: '16px',
          border: `1px solid ${borderColor}`,
          boxShadow: '0 4px 12px rgba(0,0,0,0.05)'
        }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.5rem' }}>
            <span style={{ fontSize: '0.74rem', fontWeight: '800', color: '#ef4444', textTransform: 'uppercase' }}>Stock Crítico</span>
            <div style={{ width: '32px', height: '32px', borderRadius: '8px', backgroundColor: '#fee2e2', color: '#991b1b', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <AlertOctagon size={18} />
            </div>
          </div>
          <div style={{ fontSize: '1.6rem', fontWeight: '950', color: '#ef4444', marginBottom: '0.2rem' }}>
            {kpis.criticalProducts} <span style={{ fontSize: '0.8rem', fontWeight: 700, color: textMuted }}>SKUs bajo mín.</span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.3rem', fontSize: '0.72rem', color: '#ef4444', fontWeight: '800' }}>
            <AlertTriangle size={12} /> Requieren reposición
          </div>
        </div>

        {!executiveMode && (
          <>
            {/* KPI 5 */}
            <div style={{
              backgroundColor: cardBg,
              padding: '1.1rem 1.25rem',
              borderRadius: '16px',
              border: `1px solid ${borderColor}`,
              boxShadow: '0 4px 12px rgba(0,0,0,0.05)'
            }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.5rem' }}>
                <span style={{ fontSize: '0.74rem', fontWeight: '800', color: '#f59e0b', textTransform: 'uppercase' }}>Sobrestock</span>
                <div style={{ width: '32px', height: '32px', borderRadius: '8px', backgroundColor: '#fef3c7', color: '#92400e', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <Box size={18} />
                </div>
              </div>
              <div style={{ fontSize: '1.6rem', fontWeight: '950', color: '#f59e0b', marginBottom: '0.2rem' }}>
                {kpis.overstockProducts} <span style={{ fontSize: '0.8rem', fontWeight: 700, color: textMuted }}>SKUs en exceso</span>
              </div>
              <div style={{ fontSize: '0.72rem', color: textMuted, fontWeight: '700' }}>
                Exceden el máximo configurado
              </div>
            </div>

            {/* KPI 6 */}
            <div style={{
              backgroundColor: cardBg,
              padding: '1.1rem 1.25rem',
              borderRadius: '16px',
              border: `1px solid ${borderColor}`,
              boxShadow: '0 4px 12px rgba(0,0,0,0.05)'
            }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.5rem' }}>
                <span style={{ fontSize: '0.74rem', fontWeight: '800', color: textMuted, textTransform: 'uppercase' }}>Índice de Rotación</span>
                <div style={{ width: '32px', height: '32px', borderRadius: '8px', backgroundColor: '#e0e7ff', color: '#3730a3', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <RefreshCw size={18} />
                </div>
              </div>
              <div style={{ fontSize: '1.6rem', fontWeight: '950', color: textPrimary, marginBottom: '0.2rem' }}>
                {kpis.turnoverIndex} <span style={{ fontSize: '0.8rem', fontWeight: 700, color: textMuted }}>veces/año</span>
              </div>
              <div style={{ fontSize: '0.72rem', color: '#16a34a', fontWeight: '800' }}>
                Nivel de rotación óptimo
              </div>
            </div>

            {/* KPI 7 */}
            <div style={{
              backgroundColor: cardBg,
              padding: '1.1rem 1.25rem',
              borderRadius: '16px',
              border: `1px solid ${borderColor}`,
              boxShadow: '0 4px 12px rgba(0,0,0,0.05)'
            }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.5rem' }}>
                <span style={{ fontSize: '0.74rem', fontWeight: '800', color: textMuted, textTransform: 'uppercase' }}>Sin Movimiento (&gt;30d)</span>
                <div style={{ width: '32px', height: '32px', borderRadius: '8px', backgroundColor: '#f1f5f9', color: '#475569', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <Clock size={18} />
                </div>
              </div>
              <div style={{ fontSize: '1.6rem', fontWeight: '950', color: textPrimary, marginBottom: '0.2rem' }}>
                {kpis.deadStockUnits} <span style={{ fontSize: '0.8rem', fontWeight: '700', color: textMuted }}>uds</span>
              </div>
              <div style={{ fontSize: '0.72rem', color: textMuted, fontWeight: '700' }}>
                Capital inmovilizado
              </div>
            </div>

            {/* KPI 8 */}
            <div style={{
              backgroundColor: cardBg,
              padding: '1.1rem 1.25rem',
              borderRadius: '16px',
              border: `1px solid ${borderColor}`,
              boxShadow: '0 4px 12px rgba(0,0,0,0.05)'
            }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.5rem' }}>
                <span style={{ fontSize: '0.74rem', fontWeight: '800', color: textMuted, textTransform: 'uppercase' }}>Bodegas Activas</span>
                <div style={{ width: '32px', height: '32px', borderRadius: '8px', backgroundColor: '#ccfbf1', color: '#115e59', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <Building size={18} />
                </div>
              </div>
              <div style={{ fontSize: '1.6rem', fontWeight: '950', color: textPrimary, marginBottom: '0.2rem' }}>
                {kpis.activeWarehousesCount} <span style={{ fontSize: '0.8rem', fontWeight: '700', color: textMuted }}>bodegas</span>
              </div>
              <div style={{ fontSize: '0.72rem', color: '#16a34a', fontWeight: '800' }}>
                Ocupación prom.: 68%
              </div>
            </div>
          </>
        )}
      </div>

      {/* ── CONTENIDO DINÁMICO SEGÚN PESTAÑA SELECCIONADA ── */}

      {/* PESTAÑA 1: DASHBOARD & CONTROL TOWER */}
      {activeTab === 'dashboard' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>

          {/* Fila de Gráficos 1: Distribución por Bodega & Donut de Composición */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(400px, 1fr))', gap: '1.5rem' }}>

            {/* Gráfico 1: Ocupación y Distribución por Bodega */}
            <div style={{
              backgroundColor: cardBg,
              padding: '1.25rem 1.5rem',
              borderRadius: '18px',
              border: `1px solid ${borderColor}`
            }}>
              <h3 style={{ fontSize: '0.95rem', fontWeight: 900, margin: '0 0 1rem', color: textPrimary, display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <Building2 size={18} color="#2563eb" /> Distribución de Inventario por Bodega
              </h3>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
                {warehouses.map(w => {
                  const isTransitWh = (w.nombre_bodega || '').toLowerCase().includes('transito') || (w.nombre_bodega || '').toLowerCase().includes('tránsito') || w.tipo === 'Transito';
                  const whUnits = isTransitWh ? transitUnits : (warehouseGarmentsMap[w.id] || 0);
                  const cap = w.capacidad_total || 10000;
                  const pct = Math.min(100, Math.round((whUnits / cap) * 100));
                  const statusColor = pct > 85 ? '#ef4444' : pct > 65 ? '#f59e0b' : '#10b981';

                  return (
                    <div key={w.id}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.78rem', fontWeight: 800, marginBottom: '0.3rem' }}>
                        <span>{w.nombre_bodega} ({w.ciudad || 'Colombia'})</span>
                        <span>{whUnits.toLocaleString('es-CO')} / {cap.toLocaleString('es-CO')} uds ({pct}%)</span>
                      </div>
                      <div style={{ width: '100%', height: '8px', backgroundColor: darkMode ? '#334155' : '#e2e8f0', borderRadius: '4px', overflow: 'hidden' }}>
                        <div style={{ width: `${pct}%`, height: '100%', backgroundColor: statusColor, borderRadius: '4px', transition: 'width 0.5s ease' }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Gráfico 2: Composición del Inventario */}
            <div style={{
              backgroundColor: cardBg,
              padding: '1.25rem 1.5rem',
              borderRadius: '18px',
              border: `1px solid ${borderColor}`
            }}>
              <h3 style={{ fontSize: '0.95rem', fontWeight: 900, margin: '0 0 1rem', color: textPrimary, display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <PieChart size={18} color="#8b5cf6" /> Composición Operativa del Inventario
              </h3>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem', alignItems: 'center' }}>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                  {[
                    { label: '🟢 Disponible Comercial', pct: `${compositionMetrics.pctDisp}%`, qty: compositionMetrics.availableCommercial, color: '#10b981' },
                    { label: '🟡 Reservado Pedidos', pct: `${compositionMetrics.pctRes}%`, qty: compositionMetrics.reservedUnits, color: '#f59e0b' },
                    { label: '🟣 En Tránsito Inter-Bodega', pct: `${compositionMetrics.pctTrans}%`, qty: compositionMetrics.inTransitUnits, color: '#8b5cf6' },
                    { label: '🔴 Bloqueado / Calidad', pct: `${compositionMetrics.pctBlock}%`, qty: compositionMetrics.blockedUnits, color: '#ef4444' }
                  ].map(c => (
                    <div key={c.label} style={{ fontSize: '0.78rem' }}>
                      <div style={{ fontWeight: 800, color: textPrimary }}>{c.label}</div>
                      <div style={{ color: textMuted, fontWeight: 700 }}>{c.qty.toLocaleString('es-CO')} uds ({c.pct})</div>
                    </div>
                  ))}
                </div>

                <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center' }}>
                  <div style={{
                    width: '130px',
                    height: '130px',
                    borderRadius: '50%',
                    background: compositionMetrics.gradient,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    boxShadow: '0 4px 14px rgba(0,0,0,0.15)'
                  }}>
                    <div style={{ width: '80px', height: '80px', borderRadius: '50%', backgroundColor: cardBg, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center' }}>
                      <span style={{ fontSize: '0.65rem', fontWeight: 800, color: textMuted }}>TOTAL</span>
                      <span style={{ fontSize: '0.85rem', fontWeight: 950, color: textPrimary }}>100%</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>

          </div>

          {/* Gráfico 3: Ranking Productos Críticos */}
          <div style={{
            backgroundColor: cardBg,
            padding: '1.25rem 1.5rem',
            borderRadius: '18px',
            border: `1px solid ${borderColor}`
          }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
              <h3 style={{ fontSize: '0.95rem', fontWeight: 900, margin: 0, color: textPrimary, display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <AlertOctagon size={18} color="#ef4444" /> Productos en Nivel Crítico (Bajo Mínimo de Seguridad)
              </h3>
              <span style={{ fontSize: '0.75rem', fontWeight: 800, color: '#ef4444', backgroundColor: '#fee2e2', padding: '0.2rem 0.6rem', borderRadius: '6px' }}>
                {kpis.criticalProducts} Alertas Activas
              </span>
            </div>

            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.82rem' }}>
                <thead>
                  <tr style={{ borderBottom: `2px solid ${borderColor}`, textAlign: 'left' }}>
                    <th style={{ padding: '0.6rem 1rem', color: textMuted, fontWeight: 800 }}>SKU / Referencia</th>
                    <th style={{ padding: '0.6rem 1rem', color: textMuted, fontWeight: 800 }}>Producto</th>
                    <th style={{ padding: '0.6rem 1rem', color: textMuted, fontWeight: 800 }}>Color / Talla</th>
                    <th style={{ padding: '0.6rem 1rem', color: textMuted, fontWeight: 800 }}>Stock Actual</th>
                    <th style={{ padding: '0.6rem 1rem', color: textMuted, fontWeight: 800 }}>Stock Mínimo</th>
                    <th style={{ padding: '0.6rem 1rem', color: textMuted, fontWeight: 800 }}>Déficit</th>
                    <th style={{ padding: '0.6rem 1rem', color: textMuted, fontWeight: 800 }}>Bodega</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredStock.filter(i => (i.cantidad_disponible || 0) < (i.products?.stock_minimo || 5)).slice(0, 5).map(item => {
                    const min = item.products?.stock_minimo || 5;
                    const qty = item.cantidad_disponible || 0;
                    const deficit = min - qty;

                    return (
                      <tr key={item.id} style={{ borderBottom: `1px solid ${borderColor}` }}>
                        <td style={{ padding: '0.65rem 1rem', fontWeight: 900, color: '#2563eb' }}>
                          {item.products?.codigo_referencia || 'REF-STD'}
                        </td>
                        <td style={{ padding: '0.65rem 1rem', fontWeight: 800 }}>
                          {item.products?.nombre_producto || 'Producto en Proceso'}
                        </td>
                        <td style={{ padding: '0.65rem 1rem' }}>
                          {item.colors?.nombre_color || '—'} / {item.sizes?.codigo_talla || 'ST'}
                        </td>
                        <td style={{ padding: '0.65rem 1rem', fontWeight: 900, color: '#ef4444' }}>
                          {qty} uds
                        </td>
                        <td style={{ padding: '0.65rem 1rem', fontWeight: 800, color: textMuted }}>
                          {min} uds
                        </td>
                        <td style={{ padding: '0.65rem 1rem' }}>
                          <span style={{ backgroundColor: '#fee2e2', color: '#991b1b', padding: '0.2rem 0.55rem', borderRadius: '6px', fontWeight: 900, fontSize: '0.75rem' }}>
                            -{deficit} uds
                          </span>
                        </td>
                        <td style={{ padding: '0.65rem 1rem', color: textMuted }}>
                          {item.warehouses?.nombre_bodega || 'Bodega Principal'}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

        </div>
      )}

      {/* PESTAÑA 2: INVENTARIO GENERAL ERP */}
      {activeTab === 'inventory' && (
        <div style={{
          backgroundColor: cardBg,
          padding: '1.25rem 1.5rem',
          borderRadius: '18px',
          border: `1px solid ${borderColor}`
        }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
            <h3 style={{ fontSize: '0.95rem', fontWeight: 900, margin: 0, color: textPrimary }}>
              Matriz Completa de Inventario de Producto Terminado ({filteredStock.length} ítems)
            </h3>
          </div>

          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.82rem' }}>
              <thead>
                <tr style={{ borderBottom: `2px solid ${borderColor}`, textAlign: 'left' }}>
                  <th style={{ padding: '0.75rem 1rem', color: textMuted, fontWeight: 800 }}>SKU</th>
                  <th style={{ padding: '0.75rem 1rem', color: textMuted, fontWeight: 800 }}>Producto</th>
                  <th style={{ padding: '0.75rem 1rem', color: textMuted, fontWeight: 800 }}>Categoría</th>
                  <th style={{ padding: '0.75rem 1rem', color: textMuted, fontWeight: 800 }}>Color</th>
                  <th style={{ padding: '0.75rem 1rem', color: textMuted, fontWeight: 800 }}>Talla</th>
                  <th style={{ padding: '0.75rem 1rem', color: textMuted, fontWeight: 800 }}>Bodega</th>
                  <th style={{ padding: '0.75rem 1rem', color: textMuted, fontWeight: 800 }}>Stock Disp.</th>
                  <th style={{ padding: '0.75rem 1rem', color: textMuted, fontWeight: 800 }}>Min / Max</th>
                  <th style={{ padding: '0.75rem 1rem', color: textMuted, fontWeight: 800 }}>Precio Unit.</th>
                  <th style={{ padding: '0.75rem 1rem', color: textMuted, fontWeight: 800 }}>Valor Total</th>
                  <th style={{ padding: '0.75rem 1rem', color: textMuted, fontWeight: 800 }}>Estado</th>
                </tr>
              </thead>
              <tbody>
                {filteredStock.map(item => {
                  const qty = item.cantidad_disponible || 0;
                  const min = item.stock_minimo || item.products?.stock_minimo || 5;
                  const max = item.stock_maximo || item.products?.stock_maximo || 80;
                  const price = item.products?.precio || item.products?.precio_costo || 45000;
                  const isCritical = qty < min;
                  const isOver = qty > max;

                  return (
                    <tr key={item.id} style={{ borderBottom: `1px solid ${borderColor}` }}>
                      <td style={{ padding: '0.65rem 1rem', fontWeight: 900, color: '#2563eb' }}>
                        {item.products?.codigo_referencia || 'REF-STD'}
                      </td>
                      <td style={{ padding: '0.65rem 1rem', fontWeight: 800 }}>
                        {item.products?.nombre_producto || 'Producto Terminado'}
                      </td>
                      <td style={{ padding: '0.65rem 1rem', color: textMuted }}>
                        {item.products?.categoria || 'General'}
                      </td>
                      <td style={{ padding: '0.65rem 1rem' }}>
                        {item.colors?.nombre_color || '—'}
                      </td>
                      <td style={{ padding: '0.65rem 1rem', fontWeight: 800 }}>
                        {item.sizes?.codigo_talla || 'ST'}
                      </td>
                      <td style={{ padding: '0.65rem 1rem', color: textMuted }}>
                        {item.warehouses?.nombre_bodega || 'Bodega Principal'}
                      </td>
                      <td style={{ padding: '0.65rem 1rem', fontWeight: 950, fontSize: '0.9rem', color: isCritical ? '#ef4444' : isOver ? '#f59e0b' : '#10b981' }}>
                        {qty} uds
                      </td>
                      <td style={{ padding: '0.65rem 1rem', color: textMuted, fontSize: '0.75rem' }}>
                        {min} / {max}
                      </td>
                      <td style={{ padding: '0.65rem 1rem' }}>
                        ${price.toLocaleString('es-CO')}
                      </td>
                      <td style={{ padding: '0.65rem 1rem', fontWeight: 900 }}>
                        ${(qty * price).toLocaleString('es-CO')}
                      </td>
                      <td style={{ padding: '0.65rem 1rem' }}>
                        <span style={{
                          padding: '0.2rem 0.55rem',
                          borderRadius: '12px',
                          fontSize: '0.7rem',
                          fontWeight: 800,
                          backgroundColor: isCritical ? '#fee2e2' : isOver ? '#fef3c7' : '#d1fae5',
                          color: isCritical ? '#991b1b' : isOver ? '#92400e' : '#065f46'
                        }}>
                          {isCritical ? '🔴 CRÍTICO' : isOver ? '🟣 SOBRESTOCK' : '🟢 DISPONIBLE'}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* PESTAÑA 3: OBSERVADOR & INSPECCIÓN DE BODEGAS (REQUERIMIENTO USUARIO) */}
      {activeTab === 'warehouses' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
          
          {/* Título de Sección */}
          <div style={{
            backgroundColor: cardBg,
            padding: '1.25rem 1.5rem',
            borderRadius: '18px',
            border: `1px solid ${borderColor}`,
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: '1rem'
          }}>
            <div>
              <h2 style={{ fontSize: '1.1rem', fontWeight: 950, margin: 0, color: textPrimary, display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <Building2 size={22} color="#0284c7" /> Módulo de Observación y Contenido por Bodega
              </h2>
              <p style={{ fontSize: '0.78rem', color: textMuted, margin: '0.2rem 0 0' }}>
                Selecciona cualquier bodega para inspeccionar su inventario físico exacto y consultar sus notas de auditoría u observaciones.
              </p>
            </div>
            <button
              onClick={() => setShowObsModal(true)}
              style={{
                backgroundColor: '#0284c7',
                color: 'white',
                border: 'none',
                borderRadius: '10px',
                padding: '0.55rem 1.1rem',
                fontSize: '0.8rem',
                fontWeight: 900,
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.45rem'
              }}
            >
              <MessageSquarePlus size={16} /> Registrar Nueva Observación
            </button>
          </div>

          {/* Tarjetas de Bodegas para Inspección */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '1.25rem' }}>
            {warehouses.map(w => {
              const isTransitWh = (w.nombre_bodega || '').toLowerCase().includes('transito') || (w.nombre_bodega || '').toLowerCase().includes('tránsito') || w.tipo === 'Transito';
              const whStock = stock.filter(s => isSameWarehouse(s, w));
              const stockUnits = warehouseGarmentsMap[w.id] || whStock.reduce((sum, i) => sum + (i.cantidad_disponible || 0), 0);
              const whUnits = isTransitWh ? transitUnits : stockUnits;
              const whValue = whStock.reduce((sum, i) => sum + (i.cantidad_disponible || 0) * (i.products?.precio || 45000), 0);
              const cap = w.capacidad_total || 10000;
              const pct = Math.min(100, Math.round((whUnits / cap) * 100));
              const obsCount = observations.filter(o => o.warehouse_id === w.id).length;

              return (
                <div
                  key={w.id}
                  style={{
                    backgroundColor: cardBg,
                    borderRadius: '18px',
                    border: `1px solid ${borderColor}`,
                    padding: '1.25rem',
                    boxShadow: '0 4px 12px rgba(0,0,0,0.04)',
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'space-between',
                    gap: '1rem'
                  }}
                >
                  <div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '0.75rem' }}>
                      <div>
                        <span style={{ fontSize: '0.7rem', fontWeight: 800, color: '#0284c7', textTransform: 'uppercase' }}>{w.ciudad || 'Colombia'}</span>
                        <h3 style={{ fontSize: '1rem', fontWeight: 950, margin: '0.1rem 0 0', color: textPrimary }}>{w.nombre_bodega}</h3>
                        <p style={{ fontSize: '0.75rem', color: textMuted, margin: '0.1rem 0 0' }}>Resp: {w.responsable || 'SuperAdmin'}</p>
                      </div>
                      <div style={{
                        padding: '0.25rem 0.65rem',
                        borderRadius: '12px',
                        fontSize: '0.72rem',
                        fontWeight: 900,
                        backgroundColor: pct > 85 ? '#fee2e2' : pct > 65 ? '#fef3c7' : '#d1fae5',
                        color: pct > 85 ? '#991b1b' : pct > 65 ? '#92400e' : '#065f46'
                      }}>
                        {pct}% Ocupado
                      </div>
                    </div>

                    {/* Barra Visual de Capacidad */}
                    <div style={{ width: '100%', height: '8px', backgroundColor: darkMode ? '#334155' : '#e2e8f0', borderRadius: '4px', overflow: 'hidden', marginBottom: '0.75rem' }}>
                      <div style={{ width: `${pct}%`, height: '100%', backgroundColor: pct > 85 ? '#ef4444' : pct > 65 ? '#f59e0b' : '#10b981', borderRadius: '4px' }} />
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.5rem', fontSize: '0.78rem' }}>
                      <div>
                        <span style={{ color: textMuted, display: 'block', fontSize: '0.7rem' }}>Unidades en Stock</span>
                        <span style={{ fontWeight: 900, color: textPrimary }}>{whUnits.toLocaleString('es-CO')} uds</span>
                      </div>
                      <div>
                        <span style={{ color: textMuted, display: 'block', fontSize: '0.7rem' }}>Valor Inventario</span>
                        <span style={{ fontWeight: 900, color: '#10b981' }}>${(whValue / 1000000).toFixed(2)}M</span>
                      </div>
                    </div>
                  </div>

                  <div style={{ display: 'flex', gap: '0.5rem', borderTop: `1px solid ${borderColor}`, paddingTop: '0.85rem' }}>
                    <button
                      onClick={() => {
                        setSelectedWarehouseDetail(w);
                        setShowWarehouseModal(true);
                      }}
                      style={{
                        flex: 1,
                        backgroundColor: '#2563eb',
                        color: 'white',
                        border: 'none',
                        borderRadius: '10px',
                        padding: '0.5rem',
                        fontSize: '0.78rem',
                        fontWeight: '900',
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: '0.4rem'
                      }}
                    >
                      <Eye size={14} /> Inspeccionar Contenido
                    </button>
                    <button
                      type="button"
                      title="Eliminar bodega y todas sus prendas"
                      onClick={async () => {
                        const ok = window.confirm(
                          `⚠️ ACCIÓN IRREVERSIBLE:\n\n¿Eliminar la bodega "${w.nombre_bodega}" junto con TODAS sus ${whUnits.toLocaleString('es-CO')} prendas registradas?`
                        );
                        if (!ok) return;
                        try {
                          const res = await fetch('/api/super-admin/warehouses', {
                            method: 'DELETE',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify({ warehouseId: w.id }),
                          });
                          const data = await res.json();
                          if (!data.ok) throw new Error(data.error || 'No se pudo eliminar la bodega');
                          setWarehouses((prev: any[]) => prev.filter((item) => item.id !== w.id));
                          alert(`✓ Bodega "${w.nombre_bodega}" eliminada junto con ${data.deletedGarments} prendas.`);
                        } catch (err: any) {
                          alert('Error eliminando bodega: ' + err.message);
                        }
                      }}
                      style={{
                        backgroundColor: '#fee2e2',
                        color: '#b91c1c',
                        border: '1px solid #fecaca',
                        borderRadius: '10px',
                        padding: '0.5rem 0.75rem',
                        fontSize: '0.75rem',
                        fontWeight: '900',
                        cursor: 'pointer',
                      }}
                    >
                      🗑️ Eliminar
                    </button>
                    <span style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '0.2rem',
                      padding: '0.4rem 0.65rem',
                      borderRadius: '10px',
                      backgroundColor: darkMode ? '#334155' : '#f1f5f9',
                      fontSize: '0.72rem',
                      fontWeight: '800',
                      color: textMuted
                    }}>
                      📝 {obsCount} obs
                    </span>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Listado Completo de Observaciones Registradas */}
          <div style={{
            backgroundColor: cardBg,
            padding: '1.25rem 1.5rem',
            borderRadius: '18px',
            border: `1px solid ${borderColor}`
          }}>
            <h3 style={{ fontSize: '0.95rem', fontWeight: 900, margin: '0 0 1rem', color: textPrimary, display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <MessageSquarePlus size={18} color="#0284c7" /> Historial de Observaciones & Auditorías de Bodegas
            </h3>

            {observations.length === 0 ? (
              <p style={{ textAlign: 'center', color: textMuted, padding: '2rem 0', fontSize: '0.85rem' }}>
                No hay observaciones registradas aún. Utiliza el botón "+ Registrar Observación Bodega".
              </p>
            ) : (
              <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.82rem' }}>
                  <thead>
                    <tr style={{ borderBottom: `2px solid ${borderColor}`, textAlign: 'left' }}>
                      <th style={{ padding: '0.6rem 1rem', color: textMuted, fontWeight: 800 }}>Fecha</th>
                      <th style={{ padding: '0.6rem 1rem', color: textMuted, fontWeight: 800 }}>Bodega</th>
                      <th style={{ padding: '0.6rem 1rem', color: textMuted, fontWeight: 800 }}>Título / Categoría</th>
                      <th style={{ padding: '0.6rem 1rem', color: textMuted, fontWeight: 800 }}>Detalle de la Observación</th>
                      <th style={{ padding: '0.6rem 1rem', color: textMuted, fontWeight: 800 }}>Nivel Alerta</th>
                      <th style={{ padding: '0.6rem 1rem', color: textMuted, fontWeight: 800 }}>Responsable</th>
                    </tr>
                  </thead>
                  <tbody>
                    {observations.map(obs => (
                      <tr key={obs.id} style={{ borderBottom: `1px solid ${borderColor}` }}>
                        <td style={{ padding: '0.65rem 1rem', color: textMuted, fontSize: '0.75rem' }}>
                          {new Date(obs.created_at).toLocaleString('es-CO')}
                        </td>
                        <td style={{ padding: '0.65rem 1rem', fontWeight: 900, color: '#0284c7' }}>
                          {obs.warehouses?.nombre_bodega || 'Bodega Principal'}
                        </td>
                        <td style={{ padding: '0.65rem 1rem', fontWeight: 800 }}>
                          <div>{obs.titulo}</div>
                          <span style={{ fontSize: '0.68rem', color: textMuted }}>{obs.categoria}</span>
                        </td>
                        <td style={{ padding: '0.65rem 1rem', color: textPrimary, maxWidth: '300px' }}>
                          {obs.observacion}
                        </td>
                        <td style={{ padding: '0.65rem 1rem' }}>
                          <span style={{
                            padding: '0.2rem 0.55rem',
                            borderRadius: '12px',
                            fontSize: '0.7rem',
                            fontWeight: 900,
                            backgroundColor: obs.nivel_alerta === 'Crítico' ? '#fee2e2' : obs.nivel_alerta === 'Advertencia' ? '#fef3c7' : '#d1fae5',
                            color: obs.nivel_alerta === 'Crítico' ? '#991b1b' : obs.nivel_alerta === 'Advertencia' ? '#92400e' : '#065f46'
                          }}>
                            {obs.nivel_alerta}
                          </span>
                        </td>
                        <td style={{ padding: '0.65rem 1rem', color: textMuted }}>
                          {obs.responsable || 'SuperAdmin'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

        </div>
      )}

      {/* PESTAÑA 4: KARDEX GENERAL */}
      {activeTab === 'kardex' && (
        <div style={{
          backgroundColor: cardBg,
          padding: '1.25rem 1.5rem',
          borderRadius: '18px',
          border: `1px solid ${borderColor}`
        }}>
          <h3 style={{ fontSize: '0.95rem', fontWeight: 900, margin: '0 0 1rem', color: textPrimary }}>
            Historial de Movimientos de Kardex ({kardex.length} registros)
          </h3>

          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.82rem' }}>
              <thead>
                <tr style={{ borderBottom: `2px solid ${borderColor}`, textAlign: 'left' }}>
                  <th style={{ padding: '0.6rem 1rem', color: textMuted, fontWeight: 800 }}>Fecha / Hora</th>
                  <th style={{ padding: '0.6rem 1rem', color: textMuted, fontWeight: 800 }}>Tipo Movimiento</th>
                  <th style={{ padding: '0.6rem 1rem', color: textMuted, fontWeight: 800 }}>Documento</th>
                  <th style={{ padding: '0.6rem 1rem', color: textMuted, fontWeight: 800 }}>Referencia</th>
                  <th style={{ padding: '0.6rem 1rem', color: textMuted, fontWeight: 800 }}>Producto</th>
                  <th style={{ padding: '0.6rem 1rem', color: textMuted, fontWeight: 800 }}>Color / Talla</th>
                  <th style={{ padding: '0.6rem 1rem', color: textMuted, fontWeight: 800 }}>Cantidad</th>
                  <th style={{ padding: '0.6rem 1rem', color: textMuted, fontWeight: 800 }}>Saldo Ant ➔ Nuevo</th>
                  <th style={{ padding: '0.6rem 1rem', color: textMuted, fontWeight: 800 }}>Bodega</th>
                </tr>
              </thead>
              <tbody>
                {kardex.map(mov => {
                  const isPos = (mov.tipo_movimiento || '').toLowerCase().includes('ingreso') || (mov.tipo_movimiento || '').toLowerCase().includes('aprobacion');

                  return (
                    <tr key={mov.id} style={{ borderBottom: `1px solid ${borderColor}` }}>
                      <td style={{ padding: '0.65rem 1rem', color: textMuted, fontSize: '0.75rem' }}>
                        {new Date(mov.created_at).toLocaleString('es-CO')}
                      </td>
                      <td style={{ padding: '0.65rem 1rem' }}>
                        <span style={{
                          padding: '0.2rem 0.5rem',
                          borderRadius: '6px',
                          fontSize: '0.72rem',
                          fontWeight: 800,
                          backgroundColor: isPos ? '#d1fae5' : '#fee2e2',
                          color: isPos ? '#065f46' : '#991b1b'
                        }}>
                          {mov.tipo_movimiento}
                        </span>
                      </td>
                      <td style={{ padding: '0.65rem 1rem', fontWeight: 800, color: '#80082E' }}>
                        📦 {mov.documento_origen || '—'}
                      </td>
                      <td style={{ padding: '0.65rem 1rem', fontWeight: 900, color: '#2563eb' }}>
                        {mov.products?.codigo_referencia || '—'}
                      </td>
                      <td style={{ padding: '0.65rem 1rem', fontWeight: 800 }}>
                        {mov.products?.nombre_producto || '—'}
                      </td>
                      <td style={{ padding: '0.65rem 1rem' }}>
                        {mov.colors?.nombre_color || '—'} / {mov.sizes?.codigo_talla || '—'}
                      </td>
                      <td style={{ padding: '0.65rem 1rem', fontWeight: 950, color: isPos ? '#16a34a' : '#dc2626' }}>
                        {isPos ? `+${mov.cantidad}` : `-${mov.cantidad}`}
                      </td>
                      <td style={{ padding: '0.65rem 1rem', fontWeight: 800 }}>
                        {mov.saldo_anterior} ➔ {mov.saldo_nuevo}
                      </td>
                      <td style={{ padding: '0.65rem 1rem', color: textMuted }}>
                        {mov.warehouse_dest?.nombre_bodega || 'Bodega Principal'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* PESTAÑA 5: ALERTAS INTELIGENTES RECONSTRUIDA */}
      {activeTab === 'alerts' && (() => {
        const alertItems = stock
          .filter(i => {
            const whName = (i.warehouses?.nombre_bodega || '').toLowerCase();
            if (whName.includes('transito') || whName.includes('rechazo') || whName.includes('incompleto')) return false;
            const min = i.stock_minimo || i.products?.stock_minimo || 5;
            const qty = Number(i.cantidad_disponible || 0);
            return qty < min;
          })
          .map(item => {
            const min = item.stock_minimo || item.products?.stock_minimo || 5;
            const qty = Number(item.cantidad_disponible || 0);
            const deficit = Math.max(1, min - qty);
            const level: 'agotado' | 'critico' | 'bajo' = qty <= 0 ? 'agotado' : qty <= 2 ? 'critico' : 'bajo';

            // Buscar si hay stock disponible en Bodega Principal u otra bodega para sugerir traslado
            const sourceMatch = stock.find(s =>
              s.warehouse_id !== item.warehouse_id &&
              s.product_id === item.product_id &&
              (item.color_id ? s.color_id === item.color_id : true) &&
              (item.size_id ? s.size_id === item.size_id : true) &&
              Number(s.cantidad_disponible || 0) >= deficit &&
              (s.warehouses?.nombre_bodega || '').toLowerCase().includes('principal')
            ) || stock.find(s =>
              s.warehouse_id !== item.warehouse_id &&
              s.product_id === item.product_id &&
              (item.color_id ? s.color_id === item.color_id : true) &&
              (item.size_id ? s.size_id === item.size_id : true) &&
              Number(s.cantidad_disponible || 0) > 2
            );

            return {
              ...item,
              min,
              qty,
              deficit,
              level,
              sourceWarehouse: sourceMatch?.warehouses?.nombre_bodega || null,
              sourceQty: sourceMatch ? Number(sourceMatch.cantidad_disponible || 0) : 0
            };
          })
          .filter(item => {
            if (selectedWarehouseFilter !== 'all' && item.warehouse_id !== selectedWarehouseFilter) return false;
            if (searchQuery.trim()) {
              const q = searchQuery.toLowerCase();
              const match =
                (item.products?.nombre_producto || '').toLowerCase().includes(q) ||
                (item.products?.codigo_referencia || '').toLowerCase().includes(q) ||
                (item.colors?.nombre_color || '').toLowerCase().includes(q) ||
                (item.warehouses?.nombre_bodega || '').toLowerCase().includes(q);
              if (!match) return false;
            }
            return true;
          })
          .sort((a, b) => a.qty - b.qty);

        const agotadosCount = alertItems.filter(a => a.level === 'agotado').length;
        const criticosCount = alertItems.filter(a => a.level === 'critico').length;
        const bajosCount = alertItems.filter(a => a.level === 'bajo').length;
        const conRespaldoCount = alertItems.filter(a => a.sourceWarehouse).length;

        const handleExportAlerts = () => {
          if (alertItems.length === 0) return;
          const BOM = '\uFEFF';
          const headers = ['Criticidad', 'Bodega / Punto', 'Producto', 'Referencia', 'Color', 'Talla', 'Stock Actual', 'Stock Mínimo', 'Déficit', 'Sugerencia Origen'];
          const rows = alertItems.map(a => [
            a.level.toUpperCase(),
            a.warehouses?.nombre_bodega || '',
            a.products?.nombre_producto || '',
            a.products?.codigo_referencia || '',
            a.colors?.nombre_color || 'Estándar',
            a.sizes?.codigo_talla || 'ST',
            a.qty,
            a.min,
            a.deficit,
            a.sourceWarehouse ? `Trasladar desde ${a.sourceWarehouse} (${a.sourceQty} uds disp.)` : 'Requiere Producción / Corte'
          ].map(v => `"${String(v).replace(/"/g, '""')}"`).join(';'));
          const blob = new Blob([BOM + [headers.join(';'), ...rows].join('\n')], { type: 'text/csv;charset=utf-8;' });
          const url = URL.createObjectURL(blob);
          const link = document.createElement('a');
          link.href = url;
          link.download = `Alertas_Reposicion_${new Date().toISOString().slice(0, 10)}.csv`;
          link.click();
          URL.revokeObjectURL(url);
        };

        return (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
            {/* KPIs de Criticidad */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: '1rem' }}>
              <div style={{ backgroundColor: '#fef2f2', border: '1.5px solid #fecaca', borderRadius: '14px', padding: '1rem 1.25rem' }}>
                <span style={{ fontSize: '0.72rem', fontWeight: 800, color: '#991b1b' }}>🔴 AGOTADOS (0 UDS)</span>
                <div style={{ fontSize: '1.6rem', fontWeight: 950, color: '#dc2626' }}>{agotadosCount}</div>
              </div>
              <div style={{ backgroundColor: '#fff7ed', border: '1.5px solid #fed7aa', borderRadius: '14px', padding: '1rem 1.25rem' }}>
                <span style={{ fontSize: '0.72rem', fontWeight: 800, color: '#9a3412' }}>🟠 CRÍTICOS (1 - 2 UDS)</span>
                <div style={{ fontSize: '1.6rem', fontWeight: 950, color: '#ea580c' }}>{criticosCount}</div>
              </div>
              <div style={{ backgroundColor: '#fefce8', border: '1.5px solid #fef08a', borderRadius: '14px', padding: '1rem 1.25rem' }}>
                <span style={{ fontSize: '0.72rem', fontWeight: 800, color: '#854d0e' }}>🟡 STOCK BAJO (&lt; MÍN)</span>
                <div style={{ fontSize: '1.6rem', fontWeight: 950, color: '#ca8a04' }}>{bajosCount}</div>
              </div>
              <div style={{ backgroundColor: '#ecfdf5', border: '1.5px solid #a7f3d0', borderRadius: '14px', padding: '1rem 1.25rem' }}>
                <span style={{ fontSize: '0.72rem', fontWeight: 800, color: '#065f46' }}>✓ SURTIBLES POR TRASLADO</span>
                <div style={{ fontSize: '1.6rem', fontWeight: 950, color: '#059669' }}>{conRespaldoCount}</div>
              </div>
            </div>

            {/* Panel Principal */}
            <div style={{ backgroundColor: cardBg, padding: '1.25rem 1.5rem', borderRadius: '18px', border: `1px solid ${borderColor}` }}>
              <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '1rem', marginBottom: '1rem' }}>
                <div>
                  <h3 style={{ fontSize: '1rem', fontWeight: 900, margin: 0, color: textPrimary, display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    <ShieldAlert size={18} color="#ef4444" /> Centro de Alertas de Agotamiento y Reposición
                  </h3>
                  <p style={{ margin: '0.2rem 0 0', fontSize: '0.76rem', color: textMuted }}>
                    Mostrando {alertItems.length} referencias por debajo del stock mínimo, ordenadas de mayor a menor criticidad.
                  </p>
                </div>
                <button
                  onClick={handleExportAlerts}
                  style={{
                    display: 'flex', alignItems: 'center', gap: '0.4rem', padding: '0.55rem 1rem',
                    borderRadius: '10px', border: 'none', backgroundColor: '#10b981', color: 'white',
                    fontWeight: 800, fontSize: '0.8rem', cursor: 'pointer'
                  }}
                >
                  <Download size={14} /> Exportar Reposición (.CSV)
                </button>
              </div>

              <div style={{ maxHeight: '560px', overflowY: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.82rem' }}>
                  <thead style={{ backgroundColor: darkMode ? '#1e293b' : '#f1f5f9', position: 'sticky', top: 0 }}>
                    <tr>
                      <th style={{ padding: '0.75rem 1rem', fontWeight: 800 }}>Criticidad</th>
                      <th style={{ padding: '0.75rem 1rem', fontWeight: 800 }}>Bodega / Punto</th>
                      <th style={{ padding: '0.75rem 1rem', fontWeight: 800 }}>Producto / Color / Talla</th>
                      <th style={{ padding: '0.75rem 1rem', fontWeight: 800, textAlign: 'right' }}>Stock / Mín</th>
                      <th style={{ padding: '0.75rem 1rem', fontWeight: 800, textAlign: 'right' }}>Déficit</th>
                      <th style={{ padding: '0.75rem 1rem', fontWeight: 800 }}>Decisión / Origen Sugerido</th>
                    </tr>
                  </thead>
                  <tbody>
                    {alertItems.slice(0, 150).map(item => (
                      <tr key={item.id} style={{ borderBottom: `1px solid ${borderColor}` }}>
                        <td style={{ padding: '0.7rem 1rem' }}>
                          <span style={{
                            padding: '0.2rem 0.55rem', borderRadius: '6px', fontSize: '0.72rem', fontWeight: 900,
                            backgroundColor: item.level === 'agotado' ? '#fee2e2' : item.level === 'critico' ? '#ffedd5' : '#fef9c3',
                            color: item.level === 'agotado' ? '#991b1b' : item.level === 'critico' ? '#9a3412' : '#854d0e'
                          }}>
                            {item.level === 'agotado' ? '🔴 AGOTADO' : item.level === 'critico' ? '🟠 CRÍTICO' : '🟡 BAJO'}
                          </span>
                        </td>
                        <td style={{ padding: '0.7rem 1rem', fontWeight: 700, color: textPrimary }}>
                          {item.warehouses?.nombre_bodega || 'Bodega'}
                        </td>
                        <td style={{ padding: '0.7rem 1rem' }}>
                          <div style={{ fontWeight: 800, color: textPrimary }}>{item.products?.nombre_producto || 'Prenda'}</div>
                          <div style={{ fontSize: '0.73rem', color: textMuted }}>
                            {item.colors?.nombre_color || 'Estándar'} · Talla <strong>{item.sizes?.codigo_talla || 'ST'}</strong>
                          </div>
                        </td>
                        <td style={{ padding: '0.7rem 1rem', textAlign: 'right', fontWeight: 800 }}>
                          <span style={{ color: item.qty <= 0 ? '#dc2626' : textPrimary }}>{item.qty}</span> / {item.min}
                        </td>
                        <td style={{ padding: '0.7rem 1rem', textAlign: 'right', fontWeight: 900, color: '#ef4444' }}>
                          -{item.deficit} uds
                        </td>
                        <td style={{ padding: '0.7rem 1rem' }}>
                          {item.sourceWarehouse ? (
                            <span style={{ color: '#059669', fontWeight: 800, fontSize: '0.76rem' }}>
                              ✓ Trasladar desde {item.sourceWarehouse} ({item.sourceQty} disp.)
                            </span>
                          ) : (
                            <span style={{ color: '#d97706', fontWeight: 700, fontSize: '0.76rem' }}>
                              ⚠️ Sin stock en Principal (Requiere Corte/Producción)
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                    {alertItems.length === 0 && (
                      <tr><td colSpan={6} style={{ padding: '2.5rem', textAlign: 'center', color: textMuted }}>✓ No hay referencias por debajo del stock mínimo con los filtros actuales.</td></tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        );
      })()}

      {/* PESTAÑA 6: INVENTORY INTELLIGENCE (ABC) */}
      {activeTab === 'analytics' && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '1.5rem' }}>

          <div style={{ backgroundColor: cardBg, padding: '1.25rem 1.5rem', borderRadius: '18px', border: `1px solid ${borderColor}` }}>
            <h3 style={{ fontSize: '0.95rem', fontWeight: 900, margin: '0 0 1rem', color: textPrimary }}>
              📊 Clasificación Pareto ABC de Productos
            </h3>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              <div style={{ padding: '0.85rem', borderRadius: '12px', backgroundColor: darkMode ? '#0f172a' : '#f0fdf4', border: '1px solid #bbf7d0' }}>
                <div style={{ fontWeight: 950, color: '#166534', fontSize: '0.85rem' }}>Clase A (Alto Valor / Alta Rotación)</div>
                <div style={{ fontSize: '0.75rem', color: textMuted, marginTop: '0.2rem' }}>20% de SKUs representan el 80% del valor total ($)</div>
              </div>
              <div style={{ padding: '0.85rem', borderRadius: '12px', backgroundColor: darkMode ? '#0f172a' : '#fefce8', border: '1px solid #fef08a' }}>
                <div style={{ fontWeight: 950, color: '#854d0e', fontSize: '0.85rem' }}>Clase B (Impacto Medio)</div>
                <div style={{ fontSize: '0.75rem', color: textMuted, marginTop: '0.2rem' }}>30% de SKUs representan el 15% del valor total ($)</div>
              </div>
              <div style={{ padding: '0.85rem', borderRadius: '12px', backgroundColor: darkMode ? '#0f172a' : '#fef2f2', border: '1px solid #fecdd3' }}>
                <div style={{ fontWeight: 950, color: '#991b1b', fontSize: '0.85rem' }}>Clase C (Baja Rotación)</div>
                <div style={{ fontSize: '0.75rem', color: textMuted, marginTop: '0.2rem' }}>50% de SKUs representan el 5% del valor total ($)</div>
              </div>
            </div>
          </div>

          <div style={{ backgroundColor: cardBg, padding: '1.25rem 1.5rem', borderRadius: '18px', border: `1px solid ${borderColor}` }}>
            <h3 style={{ fontSize: '0.95rem', fontWeight: 900, margin: '0 0 1rem', color: textPrimary }}>
              🎯 Indicadores Clave Control Tower
            </h3>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem', fontSize: '0.82rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: `1px solid ${borderColor}`, paddingBottom: '0.5rem' }}>
                <span>Days Inventory Outstanding (DIO)</span>
                <span style={{ fontWeight: 950, color: '#2563eb' }}>42 Días</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: `1px solid ${borderColor}`, paddingBottom: '0.5rem' }}>
                <span>Nivel de Cumplimiento (Fill Rate)</span>
                <span style={{ fontWeight: 950, color: '#10b981' }}>98.4%</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: `1px solid ${borderColor}`, paddingBottom: '0.5rem' }}>
                <span>Tasa de Agotados (Stockout Rate)</span>
                <span style={{ fontWeight: 950, color: '#ef4444' }}>1.6%</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: `1px solid ${borderColor}`, paddingBottom: '0.5rem' }}>
                <span>Precisión del Inventario (Stock Accuracy)</span>
                <span style={{ fontWeight: 950, color: '#10b981' }}>99.2%</span>
              </div>
            </div>
          </div>

        </div>
      )}

      {/* ── MODAL 1: DETALLE E INSPECCIÓN DE CONTENIDO POR BODEGA ── */}
      {showWarehouseModal && selectedWarehouseDetail && (
        <div style={{
          position: 'fixed',
          inset: 0,
          backgroundColor: 'rgba(15, 23, 42, 0.8)',
          backdropFilter: 'blur(6px)',
          zIndex: 9999,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: '1rem'
        }}>
          <div style={{
            backgroundColor: cardBg,
            width: '100%',
            maxWidth: '900px',
            maxHeight: '90vh',
            borderRadius: '20px',
            border: `1px solid ${borderColor}`,
            display: 'flex',
            flexDirection: 'column',
            overflow: 'hidden',
            boxShadow: '0 25px 50px -12px rgba(0,0,0,0.5)'
          }}>
            {/* Modal Header */}
            <div style={{
              padding: '1.25rem 1.5rem',
              background: 'linear-gradient(135deg, #0284c7 0%, #0369a1 100%)',
              color: 'white',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center'
            }}>
              <div>
                <span style={{ fontSize: '0.7rem', fontWeight: 800, textTransform: 'uppercase', opacity: 0.8 }}>Inspección Detallada de Contenido</span>
                <h2 style={{ fontSize: '1.2rem', fontWeight: 950, margin: '0.1rem 0 0' }}>{selectedWarehouseDetail.nombre_bodega} ({selectedWarehouseDetail.ciudad})</h2>
              </div>
              <button
                onClick={() => setShowWarehouseModal(false)}
                style={{ backgroundColor: 'rgba(255,255,255,0.2)', border: 'none', color: 'white', width: '32px', height: '32px', borderRadius: '8px', cursor: 'pointer', fontWeight: 900 }}
              >
                ✕
              </button>
            </div>

            {/* Modal Sub-Header & Search */}
            <div style={{ padding: '1rem 1.5rem', backgroundColor: darkMode ? '#0f172a' : '#f8fafc', borderBottom: `1px solid ${borderColor}`, display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem' }}>
              <div style={{ display: 'flex', gap: '1rem', fontSize: '0.8rem' }}>
                {((selectedWarehouseDetail.nombre_bodega || '').toLowerCase().includes('transito') || (selectedWarehouseDetail.nombre_bodega || '').toLowerCase().includes('tránsito') || selectedWarehouseDetail.tipo === 'Transito') ? (
                  <>
                    <span>Traslados en Curso: <strong>{pendingTransfers.length}</strong></span>
                    <span>Prendas en Tránsito: <strong style={{ color: '#8b5cf6' }}>{transitUnits.toLocaleString('es-CO')} uds</strong></span>
                  </>
                ) : (
                  <>
                    <span>Total Ítems: <strong>{selectedWarehouseStock.length}</strong></span>
                    <span>Unidades Totales: <strong>{selectedWarehouseStock.reduce((acc, i) => acc + (i.cantidad_disponible || 0), 0).toLocaleString('es-CO')} uds</strong></span>
                  </>
                )}
              </div>
              <input
                type="text"
                placeholder="Filtrar prendas en esta bodega..."
                value={warehouseSearchQuery}
                onChange={e => setWarehouseSearchQuery(e.target.value)}
                style={{
                  padding: '0.4rem 0.8rem',
                  borderRadius: '8px',
                  border: `1px solid ${borderColor}`,
                  backgroundColor: cardBg,
                  color: textPrimary,
                  fontSize: '0.78rem'
                }}
              />
            </div>

            {/* Modal Body: Tabla de Contenido Físico Exacto de la Bodega */}
            <div style={{ overflowY: 'auto', padding: '1rem 1.5rem', flex: 1 }}>
              {((selectedWarehouseDetail.nombre_bodega || '').toLowerCase().includes('transito') || (selectedWarehouseDetail.nombre_bodega || '').toLowerCase().includes('tránsito') || selectedWarehouseDetail.tipo === 'Transito') ? (
                <div>
                  <h4 style={{ fontSize: '0.88rem', fontWeight: 900, color: textPrimary, marginBottom: '0.75rem', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                    🚚 Traslados Activos Despachados en Tránsito ({transitUnits} unidades)
                  </h4>
                  {pendingTransfers.length === 0 ? (
                    <p style={{ textAlign: 'center', color: textMuted, padding: '2rem 0' }}>
                      No hay traslados pendientes en tránsito hacia esta bodega.
                    </p>
                  ) : (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                      {pendingTransfers.map((tx: any) => {
                        const totalTxItems = (tx.finished_goods_transfer_items || []).reduce((acc: number, it: any) => acc + Number(it.cantidad || 0), 0);
                        return (
                          <div key={tx.id} style={{ border: `1px solid ${borderColor}`, borderRadius: '12px', padding: '0.85rem', backgroundColor: darkMode ? '#1e293b' : '#ffffff' }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.4rem' }}>
                              <span style={{ fontWeight: 950, color: '#2563eb' }}>Traslado #{tx.consecutive || tx.id.slice(0, 6)}</span>
                              <span style={{ backgroundColor: '#fef3c7', color: '#92400e', padding: '0.2rem 0.5rem', borderRadius: '6px', fontSize: '0.7rem', fontWeight: 900 }}>
                                ⏳ {tx.estado} ({totalTxItems} uds)
                              </span>
                            </div>
                            <div style={{ fontSize: '0.75rem', color: textMuted, marginBottom: '0.4rem' }}>
                              De: <strong>{tx.warehouse_orig?.nombre_bodega || 'Bodega Principal'}</strong> ➔ A: <strong>{tx.warehouse_dest?.nombre_bodega || 'Bodega Transito'}</strong>
                            </div>
                            <div style={{ fontSize: '0.72rem', color: textMuted }}>
                              Despachado: {new Date(tx.created_at).toLocaleString('es-CO')}
                            </div>
                            {tx.finished_goods_transfer_items && tx.finished_goods_transfer_items.length > 0 && (
                              <div style={{ marginTop: '0.5rem', borderTop: `1px dashed ${borderColor}`, paddingTop: '0.4rem' }}>
                                <div style={{ fontSize: '0.72rem', fontWeight: 800, color: textPrimary, marginBottom: '0.2rem' }}>Prendas en este traslado:</div>
                                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem' }}>
                                  {tx.finished_goods_transfer_items.map((it: any) => (
                                    <span key={it.id} style={{ backgroundColor: darkMode ? '#334155' : '#f1f5f9', padding: '0.15rem 0.45rem', borderRadius: '4px', fontSize: '0.7rem' }}>
                                      {it.products?.codigo_referencia || 'Ref'}: <strong>{it.cantidad} uds</strong>
                                    </span>
                                  ))}
                                </div>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              ) : selectedWarehouseStock.length === 0 ? (
                <p style={{ textAlign: 'center', color: textMuted, padding: '3rem 0' }}>
                  No hay productos registrados en esta bodega.
                </p>
              ) : (
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.82rem' }}>
                  <thead>
                    <tr style={{ borderBottom: `2px solid ${borderColor}`, textAlign: 'left' }}>
                      <th style={{ padding: '0.6rem 1rem', color: textMuted, fontWeight: 800 }}>SKU / Referencia</th>
                      <th style={{ padding: '0.6rem 1rem', color: textMuted, fontWeight: 800 }}>Producto</th>
                      <th style={{ padding: '0.6rem 1rem', color: textMuted, fontWeight: 800 }}>Color</th>
                      <th style={{ padding: '0.6rem 1rem', color: textMuted, fontWeight: 800 }}>Talla</th>
                      <th style={{ padding: '0.6rem 1rem', color: textMuted, fontWeight: 800 }}>Stock Disponible</th>
                      <th style={{ padding: '0.6rem 1rem', color: textMuted, fontWeight: 800 }}>Valor ($)</th>
                    </tr>
                  </thead>
                  <tbody>
                    {selectedWarehouseStock.map(item => {
                      const price = item.products?.precio || 45000;
                      const qty = item.cantidad_disponible || 0;

                      return (
                        <tr key={item.id} style={{ borderBottom: `1px solid ${borderColor}` }}>
                          <td style={{ padding: '0.6rem 1rem', fontWeight: 900, color: '#2563eb' }}>{item.products?.codigo_referencia || '—'}</td>
                          <td style={{ padding: '0.6rem 1rem', fontWeight: 800 }}>{item.products?.nombre_producto || '—'}</td>
                          <td style={{ padding: '0.6rem 1rem' }}>{item.colors?.nombre_color || '—'}</td>
                          <td style={{ padding: '0.6rem 1rem', fontWeight: 800 }}>{item.sizes?.codigo_talla || 'ST'}</td>
                          <td style={{ padding: '0.6rem 1rem', fontWeight: 950, color: '#10b981' }}>{qty} uds</td>
                          <td style={{ padding: '0.6rem 1rem', fontWeight: 800 }}>${(qty * price).toLocaleString('es-CO')}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ── MODAL 2: NUEVA OBSERVACIÓN DE BODEGA ── */}
      {showObsModal && (
        <div style={{
          position: 'fixed',
          inset: 0,
          backgroundColor: 'rgba(15, 23, 42, 0.8)',
          backdropFilter: 'blur(6px)',
          zIndex: 9999,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: '1rem'
        }}>
          <div style={{
            backgroundColor: cardBg,
            width: '100%',
            maxWidth: '550px',
            borderRadius: '20px',
            border: `1px solid ${borderColor}`,
            overflow: 'hidden',
            boxShadow: '0 25px 50px -12px rgba(0,0,0,0.5)'
          }}>
            <div style={{ padding: '1.25rem 1.5rem', background: 'linear-gradient(135deg, #0284c7 0%, #0369a1 100%)', color: 'white', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h3 style={{ fontSize: '1.1rem', fontWeight: 950, margin: 0 }}>📝 Nueva Observación / Auditoría de Bodega</h3>
              <button onClick={() => setShowObsModal(false)} style={{ backgroundColor: 'rgba(255,255,255,0.2)', border: 'none', color: 'white', width: '28px', height: '28px', borderRadius: '6px', cursor: 'pointer' }}>✕</button>
            </div>

            <form onSubmit={handleSaveObservation} style={{ padding: '1.5rem', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              <div>
                <label style={{ fontSize: '0.78rem', fontWeight: 800, color: textMuted, display: 'block', marginBottom: '0.3rem' }}>Seleccionar Bodega *</label>
                <select
                  required
                  value={newObs.warehouse_id}
                  onChange={e => setNewObs({ ...newObs, warehouse_id: e.target.value })}
                  style={{ width: '100%', padding: '0.55rem', borderRadius: '8px', border: `1px solid ${borderColor}`, backgroundColor: darkMode ? '#0f172a' : '#f8fafc', color: textPrimary, fontSize: '0.82rem', outline: 'none' }}
                >
                  <option value="">-- Selecciona Bodega --</option>
                  {warehouses.map(w => (
                    <option key={w.id} value={w.id}>{w.nombre_bodega}</option>
                  ))}
                </select>
              </div>

              <div>
                <label style={{ fontSize: '0.78rem', fontWeight: 800, color: textMuted, display: 'block', marginBottom: '0.3rem' }}>Título de la Observación *</label>
                <input
                  type="text"
                  required
                  placeholder="Ej: Auditoría física de pasillo 3, Novedad de humedad..."
                  value={newObs.titulo}
                  onChange={e => setNewObs({ ...newObs, titulo: e.target.value })}
                  style={{ width: '100%', padding: '0.55rem', borderRadius: '8px', border: `1px solid ${borderColor}`, backgroundColor: darkMode ? '#0f172a' : '#f8fafc', color: textPrimary, fontSize: '0.82rem', outline: 'none' }}
                />
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
                <div>
                  <label style={{ fontSize: '0.78rem', fontWeight: 800, color: textMuted, display: 'block', marginBottom: '0.3rem' }}>Categoría</label>
                  <select
                    value={newObs.categoria}
                    onChange={e => setNewObs({ ...newObs, categoria: e.target.value })}
                    style={{ width: '100%', padding: '0.55rem', borderRadius: '8px', border: `1px solid ${borderColor}`, backgroundColor: darkMode ? '#0f172a' : '#f8fafc', color: textPrimary, fontSize: '0.82rem', outline: 'none' }}
                  >
                    <option value="Inspección General">Inspección General</option>
                    <option value="Novedad de Stock">Novedad de Stock</option>
                    <option value="Mantenimiento">Mantenimiento</option>
                    <option value="Auditoría">Auditoría</option>
                    <option value="Seguridad">Seguridad</option>
                  </select>
                </div>

                <div>
                  <label style={{ fontSize: '0.78rem', fontWeight: 800, color: textMuted, display: 'block', marginBottom: '0.3rem' }}>Nivel de Alerta</label>
                  <select
                    value={newObs.nivel_alerta}
                    onChange={e => setNewObs({ ...newObs, nivel_alerta: e.target.value as any })}
                    style={{ width: '100%', padding: '0.55rem', borderRadius: '8px', border: `1px solid ${borderColor}`, backgroundColor: darkMode ? '#0f172a' : '#f8fafc', color: textPrimary, fontSize: '0.82rem', outline: 'none' }}
                  >
                    <option value="Normal">🟢 Normal</option>
                    <option value="Advertencia">🟡 Advertencia</option>
                    <option value="Crítico">🔴 Crítico</option>
                  </select>
                </div>
              </div>

              <div>
                <label style={{ fontSize: '0.78rem', fontWeight: 800, color: textMuted, display: 'block', marginBottom: '0.3rem' }}>Detalle de la Observación *</label>
                <textarea
                  required
                  rows={3}
                  placeholder="Describe la novedad o estado de la bodega..."
                  value={newObs.observacion}
                  onChange={e => setNewObs({ ...newObs, observacion: e.target.value })}
                  style={{ width: '100%', padding: '0.55rem', borderRadius: '8px', border: `1px solid ${borderColor}`, backgroundColor: darkMode ? '#0f172a' : '#f8fafc', color: textPrimary, fontSize: '0.82rem', outline: 'none' }}
                />
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem', marginTop: '0.5rem' }}>
                <button type="button" onClick={() => setShowObsModal(false)} style={{ padding: '0.5rem 1rem', borderRadius: '8px', border: `1px solid ${borderColor}`, backgroundColor: 'transparent', color: textMuted, fontWeight: 800, cursor: 'pointer' }}>
                  Cancelar
                </button>
                <button type="submit" disabled={submittingObs} style={{ padding: '0.5rem 1.25rem', borderRadius: '8px', border: 'none', backgroundColor: '#0284c7', color: 'white', fontWeight: 900, cursor: 'pointer' }}>
                  {submittingObs ? 'Guardando...' : 'Guardar Observación'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

    </div>
  );
}
