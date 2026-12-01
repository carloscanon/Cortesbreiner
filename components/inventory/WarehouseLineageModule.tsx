'use client';

import { useState, useEffect, useMemo } from 'react';
import { supabase } from '@/lib/supabase';
import { 
  Building2, 
  Search, 
  RefreshCw, 
  ArrowRight, 
  FileText, 
  Truck, 
  ShieldCheck, 
  History, 
  Sliders, 
  AlertTriangle, 
  CheckCircle2, 
  Download, 
  Layers, 
  Package, 
  Sparkles,
  GitCommit,
  Calendar,
  User,
  ExternalLink,
  ChevronRight,
  TrendingDown,
  TrendingUp,
  HelpCircle,
  Filter
} from 'lucide-react';

interface Warehouse {
  id: string;
  nombre_bodega: string;
  tipo?: string;
  descripcion?: string;
}

interface Product {
  id: string;
  nombre_producto: string;
  codigo_referencia: string;
  categoria?: string;
}

interface GarmentLineage {
  id: string;
  barcode: string;
  reference_name: string;
  color_name: string;
  size_code: string;
  status: string;
  warehouse_id: string;
  store_id: string | null;
  created_at: string;
  is_historical: boolean;
  historical_doc: string | null;
  order_id: string | null;
  sewing_order_id: string | null;
  quality_inspection_id: string | null;
  notes: string | null;
  // Computed lineage
  originType: 'quality' | 'transfer' | 'historical' | 'adjustment' | 'regular' | 'unknown';
  originLabel: string;
  originBadgeColor: string;
  originOrderConsecutive?: string | number;
  originOrderCode?: string;
  originWorkshop?: string;
  transferConsecutive?: string;
  transferFromWarehouse?: string;
  transferDate?: string;
  kardexMovementsCount?: number;
  lastKardexDoc?: string;
  lastKardexType?: string;
  lastKardexUser?: string;
  lastKardexDate?: string;
  suspiciousChange?: boolean;
  suspiciousReason?: string;
}

interface StockLineageSummary {
  product_id: string;
  productName: string;
  productRef: string;
  color_id: string | null;
  colorName: string;
  size_id: string | null;
  sizeCode: string;
  cantidadDisponible: number;
  primaryOrigin: string;
  transfersReceived: number;
  qualityEntries: number;
  manualAdjustments: number;
  historicalEntries: number;
  posExits: number;
  netKardexFlow: number;
  discrepancyDetected: boolean;
  discrepancyNote?: string;
  kardexHistory: any[];
}

// Helper para paginar y traer absolutamente todos los registros de Supabase sin el límite de 1,000 filas
const fetchAllDatabasePages = async (queryBuilder: any, maxRecords = 200000) => {
  let allData: any[] = [];
  let page = 0;
  const pageSize = 1000;
  while (true) {
    const { data, error } = await queryBuilder.range(page * pageSize, (page + 1) * pageSize - 1);
    if (error || !data || data.length === 0) break;
    allData = allData.concat(data);
    if (data.length < pageSize || allData.length >= maxRecords) break;
    page++;
  }
  return allData;
};

export default function WarehouseLineageModule() {
  const [warehouses, setWarehouses] = useState<Warehouse[]>([]);
  const [selectedWarehouseId, setSelectedWarehouseId] = useState<string>('');
  const [loading, setLoading] = useState(false);
  const [lastRefreshed, setLastRefreshed] = useState<string>('');

  // Mode: 'garments' (prenda a prenda / individual_garments), 'stock_flow' (resumen de stock y movimientos), or 'weekly_transfers' (consolidado semanal de traslados)
  const [viewMode, setViewMode] = useState<'garments' | 'stock_flow' | 'weekly_transfers'>('garments');

  // Filter & Search
  const [searchTerm, setSearchTerm] = useState('');
  const [filterOrigin, setFilterOrigin] = useState<string>('all');
  const [filterSuspiciousOnly, setFilterSuspiciousOnly] = useState(false);

  // Data
  const [garmentsLineage, setGarmentsLineage] = useState<GarmentLineage[]>([]);
  const [stockSummaries, setStockSummaries] = useState<StockLineageSummary[]>([]);
  const [rawTransfers, setRawTransfers] = useState<any[]>([]);
  const [selectedGarmentDetail, setSelectedGarmentDetail] = useState<GarmentLineage | null>(null);

  // Pagination for Garments Table
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [itemsPerPage, setItemsPerPage] = useState<number>(50);

  // Reset page when filters change
  useEffect(() => {
    setCurrentPage(1);
  }, [searchTerm, filterOrigin, filterSuspiciousOnly, selectedWarehouseId, viewMode]);

  // Initial fetch of warehouses
  useEffect(() => {
    fetchWarehouses();
  }, []);

  const fetchWarehouses = async () => {
    try {
      const { data, error } = await supabase
        .from('warehouses')
        .select('*')
        .order('nombre_bodega', { ascending: true });

      if (error) throw error;
      setWarehouses(data || []);
      if (data && data.length > 0 && !selectedWarehouseId) {
        // Seleccionar por defecto la primera bodega o bodega principal
        const defaultWh = data.find(w => w.nombre_bodega.toLowerCase().includes('principal')) || data[0];
        setSelectedWarehouseId(defaultWh.id);
      }
    } catch (e: any) {
      console.error('Error fetching warehouses:', e);
    }
  };

  // Trigger analysis when selected warehouse changes
  useEffect(() => {
    if (selectedWarehouseId) {
      runLineageAudit(selectedWarehouseId);
    }
  }, [selectedWarehouseId]);

  const runLineageAudit = async (warehouseId: string) => {
    setLoading(true);
    try {
      // 1. Traer TODAS las prendas individuales registradas en esta bodega (paginando sin límite artificial)
      const garmentsData = await fetchAllDatabasePages(
        supabase
          .from('individual_garments')
          .select(`
            id,
            barcode,
            reference_name,
            color_name,
            size_code,
            status,
            warehouse_id,
            store_id,
            created_at,
            updated_at,
            is_historical,
            historical_doc,
            order_id,
            sewing_order_id,
            quality_inspection_id,
            notes
          `)
          .eq('warehouse_id', warehouseId)
          .neq('status', 'vendido')
          .order('created_at', { ascending: false }),
        100000
      );

      // 2. Traer transferencias entrantes a esta bodega
      const { data: transfersData } = await supabase
        .from('finished_goods_transfers')
        .select(`
          id,
          consecutive,
          estado,
          warehouse_orig_id,
          warehouse_dest_id,
          created_at,
          updated_at,
          observaciones,
          orig:warehouses!finished_goods_transfers_warehouse_orig_id_fkey (nombre_bodega),
          finished_goods_transfer_items (
            id,
            product_id,
            color_id,
            size_id,
            cantidad,
            barcodes
          )
        `)
        .eq('warehouse_dest_id', warehouseId)
        .order('created_at', { ascending: false });

      // Mapa rápido de barcodes en traslados
      const barcodeToTransferMap = new Map<string, any>();
      (transfersData || []).forEach(tx => {
        const txDoc = `TR-${String(tx.consecutive || 0).padStart(4, '0')}`;
        const origName = (tx as any).orig?.nombre_bodega || 'Bodega Externa';
        (tx.finished_goods_transfer_items || []).forEach((it: any) => {
          if (Array.isArray(it.barcodes)) {
            it.barcodes.forEach((bc: string) => {
              if (bc && !barcodeToTransferMap.has(String(bc).trim())) {
                barcodeToTransferMap.set(String(bc).trim(), {
                  doc: txDoc,
                  origName,
                  date: tx.updated_at || tx.created_at,
                  status: tx.estado
                });
              }
            });
          }
        });
      });

      // 3. Traer Kardex completo para esta bodega (paginando para capturar todo el historial sin truncar)
      const kardexData = await fetchAllDatabasePages(
        supabase
          .from('finished_goods_kardex')
          .select(`
            id,
            product_id,
            color_id,
            size_id,
            tipo_movimiento,
            cantidad,
            saldo_anterior,
            saldo_nuevo,
            warehouse_orig_id,
            warehouse_dest_id,
            documento_origen,
            usuario,
            observaciones,
            created_at,
            products (nombre_producto, codigo_referencia),
            colors (nombre_color),
            sizes (codigo_talla)
          `)
          .or(`warehouse_dest_id.eq.${warehouseId},warehouse_orig_id.eq.${warehouseId}`)
          .order('created_at', { ascending: false }),
        50000
      );

      // 4. Traer información de Órdenes y Confecciones vinculadas en bloques
      const orderIds = Array.from(new Set((garmentsData || []).map(g => g.order_id).filter(Boolean)));
      let ordersMap = new Map<string, any>();
      if (orderIds.length > 0) {
        // Consultar por lotes de 200 IDs para soportar miles de prendas
        for (let i = 0; i < orderIds.length; i += 200) {
          const chunk = orderIds.slice(i, i + 200);
          const { data: chunkOrders } = await supabase
            .from('orders')
            .select('id, consecutive, internal_code, client_name, brand, workshop_id')
            .in('id', chunk);
          (chunkOrders || []).forEach(o => ordersMap.set(o.id, o));
        }
      }

      // Traer inspecciones de calidad para taller en bloques
      const qualityIds = Array.from(new Set((garmentsData || []).map(g => g.quality_inspection_id).filter(Boolean)));
      let qualityMap = new Map<string, any>();
      if (qualityIds.length > 0) {
        for (let i = 0; i < qualityIds.length; i += 200) {
          const chunk = qualityIds.slice(i, i + 200);
          const { data: chunkQ } = await supabase
            .from('quality_inspections')
            .select('id, workshop_name, operator_name, created_at')
            .in('id', chunk);
          (chunkQ || []).forEach(q => qualityMap.set(q.id, q));
        }
      }

      // 5. Traer existencias en finished_goods_stock para la bodega
      const { data: stockData } = await supabase
        .from('finished_goods_stock')
        .select(`
          id,
          product_id,
          color_id,
          size_id,
          cantidad_disponible,
          products (id, nombre_producto, codigo_referencia),
          colors (id, nombre_color),
          sizes (id, codigo_talla)
        `)
        .eq('warehouse_id', warehouseId);

      // Cruce de Linaje Prenda por Prenda
      const processedGarments: GarmentLineage[] = (garmentsData || []).map(g => {
        const barcodeStr = String(g.barcode || '').trim();
        const txInfo = barcodeToTransferMap.get(barcodeStr);
        const orderInfo = g.order_id ? ordersMap.get(g.order_id) : null;
        const qualityInfo = g.quality_inspection_id ? qualityMap.get(g.quality_inspection_id) : null;

        // Analizar linaje
        let originType: GarmentLineage['originType'] = 'regular';
        let originLabel = 'Ingreso de Producción Regular';
        let originBadgeColor = '#2563eb'; // blue
        let suspicious = false;
        let suspiciousReason = '';

        if (txInfo) {
          originType = 'transfer';
          originLabel = `Traslado desde ${txInfo.origName} (${txInfo.doc})`;
          originBadgeColor = '#059669'; // emerald
        } else if (g.is_historical || g.historical_doc) {
          originType = 'historical';
          originLabel = `Carga Histórica Inicial (${g.historical_doc || 'Lote Inicial'})`;
          originBadgeColor = '#7c3aed'; // purple
        } else if (qualityInfo || g.quality_inspection_id) {
          originType = 'quality';
          originLabel = `Control de Calidad (Taller: ${qualityInfo?.workshop_name || 'Satélite'})`;
          originBadgeColor = '#0284c7'; // sky
        } else if (orderInfo) {
          originType = 'quality';
          originLabel = `Orden de Corte OC-${orderInfo.consecutive || orderInfo.internal_code || ''}`;
          originBadgeColor = '#0284c7';
        } else {
          originType = 'unknown';
          originLabel = 'Origen No Documentado (Sin Orden ni Traslado)';
          originBadgeColor = '#d97706'; // amber
          suspicious = true;
          suspiciousReason = 'La prenda no tiene orden de corte, ni inspección de calidad, ni registro de traslado registrado en base de datos.';
        }

        // Buscar movimientos recientes de Kardex asociados a este producto / referencia
        const garmentRefNorm = (g.reference_name || '').toLowerCase().trim();
        const relatedKardex = (kardexData || []).filter(k => {
          const prodObj: any = Array.isArray(k.products) ? k.products[0] : k.products;
          const kProd = (prodObj?.nombre_producto || prodObj?.codigo_referencia || '').toLowerCase();
          return kProd && (garmentRefNorm.includes(kProd) || kProd.includes(garmentRefNorm));
        });

        // Detectar si hubo ajustes manuales drásticos
        const manualAdjustments = relatedKardex.filter(k => (k.tipo_movimiento || '').toLowerCase().includes('ajuste'));
        if (manualAdjustments.length > 0 && !txInfo && !g.is_historical) {
          suspicious = true;
          suspiciousReason = `Se detectaron ${manualAdjustments.length} ajustes manuales en Kardex sobre esta referencia. Posible alteración manual de stock.`;
        }

        const lastK = relatedKardex[0];

        return {
          id: g.id,
          barcode: g.barcode,
          reference_name: g.reference_name,
          color_name: g.color_name || '—',
          size_code: g.size_code || 'ST',
          status: g.status,
          warehouse_id: g.warehouse_id,
          store_id: g.store_id,
          created_at: g.created_at,
          is_historical: !!g.is_historical,
          historical_doc: g.historical_doc,
          order_id: g.order_id,
          sewing_order_id: g.sewing_order_id,
          quality_inspection_id: g.quality_inspection_id,
          notes: g.notes,
          originType,
          originLabel,
          originBadgeColor,
          originOrderConsecutive: orderInfo?.consecutive,
          originOrderCode: orderInfo?.internal_code,
          originWorkshop: qualityInfo?.workshop_name,
          transferConsecutive: txInfo?.doc,
          transferFromWarehouse: txInfo?.origName,
          transferDate: txInfo?.date ? new Date(txInfo.date).toLocaleString('es-CO') : undefined,
          kardexMovementsCount: relatedKardex.length,
          lastKardexDoc: lastK?.documento_origen || undefined,
          lastKardexType: lastK?.tipo_movimiento || undefined,
          lastKardexUser: lastK?.usuario || undefined,
          lastKardexDate: lastK?.created_at ? new Date(lastK.created_at).toLocaleString('es-CO') : undefined,
          suspiciousChange: suspicious,
          suspiciousReason: suspiciousReason || undefined
        };
      });

      // Cruce de Linaje y Flujo por SKU (Stock vs Kardex)
      const stockSummaryMap: StockLineageSummary[] = (stockData || []).map((st: any) => {
        const prod = st.products;
        const col = st.colors;
        const sz = st.sizes;

        // Filtrar movimientos Kardex específicos para este SKU y esta bodega
        const skuKardex = (kardexData || []).filter(k => 
          k.product_id === st.product_id &&
          (st.color_id ? k.color_id === st.color_id : true) &&
          (st.size_id ? k.size_id === st.size_id : true)
        );

        let transfersReceived = 0;
        let qualityEntries = 0;
        let manualAdjustments = 0;
        let historicalEntries = 0;
        let posExits = 0;
        let netFlow = 0;

        skuKardex.forEach(k => {
          const qty = Number(k.cantidad || 0);
          const mov = (k.tipo_movimiento || '').toLowerCase();
          const doc = (k.documento_origen || '').toLowerCase();

          const isIncoming = k.warehouse_dest_id === warehouseId;
          const isOutgoing = k.warehouse_orig_id === warehouseId;

          if (isIncoming) {
            netFlow += qty;
            if (mov.includes('traslado') || mov.includes('transferencia') || doc.includes('tr-')) {
              transfersReceived += qty;
            } else if (mov.includes('calidad') || mov.includes('aprobación') || doc.includes('calidad')) {
              qualityEntries += qty;
            } else if (mov.includes('histórico') || doc.includes('históric')) {
              historicalEntries += qty;
            } else if (mov.includes('ajuste') || mov.includes('corrección')) {
              manualAdjustments += qty;
            }
          }

          if (isOutgoing) {
            netFlow -= qty;
            if (mov.includes('venta') || doc.includes('pos')) {
              posExits += qty;
            }
          }
        });

        // Determinar origen predominante
        let primaryOrigin = 'Producción / Calidad';
        if (transfersReceived > qualityEntries && transfersReceived > historicalEntries) {
          primaryOrigin = 'Traslados Inter-Bodega';
        } else if (historicalEntries > qualityEntries) {
          primaryOrigin = 'Carga Histórica Inicial';
        } else if (manualAdjustments > 0 && qualityEntries === 0 && transfersReceived === 0) {
          primaryOrigin = 'Ajustes Manuales';
        }

        // Detectar posibles discrepancias lógicas
        const currentQty = Number(st.cantidad_disponible || 0);
        let discrepancyDetected = false;
        let discrepancyNote = '';

        if (currentQty > 0 && qualityEntries === 0 && transfersReceived === 0 && historicalEntries === 0) {
          discrepancyDetected = true;
          discrepancyNote = `Hay ${currentQty} uds en existencia sin soporte de entrada por Calidad, Traslado ni Histórico. Origen no verificado en Kardex.`;
        } else if (manualAdjustments > currentQty && currentQty > 0) {
          discrepancyDetected = true;
          discrepancyNote = `El volumen de ajustes manuales (${manualAdjustments}) supera el stock disponible. Ha sufrido alteraciones directas.`;
        }

        return {
          product_id: st.product_id,
          productName: prod?.nombre_producto || 'Sin Nombre',
          productRef: prod?.codigo_referencia || 'SIN-REF',
          color_id: st.color_id,
          colorName: col?.nombre_color || 'Estándar',
          size_id: st.size_id,
          sizeCode: sz?.codigo_talla || 'ST',
          cantidadDisponible: currentQty,
          primaryOrigin,
          transfersReceived,
          qualityEntries,
          manualAdjustments,
          historicalEntries,
          posExits,
          netKardexFlow: netFlow,
          discrepancyDetected,
          discrepancyNote,
          kardexHistory: skuKardex
        };
      });

      setGarmentsLineage(processedGarments);
      setStockSummaries(stockSummaryMap);
      setRawTransfers(transfersData || []);
      setLastRefreshed(new Date().toLocaleTimeString('es-CO'));
    } catch (e: any) {
      console.error('Error in runLineageAudit:', e);
      alert('Error ejecutando auditoría de linaje: ' + e.message);
    } finally {
      setLoading(false);
    }
  };

  // Filtrado de prendas
  const filteredGarments = useMemo(() => {
    return garmentsLineage.filter(g => {
      const matchSearch = searchTerm === '' || 
        g.barcode?.toLowerCase().includes(searchTerm.toLowerCase()) ||
        g.reference_name?.toLowerCase().includes(searchTerm.toLowerCase()) ||
        g.color_name?.toLowerCase().includes(searchTerm.toLowerCase()) ||
        g.size_code?.toLowerCase().includes(searchTerm.toLowerCase()) ||
        g.originLabel?.toLowerCase().includes(searchTerm.toLowerCase()) ||
        (g.transferConsecutive && g.transferConsecutive.toLowerCase().includes(searchTerm.toLowerCase()));

      const matchOrigin = filterOrigin === 'all' || g.originType === filterOrigin;
      const matchSuspicious = !filterSuspiciousOnly || g.suspiciousChange;

      return matchSearch && matchOrigin && matchSuspicious;
    });
  }, [garmentsLineage, searchTerm, filterOrigin, filterSuspiciousOnly]);

  // Paginación en memoria para la lista filtrada de prendas
  const totalPages = Math.ceil(filteredGarments.length / itemsPerPage) || 1;
  const paginatedGarments = useMemo(() => {
    const start = (currentPage - 1) * itemsPerPage;
    return filteredGarments.slice(start, start + itemsPerPage);
  }, [filteredGarments, currentPage, itemsPerPage]);

  // Filtrado de stock flow
  const filteredStock = useMemo(() => {
    return stockSummaries.filter(s => {
      const matchSearch = searchTerm === '' ||
        s.productName.toLowerCase().includes(searchTerm.toLowerCase()) ||
        s.productRef.toLowerCase().includes(searchTerm.toLowerCase()) ||
        s.colorName.toLowerCase().includes(searchTerm.toLowerCase()) ||
        s.sizeCode.toLowerCase().includes(searchTerm.toLowerCase());

      const matchSuspicious = !filterSuspiciousOnly || s.discrepancyDetected;
      return matchSearch && matchSuspicious;
    });
  }, [stockSummaries, searchTerm, filterSuspiciousOnly]);

  // Totales de auditoría
  const metrics = useMemo(() => {
    const totalGarments = garmentsLineage.length;
    const fromTransfers = garmentsLineage.filter(g => g.originType === 'transfer').length;
    const fromQuality = garmentsLineage.filter(g => g.originType === 'quality').length;
    const fromHistorical = garmentsLineage.filter(g => g.originType === 'historical').length;
    const suspiciousCount = garmentsLineage.filter(g => g.suspiciousChange).length;
    const stockDiscrepancies = stockSummaries.filter(s => s.discrepancyDetected).length;

    return {
      totalGarments,
      fromTransfers,
      fromQuality,
      fromHistorical,
      suspiciousCount,
      stockDiscrepancies
    };
  }, [garmentsLineage, stockSummaries]);

  // Indicador gráfico: Cargues históricos en los últimos 30 días
  const historicalLastMonthStats = useMemo(() => {
    const now = new Date();
    const thirtyDaysAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
    const dailyMap = new Map<string, { date: string; count: number; docs: Set<string> }>();
    let totalLastMonth = 0;

    garmentsLineage.forEach(g => {
      if (g.originType !== 'historical') return;
      if (!g.created_at) return;
      const d = new Date(g.created_at);
      if (d < thirtyDaysAgo) return;

      totalLastMonth += 1;
      const dayKey = g.created_at.slice(0, 10);
      if (!dailyMap.has(dayKey)) {
        dailyMap.set(dayKey, { date: dayKey, count: 0, docs: new Set() });
      }
      const entry = dailyMap.get(dayKey)!;
      entry.count += 1;
      if (g.historical_doc) entry.docs.add(g.historical_doc);
    });

    const days = Array.from(dailyMap.values()).sort((a, b) => a.date.localeCompare(b.date));
    const maxDayCount = days.reduce((max, d) => Math.max(max, d.count), 0) || 1;
    const pctOfWarehouse = garmentsLineage.length > 0 ? Math.round((totalLastMonth / garmentsLineage.length) * 100) : 0;

    return {
      totalLastMonth,
      pctOfWarehouse,
      days,
      maxDayCount
    };
  }, [garmentsLineage]);

  // Consolidado semanal de traslados recibidos
  const weeklyTransfersConsolidated = useMemo(() => {
    const weekMap = new Map<string, {
      weekStart: string;
      weekLabel: string;
      transfersCount: number;
      totalUnits: number;
      origins: Record<string, number>;
      transfers: any[];
    }>();

    rawTransfers.forEach(tx => {
      const dateRaw = tx.updated_at || tx.created_at;
      if (!dateRaw) return;
      const d = new Date(dateRaw);
      // Calcular lunes de esa semana
      const dayOfWeek = d.getDay(); // 0 = dom, 1 = lun, ...
      const diffToMonday = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
      const monday = new Date(d);
      monday.setDate(d.getDate() + diffToMonday);
      monday.setHours(0, 0, 0, 0);

      const sunday = new Date(monday);
      sunday.setDate(monday.getDate() + 6);

      const weekKey = monday.toISOString().slice(0, 10);
      const fmt = (dt: Date) => dt.toLocaleDateString('es-CO', { day: '2-digit', month: 'short' });
      const weekLabel = `${fmt(monday)} - ${fmt(sunday)} (${monday.getFullYear()})`;

      const units = (tx.finished_goods_transfer_items || []).reduce(
        (sum: number, it: any) => sum + (Number(it.cantidad) || 0),
        0
      );
      const origName = tx.orig?.nombre_bodega || 'Bodega Externa';

      if (!weekMap.has(weekKey)) {
        weekMap.set(weekKey, {
          weekStart: weekKey,
          weekLabel,
          transfersCount: 0,
          totalUnits: 0,
          origins: {},
          transfers: []
        });
      }

      const w = weekMap.get(weekKey)!;
      w.transfersCount += 1;
      w.totalUnits += units;
      w.origins[origName] = (w.origins[origName] || 0) + units;
      w.transfers.push({
        id: tx.id,
        doc: `TR-${String(tx.consecutive || 0).padStart(4, '0')}`,
        date: d.toLocaleString('es-CO'),
        origName,
        estado: tx.estado,
        units
      });
    });

    return Array.from(weekMap.values()).sort((a, b) => b.weekStart.localeCompare(a.weekStart));
  }, [rawTransfers]);

  const selectedWhName = warehouses.find(w => w.id === selectedWarehouseId)?.nombre_bodega || 'Bodega';

  // Exportar reporte de auditoría a CSV
  const handleExportAuditReport = () => {
    if (garmentsLineage.length === 0) {
      alert('No hay datos para exportar.');
      return;
    }

    const BOM = '\uFEFF';
    const headers = [
      'Código de Barras (Sticker)',
      'Referencia Prenda',
      'Color',
      'Talla',
      'Estado',
      'Bodega Actual',
      'Tipo de Linaje',
      'Detalle Linaje / Origen',
      'Orden de Corte',
      'Taller Satélite',
      'Traslado Consecutivo',
      'Bodega de Origen Traslado',
      'Fecha Traslado',
      '¿Comportamiento Inusual / Sospechoso?',
      'Motivo de Alerta',
      'Último Movimiento Kardex',
      'Documento Kardex',
      'Usuario Kardex',
      'Fecha Registro Prenda'
    ];

    const rows = garmentsLineage.map(g => [
      g.barcode,
      g.reference_name,
      g.color_name,
      g.size_code,
      g.status,
      selectedWhName,
      g.originType.toUpperCase(),
      g.originLabel,
      g.originOrderConsecutive ? `OC-${g.originOrderConsecutive}` : '—',
      g.originWorkshop || '—',
      g.transferConsecutive || '—',
      g.transferFromWarehouse || '—',
      g.transferDate || '—',
      g.suspiciousChange ? 'SÍ (ALERTA)' : 'NORMAL',
      g.suspiciousReason || 'Sin anomalías',
      g.lastKardexType || '—',
      g.lastKardexDoc || '—',
      g.lastKardexUser || '—',
      g.created_at ? new Date(g.created_at).toLocaleString('es-CO') : ''
    ].map(v => `"${String(v).replace(/"/g, '""')}"`).join(';'));

    const csvContent = BOM + [headers.join(';'), ...rows].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Auditoria_Linaje_Bodega_${selectedWhName.replace(/\s+/g, '_')}_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
      {/* HEADER PRINCIPAL */}
      <div style={{
        background: 'linear-gradient(135deg, #0f172a 0%, #1e293b 100%)',
        padding: '1.75rem 2rem',
        borderRadius: '20px',
        color: 'white',
        boxShadow: '0 10px 25px -5px rgba(15, 23, 42, 0.4)',
        display: 'flex',
        flexWrap: 'wrap',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: '1.25rem'
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
          <div style={{
            width: '54px',
            height: '54px',
            borderRadius: '16px',
            backgroundColor: 'rgba(255, 255, 255, 0.1)',
            border: '1.5px solid rgba(255, 255, 255, 0.2)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            color: '#38bdf8'
          }}>
            <GitCommit size={28} />
          </div>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
              <h2 style={{ margin: 0, fontSize: '1.4rem', fontWeight: '900', letterSpacing: '-0.02em' }}>
                Auditoría y Linaje de Origen por Bodega
              </h2>
              <span style={{
                backgroundColor: '#dc2626',
                color: 'white',
                fontSize: '0.65rem',
                fontWeight: '900',
                padding: '0.2rem 0.55rem',
                borderRadius: '6px',
                textTransform: 'uppercase'
              }}>
                Solo Administrador
              </span>
            </div>
            <p style={{ margin: '0.3rem 0 0', color: '#94a3b8', fontSize: '0.85rem' }}>
              Rastreo forense de procedencia exacta de cada prenda: Control de Calidad, Traslados Inter-Bodega, Cargas Históricas o Ajustes.
            </p>
          </div>
        </div>

        {/* SELECTOR DE BODEGA & REFRESH */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
          <div style={{ position: 'relative' }}>
            <Building2 size={16} style={{ position: 'absolute', left: '0.9rem', top: '50%', transform: 'translateY(-50%)', color: '#64748b' }} />
            <select
              value={selectedWarehouseId}
              onChange={(e) => setSelectedWarehouseId(e.target.value)}
              style={{
                padding: '0.65rem 1rem 0.65rem 2.4rem',
                borderRadius: '12px',
                border: '1.5px solid rgba(255, 255, 255, 0.2)',
                backgroundColor: '#1e293b',
                color: 'white',
                fontWeight: '800',
                fontSize: '0.875rem',
                cursor: 'pointer',
                outline: 'none',
                minWidth: '240px'
              }}
            >
              <option value="" disabled>Selecciona una bodega...</option>
              {warehouses.map(w => (
                <option key={w.id} value={w.id}>
                  {w.nombre_bodega} ({w.tipo || 'Almacenamiento'})
                </option>
              ))}
            </select>
          </div>

          <button
            onClick={() => selectedWarehouseId && runLineageAudit(selectedWarehouseId)}
            disabled={loading || !selectedWarehouseId}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '0.5rem',
              backgroundColor: '#3b82f6',
              color: 'white',
              border: 'none',
              padding: '0.65rem 1.1rem',
              borderRadius: '12px',
              fontWeight: '800',
              fontSize: '0.85rem',
              cursor: loading ? 'not-allowed' : 'pointer',
              opacity: loading ? 0.7 : 1
            }}
          >
            <RefreshCw size={15} className={loading ? 'animate-spin' : ''} />
            {loading ? 'Analizando BD...' : 'Re-auditar'}
          </button>

          <button
            onClick={handleExportAuditReport}
            disabled={loading || garmentsLineage.length === 0}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '0.5rem',
              backgroundColor: '#10b981',
              color: 'white',
              border: 'none',
              padding: '0.65rem 1.1rem',
              borderRadius: '12px',
              fontWeight: '800',
              fontSize: '0.85rem',
              cursor: garmentsLineage.length === 0 ? 'not-allowed' : 'pointer',
              opacity: garmentsLineage.length === 0 ? 0.6 : 1
            }}
          >
            <Download size={15} /> Exportar CSV
          </button>
        </div>
      </div>

      {/* TARJETAS DE MÉTRICAS FORENSES */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: '1rem' }}>
        <div className="card" style={{ padding: '1.2rem', border: '1px solid #e2e8f0', borderRadius: '16px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: '0.75rem', fontWeight: '800', color: '#64748b', textTransform: 'uppercase' }}>Total Prendas Auditadas</span>
            <Package size={18} style={{ color: '#2563eb' }} />
          </div>
          <p style={{ fontSize: '1.6rem', fontWeight: '950', margin: '0.4rem 0 0', color: '#0f172a' }}>
            {metrics.totalGarments} <span style={{ fontSize: '0.85rem', color: '#64748b' }}>uds</span>
          </p>
          <span style={{ fontSize: '0.72rem', color: '#64748b' }}>Físicamente en {selectedWhName}</span>
        </div>

        <div className="card" style={{ padding: '1.2rem', border: '1px solid #e2e8f0', borderRadius: '16px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: '0.75rem', fontWeight: '800', color: '#64748b', textTransform: 'uppercase' }}>Por Traslado Inter-Bodega</span>
            <Truck size={18} style={{ color: '#059669' }} />
          </div>
          <p style={{ fontSize: '1.6rem', fontWeight: '950', margin: '0.4rem 0 0', color: '#059669' }}>
            {metrics.fromTransfers} <span style={{ fontSize: '0.85rem', color: '#64748b' }}>uds</span>
          </p>
          <span style={{ fontSize: '0.72rem', color: '#059669', fontWeight: '700' }}>
            {metrics.totalGarments > 0 ? `${Math.round((metrics.fromTransfers / metrics.totalGarments) * 100)}% del stock` : '0%'}
          </span>
        </div>

        <div className="card" style={{ padding: '1.2rem', border: '1px solid #e2e8f0', borderRadius: '16px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: '0.75rem', fontWeight: '800', color: '#64748b', textTransform: 'uppercase' }}>Ingreso Directo de Calidad</span>
            <ShieldCheck size={18} style={{ color: '#0284c7' }} />
          </div>
          <p style={{ fontSize: '1.6rem', fontWeight: '950', margin: '0.4rem 0 0', color: '#0284c7' }}>
            {metrics.fromQuality} <span style={{ fontSize: '0.85rem', color: '#64748b' }}>uds</span>
          </p>
          <span style={{ fontSize: '0.72rem', color: '#64748b' }}>Directas de talleres de confección</span>
        </div>

        <div className="card" style={{ padding: '1.2rem', border: '1px solid #e2e8f0', borderRadius: '16px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: '0.75rem', fontWeight: '800', color: '#64748b', textTransform: 'uppercase' }}>Lote Histórico / Inicial</span>
            <History size={18} style={{ color: '#7c3aed' }} />
          </div>
          <p style={{ fontSize: '1.6rem', fontWeight: '950', margin: '0.4rem 0 0', color: '#7c3aed' }}>
            {metrics.fromHistorical} <span style={{ fontSize: '0.85rem', color: '#64748b' }}>uds</span>
          </p>
          <span style={{ fontSize: '0.72rem', color: '#64748b' }}>Cargas masivas de migración inicial</span>
        </div>

        <div className="card" style={{
          padding: '1.2rem',
          border: metrics.suspiciousCount > 0 ? '2px solid #ef4444' : '1px solid #e2e8f0',
          borderRadius: '16px',
          backgroundColor: metrics.suspiciousCount > 0 ? '#fef2f2' : 'white'
        }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: '0.75rem', fontWeight: '800', color: metrics.suspiciousCount > 0 ? '#b91c1c' : '#64748b', textTransform: 'uppercase' }}>
              Alertas / Linaje Ilógico
            </span>
            <AlertTriangle size={18} style={{ color: '#ef4444' }} />
          </div>
          <p style={{ fontSize: '1.6rem', fontWeight: '950', margin: '0.4rem 0 0', color: '#ef4444' }}>
            {metrics.suspiciousCount} <span style={{ fontSize: '0.85rem', color: '#b91c1c' }}>prendas</span>
          </p>
          <span style={{ fontSize: '0.72rem', color: '#b91c1c', fontWeight: '700' }}>
            {metrics.suspiciousCount > 0 ? '⚠️ Requiere revisión de auditoría' : '✓ Todo el linaje verificado'}
          </span>
        </div>
      </div>

      {/* INDICADOR GRÁFICO: CARGUES HISTÓRICOS DEL ÚLTIMO MES */}
      <div className="card" style={{
        padding: '1.25rem 1.5rem',
        borderRadius: '16px',
        border: '1.5px solid #ddd6fe',
        background: 'linear-gradient(135deg, #faf5ff 0%, #ffffff 100%)',
        display: 'flex',
        flexDirection: 'column',
        gap: '1rem'
      }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '1rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
            <div style={{
              width: '40px',
              height: '40px',
              borderRadius: '12px',
              backgroundColor: '#ede9fe',
              color: '#7c3aed',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center'
            }}>
              <History size={20} />
            </div>
            <div>
              <h3 style={{ margin: 0, fontSize: '1rem', fontWeight: '900', color: '#4c1d95' }}>
                Dimensión de Cargues Históricos (Últimos 30 Días)
              </h3>
              <p style={{ margin: '0.15rem 0 0', fontSize: '0.78rem', color: '#6b21a8' }}>
                Volumen de prendas ingresadas como Inventario Histórico / Migración en <strong>{selectedWhName}</strong> durante el último mes.
              </p>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '1.5rem' }}>
            <div style={{ textAlign: 'right' }}>
              <span style={{ fontSize: '0.7rem', fontWeight: '800', color: '#6b21a8', textTransform: 'uppercase' }}>Total Último Mes</span>
              <div style={{ fontSize: '1.5rem', fontWeight: '950', color: '#7c3aed' }}>
                {historicalLastMonthStats.totalLastMonth.toLocaleString('es-CO')} <span style={{ fontSize: '0.8rem' }}>uds</span>
              </div>
            </div>
            <div style={{
              padding: '0.45rem 0.85rem',
              borderRadius: '12px',
              backgroundColor: '#7c3aed',
              color: 'white',
              fontWeight: '900',
              fontSize: '0.85rem'
            }}>
              {historicalLastMonthStats.pctOfWarehouse}% del total actual
            </div>
          </div>
        </div>

        {/* Gráfico de barras por día */}
        {historicalLastMonthStats.days.length === 0 ? (
          <div style={{
            padding: '1rem',
            backgroundColor: '#f5f3ff',
            borderRadius: '10px',
            fontSize: '0.8rem',
            color: '#6b21a8',
            textAlign: 'center',
            fontWeight: '600'
          }}>
            ✓ No se registraron cargues históricos en {selectedWhName} durante los últimos 30 días.
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
            {historicalLastMonthStats.days.map((d) => {
              const widthPct = Math.max(4, Math.round((d.count / historicalLastMonthStats.maxDayCount) * 100));
              const docsList = Array.from(d.docs).join(', ');
              return (
                <div key={d.date} style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', fontSize: '0.78rem' }}>
                  <div style={{ width: '90px', fontWeight: '800', color: '#4c1d95', fontFamily: 'monospace', flexShrink: 0 }}>
                    {d.date}
                  </div>
                  <div style={{ flex: 1, backgroundColor: '#ede9fe', borderRadius: '8px', height: '24px', overflow: 'hidden', position: 'relative' }}>
                    <div style={{
                      width: `${widthPct}%`,
                      height: '100%',
                      background: 'linear-gradient(90deg, #7c3aed 0%, #a855f7 100%)',
                      borderRadius: '8px',
                      transition: 'width 0.3s ease'
                    }} />
                  </div>
                  <div style={{ width: '95px', textAlign: 'right', fontWeight: '900', color: '#4c1d95', flexShrink: 0 }}>
                    {d.count.toLocaleString('es-CO')} uds
                  </div>
                  <div style={{ width: '210px', fontSize: '0.72rem', color: '#6b21a8', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', flexShrink: 0 }} title={docsList}>
                    {docsList || 'Carga Histórica'}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* PESTAÑAS DE VISTA Y FILTROS */}
      <div style={{
        display: 'flex',
        flexWrap: 'wrap',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: '1rem',
        backgroundColor: '#f8fafc',
        padding: '0.85rem 1.25rem',
        borderRadius: '16px',
        border: '1.5px solid #e2e8f0'
      }}>
        {/* Toggle Vista */}
        <div style={{ display: 'flex', gap: '0.5rem' }}>
          <button
            onClick={() => setViewMode('garments')}
            style={{
              padding: '0.55rem 1rem',
              borderRadius: '10px',
              border: 'none',
              backgroundColor: viewMode === 'garments' ? '#0f172a' : 'transparent',
              color: viewMode === 'garments' ? 'white' : '#64748b',
              fontWeight: '800',
              fontSize: '0.825rem',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '0.4rem'
            }}
          >
            <GitCommit size={15} /> Prenda por Prenda (Individual)
          </button>
          <button
            onClick={() => setViewMode('stock_flow')}
            style={{
              padding: '0.55rem 1rem',
              borderRadius: '10px',
              border: 'none',
              backgroundColor: viewMode === 'stock_flow' ? '#0f172a' : 'transparent',
              color: viewMode === 'stock_flow' ? 'white' : '#64748b',
              fontWeight: '800',
              fontSize: '0.825rem',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '0.4rem'
            }}
          >
            <Layers size={15} /> Flujo de Stock & Kardex por SKU
          </button>
          <button
            onClick={() => setViewMode('weekly_transfers')}
            style={{
              padding: '0.55rem 1rem',
              borderRadius: '10px',
              border: 'none',
              backgroundColor: viewMode === 'weekly_transfers' ? '#059669' : 'transparent',
              color: viewMode === 'weekly_transfers' ? 'white' : '#64748b',
              fontWeight: '800',
              fontSize: '0.825rem',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '0.4rem'
            }}
          >
            <Truck size={15} /> Consolidado Semanal de Traslados
          </button>
        </div>

        {/* Buscador y Filtros */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
          <div style={{ position: 'relative' }}>
            <Search size={15} style={{ position: 'absolute', left: '0.85rem', top: '50%', transform: 'translateY(-50%)', color: '#94a3b8' }} />
            <input
              type="text"
              placeholder="Buscar por código, ref, color, traslado..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              style={{
                padding: '0.5rem 1rem 0.5rem 2.2rem',
                borderRadius: '10px',
                border: '1.5px solid #cbd5e1',
                fontSize: '0.825rem',
                fontWeight: '600',
                width: '260px'
              }}
            />
          </div>

          {viewMode === 'garments' && (
            <select
              value={filterOrigin}
              onChange={(e) => setFilterOrigin(e.target.value)}
              style={{
                padding: '0.5rem 0.85rem',
                borderRadius: '10px',
                border: '1.5px solid #cbd5e1',
                fontSize: '0.825rem',
                fontWeight: '700',
                backgroundColor: 'white'
              }}
            >
              <option value="all">Todos los orígenes</option>
              <option value="transfer">Solo Traslados</option>
              <option value="quality">Solo Calidad / Corte</option>
              <option value="historical">Solo Históricos</option>
              <option value="unknown">Sin Origen Documentado</option>
            </select>
          )}

          <label style={{
            display: 'flex',
            alignItems: 'center',
            gap: '0.4rem',
            fontSize: '0.8rem',
            fontWeight: '800',
            color: filterSuspiciousOnly ? '#dc2626' : '#64748b',
            cursor: 'pointer',
            padding: '0.4rem 0.65rem',
            backgroundColor: filterSuspiciousOnly ? '#fee2e2' : 'transparent',
            borderRadius: '8px'
          }}>
            <input
              type="checkbox"
              checked={filterSuspiciousOnly}
              onChange={(e) => setFilterSuspiciousOnly(e.target.checked)}
            />
            ⚠️ Ver solo anomalías
          </label>
        </div>
      </div>

      {/* TABLA PRINCIPAL: PRENDA POR PRENDA */}
      {viewMode === 'garments' && (
        <div className="card" style={{ padding: '0', overflow: 'hidden', border: '1.5px solid #e2e8f0', borderRadius: '18px' }}>
          <div style={{ maxHeight: '600px', overflowY: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.825rem' }}>
              <thead style={{ backgroundColor: '#f1f5f9', position: 'sticky', top: 0, zIndex: 10 }}>
                <tr>
                  <th style={{ padding: '0.85rem 1rem', fontWeight: '800', color: '#475569' }}>Sticker / Barcode</th>
                  <th style={{ padding: '0.85rem 1rem', fontWeight: '800', color: '#475569' }}>Referencia & Prenda</th>
                  <th style={{ padding: '0.85rem 1rem', fontWeight: '800', color: '#475569' }}>Color / Talla</th>
                  <th style={{ padding: '0.85rem 1rem', fontWeight: '800', color: '#475569' }}>Linaje / Origen Detectado</th>
                  <th style={{ padding: '0.85rem 1rem', fontWeight: '800', color: '#475569' }}>Soporte en BD</th>
                  <th style={{ padding: '0.85rem 1rem', fontWeight: '800', color: '#475569' }}>Estado & Alertas</th>
                  <th style={{ padding: '0.85rem 1rem', fontWeight: '800', color: '#475569', textAlign: 'center' }}>Acción</th>
                </tr>
              </thead>
              <tbody>
                {filteredGarments.length === 0 ? (
                  <tr>
                    <td colSpan={7} style={{ padding: '3rem', textAlign: 'center', color: '#94a3b8' }}>
                      {loading ? 'Consultando base de datos y rastreando linajes...' : 'No se encontraron prendas con los filtros aplicados en esta bodega.'}
                    </td>
                  </tr>
                ) : (
                  paginatedGarments.map((g) => (
                    <tr 
                      key={g.id} 
                      style={{ 
                        borderBottom: '1px solid #f1f5f9',
                        backgroundColor: g.suspiciousChange ? '#fff7ed' : 'white',
                        transition: 'background-color 0.15s ease'
                      }}
                      onMouseEnter={(e) => e.currentTarget.style.backgroundColor = g.suspiciousChange ? '#ffedd5' : '#f8fafc'}
                      onMouseLeave={(e) => e.currentTarget.style.backgroundColor = g.suspiciousChange ? '#fff7ed' : 'white'}
                    >
                      {/* BARCODE */}
                      <td style={{ padding: '0.85rem 1rem', fontFamily: 'monospace', fontWeight: '800', color: '#0f172a' }}>
                        <span style={{ backgroundColor: '#f1f5f9', padding: '0.2rem 0.5rem', borderRadius: '6px', border: '1px solid #cbd5e1' }}>
                          {g.barcode}
                        </span>
                      </td>

                      {/* REFERENCIA */}
                      <td style={{ padding: '0.85rem 1rem', fontWeight: '700', color: '#1e293b' }}>
                        {g.reference_name}
                      </td>

                      {/* COLOR Y TALLA */}
                      <td style={{ padding: '0.85rem 1rem' }}>
                        <span style={{ fontWeight: '700', color: '#334155' }}>{g.color_name}</span>
                        <span style={{ marginLeft: '0.4rem', color: '#64748b', fontSize: '0.75rem', backgroundColor: '#e2e8f0', padding: '0.15rem 0.4rem', borderRadius: '4px' }}>
                          {g.size_code}
                        </span>
                      </td>

                      {/* ORIGEN DETECTADO */}
                      <td style={{ padding: '0.85rem 1rem' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                          <span style={{
                            width: '8px',
                            height: '8px',
                            borderRadius: '999px',
                            backgroundColor: g.originBadgeColor
                          }} />
                          <span style={{ fontWeight: '800', color: g.originBadgeColor, fontSize: '0.8rem' }}>
                            {g.originLabel}
                          </span>
                        </div>
                        {g.transferDate && (
                          <span style={{ display: 'block', fontSize: '0.7rem', color: '#64748b', marginTop: '0.2rem' }}>
                            📅 Llegada: {g.transferDate}
                          </span>
                        )}
                      </td>

                      {/* SOPORTE EN BD */}
                      <td style={{ padding: '0.85rem 1rem', fontSize: '0.75rem' }}>
                        {g.originOrderConsecutive && (
                          <div style={{ color: '#0284c7', fontWeight: '700' }}>
                            Orden Corte: OC-{g.originOrderConsecutive} {g.originOrderCode ? `(${g.originOrderCode})` : ''}
                          </div>
                        )}
                        {g.originWorkshop && (
                          <div style={{ color: '#475569' }}>
                            Taller: <strong>{g.originWorkshop}</strong>
                          </div>
                        )}
                        {g.transferConsecutive && (
                          <div style={{ color: '#059669', fontWeight: '700' }}>
                            Documento: {g.transferConsecutive}
                          </div>
                        )}
                        {g.lastKardexDoc && (
                          <div style={{ color: '#64748b', fontSize: '0.7rem' }}>
                            Kardex: {g.lastKardexDoc}
                          </div>
                        )}
                        {!g.originOrderConsecutive && !g.transferConsecutive && !g.historical_doc && (
                          <span style={{ color: '#dc2626', fontWeight: '700' }}>Sin registro documental</span>
                        )}
                      </td>

                      {/* ESTADO & ALERTAS */}
                      <td style={{ padding: '0.85rem 1rem' }}>
                        {g.suspiciousChange ? (
                          <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', color: '#c2410c', fontWeight: '800', fontSize: '0.75rem' }}>
                            <AlertTriangle size={14} />
                            <span>Alerta: {g.suspiciousReason?.slice(0, 45)}...</span>
                          </div>
                        ) : (
                          <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', color: '#16a34a', fontWeight: '800', fontSize: '0.75rem' }}>
                            <CheckCircle2 size={14} />
                            <span>Linaje Verificado ({g.status})</span>
                          </div>
                        )}
                      </td>

                      {/* ACCION */}
                      <td style={{ padding: '0.85rem 1rem', textAlign: 'center' }}>
                        <button
                          onClick={() => setSelectedGarmentDetail(g)}
                          style={{
                            padding: '0.35rem 0.65rem',
                            borderRadius: '8px',
                            border: '1px solid #cbd5e1',
                            backgroundColor: 'white',
                            color: '#0f172a',
                            fontWeight: '800',
                            fontSize: '0.725rem',
                            cursor: 'pointer'
                          }}
                        >
                          Ver Linaje
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {/* CONTROLES DE PAGINACIÓN */}
          {filteredGarments.length > 0 && (
            <div style={{
              display: 'flex',
              flexWrap: 'wrap',
              alignItems: 'center',
              justifyContent: 'space-between',
              padding: '0.85rem 1.25rem',
              backgroundColor: '#f8fafc',
              borderTop: '1px solid #e2e8f0',
              gap: '1rem',
              fontSize: '0.825rem'
            }}>
              <div style={{ color: '#64748b' }}>
                Mostrando <strong style={{ color: '#0f172a' }}>{Math.min(filteredGarments.length, (currentPage - 1) * itemsPerPage + 1)}</strong> - <strong style={{ color: '#0f172a' }}>{Math.min(filteredGarments.length, currentPage * itemsPerPage)}</strong> de <strong style={{ color: '#0f172a' }}>{filteredGarments.length}</strong> prendas auditadas
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                  <span style={{ color: '#64748b', fontSize: '0.78rem' }}>Por página:</span>
                  <select
                    value={itemsPerPage}
                    onChange={(e) => {
                      setItemsPerPage(Number(e.target.value));
                      setCurrentPage(1);
                    }}
                    style={{
                      padding: '0.3rem 0.6rem',
                      borderRadius: '8px',
                      border: '1px solid #cbd5e1',
                      fontSize: '0.8rem',
                      fontWeight: '700',
                      backgroundColor: 'white'
                    }}
                  >
                    <option value={25}>25</option>
                    <option value={50}>50</option>
                    <option value={100}>100</option>
                    <option value={200}>200</option>
                  </select>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                  <button
                    onClick={() => setCurrentPage(1)}
                    disabled={currentPage === 1}
                    style={{
                      padding: '0.35rem 0.75rem',
                      borderRadius: '8px',
                      border: '1px solid #cbd5e1',
                      backgroundColor: currentPage === 1 ? '#f1f5f9' : 'white',
                      color: currentPage === 1 ? '#94a3b8' : '#0f172a',
                      fontWeight: '800',
                      cursor: currentPage === 1 ? 'not-allowed' : 'pointer'
                    }}
                  >
                    « Primero
                  </button>
                  <button
                    onClick={() => setCurrentPage(prev => Math.max(1, prev - 1))}
                    disabled={currentPage === 1}
                    style={{
                      padding: '0.35rem 0.75rem',
                      borderRadius: '8px',
                      border: '1px solid #cbd5e1',
                      backgroundColor: currentPage === 1 ? '#f1f5f9' : 'white',
                      color: currentPage === 1 ? '#94a3b8' : '#0f172a',
                      fontWeight: '800',
                      cursor: currentPage === 1 ? 'not-allowed' : 'pointer'
                    }}
                  >
                    ‹ Anterior
                  </button>

                  <span style={{ padding: '0 0.5rem', fontWeight: '800', color: '#0f172a' }}>
                    Pág. {currentPage} de {totalPages}
                  </span>

                  <button
                    onClick={() => setCurrentPage(prev => Math.min(totalPages, prev + 1))}
                    disabled={currentPage >= totalPages}
                    style={{
                      padding: '0.35rem 0.75rem',
                      borderRadius: '8px',
                      border: '1px solid #cbd5e1',
                      backgroundColor: currentPage >= totalPages ? '#f1f5f9' : 'white',
                      color: currentPage >= totalPages ? '#94a3b8' : '#0f172a',
                      fontWeight: '800',
                      cursor: currentPage >= totalPages ? 'not-allowed' : 'pointer'
                    }}
                  >
                    Siguiente ›
                  </button>
                  <button
                    onClick={() => setCurrentPage(totalPages)}
                    disabled={currentPage >= totalPages}
                    style={{
                      padding: '0.35rem 0.75rem',
                      borderRadius: '8px',
                      border: '1px solid #cbd5e1',
                      backgroundColor: currentPage >= totalPages ? '#f1f5f9' : 'white',
                      color: currentPage >= totalPages ? '#94a3b8' : '#0f172a',
                      fontWeight: '800',
                      cursor: currentPage >= totalPages ? 'not-allowed' : 'pointer'
                    }}
                  >
                    Último »
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TABLA ALTERNATIVA: FLUJO DE STOCK & KARDEX POR SKU */}
      {viewMode === 'stock_flow' && (
        <div className="card" style={{ padding: '0', overflow: 'hidden', border: '1.5px solid #e2e8f0', borderRadius: '18px' }}>
          <div style={{ maxHeight: '600px', overflowY: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.825rem' }}>
              <thead style={{ backgroundColor: '#f1f5f9', position: 'sticky', top: 0, zIndex: 10 }}>
                <tr>
                  <th style={{ padding: '0.85rem 1rem', fontWeight: '800', color: '#475569' }}>Referencia / Producto</th>
                  <th style={{ padding: '0.85rem 1rem', fontWeight: '800', color: '#475569' }}>Color / Talla</th>
                  <th style={{ padding: '0.85rem 1rem', fontWeight: '800', color: '#475569' }}>Stock Actual</th>
                  <th style={{ padding: '0.85rem 1rem', fontWeight: '800', color: '#475569' }}>Entradas Calidad</th>
                  <th style={{ padding: '0.85rem 1rem', fontWeight: '800', color: '#475569' }}>Entradas Traslados</th>
                  <th style={{ padding: '0.85rem 1rem', fontWeight: '800', color: '#475569' }}>Ajustes Manuales</th>
                  <th style={{ padding: '0.85rem 1rem', fontWeight: '800', color: '#475569' }}>Ventas POS (Salidas)</th>
                  <th style={{ padding: '0.85rem 1rem', fontWeight: '800', color: '#475569' }}>Consistencia BD</th>
                </tr>
              </thead>
              <tbody>
                {filteredStock.length === 0 ? (
                  <tr>
                    <td colSpan={8} style={{ padding: '3rem', textAlign: 'center', color: '#94a3b8' }}>
                      No se encontraron registros de stock para esta bodega.
                    </td>
                  </tr>
                ) : (
                  filteredStock.map((s, idx) => (
                    <tr 
                      key={idx} 
                      style={{ 
                        borderBottom: '1px solid #f1f5f9',
                        backgroundColor: s.discrepancyDetected ? '#fff1f2' : 'white'
                      }}
                    >
                      <td style={{ padding: '0.85rem 1rem', fontWeight: '800', color: '#0f172a' }}>
                        <div>{s.productName}</div>
                        <span style={{ fontSize: '0.72rem', color: '#64748b', fontFamily: 'monospace' }}>{s.productRef}</span>
                      </td>

                      <td style={{ padding: '0.85rem 1rem' }}>
                        <span style={{ fontWeight: '700' }}>{s.colorName}</span>
                        <span style={{ marginLeft: '0.4rem', color: '#64748b', fontSize: '0.75rem', backgroundColor: '#e2e8f0', padding: '0.15rem 0.4rem', borderRadius: '4px' }}>
                          {s.sizeCode}
                        </span>
                      </td>

                      <td style={{ padding: '0.85rem 1rem', fontWeight: '900', fontSize: '0.95rem', color: '#0f172a' }}>
                        {s.cantidadDisponible} uds
                      </td>

                      <td style={{ padding: '0.85rem 1rem', color: '#0284c7', fontWeight: '700' }}>
                        +{s.qualityEntries} uds
                      </td>

                      <td style={{ padding: '0.85rem 1rem', color: '#059669', fontWeight: '700' }}>
                        +{s.transfersReceived} uds
                      </td>

                      <td style={{ padding: '0.85rem 1rem', color: s.manualAdjustments > 0 ? '#b91c1c' : '#64748b', fontWeight: s.manualAdjustments > 0 ? '800' : '500' }}>
                        {s.manualAdjustments > 0 ? `⚠️ ${s.manualAdjustments} uds` : '0'}
                      </td>

                      <td style={{ padding: '0.85rem 1rem', color: '#dc2626', fontWeight: '700' }}>
                        -{s.posExits} uds
                      </td>

                      <td style={{ padding: '0.85rem 1rem' }}>
                        {s.discrepancyDetected ? (
                          <div style={{ color: '#be123c', fontSize: '0.72rem', fontWeight: '800' }}>
                            ⚠️ {s.discrepancyNote}
                          </div>
                        ) : (
                          <span style={{ color: '#16a34a', fontSize: '0.75rem', fontWeight: '800' }}>
                            ✓ Flujo Coherente
                          </span>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TABLA ALTERNATIVA: CONSOLIDADO SEMANAL DE TRASLADOS RECIBIDOS */}
      {viewMode === 'weekly_transfers' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          {weeklyTransfersConsolidated.length === 0 ? (
            <div className="card" style={{ padding: '3rem', textAlign: 'center', color: '#94a3b8', border: '1.5px solid #e2e8f0', borderRadius: '18px' }}>
              No hay traslados recibidos registrados para <strong>{selectedWhName}</strong>.
            </div>
          ) : (
            weeklyTransfersConsolidated.map((week) => (
              <div key={week.weekStart} className="card" style={{ padding: '0', overflow: 'hidden', border: '1.5px solid #a7f3d0', borderRadius: '18px' }}>
                <div style={{
                  padding: '1rem 1.25rem',
                  background: 'linear-gradient(135deg, #ecfdf5 0%, #f0fdf4 100%)',
                  borderBottom: '1px solid #a7f3d0',
                  display: 'flex',
                  flexWrap: 'wrap',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: '1rem'
                }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                    <Calendar size={18} style={{ color: '#059669' }} />
                    <div>
                      <div style={{ fontWeight: '900', fontSize: '0.95rem', color: '#065f46' }}>
                        Semana: {week.weekLabel}
                      </div>
                      <div style={{ fontSize: '0.75rem', color: '#047857', marginTop: '0.15rem' }}>
                        Orígenes: {Object.entries(week.origins).map(([orig, u]) => `${orig} (${u} uds)`).join(' · ')}
                      </div>
                    </div>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
                    <span style={{
                      backgroundColor: 'white',
                      border: '1px solid #6ee7b7',
                      color: '#065f46',
                      padding: '0.35rem 0.75rem',
                      borderRadius: '10px',
                      fontWeight: '800',
                      fontSize: '0.8rem'
                    }}>
                      {week.transfersCount} traslados
                    </span>
                    <span style={{
                      backgroundColor: '#059669',
                      color: 'white',
                      padding: '0.35rem 0.85rem',
                      borderRadius: '10px',
                      fontWeight: '900',
                      fontSize: '0.85rem'
                    }}>
                      +{week.totalUnits.toLocaleString('es-CO')} uds
                    </span>
                  </div>
                </div>

                <div style={{ maxHeight: '300px', overflowY: 'auto' }}>
                  <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.8rem' }}>
                    <thead style={{ backgroundColor: '#f8fafc' }}>
                      <tr>
                        <th style={{ padding: '0.65rem 1rem', fontWeight: '800', color: '#475569' }}>Documento</th>
                        <th style={{ padding: '0.65rem 1rem', fontWeight: '800', color: '#475569' }}>Fecha / Hora</th>
                        <th style={{ padding: '0.65rem 1rem', fontWeight: '800', color: '#475569' }}>Bodega Origen</th>
                        <th style={{ padding: '0.65rem 1rem', fontWeight: '800', color: '#475569' }}>Estado</th>
                        <th style={{ padding: '0.65rem 1rem', fontWeight: '800', color: '#475569', textAlign: 'right' }}>Unidades</th>
                      </tr>
                    </thead>
                    <tbody>
                      {week.transfers.map((tx: any) => (
                        <tr key={tx.id} style={{ borderTop: '1px solid #f1f5f9' }}>
                          <td style={{ padding: '0.6rem 1rem', fontFamily: 'monospace', fontWeight: '800', color: '#059669' }}>{tx.doc}</td>
                          <td style={{ padding: '0.6rem 1rem', color: '#475569' }}>{tx.date}</td>
                          <td style={{ padding: '0.6rem 1rem', fontWeight: '700', color: '#0f172a' }}>{tx.origName}</td>
                          <td style={{ padding: '0.6rem 1rem' }}>
                            <span style={{
                              padding: '0.15rem 0.5rem',
                              borderRadius: '6px',
                              fontSize: '0.72rem',
                              fontWeight: '800',
                              backgroundColor: tx.estado === 'Recibida' ? '#dcfce7' : '#fef3c7',
                              color: tx.estado === 'Recibida' ? '#166534' : '#92400e'
                            }}>
                              {tx.estado}
                            </span>
                          </td>
                          <td style={{ padding: '0.6rem 1rem', textAlign: 'right', fontWeight: '900', color: '#0f172a' }}>
                            +{tx.units.toLocaleString('es-CO')} uds
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* MODAL DETALLE DE LINAJE DE UNA PRENDA INDIVIDUAL */}
      {selectedGarmentDetail && (
        <div style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          backgroundColor: 'rgba(15, 23, 42, 0.75)',
          backdropFilter: 'blur(4px)',
          zIndex: 9999,
          display: 'flex',
          justifyContent: 'center',
          alignItems: 'center',
          padding: '1rem'
        }}>
          <div style={{
            backgroundColor: 'white',
            borderRadius: '20px',
            maxWidth: '620px',
            width: '100%',
            overflow: 'hidden',
            boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.35)',
            border: '1.5px solid #cbd5e1'
          }}>
            {/* Modal Header */}
            <div style={{
              padding: '1.25rem 1.5rem',
              backgroundColor: '#0f172a',
              color: 'white',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center'
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                <GitCommit size={20} style={{ color: '#38bdf8' }} />
                <h3 style={{ margin: 0, fontSize: '1.1rem', fontWeight: '900' }}>
                  Árbol Genealógico y Linaje de Prenda
                </h3>
              </div>
              <button
                onClick={() => setSelectedGarmentDetail(null)}
                style={{ backgroundColor: 'transparent', border: 'none', color: '#94a3b8', cursor: 'pointer', fontSize: '1.2rem', fontWeight: '900' }}
              >
                ✕
              </button>
            </div>

            {/* Modal Body */}
            <div style={{ padding: '1.5rem', display: 'flex', flexDirection: 'column', gap: '1.25rem', maxHeight: '80vh', overflowY: 'auto' }}>
              {/* Resumen Cabecera */}
              <div style={{ backgroundColor: '#f8fafc', padding: '1rem', borderRadius: '12px', border: '1px solid #e2e8f0' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ fontSize: '0.75rem', fontWeight: '800', color: '#64748b' }}>CÓDIGO DE BARRAS / STICKER:</span>
                  <span style={{ fontFamily: 'monospace', fontWeight: '900', fontSize: '1.1rem', color: '#0f172a', backgroundColor: '#e2e8f0', padding: '0.2rem 0.6rem', borderRadius: '6px' }}>
                    {selectedGarmentDetail.barcode}
                  </span>
                </div>
                <div style={{ marginTop: '0.5rem', fontSize: '0.9rem', fontWeight: '800', color: '#1e293b' }}>
                  {selectedGarmentDetail.reference_name}
                </div>
                <div style={{ fontSize: '0.8rem', color: '#64748b', marginTop: '0.25rem' }}>
                  Color: <strong>{selectedGarmentDetail.color_name}</strong> | Talla: <strong>{selectedGarmentDetail.size_code}</strong> | Estado: <strong>{selectedGarmentDetail.status}</strong>
                </div>
              </div>

              {/* TIMELINE DE LINAJE */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem', position: 'relative', paddingLeft: '1rem' }}>
                <div style={{ position: 'absolute', left: '1.75rem', top: '10px', bottom: '10px', width: '2px', backgroundColor: '#e2e8f0' }} />

                {/* 1. ORIGEN DE PRODUCCIÓN / CORTE */}
                <div style={{ display: 'flex', gap: '1rem', position: 'relative' }}>
                  <div style={{
                    width: '28px', height: '28px', borderRadius: '999px',
                    backgroundColor: selectedGarmentDetail.originOrderConsecutive ? '#0284c7' : '#94a3b8',
                    color: 'white', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1, flexShrink: 0
                  }}>
                    1
                  </div>
                  <div style={{ flex: 1, backgroundColor: '#f8fafc', padding: '0.75rem 1rem', borderRadius: '10px', border: '1px solid #e2e8f0' }}>
                    <div style={{ fontSize: '0.8rem', fontWeight: '800', color: '#0f172a' }}>Origen Primario en Fábrica</div>
                    {selectedGarmentDetail.originOrderConsecutive ? (
                      <p style={{ margin: '0.25rem 0 0', fontSize: '0.78rem', color: '#475569' }}>
                        Nacida en <strong>Orden de Corte OC-{selectedGarmentDetail.originOrderConsecutive}</strong> {selectedGarmentDetail.originOrderCode ? `(${selectedGarmentDetail.originOrderCode})` : ''}.
                      </p>
                    ) : selectedGarmentDetail.is_historical ? (
                      <p style={{ margin: '0.25rem 0 0', fontSize: '0.78rem', color: '#7c3aed', fontWeight: '700' }}>
                        Ingresada por Carga Histórica Masiva ({selectedGarmentDetail.historical_doc || 'Lote Inicial'}).
                      </p>
                    ) : (
                      <p style={{ margin: '0.25rem 0 0', fontSize: '0.78rem', color: '#dc2626', fontWeight: '700' }}>
                        ⚠️ No tiene orden de corte ni confección asociada directamente en la base de datos.
                      </p>
                    )}
                  </div>
                </div>

                {/* 2. TALLER Y CONTROL DE CALIDAD */}
                <div style={{ display: 'flex', gap: '1rem', position: 'relative' }}>
                  <div style={{
                    width: '28px', height: '28px', borderRadius: '999px',
                    backgroundColor: selectedGarmentDetail.originWorkshop ? '#059669' : '#94a3b8',
                    color: 'white', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1, flexShrink: 0
                  }}>
                    2
                  </div>
                  <div style={{ flex: 1, backgroundColor: '#f8fafc', padding: '0.75rem 1rem', borderRadius: '10px', border: '1px solid #e2e8f0' }}>
                    <div style={{ fontSize: '0.8rem', fontWeight: '800', color: '#0f172a' }}>Paso por Satélite y Calidad</div>
                    {selectedGarmentDetail.originWorkshop ? (
                      <p style={{ margin: '0.25rem 0 0', fontSize: '0.78rem', color: '#475569' }}>
                        Confeccionada y aprobada desde taller satélite: <strong>{selectedGarmentDetail.originWorkshop}</strong>.
                      </p>
                    ) : (
                      <p style={{ margin: '0.25rem 0 0', fontSize: '0.78rem', color: '#64748b' }}>
                        Sin registro de inspección de calidad satélite individual.
                      </p>
                    )}
                  </div>
                </div>

                {/* 3. TRASLADOS INTER-BODEGAS */}
                <div style={{ display: 'flex', gap: '1rem', position: 'relative' }}>
                  <div style={{
                    width: '28px', height: '28px', borderRadius: '999px',
                    backgroundColor: selectedGarmentDetail.transferConsecutive ? '#10b981' : '#cbd5e1',
                    color: 'white', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1, flexShrink: 0
                  }}>
                    3
                  </div>
                  <div style={{ flex: 1, backgroundColor: '#f8fafc', padding: '0.75rem 1rem', borderRadius: '10px', border: '1px solid #e2e8f0' }}>
                    <div style={{ fontSize: '0.8rem', fontWeight: '800', color: '#0f172a' }}>Movimientos por Traslado</div>
                    {selectedGarmentDetail.transferConsecutive ? (
                      <div>
                        <p style={{ margin: '0.25rem 0 0', fontSize: '0.78rem', color: '#059669', fontWeight: '800' }}>
                          Llegó mediante {selectedGarmentDetail.transferConsecutive} desde {selectedGarmentDetail.transferFromWarehouse}.
                        </p>
                        <span style={{ fontSize: '0.7rem', color: '#64748b' }}>Fecha de traslado: {selectedGarmentDetail.transferDate}</span>
                      </div>
                    ) : (
                      <p style={{ margin: '0.25rem 0 0', fontSize: '0.78rem', color: '#64748b' }}>
                        Esta prenda no ha sido objeto de traslados inter-bodegas; se encuentra en su ubicación de ingreso original.
                      </p>
                    )}
                  </div>
                </div>

                {/* 4. UBICACIÓN ACTUAL Y KARDEX */}
                <div style={{ display: 'flex', gap: '1rem', position: 'relative' }}>
                  <div style={{
                    width: '28px', height: '28px', borderRadius: '999px',
                    backgroundColor: '#0f172a',
                    color: 'white', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1, flexShrink: 0
                  }}>
                    4
                  </div>
                  <div style={{ flex: 1, backgroundColor: '#f8fafc', padding: '0.75rem 1rem', borderRadius: '10px', border: '1px solid #e2e8f0' }}>
                    <div style={{ fontSize: '0.8rem', fontWeight: '800', color: '#0f172a' }}>Estado Actual en Bodega</div>
                    <p style={{ margin: '0.25rem 0 0', fontSize: '0.78rem', color: '#334155' }}>
                      Actualmente radicada en <strong>{selectedWhName}</strong>.
                    </p>
                    {selectedGarmentDetail.lastKardexDoc && (
                      <p style={{ margin: '0.2rem 0 0', fontSize: '0.72rem', color: '#64748b' }}>
                        Último movimiento Kardex: <em>{selectedGarmentDetail.lastKardexType} ({selectedGarmentDetail.lastKardexDoc})</em> por {selectedGarmentDetail.lastKardexUser}.
                      </p>
                    )}
                  </div>
                </div>
              </div>

              {/* Conclusión forense */}
              {selectedGarmentDetail.suspiciousChange && (
                <div style={{
                  backgroundColor: '#fef2f2',
                  padding: '0.85rem 1rem',
                  borderRadius: '12px',
                  border: '1.5px solid #fecaca',
                  fontSize: '0.78rem',
                  color: '#991b1b'
                }}>
                  <strong>⚠️ CONCLUSIÓN FORENSE:</strong> {selectedGarmentDetail.suspiciousReason}
                </div>
              )}

              <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '0.5rem' }}>
                <button
                  onClick={() => setSelectedGarmentDetail(null)}
                  style={{
                    padding: '0.65rem 1.5rem',
                    borderRadius: '10px',
                    border: 'none',
                    backgroundColor: '#0f172a',
                    color: 'white',
                    fontWeight: '800',
                    fontSize: '0.85rem',
                    cursor: 'pointer'
                  }}
                >
                  Entendido / Cerrar
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
