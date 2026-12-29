'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { supabase } from '@/lib/supabase';
import BrainerHeroBanner, { useBrainer2 } from '@/components/BrainerHeroBanner';
import {
  Sparkles, Search, Package, Layers, TrendingUp, AlertTriangle,
  CheckCircle2, DollarSign, Factory, Scissors, FileSpreadsheet,
  Printer, Sliders, ArrowRight, Eye, X, ExternalLink, RefreshCw,
  BarChart3, ShieldAlert, Sun, Moon, Info
} from 'lucide-react';

function AnimatedNumber({ value, decimals = 0, prefix = '', suffix = '' }: { value: number; decimals?: number; prefix?: string; suffix?: string }) {
  const [display, setDisplay] = useState(value);
  useEffect(() => {
    const start = display;
    const diff = value - start;
    if (Math.abs(diff) < 0.001) {
      setDisplay(value);
      return;
    }
    const duration = 420;
    const startTime = performance.now();
    let raf = 0;
    const tick = (now: number) => {
      const p = Math.min(1, (now - startTime) / duration);
      const eased = 1 - Math.pow(1 - p, 3);
      setDisplay(start + diff * eased);
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);

  const formatted = decimals > 0
    ? display.toLocaleString('es-CO', { minimumFractionDigits: decimals, maximumFractionDigits: decimals })
    : Math.round(display).toLocaleString('es-CO');
  return <>{prefix}{formatted}{suffix}</>;
}

const COLOR_HEX_FALLBACK: Record<string, string> = {
  NEGRO: '#111827',
  BLANCO: '#f8fafc',
  CAFE: '#78350f',
  CAFÉ: '#78350f',
  BEIGE: '#e7d5b8',
  CAMEL: '#c19a6b',
  CREMA: '#fef3c7',
  ROJO: '#dc2626',
  VINO: '#7f1d1d',
  VINOTINTO: '#74082a',
  AZUL: '#2563eb',
  'AZUL OSCURO': '#1e3a8a',
  'AZUL REY': '#1d4ed8',
  VERDE: '#16a34a',
  'VERDE MILITAR': '#3f6212',
  'VERDE OLIVA': '#4d7c0f',
  ROSADO: '#f472b6',
  FUCSIA: '#db2777',
  LILA: '#a855f7',
  MORADO: '#7e22ce',
  GRIS: '#64748b',
  AMARILLO: '#eab308',
  MOSTAZA: '#ca8a04',
  TERRACOTA: '#c2410c',
  DURAZNO: '#fb923c',
  HUESO: '#f5f5dc'
};

export default function TextileIntelligencePage() {
  const breiner2 = useBrainer2();
  const [darkMode, setDarkMode] = useState(false);
  const [loading, setLoading] = useState(true);
  const [deepLoading, setDeepLoading] = useState(false);

  // Maestros reales
  const [products, setProducts] = useState<any[]>([]);
  const [colors, setColors] = useState<any[]>([]);
  const [sizes, setSizes] = useState<any[]>([]);
  const [fabrics, setFabrics] = useState<any[]>([]);
  const [workshops, setWorkshops] = useState<any[]>([]);
  const [categories, setCategories] = useState<any[]>([]);

  // Selector inteligente
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedProductId, setSelectedProductId] = useState<string>('');
  const [selectedColorFilter, setSelectedColorFilter] = useState<string>('all');
  const [activeSection, setActiveSection] = useState<'overview' | 'traceability' | 'simulator' | 'comparator'>('overview');

  // Datos operacionales profundos de la prenda
  const [productCuts, setProductCuts] = useState<any[]>([]);
  const [productSewingOrders, setProductSewingOrders] = useState<any[]>([]);
  const [productInspections, setProductInspections] = useState<any[]>([]);
  const [productGarments, setProductGarments] = useState<any[]>([]);

  // Modal de trazabilidad / evidencia de KPI y Sankey
  const [detailModal, setDetailModal] = useState<{ title: string; subtitle: string; rows: any[] } | null>(null);
  const [selectedSankeyNode, setSelectedSankeyNode] = useState<{ label: string; detail: string } | null>(null);

  // Simulador de nuevas líneas
  const [simUnits, setSimUnits] = useState<number>(200);
  const [simSafetyPct, setSimSafetyPct] = useState<number>(8);
  const [simScenario, setSimScenario] = useState<'optimistic' | 'realistic' | 'conservative'>('realistic');
  const [simFabricId, setSimFabricId] = useState<string>('auto');
  const [simWorkshopId, setSimWorkshopId] = useState<string>('auto');

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      try {
        const [p1, cRes, sRes, fRes, wRes, catRes] = await Promise.all([
          supabase.from('products').select('*').order('nombre_producto', { ascending: true }).range(0, 999),
          supabase.from('colors').select('*'),
          supabase.from('sizes').select('*').order('orden_visual', { ascending: true }),
          supabase.from('fabrics').select('*'),
          supabase.from('workshops').select('*'),
          supabase.from('categories').select('*')
        ]);
        let allProds = p1.data || [];
        if (allProds.length === 1000) {
          const { data: p2 } = await supabase.from('products').select('*').order('nombre_producto', { ascending: true }).range(1000, 1999);
          if (p2 && p2.length > 0) allProds = [...allProds, ...p2];
        }
        if (cancelled) return;
        setProducts(allProds);
        setColors(cRes.data || []);
        setSizes(sRes.data || []);
        setFabrics(fRes.data || []);
        setWorkshops(wRes.data || []);
        setCategories(catRes.data || []);
        if (allProds.length > 0) {
          const preferred = allProds.find(p => String(p.nombre_producto || '').toLowerCase().includes('lia premium')) || allProds[0];
          setSelectedProductId(String(preferred.id));
        }
      } catch (e) {
        console.error('Error loading Textile Intelligence masters:', e);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, []);

  // Caché en memoria para que cambiar entre prendas sea instantáneo
  const deepCacheRef = React.useRef<Map<string, { cuts: any[]; sewingOrders: any[]; inspections: any[]; garments: any[] }>>(new Map());

  // Cargar datos reales de la prenda seleccionada (optimizado + caché)
  useEffect(() => {
    if (!selectedProductId) return;
    const cached = deepCacheRef.current.get(selectedProductId);
    if (cached) {
      setProductCuts(cached.cuts);
      setProductSewingOrders(cached.sewingOrders);
      setProductInspections(cached.inspections);
      setProductGarments(cached.garments);
      return;
    }
    const prod = products.find(p => String(p.id) === String(selectedProductId));
    let cancelled = false;
    (async () => {
      setDeepLoading(true);
      try {
        const [cutsRes, soRes, igRes] = await Promise.all([
          supabase.from('cuts').select('*, cut_sizes(*), orders(*, workshops(nombre_taller))').eq('product_id', selectedProductId),
          supabase.from('sewing_orders').select('*, workshops(nombre_taller)').eq('product_id', selectedProductId),
          supabase.from('individual_garments').select('id, status, color_name, color_id, size_code, warehouse_id, order_id, reference_name, product_id').eq('product_id', selectedProductId).limit(3000)
        ]);
        const soList = soRes.data || [];
        let igList = igRes.data || [];
        // Solo usar fallback por nombre si product_id no devolvió prendas (evita full-table scan)
        if (igList.length === 0 && prod?.nombre_producto) {
          const { data: igByName } = await supabase
            .from('individual_garments')
            .select('id, status, color_name, color_id, size_code, warehouse_id, order_id, reference_name, product_id')
            .ilike('reference_name', `%${prod.nombre_producto}%`)
            .limit(3000);
          igList = igByName || [];
        }
        const soIds = soList.map((s: any) => s.id);
        let qiList: any[] = [];
        if (soIds.length > 0) {
          const { data: qiData } = await supabase.from('quality_inspections').select('*').in('sewing_order_id', soIds);
          qiList = qiData || [];
        }
        if (cancelled) return;
        const cutsList = cutsRes.data || [];
        deepCacheRef.current.set(selectedProductId, {
          cuts: cutsList,
          sewingOrders: soList,
          inspections: qiList,
          garments: igList
        });
        setProductCuts(cutsList);
        setProductSewingOrders(soList);
        setProductInspections(qiList);
        setProductGarments(igList);
      } catch (e) {
        console.error('Error loading product deep analytics:', e);
      } finally {
        if (!cancelled) setDeepLoading(false);
      }
    })();
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedProductId]);

  // Búsqueda directa en Supabase si el usuario escribe algo fuera de la lista cargada
  const handleSearchChange = async (val: string) => {
    setSearchQuery(val);
    const q = val.trim().toLowerCase();
    if (!q) return;
    let found = products.find(p =>
      String(p.nombre_producto || '').toLowerCase().includes(q) ||
      String(p.codigo_referencia || '').toLowerCase().includes(q)
    );
    if (!found && q.length >= 2) {
      const { data } = await supabase
        .from('products')
        .select('*')
        .or(`nombre_producto.ilike.%${q}%,codigo_referencia.ilike.%${q}%`)
        .limit(40);
      if (data && data.length > 0) {
        setProducts(prev => {
          const ids = new Set(prev.map(x => String(x.id)));
          const news = data.filter(x => !ids.has(String(x.id)));
          return news.length > 0 ? [...news, ...prev] : prev;
        });
        found = data[0];
      }
    }
    if (found) {
      setSelectedProductId(String(found.id));
      setSelectedColorFilter('all');
    }
  };

  const selectedProduct = useMemo(
    () => products.find(p => String(p.id) === String(selectedProductId)) || null,
    [products, selectedProductId]
  );

  // Helper para resolver color desde cut.color_id o desde nombre de tela
  const resolveColor = (cut: any, fabricObj: any) => {
    if (cut?.color_id) {
      const c = colors.find(x => String(x.id) === String(cut.color_id));
      if (c) return { id: String(c.id), name: c.nombre_color, hex: c.hex_color || c.hex_code || COLOR_HEX_FALLBACK[String(c.nombre_color || '').toUpperCase()] || '#64748b' };
    }
    const fabName = String(fabricObj?.nombre_tela || '').toUpperCase();
    if (fabName) {
      const sorted = [...colors].sort((a, b) => String(b.nombre_color || '').length - String(a.nombre_color || '').length);
      const matched = sorted.find(c => {
        const cn = String(c.nombre_color || '').trim().toUpperCase();
        return cn && fabName.includes(cn);
      });
      if (matched) {
        return {
          id: String(matched.id),
          name: matched.nombre_color,
          hex: matched.hex_color || matched.hex_code || COLOR_HEX_FALLBACK[String(matched.nombre_color || '').toUpperCase()] || '#64748b'
        };
      }
    }
    return { id: 'sin_color', name: 'Sin especificar', hex: '#94a3b8' };
  };

  // Procesamiento analítico completo (sin duplicar consumos ni unidades)
  const analytics = useMemo(() => {
    const cutRows: any[] = [];
    const byColor: Record<string, {
      colorId: string;
      colorName: string;
      hex: string;
      unitsCut: number;
      unitsPlanned: number;
      available: number;
      sold: number;
      metersConsumed: number;
      kilosConsumed: number;
      wasteKg: number;
      wasteMeters: number;
      cost: number;
      sizesMap: Record<string, number>;
    }> = {};
    const byWorkshop: Record<string, { name: string; units: number; approved: number; rejected: number; meters: number }> = {};
    const uniqueFabrics = new Set<string>();
    const uniqueSizes = new Set<string>();
    const uniqueOrders = new Set<string>();
    let lastProdDate = '';

    let totalUnitsCut = 0;
    let totalUnitsPlanned = 0;
    const countedCutIds = new Set<string>();
    let totalMetersConsumed = 0;
    let totalMetersPlanned = 0;
    let totalKilosConsumed = 0;
    let totalWasteKg = 0;
    let totalWasteMeters = 0;
    let totalFabricCost = 0;

    productCuts.forEach((cut: any) => {
      const order = cut.orders || {};
      const fabObj = fabrics.find(f => String(f.id) === String(cut.fabric_id || order.fabric_id));
      const colorInfo = resolveColor(cut, fabObj);

      if (selectedColorFilter !== 'all' && colorInfo.name.toLowerCase() !== selectedColorFilter.toLowerCase()) {
        return;
      }

      const isSecondary = String(order.internal_code || '').includes('CMP-S-');
      const planned = (cut.cut_sizes || []).reduce((s: number, cs: any) => s + Number(cs.quantity || 0), 0);
      const layersProyec = Number(cut.layers) || 1;
      const layersProduced = Number(cut.layers_produced) > 0
        ? Number(cut.layers_produced)
        : (['Cortado', 'En Confección', 'Finalizado'].includes(order.status) ? layersProyec : 0);
      const realUnits = Math.round(planned * (layersProyec > 0 ? layersProduced / layersProyec : 0));

      const stroke = Number(cut.stroke_length || 0);
      const mPlanned = stroke * Number(cut.layers || 0);
      const mReal = stroke * layersProduced;
      const kReal = Number(cut.kilos || 0);
      const remKg = Number(cut.remaining_kilos || 0);
      const estYield = fabObj && Number(fabObj.rendimiento_estimado) > 0 ? Number(fabObj.rendimiento_estimado) : 3.5;
      const remMeters = remKg * estYield;

      const kiloCost = fabObj ? (Number(fabObj.costo_con_iva) || Number(fabObj.costo_unitario) || 0) : 0;
      const costPerMeter = estYield > 0 ? kiloCost / estYield : 0;
      const cutCost = mReal > 0 && costPerMeter > 0 ? mReal * costPerMeter : kReal * kiloCost;

      const invoice = fabObj?.factura_relacionada || (order.brand && order.brand !== order.internal_code ? order.brand : '') || (order.client_name && order.client_name !== order.internal_code ? order.client_name : '') || 'Sin factura';
      const orderCode = order.internal_code || String(order.id || '').slice(0, 8);

      if (fabObj?.nombre_tela) uniqueFabrics.add(fabObj.nombre_tela);
      if (orderCode) uniqueOrders.add(orderCode);
      if (order.created_at && order.created_at > lastProdDate) lastProdDate = order.created_at;

      if (!isSecondary && !countedCutIds.has(String(cut.id))) {
        countedCutIds.add(String(cut.id));
        totalUnitsCut += realUnits;
        totalUnitsPlanned += planned;
      }
      totalMetersConsumed += mReal;
      totalMetersPlanned += mPlanned;
      totalKilosConsumed += kReal;
      totalWasteKg += remKg;
      totalWasteMeters += remMeters;
      totalFabricCost += cutCost;

      if (!byColor[colorInfo.name]) {
        byColor[colorInfo.name] = {
          colorId: colorInfo.id,
          colorName: colorInfo.name,
          hex: colorInfo.hex,
          unitsCut: 0,
          unitsPlanned: 0,
          available: 0,
          sold: 0,
          metersConsumed: 0,
          kilosConsumed: 0,
          wasteKg: 0,
          wasteMeters: 0,
          cost: 0,
          sizesMap: {}
        };
      }
      if (!isSecondary) {
        byColor[colorInfo.name].unitsCut += realUnits;
        byColor[colorInfo.name].unitsPlanned += planned;
      }
      byColor[colorInfo.name].metersConsumed += mReal;
      byColor[colorInfo.name].kilosConsumed += kReal;
      byColor[colorInfo.name].wasteKg += remKg;
      byColor[colorInfo.name].wasteMeters += remMeters;
      byColor[colorInfo.name].cost += cutCost;

      (cut.cut_sizes || []).forEach((cs: any) => {
        const szObj = sizes.find(s => String(s.id) === String(cs.size_id));
        const szCode = szObj?.codigo_talla || 'Única';
        uniqueSizes.add(szCode);
        if (!isSecondary) {
          const szReal = Math.round(Number(cs.quantity || 0) * (layersProyec > 0 ? layersProduced / layersProyec : 0));
          byColor[colorInfo.name].sizesMap[szCode] = (byColor[colorInfo.name].sizesMap[szCode] || 0) + szReal;
        }
      });

      const wsName = order.workshops?.nombre_taller || 'Sin taller';
      if (!byWorkshop[wsName]) byWorkshop[wsName] = { name: wsName, units: 0, approved: 0, rejected: 0, meters: 0 };
      if (!isSecondary) byWorkshop[wsName].units += realUnits;
      byWorkshop[wsName].meters += mReal;

      cutRows.push({
        cutId: cut.id,
        invoice,
        supplier: fabObj?.supplier || 'Sin proveedor registrado',
        fabricName: fabObj?.nombre_tela || 'Sin especificar',
        fabricCode: fabObj?.codigo_tela || '—',
        fabricWidth: fabObj?.ancho || null,
        colorName: colorInfo.name,
        colorHex: colorInfo.hex,
        metersPurchased: fabObj?.kilos_originales ? Number(fabObj.kilos_originales) * estYield : (fabObj?.metros ? Number(fabObj.metros) : 0),
        metersConsumed: mReal,
        metersAvailable: fabObj?.metros ? Number(fabObj.metros) : 0,
        orderCode,
        orderStatus: order.status || '—',
        unitsCut: isSecondary ? 0 : realUnits,
        yieldPerMeter: mReal > 0 ? (realUnits / mReal) : 0,
        cost: cutCost,
        wasteMeters: remMeters,
        isSecondary
      });
    });

    // Inventario terminado por color
    let invAvailable = 0;
    let invSold = 0;
    let invCommitted = 0;
    productGarments.forEach((g: any) => {
      const colName = g.color_name || 'Sin especificar';
      if (selectedColorFilter !== 'all' && colName.toLowerCase() !== selectedColorFilter.toLowerCase()) return;
      const st = String(g.status || '').toLowerCase();
      if (['disponible', 'en_bodega', 'aprobada'].includes(st)) {
        invAvailable += 1;
        if (byColor[colName]) byColor[colName].available += 1;
      } else if (['vendida', 'despachada'].includes(st)) {
        invSold += 1;
        if (byColor[colName]) byColor[colName].sold += 1;
      } else if (['traslado', 'reservada', 'picking', 'packing'].some(k => st.includes(k))) {
        invCommitted += 1;
      }
    });

    // Calidad y talleres
    let qualityApproved = 0;
    let qualityRejected = 0;
    productInspections.forEach((qi: any) => {
      qualityApproved += Number(qi.items_approved || 0);
      qualityRejected += Number(qi.items_rejected || 0);
      const so = productSewingOrders.find(s => String(s.id) === String(qi.sewing_order_id));
      const wsName = so?.workshops?.nombre_taller || 'Sin taller';
      if (!byWorkshop[wsName]) byWorkshop[wsName] = { name: wsName, units: 0, approved: 0, rejected: 0, meters: 0 };
      byWorkshop[wsName].approved += Number(qi.items_approved || 0);
      byWorkshop[wsName].rejected += Number(qi.items_rejected || 0);
    });

    const goodUnits = qualityApproved > 0 ? qualityApproved : totalUnitsCut;
    const avgConsumptionPerUnit = totalUnitsCut > 0 ? totalMetersConsumed / totalUnitsCut : 0;
    const stdConsumptionPerUnit = totalUnitsPlanned > 0 ? totalMetersPlanned / totalUnitsPlanned : 0;
    const yieldUnitsPerMeter = totalMetersConsumed > 0 ? totalUnitsCut / totalMetersConsumed : 0;
    const stdCompliancePct = avgConsumptionPerUnit > 0 && stdConsumptionPerUnit > 0 ? (stdConsumptionPerUnit / avgConsumptionPerUnit) * 100 : 0;
    const wastePct = (totalMetersConsumed + totalWasteMeters) > 0 ? (totalWasteMeters / (totalMetersConsumed + totalWasteMeters)) * 100 : 0;
    const utilizationPct = (totalMetersConsumed + totalWasteMeters) > 0 ? (totalMetersConsumed / (totalMetersConsumed + totalWasteMeters)) * 100 : 0;
    const consumptionDeviation = avgConsumptionPerUnit - stdConsumptionPerUnit;
    const avgFabricCostPerUnit = totalUnitsCut > 0 ? totalFabricCost / totalUnitsCut : 0;

    return {
      cutRows,
      colorList: Object.values(byColor).sort((a, b) => b.unitsCut - a.unitsCut),
      workshopList: Object.values(byWorkshop).sort((a, b) => b.units - a.units),
      uniqueFabrics: Array.from(uniqueFabrics),
      uniqueSizes: Array.from(uniqueSizes),
      uniqueOrders: Array.from(uniqueOrders),
      lastProdDate,
      totalUnitsCut,
      totalUnitsPlanned,
      qualityApproved,
      qualityRejected,
      goodUnits,
      invAvailable,
      invSold,
      invCommitted,
      totalMetersConsumed,
      totalMetersPlanned,
      totalKilosConsumed,
      totalWasteKg,
      totalWasteMeters,
      totalFabricCost,
      avgConsumptionPerUnit,
      stdConsumptionPerUnit,
      yieldUnitsPerMeter,
      stdCompliancePct,
      wastePct,
      utilizationPct,
      consumptionDeviation,
      avgFabricCostPerUnit
    };
  }, [productCuts, productGarments, productInspections, productSewingOrders, fabrics, colors, sizes, selectedColorFilter]);

  // Hallazgos inteligentes automáticos basados 100% en evidencia real
  const findings = useMemo(() => {
    const list: Array<{ type: 'warning' | 'success' | 'info'; title: string; detail: string; evidence: string }> = [];
    if (!selectedProduct) return list;

    if (analytics.consumptionDeviation > 0.05 && analytics.stdConsumptionPerUnit > 0) {
      list.push({
        type: 'warning',
        title: 'Consumo real superior al estándar planeado',
        detail: `Esta referencia consume ${analytics.avgConsumptionPerUnit.toFixed(2)} m/ud frente a ${analytics.stdConsumptionPerUnit.toFixed(2)} m/ud planeados (+${analytics.consumptionDeviation.toFixed(2)} m/ud).`,
        evidence: `${analytics.totalMetersConsumed.toFixed(1)} m reales en ${analytics.totalUnitsCut} prendas`
      });
    } else if (analytics.stdCompliancePct >= 98 && analytics.totalUnitsCut > 0) {
      list.push({
        type: 'success',
        title: 'Aprovechamiento óptimo frente al estándar',
        detail: `Cumplimiento del estándar de ${analytics.stdCompliancePct.toFixed(1)}% con consumo real de ${analytics.avgConsumptionPerUnit.toFixed(2)} m/ud.`,
        evidence: `${analytics.totalUnitsCut} unidades cortadas en ${analytics.uniqueOrders.length} órdenes`
      });
    }

    if (analytics.colorList.length > 1) {
      const valid = analytics.colorList.filter(c => c.metersConsumed > 0 && c.unitsCut > 0);
      if (valid.length > 1) {
        const best = [...valid].sort((a, b) => (b.unitsCut / b.metersConsumed) - (a.unitsCut / a.metersConsumed))[0];
        const worst = [...valid].sort((a, b) => (a.unitsCut / a.metersConsumed) - (b.unitsCut / b.metersConsumed))[0];
        if (best.colorName !== worst.colorName) {
          list.push({
            type: 'info',
            title: `Diferencia de rendimiento por color (${best.colorName} vs ${worst.colorName})`,
            detail: `${best.colorName} rinde ${(best.unitsCut / best.metersConsumed).toFixed(2)} uds/m, mientras ${worst.colorName} rinde ${(worst.unitsCut / worst.metersConsumed).toFixed(2)} uds/m.`,
            evidence: `${best.unitsCut} uds en ${best.colorName} vs ${worst.unitsCut} uds en ${worst.colorName}`
          });
        }
      }
    }

    if (analytics.invAvailable > 0) {
      list.push({
        type: 'success',
        title: 'Inventario terminado disponible para despacho',
        detail: `Hay ${analytics.invAvailable.toLocaleString('es-CO')} unidades disponibles en bodegas y ${analytics.invSold.toLocaleString('es-CO')} vendidas.`,
        evidence: `Tabla individual_garments (${productGarments.length} registros)`
      });
    }

    if (analytics.totalUnitsCut === 0) {
      list.push({
        type: 'info',
        title: 'Sin historial suficiente de cortes terminados',
        detail: 'No existen capas cortadas registradas para esta referencia/color; el simulador requerirá selección manual de tela.',
        evidence: '0 cortes con capas producidas > 0'
      });
    }

    return list;
  }, [selectedProduct, analytics, productGarments.length]);

  // Exportar CSV / Excel
  const exportCSV = () => {
    const headers = ['Factura', 'Proveedor', 'Tela', 'Color', 'Codigo Tela', 'Metros Comprados', 'Metros Consumidos', 'Metros Disponibles', 'Orden', 'Unidades', 'Rendimiento (uds/m)', 'Costo ($)'];
    const lines = [
      headers.join(';'),
      ...analytics.cutRows.map(r => [
        r.invoice,
        r.supplier,
        r.fabricName,
        r.colorName,
        r.fabricCode,
        r.metersPurchased.toFixed(1),
        r.metersConsumed.toFixed(1),
        r.metersAvailable.toFixed(1),
        r.orderCode,
        r.unitsCut,
        r.yieldPerMeter.toFixed(2),
        Math.round(r.cost)
      ].join(';'))
    ];
    const blob = new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `textile-intelligence-${selectedProduct?.codigo_referencia || 'reporte'}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  // Cálculos del simulador en tiempo real
  const simulator = useMemo(() => {
    const validRows = analytics.cutRows.filter(r => r.metersConsumed > 0 && r.unitsCut > 0);
    const yields = validRows.map(r => r.yieldPerMeter).sort((a, b) => a - b);
    const avgYield = analytics.yieldUnitsPerMeter > 0 ? analytics.yieldUnitsPerMeter : 1.5;
    const optimisticYield = yields.length > 0 ? yields[yields.length - 1] : avgYield * 1.12;
    const conservativeYield = yields.length > 0 ? yields[0] : avgYield * 0.88;
    const scenarioYield = simScenario === 'optimistic' ? optimisticYield : simScenario === 'conservative' ? conservativeYield : avgYield;

    const baseMeters = scenarioYield > 0 ? simUnits / scenarioYield : 0;
    const requiredMeters = baseMeters * (1 + simSafetyPct / 100);

    const targetFab = simFabricId !== 'auto'
      ? fabrics.find(f => String(f.id) === String(simFabricId))
      : fabrics.find(f => analytics.uniqueFabrics.includes(f.nombre_tela));

    const availableMeters = targetFab ? Number(targetFab.metros || 0) : 0;
    const missingMeters = Math.max(0, requiredMeters - availableMeters);
    const maxUnitsPossible = scenarioYield > 0 ? Math.floor(availableMeters * scenarioYield / (1 + simSafetyPct / 100)) : 0;
    const kiloCost = targetFab ? (Number(targetFab.costo_con_iva) || Number(targetFab.costo_unitario) || 0) : 0;
    const estYieldKg = targetFab && Number(targetFab.rendimiento_estimado) > 0 ? Number(targetFab.rendimiento_estimado) : 3.5;
    const costPerMeter = estYieldKg > 0 ? kiloCost / estYieldKg : 0;
    const estimatedCost = requiredMeters * (costPerMeter > 0 ? costPerMeter : (analytics.avgFabricCostPerUnit * scenarioYield));

    return {
      hasHistory: validRows.length > 0,
      scenarioYield,
      optimisticYield,
      realisticYield: avgYield,
      conservativeYield,
      requiredMeters,
      availableMeters,
      missingMeters,
      maxUnitsPossible,
      estimatedCost,
      targetFabricName: targetFab?.nombre_tela || (analytics.uniqueFabrics[0] || 'Sin tela definida')
    };
  }, [analytics, simUnits, simSafetyPct, simScenario, simFabricId, fabrics]);

  const theme = {
    bg: darkMode ? '#0b1120' : '#f8fafc',
    card: darkMode ? '#111827' : '#ffffff',
    border: darkMode ? '#1f2937' : '#e2e8f0',
    text: darkMode ? '#f1f5f9' : '#0f172a',
    muted: darkMode ? '#94a3b8' : '#64748b'
  };

  const catObj = selectedProduct ? categories.find(c => String(c.id) === String(selectedProduct.category_id)) : null;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem', paddingBottom: '4rem', backgroundColor: theme.bg, color: theme.text }}>
      {breiner2 ? (
        <BrainerHeroBanner
          title="Textile Intelligence"
          subtitle="Inteligencia de manufactura textil, trazabilidad por factura, rendimiento y simulador predictivo"
          icon={<Sparkles size={28} />}
          actions={
            <div style={{ display: 'flex', gap: '0.55rem', flexWrap: 'wrap' }}>
              <button
                type="button"
                onClick={() => setDarkMode(!darkMode)}
                style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', padding: '0.48rem 0.9rem', borderRadius: '10px', border: '1px solid rgba(255,255,255,0.28)', backgroundColor: 'rgba(255,255,255,0.14)', color: 'white', fontWeight: '700', fontSize: '0.78rem', cursor: 'pointer' }}
              >
                {darkMode ? <Sun size={15} /> : <Moon size={15} />}
                {darkMode ? 'Claro' : 'Oscuro'}
              </button>
              <button
                type="button"
                onClick={exportCSV}
                style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', padding: '0.48rem 0.95rem', borderRadius: '10px', border: '1px solid rgba(255,255,255,0.28)', backgroundColor: 'rgba(255,255,255,0.16)', color: 'white', fontWeight: '700', fontSize: '0.78rem', cursor: 'pointer' }}
              >
                <FileSpreadsheet size={15} /> Excel / CSV
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', padding: '0.48rem 0.95rem', borderRadius: '10px', border: 'none', backgroundColor: 'white', color: '#80082E', fontWeight: '800', fontSize: '0.78rem', cursor: 'pointer' }}
              >
                <Printer size={15} /> Imprimir / PDF
              </button>
            </div>
          }
        />
      ) : (
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem' }}>
          <div>
            <h1 style={{ margin: 0, fontSize: '1.75rem', fontWeight: '950' }}>Textile Intelligence</h1>
            <p style={{ margin: '0.2rem 0 0', color: theme.muted, fontSize: '0.86rem' }}>
              Centro de inteligencia textil, trazabilidad por factura y simulación predictiva.
            </p>
          </div>
          <div style={{ display: 'flex', gap: '0.5rem' }}>
            <button onClick={exportCSV} className="btn btn-secondary"><FileSpreadsheet size={16} /> Exportar CSV</button>
            <button onClick={() => window.print()} className="btn btn-primary"><Printer size={16} /> PDF</button>
          </div>
        </div>
      )}

      {/* 1. SELECTOR INTELIGENTE DE PRENDAS */}
      <div className="card" style={{ padding: '1.35rem 1.5rem', borderRadius: '18px', backgroundColor: theme.card, border: `1px solid ${theme.border}`, display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
        <div style={{ display: 'flex', gap: '1rem', flexWrap: 'wrap', alignItems: 'flex-end' }}>
          <div style={{ flex: 1.5, minWidth: '240px' }}>
            <label style={{ display: 'block', fontSize: '0.72rem', fontWeight: '800', color: '#0f766e', textTransform: 'uppercase', marginBottom: '0.35rem' }}>
              Buscar Prenda / Referencia / SKU
            </label>
            <div style={{ position: 'relative' }}>
              <Search size={16} style={{ position: 'absolute', left: '0.8rem', top: '50%', transform: 'translateY(-50%)', color: theme.muted }} />
              <input
                type="text"
                value={searchQuery}
                onChange={e => handleSearchChange(e.target.value)}
                placeholder="Ej: Control-Lia, REF-4030, Body..."
                style={{ width: '100%', padding: '0.6rem 0.85rem 0.6rem 2.35rem', borderRadius: '10px', border: `1.5px solid ${theme.border}`, backgroundColor: theme.bg, color: theme.text, fontSize: '0.85rem', fontWeight: '600' }}
              />
            </div>
          </div>

          <div style={{ flex: 1.6, minWidth: '250px' }}>
            <label style={{ display: 'block', fontSize: '0.72rem', fontWeight: '800', color: '#0f766e', textTransform: 'uppercase', marginBottom: '0.35rem' }}>
              Prenda Seleccionada ({products.length})
            </label>
            <select
              value={selectedProductId}
              onChange={e => {
                setSelectedProductId(e.target.value);
                setSelectedColorFilter('all');
              }}
              style={{ width: '100%', padding: '0.6rem 0.85rem', borderRadius: '10px', border: `1.5px solid ${theme.border}`, backgroundColor: theme.bg, color: theme.text, fontSize: '0.85rem', fontWeight: '750' }}
            >
              {products
                .filter(p => {
                  const q = searchQuery.trim().toLowerCase();
                  if (!q) return true;
                  return String(p.nombre_producto || '').toLowerCase().includes(q) || String(p.codigo_referencia || '').toLowerCase().includes(q);
                })
                .map(p => (
                  <option key={p.id} value={p.id}>
                    {p.codigo_referencia ? `${p.codigo_referencia} — ` : ''}{p.nombre_producto}
                  </option>
                ))}
            </select>
          </div>

          <div style={{ flex: 1, minWidth: '180px' }}>
            <label style={{ display: 'block', fontSize: '0.72rem', fontWeight: '800', color: '#0f766e', textTransform: 'uppercase', marginBottom: '0.35rem' }}>
              Filtrar por Color
            </label>
            <select
              value={selectedColorFilter}
              onChange={e => setSelectedColorFilter(e.target.value)}
              style={{ width: '100%', padding: '0.6rem 0.85rem', borderRadius: '10px', border: `1.5px solid ${theme.border}`, backgroundColor: theme.bg, color: theme.text, fontSize: '0.85rem', fontWeight: '750' }}
            >
              <option value="all">Todos los colores</option>
              {analytics.colorList.map(c => (
                <option key={c.colorName} value={c.colorName}>{c.colorName} ({c.unitsCut} uds)</option>
              ))}
            </select>
          </div>
        </div>

        {/* Ficha técnica & fotografía real */}
        {selectedProduct && (
          <div style={{ display: 'flex', gap: '1.35rem', flexWrap: 'wrap', alignItems: 'center', paddingTop: '0.85rem', borderTop: `1px solid ${theme.border}` }}>
            <div style={{ width: '96px', height: '96px', borderRadius: '16px', overflow: 'hidden', backgroundColor: theme.bg, border: '2px solid #0f766e40', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
              {selectedProduct.imagen_url || selectedProduct.imagen ? (
                <img src={selectedProduct.imagen_url || selectedProduct.imagen} alt={selectedProduct.nombre_producto} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
              ) : (
                <Package size={36} color="#0f766e" />
              )}
            </div>
            <div style={{ flex: 1, minWidth: '260px', display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                <span style={{ padding: '0.18rem 0.65rem', borderRadius: '999px', backgroundColor: '#0f766e18', color: '#0f766e', fontWeight: '900', fontSize: '0.72rem' }}>
                  SKU: {selectedProduct.codigo_referencia || 'Sin SKU'}
                </span>
                <span style={{ padding: '0.18rem 0.65rem', borderRadius: '999px', backgroundColor: '#7c3aed18', color: '#7c3aed', fontWeight: '800', fontSize: '0.72rem' }}>
                  {catObj?.categoria || selectedProduct.categoria || 'General'}
                </span>
                {selectedProduct.linea && (
                  <span style={{ padding: '0.18rem 0.65rem', borderRadius: '999px', backgroundColor: '#05966918', color: '#059669', fontWeight: '800', fontSize: '0.72rem' }}>
                    Línea: {selectedProduct.linea}
                  </span>
                )}
                {selectedProduct.genero && (
                  <span style={{ padding: '0.18rem 0.65rem', borderRadius: '999px', backgroundColor: '#f1f5f9', color: '#334155', fontWeight: '700', fontSize: '0.72rem' }}>
                    Colección: {selectedProduct.genero}
                  </span>
                )}
              </div>
              <h2 style={{ margin: 0, fontSize: '1.35rem', fontWeight: '950' }}>{selectedProduct.nombre_producto}</h2>
              <div style={{ display: 'flex', gap: '1.25rem', flexWrap: 'wrap', fontSize: '0.78rem', color: theme.muted, fontWeight: '600' }}>
                <span><strong>Tallas:</strong> {analytics.uniqueSizes.length > 0 ? analytics.uniqueSizes.join(', ') : 'Sin cortes'}</span>
                <span><strong>Telas:</strong> {analytics.uniqueFabrics.length > 0 ? analytics.uniqueFabrics.join(', ') : 'Sin registro'}</span>
                <span><strong>Órdenes:</strong> {analytics.uniqueOrders.length}</span>
                <span><strong>Última fabricación:</strong> {analytics.lastProdDate ? new Date(analytics.lastProdDate).toLocaleDateString('es-CO') : 'Sin fecha'}</span>
              </div>
            </div>
            <div style={{ display: 'flex', gap: '0.6rem', alignItems: 'center' }}>
              {selectedProduct.ficha_tecnica_url ? (
                <a href={selectedProduct.ficha_tecnica_url} target="_blank" rel="noreferrer" style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', padding: '0.55rem 1rem', borderRadius: '10px', backgroundColor: '#0f766e', color: 'white', fontWeight: '800', fontSize: '0.78rem', textDecoration: 'none' }}>
                  <ExternalLink size={14} /> Ficha Técnica
                </a>
              ) : (
                <span style={{ fontSize: '0.74rem', color: theme.muted, padding: '0.45rem 0.85rem', borderRadius: '10px', border: `1px dashed ${theme.border}` }}>
                  Sin ficha técnica adjunta
                </span>
              )}
              {deepLoading && <RefreshCw size={18} className="animate-spin" color="#0f766e" />}
            </div>
          </div>
        )}
      </div>

      {/* Navegación interna del módulo */}
      <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
        {[
          { key: 'overview', label: 'Inteligencia & Color', icon: BarChart3 },
          { key: 'traceability', label: 'Trazabilidad por Factura & Sankey', icon: Layers },
          { key: 'simulator', label: 'Simulador de Producción', icon: Sliders },
          { key: 'comparator', label: 'Comparador & Alertas', icon: TrendingUp }
        ].map(t => (
          <button
            key={t.key}
            type="button"
            onClick={() => setActiveSection(t.key as any)}
            style={{
              display: 'inline-flex', alignItems: 'center', gap: '0.45rem',
              padding: '0.62rem 1.15rem', borderRadius: '12px', border: '1.5px solid',
              borderColor: activeSection === t.key ? '#0f766e' : theme.border,
              backgroundColor: activeSection === t.key ? '#0f766e' : theme.card,
              color: activeSection === t.key ? 'white' : theme.text,
              fontWeight: '800', fontSize: '0.82rem', cursor: 'pointer'
            }}
          >
            <t.icon size={15} /> {t.label}
          </button>
        ))}
      </div>

      {loading ? (
        <div style={{ padding: '4rem', textAlign: 'center', color: theme.muted }}>Cargando motor de inteligencia textil...</div>
      ) : (
        <>
          {/* 2. 12 INDICADORES INTELIGENTES DE PRODUCCIÓN */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: '1rem' }}>
            {[
              { label: 'Unidades Confeccionadas', val: analytics.totalUnitsCut, dec: 0, suf: ' uds', sub: `${analytics.qualityApproved} aprobadas en calidad`, color: '#0f766e', icon: Scissors },
              { label: 'Disponibles en Inventario', val: analytics.invAvailable, dec: 0, suf: ' uds', sub: 'Bodegas activas', color: '#059669', icon: Package },
              { label: 'Unidades Vendidas', val: analytics.invSold, dec: 0, suf: ' uds', sub: `${analytics.invCommitted} comprometidas`, color: '#7c3aed', icon: TrendingUp },
              { label: 'Metros Consumidos', val: analytics.totalMetersConsumed, dec: 1, suf: ' m', sub: `${analytics.totalKilosConsumed.toFixed(1)} kg procesados`, color: '#0284c7', icon: Layers },
              { label: 'Consumo Promedio / Prenda', val: analytics.avgConsumptionPerUnit, dec: 2, suf: ' m/ud', sub: `Estándar: ${analytics.stdConsumptionPerUnit.toFixed(2)} m/ud`, color: '#0f766e', icon: Sliders },
              { label: 'Rendimiento Textil', val: analytics.yieldUnitsPerMeter, dec: 2, suf: ' uds/m', sub: 'Prendas por metro consumido', color: '#059669', icon: Sparkles },
              { label: 'Aprovechamiento de Tela', val: analytics.utilizationPct, dec: 1, suf: '%', sub: `Cumplimiento estándar: ${analytics.stdCompliancePct.toFixed(1)}%`, color: '#10b981', icon: CheckCircle2 },
              { label: 'Desperdicio / Sobrante Real', val: analytics.totalWasteMeters, dec: 1, suf: ' m', sub: `${analytics.wastePct.toFixed(1)}% (${analytics.totalWasteKg.toFixed(1)} kg retazo)`, color: '#d97706', icon: AlertTriangle },
              { label: 'Desviación vs Estándar', val: analytics.consumptionDeviation, dec: 2, suf: ' m/ud', sub: analytics.consumptionDeviation > 0 ? 'Consumo mayor al planeado' : 'Ahorro frente a estándar', color: analytics.consumptionDeviation > 0 ? '#dc2626' : '#059669', icon: ActivityIconProxy },
              { label: 'Costo Tela / Prenda', val: analytics.avgFabricCostPerUnit, dec: 0, pre: '$', sub: 'Promedio real ponderado', color: '#80082E', icon: DollarSign },
              { label: 'Costo Total Tela', val: analytics.totalFabricCost, dec: 0, pre: '$', sub: `En ${analytics.cutRows.length} cortes registrados`, color: '#B70B50', icon: DollarSign },
              { label: 'Órdenes & Talleres', val: analytics.uniqueOrders.length, dec: 0, suf: ' órd.', sub: `${analytics.workshopList.length} talleres participantes`, color: '#475569', icon: Factory }
            ].map((k, idx) => (
              <div
                key={idx}
                onClick={() => setDetailModal({
                  title: k.label,
                  subtitle: `Registros reales que originaron este indicador (${analytics.cutRows.length} cortes)`,
                  rows: analytics.cutRows
                })}
                style={{
                  padding: '1rem 1.15rem',
                  borderRadius: '16px',
                  backgroundColor: theme.card,
                  border: `1.5px solid ${k.color}38`,
                  boxShadow: '0 4px 14px rgba(15,23,42,0.04)',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.9rem',
                  cursor: 'pointer'
                }}
                title="Clic para ver el origen de los datos"
              >
                <div style={{ width: '44px', height: '44px', borderRadius: '12px', backgroundColor: `${k.color}18`, color: k.color, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                  <k.icon size={22} />
                </div>
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div style={{ fontSize: '0.67rem', fontWeight: '800', color: theme.muted, textTransform: 'uppercase' }}>{k.label}</div>
                  <div style={{ fontSize: '1.35rem', fontWeight: '950', color: k.color, lineHeight: 1.15 }}>
                    <AnimatedNumber value={k.val} decimals={k.dec} prefix={k.pre || ''} suffix={k.suf || ''} />
                  </div>
                  <div style={{ fontSize: '0.68rem', color: theme.muted, fontWeight: '600', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{k.sub}</div>
                </div>
              </div>
            ))}
          </div>

          {/* VISTA 1: ANÁLISIS POR COLOR Y MOTOR TEXTIL */}
          {activeSection === 'overview' && (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(380px, 1fr))', gap: '1.25rem' }}>
              <div className="card" style={{ padding: '1.35rem', borderRadius: '18px', backgroundColor: theme.card, border: `1px solid ${theme.border}` }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
                  <h3 style={{ margin: 0, fontSize: '1rem', fontWeight: '900' }}>Producción por Color (Clic para filtrar)</h3>
                  {selectedColorFilter !== 'all' && (
                    <button onClick={() => setSelectedColorFilter('all')} style={{ fontSize: '0.74rem', fontWeight: '800', color: '#B70B50', background: 'none', border: 'none', cursor: 'pointer' }}>
                      Ver todos
                    </button>
                  )}
                </div>
                {analytics.colorList.length === 0 ? (
                  <p style={{ color: theme.muted, fontSize: '0.85rem' }}>No hay datos de color para esta selección.</p>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
                    {analytics.colorList.map(c => {
                      const maxU = Math.max(1, ...analytics.colorList.map(x => x.unitsCut));
                      const pct = Math.round((c.unitsCut / maxU) * 100);
                      const y = c.metersConsumed > 0 ? (c.unitsCut / c.metersConsumed).toFixed(2) : '0.00';
                      const cons = c.unitsCut > 0 ? (c.metersConsumed / c.unitsCut).toFixed(2) : '0.00';
                      return (
                        <div
                          key={c.colorName}
                          onClick={() => setSelectedColorFilter(prev => prev === c.colorName ? 'all' : c.colorName)}
                          style={{
                            padding: '0.85rem 1rem',
                            borderRadius: '14px',
                            border: `1.5px solid ${selectedColorFilter === c.colorName ? '#0f766e' : theme.border}`,
                            backgroundColor: theme.bg,
                            cursor: 'pointer'
                          }}
                        >
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.4rem' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem' }}>
                              <span style={{ width: '18px', height: '18px', borderRadius: '6px', backgroundColor: c.hex, border: '1px solid #cbd5e1', display: 'inline-block' }} />
                              <strong style={{ fontSize: '0.88rem' }}>{c.colorName}</strong>
                            </div>
                            <span style={{ fontSize: '0.8rem', fontWeight: '900', color: '#0f766e' }}>{c.unitsCut} uds</span>
                          </div>
                          <div style={{ height: '7px', borderRadius: '999px', backgroundColor: '#e2e8f0', overflow: 'hidden', marginBottom: '0.45rem' }}>
                            <div style={{ width: `${pct}%`, height: '100%', background: 'linear-gradient(90deg, #0f766e, #10b981)', transition: 'width 0.4s ease' }} />
                          </div>
                          <div style={{ display: 'flex', gap: '0.85rem', flexWrap: 'wrap', fontSize: '0.72rem', color: theme.muted, fontWeight: '600' }}>
                            <span>Disp: <strong>{c.available}</strong></span>
                            <span>Vend: <strong>{c.sold}</strong></span>
                            <span>Tela: <strong>{c.metersConsumed.toFixed(1)} m</strong></span>
                            <span>Cons: <strong>{cons} m/ud</strong></span>
                            <span>Rend: <strong>{y} uds/m</strong></span>
                            <span>Costo: <strong>${Math.round(c.cost).toLocaleString('es-CO')}</strong></span>
                          </div>
                          {Object.keys(c.sizesMap).length > 0 && (
                            <div style={{ marginTop: '0.35rem', display: 'flex', gap: '0.35rem', flexWrap: 'wrap' }}>
                              {Object.entries(c.sizesMap).map(([sz, q]) => (
                                <span key={sz} style={{ fontSize: '0.68rem', padding: '0.1rem 0.45rem', borderRadius: '6px', backgroundColor: theme.card, border: `1px solid ${theme.border}`, fontWeight: '700' }}>
                                  {sz}: {q}
                                </span>
                              ))}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* 5. Motor de cálculo de rendimiento textil */}
              <div className="card" style={{ padding: '1.35rem', borderRadius: '18px', backgroundColor: theme.card, border: `1px solid ${theme.border}` }}>
                <h3 style={{ margin: '0 0 1rem', fontSize: '1rem', fontWeight: '900' }}>Motor de Cálculo de Rendimiento Textil</h3>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                  {[
                    { name: 'Consumo por prenda', formula: 'Metros consumidos / Unidades confeccionadas', result: `${analytics.avgConsumptionPerUnit.toFixed(3)} m/ud` },
                    { name: 'Rendimiento textil', formula: 'Unidades confeccionadas / Metros consumidos', result: `${analytics.yieldUnitsPerMeter.toFixed(3)} uds/m` },
                    { name: 'Cumplimiento del estándar', formula: 'Consumo teórico / Consumo real × 100', result: `${analytics.stdCompliancePct.toFixed(1)}%` },
                    { name: 'Desperdicio / Sobrante porcentual', formula: 'Metros sobrantes (remaining_kilos) / Total × 100', result: `${analytics.wastePct.toFixed(2)}%` },
                    { name: 'Desviación de consumo', formula: 'Consumo real − Consumo teórico', result: `${analytics.consumptionDeviation >= 0 ? '+' : ''}${analytics.consumptionDeviation.toFixed(3)} m/ud` },
                    { name: 'Costo de tela por prenda', formula: 'Costo material consumido / Unidades', result: `$${Math.round(analytics.avgFabricCostPerUnit).toLocaleString('es-CO')}` }
                  ].map((m, idx) => (
                    <div key={idx} style={{ padding: '0.75rem 0.95rem', borderRadius: '12px', backgroundColor: theme.bg, border: `1px solid ${theme.border}`, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.75rem' }}>
                      <div>
                        <div style={{ fontWeight: '800', fontSize: '0.84rem' }}>{m.name}</div>
                        <div style={{ fontSize: '0.7rem', color: theme.muted }}>{m.formula}</div>
                      </div>
                      <strong style={{ fontSize: '0.95rem', color: '#0f766e', fontWeight: '900', whiteSpace: 'nowrap' }}>{m.result}</strong>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* VISTA 2: TRAZABILIDAD POR FACTURA + SANKEY */}
          {activeSection === 'traceability' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
              {/* 10. Flujo Sankey interactivo */}
              <div className="card" style={{ padding: '1.35rem', borderRadius: '18px', backgroundColor: theme.card, border: `1px solid ${theme.border}` }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem', flexWrap: 'wrap', gap: '0.5rem' }}>
                  <h3 style={{ margin: 0, fontSize: '1rem', fontWeight: '900' }}>Flujo Visual de Trazabilidad Textil (Sankey Interactivo)</h3>
                  {selectedSankeyNode && (
                    <span style={{ fontSize: '0.76rem', padding: '0.3rem 0.75rem', borderRadius: '999px', backgroundColor: '#0f766e18', color: '#0f766e', fontWeight: '800' }}>
                      {selectedSankeyNode.label}: {selectedSankeyNode.detail}
                    </span>
                  )}
                </div>
                <svg viewBox="0 0 920 175" style={{ width: '100%', height: 'auto' }}>
                  {[
                    { x: 15, label: 'Facturas', val: `${new Set(analytics.cutRows.map(r => r.invoice)).size} docs`, color: '#0f766e', detail: Array.from(new Set(analytics.cutRows.map(r => r.invoice))).slice(0, 4).join(', ') },
                    { x: 195, label: 'Telas / Lotes', val: `${analytics.uniqueFabrics.length} telas`, color: '#0284c7', detail: `${analytics.totalKilosConsumed.toFixed(1)} kg usados` },
                    { x: 375, label: 'Corte', val: `${analytics.totalMetersConsumed.toFixed(1)} m`, color: '#7c3aed', detail: `${analytics.uniqueOrders.length} órdenes` },
                    { x: 555, label: 'Prendas', val: `${analytics.totalUnitsCut} uds`, color: '#059669', detail: `${analytics.qualityApproved} aprobadas en calidad` },
                    { x: 735, label: 'Inventario / Venta', val: `${analytics.invAvailable} disp.`, color: '#B70B50', detail: `${analytics.invSold} vendidas · ${analytics.totalWasteMeters.toFixed(1)} m retazo` }
                  ].map((node, i, arr) => (
                    <g key={node.label} style={{ cursor: 'pointer' }} onClick={() => setSelectedSankeyNode({ label: node.label, detail: node.detail })}>
                      {i < arr.length - 1 && (
                        <path
                          d={`M ${node.x + 150} 82 C ${node.x + 165} 82, ${arr[i + 1].x - 15} 82, ${arr[i + 1].x} 82`}
                          stroke={node.color}
                          strokeOpacity={0.35}
                          strokeWidth={18}
                          fill="none"
                        />
                      )}
                      <rect x={node.x} y={32} width={150} height={100} rx={16} fill={node.color} opacity={0.14} stroke={node.color} strokeWidth={2} />
                      <text x={node.x + 75} y={66} textAnchor="middle" fill={theme.text} fontSize={12} fontWeight={800}>{node.label}</text>
                      <text x={node.x + 75} y={96} textAnchor="middle" fill={node.color} fontSize={16} fontWeight={900}>{node.val}</text>
                    </g>
                  ))}
                </svg>
              </div>

              {/* 4. Tabla interactiva de trazabilidad por factura */}
              <div className="card" style={{ padding: '1.35rem', borderRadius: '18px', backgroundColor: theme.card, border: `1px solid ${theme.border}`, overflowX: 'auto' }}>
                <h3 style={{ margin: '0 0 0.9rem', fontSize: '1rem', fontWeight: '900' }}>Trazabilidad de Tela por Factura, Proveedor y Lote</h3>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.8rem' }}>
                  <thead>
                    <tr style={{ borderBottom: `2px solid ${theme.border}`, textAlign: 'left', color: theme.muted, fontSize: '0.7rem', textTransform: 'uppercase' }}>
                      <th style={{ padding: '0.6rem' }}>Factura</th>
                      <th style={{ padding: '0.6rem' }}>Proveedor</th>
                      <th style={{ padding: '0.6rem' }}>Material</th>
                      <th style={{ padding: '0.6rem' }}>Color</th>
                      <th style={{ padding: '0.6rem' }}>Lote / Cód.</th>
                      <th style={{ padding: '0.6rem', textAlign: 'right' }}>M. Comprados</th>
                      <th style={{ padding: '0.6rem', textAlign: 'right' }}>M. Consumidos</th>
                      <th style={{ padding: '0.6rem', textAlign: 'right' }}>M. Disponibles</th>
                      <th style={{ padding: '0.6rem' }}>Orden</th>
                      <th style={{ padding: '0.6rem', textAlign: 'right' }}>Uds</th>
                      <th style={{ padding: '0.6rem', textAlign: 'right' }}>Rendimiento</th>
                      <th style={{ padding: '0.6rem', textAlign: 'right' }}>Costo</th>
                    </tr>
                  </thead>
                  <tbody>
                    {analytics.cutRows.length === 0 ? (
                      <tr><td colSpan={12} style={{ padding: '2rem', textAlign: 'center', color: theme.muted }}>Sin cortes registrados para esta selección.</td></tr>
                    ) : analytics.cutRows.map((r, i) => (
                      <tr key={i} style={{ borderBottom: `1px solid ${theme.border}` }}>
                        <td style={{ padding: '0.6rem', fontWeight: '800' }}>{r.invoice}</td>
                        <td style={{ padding: '0.6rem' }}>{r.supplier}</td>
                        <td style={{ padding: '0.6rem', fontWeight: '700' }}>{r.fabricName}</td>
                        <td style={{ padding: '0.6rem' }}>{r.colorName}</td>
                        <td style={{ padding: '0.6rem', fontFamily: 'monospace' }}>{r.fabricCode}</td>
                        <td style={{ padding: '0.6rem', textAlign: 'right' }}>{r.metersPurchased.toFixed(1)} m</td>
                        <td style={{ padding: '0.6rem', textAlign: 'right', fontWeight: '800', color: '#0f766e' }}>{r.metersConsumed.toFixed(1)} m</td>
                        <td style={{ padding: '0.6rem', textAlign: 'right', color: '#059669', fontWeight: '700' }}>{r.metersAvailable.toFixed(1)} m</td>
                        <td style={{ padding: '0.6rem', fontWeight: '700' }}>{r.orderCode}</td>
                        <td style={{ padding: '0.6rem', textAlign: 'right', fontWeight: '800' }}>{r.unitsCut}</td>
                        <td style={{ padding: '0.6rem', textAlign: 'right', fontWeight: '800', color: '#7c3aed' }}>{r.yieldPerMeter.toFixed(2)} uds/m</td>
                        <td style={{ padding: '0.6rem', textAlign: 'right', fontWeight: '800', color: '#80082E' }}>${Math.round(r.cost).toLocaleString('es-CO')}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* VISTA 3: SIMULADOR INTELIGENTE */}
          {activeSection === 'simulator' && (
            <div className="card" style={{ padding: '1.5rem', borderRadius: '18px', backgroundColor: theme.card, border: `1px solid ${theme.border}`, display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem' }}>
                <div>
                  <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: '900' }}>Simulador Inteligente de Nueva Línea de Producción</h3>
                  <p style={{ margin: '0.2rem 0 0', fontSize: '0.78rem', color: theme.muted }}>
                    Proyecta requerimientos de tela, faltantes y costos con base en el rendimiento histórico real.
                  </p>
                </div>
                {!simulator.hasHistory && (
                  <span style={{ padding: '0.35rem 0.85rem', borderRadius: '999px', backgroundColor: '#fef3c7', color: '#92400e', fontSize: '0.74rem', fontWeight: '800' }}>
                    Historial insuficiente: usando estimación base
                  </span>
                )}
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '1rem' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.72rem', fontWeight: '800', color: theme.muted, marginBottom: '0.3rem' }}>Unidades a Confeccionar</label>
                  <input type="number" min={1} value={simUnits} onChange={e => setSimUnits(Math.max(1, Number(e.target.value) || 1))} style={{ width: '100%', padding: '0.55rem', borderRadius: '10px', border: `1.5px solid ${theme.border}`, backgroundColor: theme.bg, color: theme.text, fontWeight: '800' }} />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '0.72rem', fontWeight: '800', color: theme.muted, marginBottom: '0.3rem' }}>% Margen de Seguridad</label>
                  <input type="number" min={0} max={40} value={simSafetyPct} onChange={e => setSimSafetyPct(Math.max(0, Number(e.target.value) || 0))} style={{ width: '100%', padding: '0.55rem', borderRadius: '10px', border: `1.5px solid ${theme.border}`, backgroundColor: theme.bg, color: theme.text, fontWeight: '800' }} />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '0.72rem', fontWeight: '800', color: theme.muted, marginBottom: '0.3rem' }}>Escenario de Rendimiento</label>
                  <select value={simScenario} onChange={e => setSimScenario(e.target.value as any)} style={{ width: '100%', padding: '0.55rem', borderRadius: '10px', border: `1.5px solid ${theme.border}`, backgroundColor: theme.bg, color: theme.text, fontWeight: '750' }}>
                    <option value="optimistic">Optimista ({simulator.optimisticYield.toFixed(2)} uds/m)</option>
                    <option value="realistic">Realista ({simulator.realisticYield.toFixed(2)} uds/m)</option>
                    <option value="conservative">Conservador ({simulator.conservativeYield.toFixed(2)} uds/m)</option>
                  </select>
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '0.72rem', fontWeight: '800', color: theme.muted, marginBottom: '0.3rem' }}>Tela a Utilizar</label>
                  <select value={simFabricId} onChange={e => setSimFabricId(e.target.value)} style={{ width: '100%', padding: '0.55rem', borderRadius: '10px', border: `1.5px solid ${theme.border}`, backgroundColor: theme.bg, color: theme.text, fontWeight: '750' }}>
                    <option value="auto">Automática ({simulator.targetFabricName})</option>
                    {fabrics.filter(f => f.is_active !== false).slice(0, 100).map(f => (
                      <option key={f.id} value={f.id}>{f.nombre_tela} ({Number(f.metros || 0).toFixed(1)} m)</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '0.72rem', fontWeight: '800', color: theme.muted, marginBottom: '0.3rem' }}>Taller Objetivo</label>
                  <select value={simWorkshopId} onChange={e => setSimWorkshopId(e.target.value)} style={{ width: '100%', padding: '0.55rem', borderRadius: '10px', border: `1.5px solid ${theme.border}`, backgroundColor: theme.bg, color: theme.text, fontWeight: '750' }}>
                    <option value="auto">Todos / Promedio</option>
                    {workshops.map(w => <option key={w.id} value={w.id}>{w.nombre_taller}</option>)}
                  </select>
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, minmax(0, 1fr))', gap: '1rem' }}>
                {[
                  { label: 'Metros Requeridos', val: `${simulator.requiredMeters.toFixed(1)} m`, color: '#0f766e' },
                  { label: 'Disponible en Inventario', val: `${simulator.availableMeters.toFixed(1)} m`, color: '#059669' },
                  { label: 'Faltantes por Comprar', val: `${simulator.missingMeters.toFixed(1)} m`, color: simulator.missingMeters > 0 ? '#dc2626' : '#059669' },
                  { label: 'Máx. Prendas con Stock', val: `${simulator.maxUnitsPossible} uds`, color: '#7c3aed' },
                  { label: 'Costo Estimado Tela', val: `$${Math.round(simulator.estimatedCost).toLocaleString('es-CO')}`, color: '#80082E' }
                ].map(res => (
                  <div key={res.label} style={{ padding: '1rem', borderRadius: '14px', backgroundColor: theme.bg, border: `1.5px solid ${res.color}40` }}>
                    <div style={{ fontSize: '0.68rem', fontWeight: '800', color: theme.muted, textTransform: 'uppercase' }}>{res.label}</div>
                    <div style={{ fontSize: '1.45rem', fontWeight: '950', color: res.color, marginTop: '0.2rem' }}>{res.val}</div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* VISTA 4: COMPARADOR & ALERTAS INTELIGENTES */}
          {activeSection === 'comparator' && (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(380px, 1fr))', gap: '1.25rem' }}>
              <div className="card" style={{ padding: '1.35rem', borderRadius: '18px', backgroundColor: theme.card, border: `1px solid ${theme.border}` }}>
                <h3 style={{ margin: '0 0 1rem', fontSize: '1rem', fontWeight: '900' }}>Comparador por Taller</h3>
                {analytics.workshopList.length === 0 ? (
                  <p style={{ color: theme.muted, fontSize: '0.85rem' }}>Sin talleres registrados para esta prenda.</p>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                    {analytics.workshopList.map(w => (
                      <div key={w.name} style={{ padding: '0.85rem 1rem', borderRadius: '12px', backgroundColor: theme.bg, border: `1px solid ${theme.border}`, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <div>
                          <div style={{ fontWeight: '800', fontSize: '0.86rem' }}>{w.name}</div>
                          <div style={{ fontSize: '0.72rem', color: theme.muted }}>
                            Aprobadas: <strong>{w.approved}</strong> · Rechazadas: <strong>{w.rejected}</strong> · Metros: <strong>{w.meters.toFixed(1)} m</strong>
                          </div>
                        </div>
                        <strong style={{ color: '#0f766e', fontSize: '1.05rem', fontWeight: '950' }}>{w.units} uds</strong>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="card" style={{ padding: '1.35rem', borderRadius: '18px', backgroundColor: theme.card, border: `1px solid ${theme.border}` }}>
                <h3 style={{ margin: '0 0 1rem', fontSize: '1rem', fontWeight: '900' }}>Hallazgos & Alertas con Evidencia Real</h3>
                {findings.length === 0 ? (
                  <p style={{ color: theme.muted, fontSize: '0.85rem' }}>Sin hallazgos anómalos detectados.</p>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                    {findings.map((f, i) => (
                      <div key={i} style={{ padding: '0.9rem 1rem', borderRadius: '12px', backgroundColor: theme.bg, borderLeft: `4px solid ${f.type === 'warning' ? '#d97706' : f.type === 'success' ? '#059669' : '#0284c7'}` }}>
                        <div style={{ fontWeight: '850', fontSize: '0.86rem', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                          <Info size={15} /> {f.title}
                        </div>
                        <p style={{ margin: '0.25rem 0', fontSize: '0.78rem', color: theme.muted }}>{f.detail}</p>
                        <span style={{ fontSize: '0.7rem', fontWeight: '800', color: '#0f766e' }}>Evidencia: {f.evidence}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </>
      )}

      {/* MODAL DETALLE DE REGISTROS QUE ORIGINAN EL CÁLCULO */}
      {detailModal && (
        <div style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(15,23,42,0.72)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 3500, padding: '1rem' }}>
          <div style={{ width: '92%', maxWidth: '880px', maxHeight: '80vh', overflowY: 'auto', backgroundColor: theme.card, borderRadius: '20px', padding: '1.5rem', border: `1px solid ${theme.border}` }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
              <div>
                <h3 style={{ margin: 0, fontSize: '1.1rem', fontWeight: '900' }}>{detailModal.title}</h3>
                <p style={{ margin: '0.15rem 0 0', fontSize: '0.78rem', color: theme.muted }}>{detailModal.subtitle}</p>
              </div>
              <button onClick={() => setDetailModal(null)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: theme.muted }}><X size={20} /></button>
            </div>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.78rem' }}>
              <thead>
                <tr style={{ borderBottom: `2px solid ${theme.border}`, textAlign: 'left', color: theme.muted }}>
                  <th style={{ padding: '0.5rem' }}>Orden</th>
                  <th style={{ padding: '0.5rem' }}>Factura</th>
                  <th style={{ padding: '0.5rem' }}>Tela / Color</th>
                  <th style={{ padding: '0.5rem', textAlign: 'right' }}>Prendas</th>
                  <th style={{ padding: '0.5rem', textAlign: 'right' }}>Metros</th>
                  <th style={{ padding: '0.5rem', textAlign: 'right' }}>Costo</th>
                </tr>
              </thead>
              <tbody>
                {detailModal.rows.map((r, i) => (
                  <tr key={i} style={{ borderBottom: `1px solid ${theme.border}` }}>
                    <td style={{ padding: '0.5rem', fontWeight: '800' }}>{r.orderCode}</td>
                    <td style={{ padding: '0.5rem' }}>{r.invoice}</td>
                    <td style={{ padding: '0.5rem' }}>{r.fabricName} ({r.colorName})</td>
                    <td style={{ padding: '0.5rem', textAlign: 'right', fontWeight: '800' }}>{r.unitsCut}</td>
                    <td style={{ padding: '0.5rem', textAlign: 'right' }}>{r.metersConsumed.toFixed(1)} m</td>
                    <td style={{ padding: '0.5rem', textAlign: 'right', fontWeight: '800' }}>${Math.round(r.cost).toLocaleString('es-CO')}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

function ActivityIconProxy(props: any) {
  return <ShieldAlert {...props} />;
}
