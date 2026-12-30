'use client';

import { useState, useEffect } from 'react';
import { supabase } from '@/lib/supabase';
import { syncOrderMovements } from '@/lib/inventory-sync';
import { useAuth } from '@/hooks/useAuth';
import BrainerHeroBanner, { useBrainer2 } from '@/components/BrainerHeroBanner';
import SewingDashboard from '@/components/sewing/SewingDashboard';
import {
  Truck, Factory, CheckCircle, Clock, Search,
  Loader2, Package, ArrowRight, ArrowLeft, Plus, X,
  Scissors, Layers, ShirtIcon, Clipboard, Tag, Printer, RotateCcw
} from 'lucide-react';

type Stage = 'matriz_corte' | 'talleres';

const fetchAll = async (queryFn: () => any) => {
  let allData: any[] = [];
  let from = 0;
  const step = 250;
  let safetyLimit = 10;
  while (safetyLimit > 0) {
    safetyLimit--;
    const { data, error } = await queryFn().range(from, from + step - 1);
    if (error) throw error;
    if (data && data.length > 0) {
      allData = allData.concat(data);
      from += step;
      if (data.length < step) break;
    } else {
      break;
    }
  }
  return allData;
};

export default function SewingPage() {
  const breiner2 = useBrainer2();
  const { profile } = useAuth();
  const isAdmin = profile?.roles?.name?.toLowerCase() === 'administrador';
  const isSuperAdmin = profile?.roles?.name?.toLowerCase().includes('super') || isAdmin;

  const [orders, setOrders] = useState<any[]>([]);
  const [workshops, setWorkshops] = useState<any[]>([]);
  const [accessories, setAccessories] = useState<any[]>([]);
  const [products, setProducts] = useState<any[]>([]);
  const [categoriesMaster, setCategoriesMaster] = useState<any[]>([]);
  const [fabricsMaster, setFabricsMaster] = useState<any[]>([]);
  const [sizesMaster, setSizesMaster] = useState<any[]>([]);
  const [colorsMaster, setColorsMaster] = useState<any[]>([]);
  const [productAccessoriesList, setProductAccessoriesList] = useState<any[]>([]);
  const [sewingOrders, setSewingOrders] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [filterStatus, setFilterStatus] = useState('all');
  const [searchCortadas, setSearchCortadas] = useState('');

  // Wizard state
  const [selectedOrder, setSelectedOrder] = useState<any>(null);
  const [currentStage, setCurrentStage] = useState<Stage>('matriz_corte');
  const [saving, setSaving] = useState(false);

  // Form data
  const [prepNotes, setPrepNotes] = useState('');
  const [deliveryDate, setDeliveryDate] = useState(new Date(Date.now() + 7 * 86400000).toISOString().split('T')[0]);
  const [workshopNotes, setWorkshopNotes] = useState('');
  const [rowWorkshops, setRowWorkshops] = useState<Record<string, string>>({}); // key is catId_size, value is workshopId
  const [cutAccessories, setCutAccessories] = useState<Record<string, { accId: string; qty: string }[]>>({}); // key is cutId, value is list of accessories
  const [specialRates, setSpecialRates] = useState<Record<string, string>>({}); // key is workshopId_productId, value is special rate string

  // Inline inputs for cut accessories
  const [inlineAccId, setInlineAccId] = useState<Record<string, string>>({}); // cutId -> accId
  const [inlineAccQty, setInlineAccQty] = useState<Record<string, string>>({}); // cutId -> qty

  // Print state variables
  const [printOrder, setPrintOrder] = useState<any>(null);
  const [printWorkshop, setPrintWorkshop] = useState<any>(null);
  const [printSewingOrder, setPrintSewingOrder] = useState<any>(null); // sewing_order seleccionado para imprimir
  const [showPrintModal, setShowPrintModal] = useState(false);
  const [customGafetes, setCustomGafetes] = useState<Record<string, string>>({});
  const [printMode, setPrintMode] = useState<'report' | 'sticker'>('report');
  const [filterSewingOrderId, setFilterSewingOrderId] = useState<string | null>(null);

  // Envio a Calidad states
  const [showEnvioModal, setShowEnvioModal] = useState(false);
  const [fichaModalUrl, setFichaModalUrl] = useState(null);
  const [selectedSewingOrderForEnvio, setSelectedSewingOrderForEnvio] = useState<any>(null);
  const [envioNotes, setEnvioNotes] = useState('');
  const [savingEnvio, setSavingEnvio] = useState(false);
  // Módulo de Prenda Compuesta (Combinación de varias órdenes de corte)
  const [showCompositeModal, setShowCompositeModal] = useState(false);
  const [selectedCompositeOrderIds, setSelectedCompositeOrderIds] = useState<string[]>([]);
  const [compositeWorkshopId, setCompositeWorkshopId] = useState<string>('');
  const [compositePrepNotes, setCompositePrepNotes] = useState<string>('');
  const [compositeWorkshopNotes, setCompositeWorkshopNotes] = useState<string>('');
  const [compositeDeliveryDate, setCompositeDeliveryDate] = useState<string>('');
  const [savingComposite, setSavingComposite] = useState(false);

  // Reassignment states for returned orders
  const [showReassignModal, setShowReassignModal] = useState(false);
  const [selectedOrderForReassign, setSelectedOrderForReassign] = useState<any>(null);
  const [reassignWorkshopId, setReassignWorkshopId] = useState('');
  const [reassignNotes, setReassignNotes] = useState('');
  const [savingReassign, setSavingReassign] = useState(false);

  // Workshop Accept/Reject modal states
  const [showRejectModal, setShowRejectModal] = useState(false);
  const [rejectingOrder, setRejectingOrder] = useState<any>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [savingReject, setSavingReject] = useState(false);

  const handleAcceptByWorkshop = async (so: any) => {
    if (!window.confirm(`¿Aceptar la orden ${so.confeccion_code || 'despachada'} e iniciar la confección en el taller?`)) return;
    try {
      setLoading(true);
      const { error } = await supabase
        .from('sewing_orders')
        .update({ status: 'En Confección' })
        .eq('id', so.id);
      if (error) throw error;

      if (so.parent_order_id) {
        await supabase
          .from('orders')
          .update({ status: 'En Confección' })
          .eq('id', so.parent_order_id);
      }

      alert('✅ Orden aceptada correctamente por el taller. Estado actualizado a "En Confección".');
      fetchData();
    } catch (err: any) {
      alert('Error al aceptar la orden: ' + err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleRejectByWorkshop = async () => {
    if (!rejectingOrder) return;
    if (!rejectReason.trim()) {
      alert('Por favor ingresa el motivo del rechazo.');
      return;
    }

    setSavingReject(true);
    try {
      const rejectNote = `Devuelta por Taller: ${rejectReason.trim()}`;
      const { error } = await supabase
        .from('sewing_orders')
        .update({
          status: 'Devuelta por Taller',
          workshop_notes: rejectNote
        })
        .eq('id', rejectingOrder.id);

      if (error) throw error;

      if (rejectingOrder.parent_order_id) {
        const { data: pOrd } = await supabase.from('orders').select('observaciones').eq('id', rejectingOrder.parent_order_id).single();
        const newObs = (pOrd?.observaciones || '') + `\n\n🛑 [RECHAZADA POR TALLER]: ${rejectReason.trim()} (${new Date().toLocaleString('es-ES')})`;
        await supabase
          .from('orders')
          .update({ status: 'Devuelta por Taller', observaciones: newObs })
          .eq('id', rejectingOrder.parent_order_id);
      }

      alert('🛑 Orden rechazada y devuelta a la administración para su reasignación.');
      setShowRejectModal(false);
      setRejectingOrder(null);
      setRejectReason('');
      fetchData();
    } catch (err: any) {
      alert('Error al rechazar la orden: ' + err.message);
    } finally {
      setSavingReject(false);
    }
  };

  // Configuración dinámica de Relación de Despacho
  const [sewingDespatchConfig, setSewingDespatchConfig] = useState<any>({
    companyTitle: 'CORTES BREINER S.A.S.',
    titleFontSize: 15,
    titleColor: '#80082E',
    subtitleText: 'RELACIÓN DE DESPACHO A CONFECCIÓN',
    subtitleFontSize: 12,
    subtitleColor: '#1e293b',
    headerBgColor: '#f8fafc',
    bodyFontSize: 12,
    bodyTextColor: '#0f172a',
    itemSpacing: 8,
    borderWidth: 1.5,
    borderColor: '#0f172a',
    showCutNumber: true,
    showWorkshop: true,
    showReference: true,
    showColor: true,
    showTotalUnits: true,
    showDeliveryDate: true,
    showOperatorSig: true,
    showNotes: true,
    customField1Label: '',
    customField1Value: '',
    showCustomField1: false,
    customField2Label: '',
    customField2Value: '',
    showCustomField2: false
  });

  useEffect(() => { fetchData(); }, []);

  const fetchData = async () => {
    setLoading(true);
    try {
      const [
        ordersData,
        { data: workshopsData, error: workshopsError },
        { data: accData, error: accError },
        { data: catData, error: catError },
        { data: fabData, error: fabError },
        { data: sizesData, error: sizesError },
        { data: colorsData, error: colorsError },
        productsData,
        prodAccsData,
        sewingOrdersData
      ] = await Promise.all([
        fetchAll(() => supabase
          .from('orders')
          .select('id, internal_code, consecutive, client_name, status, created_at, fabric_id, workshop_id, observaciones, capas_proyectadas, fabrics(nombre_tela), workshops(nombre_taller, responsable), cuts(id, order_id, product_id, fabric_id, color_id, kilos, layers, layers_produced, cut_sizes(id, cut_id, size_id, quantity, quantity_produced)))')
          .in('status', ['Cortado', 'En Confección', 'Terminada', 'Enviada'])
          .order('created_at', { ascending: false })),
        supabase.from('workshops').select('*').order('nombre_taller'),
        supabase.from('accessories').select('*').order('nombre'),
        supabase.from('categories').select('*'),
        supabase.from('fabrics').select('*'),
        supabase.from('sizes').select('*').order('orden_visual', { ascending: true }),
        supabase.from('colors').select('*'),
        fetchAll(() => supabase.from('products').select('id, nombre_producto, codigo_referencia, category_id').neq('estado', 'inactivo').order('nombre_producto')),
        fetchAll(() => supabase.from('product_accessories').select('id, product_id, accessory_id, cantidad, accessories(nombre, unidad_medida)')),
        supabase.from('sewing_orders')
          .select('id, parent_order_id, confeccion_code, workshop_id, product_id, status, cantidad_planeada, cantidad_confeccionada, tarifa_especial, empaque, lavanderia, workshop_notes, created_at, products(id, nombre_producto, codigo_referencia), workshops(id, nombre_taller, responsable)')
          .order('created_at', { ascending: false })
          .limit(600)
      ]);

      if (workshopsError) throw workshopsError;
      if (accError) throw accError;
      if (catError) throw catError;
      if (fabError) throw fabError;
      if (sizesError) throw sizesError;
      if (colorsError) throw colorsError;

      const rawSewingList = (sewingOrdersData as any)?.data || sewingOrdersData || [];
      const hydratedSewingOrders = rawSewingList.map((so: any) => {
        const parent = (ordersData || []).find((o: any) => String(o.id) === String(so.parent_order_id));
        return {
          ...so,
          parent_order: parent || so.parent_order
        };
      });

      setOrders(ordersData || []);
      setWorkshops(workshopsData || []);
      setAccessories(accData || []);
      setProducts(productsData || []);
      setCategoriesMaster(catData || []);
      setFabricsMaster(fabData || []);
      setSizesMaster(sizesData || []);
      setColorsMaster(colorsData || []);
      setProductAccessoriesList(prodAccsData || []);
      setSewingOrders(hydratedSewingOrders);

      // Cargar parámetros de configuración de despacho a confección
      supabase.from('company_params').select('*').eq('name', 'sewing_despatch_config').maybeSingle().then(({ data }) => {
        if (data && data.value) {
          try { setSewingDespatchConfig((prev: any) => ({ ...prev, ...JSON.parse(data.value) })); } catch (e) {}
        }
      });
    } catch (err: any) {
      console.error('Error fetching sewing data:', err?.message || err, err);
    } finally {
      setLoading(false);
    }
  };

  const openWizard = (order: any) => {
    setSelectedOrder(order);
    setCurrentStage('matriz_corte');
    setPrepNotes('');
    setDeliveryDate(new Date(Date.now() + 7 * 86400000).toISOString().split('T')[0]);
    setWorkshopNotes('');
    setRowWorkshops({});
    setCutAccessories({});
    setInlineAccId({});
    setInlineAccQty({});
    setSpecialRates({});
  };

  // Add accessory to specific cut (Reference + Color)
  const addAccessoryToCut = (cutId: string) => {
    const accId = inlineAccId[cutId];
    const cut = selectedOrder.cuts.find((c: any) => String(c.id) === String(cutId));
    const defaultQty = cut ? String(cut.layers_produced || 0) : '0';
    const qty = inlineAccQty[cutId] || defaultQty;
    if (!accId || !qty) return;

    setCutAccessories(prev => {
      const list = prev[cutId] || [];
      return {
        ...prev,
        [cutId]: [...list, { accId, qty }]
      };
    });

    setInlineAccId(prev => ({ ...prev, [cutId]: '' }));
    setInlineAccQty(prev => ({ ...prev, [cutId]: '' }));
  };

  const removeAccessoryFromCut = (cutId: string, idx: number) => {
    setCutAccessories(prev => {
      const list = prev[cutId] || [];
      return {
        ...prev,
        [cutId]: list.filter((_, i) => i !== idx)
      };
    });
  };

  // Helper to build matrix rows
  const getMatrixData = (order: any) => {
    if (!order || !order.cuts) return { uniqueSizes: [], matrixRows: {} };

    const uniqueSizes: string[] = [];
    const matrixRows: Record<string, {
      fabricId: string;
      fabricName: string;
      productId: string;
      productName: string;
      categoryId: string;
      categoryName: string;
      colorId: string;
      colorName: string;
      sizes: Record<string, number>;
      total: number;
    }> = {};

    order.cuts.forEach((cut: any) => {
      const fabricId = String(cut.fabric_id);
      const fabricObj = fabricsMaster.find((f: any) => String(f.id) === fabricId);
      const fName = fabricObj ? fabricObj.nombre_tela : (order.fabrics?.nombre_tela || 'Tela Externa');

      const prod = products.find((p: any) => String(p.id) === String(cut.product_id));
      const prodName = prod ? prod.nombre_producto : 'Sin Referencia';
      const cat = prod ? categoriesMaster.find((c: any) => String(c.id) === String(prod.category_id)) : null;
      const catId = cat ? String(cat.id) : 'sin_cat';
      const catName = cat ? (cat.categoria || 'Sin Categoría') : 'Sin Categoría';

      const colorObj = colorsMaster.find((c: any) => String(c.id) === String(cut.color_id));
      const colorName = colorObj ? colorObj.nombre_color : 'Sin Color';

      const rowKey = `${fabricId}_${cut.product_id}_${cut.color_id || 'no_color'}`;
      if (!matrixRows[rowKey]) {
        matrixRows[rowKey] = {
          fabricId,
          fabricName: fName,
          productId: String(cut.product_id),
          productName: prodName,
          categoryId: catId,
          categoryName: catName,
          colorId: String(cut.color_id || ''),
          colorName: colorName,
          sizes: {},
          total: 0
        };
      }

      const layersProyec = cut.layers || 1;
      const layersProduced = cut.layers_produced || 0;

      (cut.cut_sizes || []).forEach((cs: any) => {
        const sizeObj = sizesMaster.find((s: any) => String(s.id) === String(cs.size_id));
        const sz = sizeObj ? sizeObj.codigo_talla : 'S/T';

        if (!uniqueSizes.includes(sz)) {
          uniqueSizes.push(sz);
        }

        let realQty = 0;
        if (cs.quantity_produced !== undefined && cs.quantity_produced !== null) {
          realQty = Number(cs.quantity_produced);
        } else {
          const proyecQty = Number(cs.quantity) || 0;
          const ppc = layersProyec > 0 ? proyecQty / layersProyec : 0;
          realQty = Math.round(ppc * layersProduced);
        }

        matrixRows[rowKey].sizes[sz] = (matrixRows[rowKey].sizes[sz] || 0) + realQty;
        matrixRows[rowKey].total += realQty;
      });
    });

    uniqueSizes.sort((a, b) => {
      const idxA = sizesMaster.findIndex(s => s.codigo_talla === a);
      const idxB = sizesMaster.findIndex(s => s.codigo_talla === b);
      if (idxA === -1) return 1;
      if (idxB === -1) return -1;
      return idxA - idxB;
    });

    return { uniqueSizes, matrixRows };
  };

  const getSpreadsheetMatrixData = (order: any) => {
    if (!order || !order.cuts) return { orderCategories: [], categorySizes: {}, colorRows: [], categoryRatios: {} };

    const orderCategories: any[] = [];
    order.cuts.forEach((cut: any) => {
      const prod = products.find((p: any) => String(p.id) === String(cut.product_id));
      if (prod && !orderCategories.some(oc => oc.id === prod.id)) {
        orderCategories.push({
          id: prod.id,
          categoria: prod.nombre_producto
        });
      }
    });

    const categorySizes: Record<string, string[]> = {};
    orderCategories.forEach(cat => {
      const sizesSet = new Set<string>();
      order.cuts.forEach((cut: any) => {
        const prod = products.find((p: any) => String(p.id) === String(cut.product_id));
        if (prod && String(prod.id) === String(cat.id)) {
          (cut.cut_sizes || []).forEach((cs: any) => {
            const sizeObj = sizesMaster.find(s => String(s.id) === String(cs.size_id));
            if (sizeObj) {
              sizesSet.add(sizeObj.codigo_talla);
            }
          });
        }
      });
      const sortedSizes = Array.from(sizesSet).sort((a, b) => {
        const idxA = sizesMaster.findIndex(s => s.codigo_talla === a);
        const idxB = sizesMaster.findIndex(s => s.codigo_talla === b);
        if (idxA === -1) return 1;
        if (idxB === -1) return -1;
        return idxA - idxB;
      });
      categorySizes[cat.id] = sortedSizes;
    });

    const fabricRowsMap: Record<string, {
      fabricId: string;
      fabricName: string;
      kilos: number;
      layers: number;
      quantities: Record<string, number>;
    }> = {};

    order.cuts.forEach((cut: any) => {
      const fabricId = String(cut.fabric_id);
      const fabricObj = fabricsMaster.find((f: any) => String(f.id) === fabricId);
      const fName = fabricObj ? fabricObj.nombre_tela : (order.fabrics?.nombre_tela || 'Tela Externa');

      const rowKey = fabricId;

      if (!fabricRowsMap[rowKey]) {
        fabricRowsMap[rowKey] = {
          fabricId,
          fabricName: fName,
          kilos: 0,
          layers: 0,
          quantities: {}
        };
      }

      fabricRowsMap[rowKey].kilos += Number(cut.kilos) || 0;
      fabricRowsMap[rowKey].layers += Number(cut.layers_produced || cut.layers || 0);

      const prod = products.find((p: any) => String(p.id) === String(cut.product_id));
      const catId = prod ? String(prod.id) : 'sin_prod';

      const layersProyec = cut.layers || 1;
      const layersProduced = cut.layers_produced || 0;

      (cut.cut_sizes || []).forEach((cs: any) => {
        const sizeObj = sizesMaster.find((s: any) => String(s.id) === String(cs.size_id));
        const sz = sizeObj ? sizeObj.codigo_talla : 'S/T';

        let realQty = 0;
        if (cs.quantity_produced !== undefined && cs.quantity_produced !== null) {
          realQty = Number(cs.quantity_produced);
        } else {
          const proyecQty = Number(cs.quantity) || 0;
          const ppc = layersProyec > 0 ? proyecQty / layersProyec : 0;
          realQty = Math.round(ppc * layersProduced);
        }

        const key = `${catId}_${sz}`;
        fabricRowsMap[rowKey].quantities[key] = (fabricRowsMap[rowKey].quantities[key] || 0) + realQty;
      });
    });

    const colorRows = Object.values(fabricRowsMap);

    const categoryRatios: Record<string, number> = {};
    order.cuts.forEach((cut: any) => {
      const prod = products.find((p: any) => String(p.id) === String(cut.product_id));
      const catId = prod ? String(prod.id) : 'sin_prod';
      const layersProyec = cut.layers || 1;

      (cut.cut_sizes || []).forEach((cs: any) => {
        const sizeObj = sizesMaster.find((s: any) => String(s.id) === String(cs.size_id));
        if (sizeObj) {
          const sz = sizeObj.codigo_talla;
          const key = `${catId}_${sz}`;
          const ratio = Math.round((Number(cs.quantity) || 0) / layersProyec);
          categoryRatios[key] = Math.max(categoryRatios[key] || 0, ratio);
        }
      });
    });

    return { orderCategories, categorySizes, colorRows, categoryRatios };
  };

  // Helper to build assignments grouped STRICTLY by Product and Size
  const getCategoryAssignmentsData = (order: any) => {
    const categoryAssignments: Record<string, {
      categoryId: string;
      categoryName: string;
      sizes: Record<string, number>;
      total: number;
    }> = {};

    if (!order || !order.cuts) return categoryAssignments;

    order.cuts.forEach((cut: any) => {
      const prod = products.find((p: any) => String(p.id) === String(cut.product_id));
      const catId = String(cut.product_id || (prod ? prod.id : 'sin_prod'));
      const catName = prod ? (prod.nombre_producto || 'Referencia de Corte') : 'Referencia de Corte';

      if (!categoryAssignments[catId]) {
        categoryAssignments[catId] = {
          categoryId: catId,
          categoryName: catName,
          sizes: {},
          total: 0
        };
      }

      const layersProyec = cut.layers || 1;
      const layersProduced = cut.layers_produced || 0;

      (cut.cut_sizes || []).forEach((cs: any) => {
        const sizeObj = sizesMaster.find((s: any) => String(s.id) === String(cs.size_id));
        const sz = sizeObj ? sizeObj.codigo_talla : 'S/T';

        let realQty = 0;
        if (cs.quantity_produced !== undefined && cs.quantity_produced !== null) {
          realQty = Number(cs.quantity_produced);
        } else {
          const proyecQty = Number(cs.quantity) || 0;
          const ppc = layersProyec > 0 ? proyecQty / layersProyec : 0;
          realQty = Math.round(ppc * layersProduced);
        }

        categoryAssignments[catId].sizes[sz] = (categoryAssignments[catId].sizes[sz] || 0) + realQty;
        categoryAssignments[catId].total += realQty;
      });
    });

    return categoryAssignments;
  };

  const handleFinalize = async () => {
    const categoryAssignments = getCategoryAssignmentsData(selectedOrder);
    
    // Check workshop assignment for every category_size combo with qty > 0
    const missingKeys: string[] = [];
    const assignments: { categoryId: string; categoryName: string; size: string; qty: number; wId: string }[] = [];
    
    Object.entries(categoryAssignments).forEach(([catId, cat]) => {
      Object.entries(cat.sizes).forEach(([sz, qty]) => {
        if (qty > 0) {
          const cellKey = `${catId}_${sz}`;
          const wId = rowWorkshops[cellKey];
          if (!wId) {
            missingKeys.push(cellKey);
          } else {
            assignments.push({
              categoryId: catId,
              categoryName: cat.categoryName,
              size: sz,
              qty,
              wId
            });
          }
        }
      });
    });

    if (missingKeys.length > 0) {
      return alert('Por favor, asigne un taller a todas las categorías y tallas que tengan unidades cortadas antes de formalizar.');
    }

    setSaving(true);
    try {
      // Build cut accessories log
      let cutAccLog = '';
      let hasCutAccs = false;
      Object.entries(cutAccessories).forEach(([cutId, accs]) => {
        if (accs.length > 0) {
          hasCutAccs = true;
        }
      });

      if (hasCutAccs) {
        cutAccLog = '\n\n[ACCESORIOS POR REFERENCIA Y COLOR]:\n';
        selectedOrder.cuts.forEach((cut: any) => {
          const accs = cutAccessories[cut.id] || [];
          if (accs.length > 0) {
            const prod = products.find(p => String(p.id) === String(cut.product_id));
            const colorObj = colorsMaster.find(c => String(c.id) === String(cut.color_id));
            cutAccLog += `▸ ${prod?.nombre_producto || 'Ref'} (${colorObj?.nombre_color || 'Color'}):\n`;
            accs.forEach(ca => {
              const accObj = accessories.find(a => String(a.id) === String(ca.accId));
              cutAccLog += `  - ${accObj?.nombre || 'Accesorio'}: ${ca.qty} ${accObj?.unidad_medida || 'u'}\n`;
            });
          }
        });
      }

      // Build workshop assignments log per category and talla
      let workshopLog = '\n\n[ASIGNACIÓN DE TALLERES POR TALLA Y CATEGORÍA]:\n';
      assignments.forEach(asg => {
        const workshop = workshops.find(w => String(w.id) === String(asg.wId));
        workshopLog += `▸ Categoría: ${asg.categoryName} - Talla ${asg.size} [${asg.qty} uds] ➔ Taller: ${workshop?.nombre_taller || 'Desconocido'} (${workshop?.responsable || '—'})\n`;
      });

      const firstWorkshopId = assignments[0]?.wId || null;
      const timestamp = new Date().toLocaleString('es-ES');
      const confLog = `\n\n=== ENTRADA A CONFECCIÓN (${timestamp}) ===\n` +
        `▸ Preparación: ${prepNotes || 'Sin novedades.'}\n` +
        cutAccLog +
        workshopLog +
        `▸ Fecha Compromiso: ${deliveryDate}\n` +
        (workshopNotes ? `▸ Notas: ${workshopNotes}` : '');

      const assignmentsJson = {
        rowWorkshops,
        cutAccessories,
        prepNotes,
        workshopNotes,
        deliveryDate
      };
      const serializedData = `\n\n<!--ASSIGNMENTS_JSON:${JSON.stringify(assignmentsJson)}-->`;

      const baseObs = (selectedOrder.observaciones || '').replace(/<!--ASSIGNMENTS_JSON:[\s\S]*?-->/g, '');

      const { error } = await supabase.from('orders').update({
        status: 'En Confección',
        workshop_id: firstWorkshopId,
        observaciones: baseObs + confLog + serializedData
      }).eq('id', selectedOrder.id);

      if (error) throw error;

      // Prepare database records
      const assignmentsToInsert = assignments.map(asg => {
        return {
          order_id: selectedOrder.id,
          category_id: asg.categoryId,
          size_code: asg.size,
          workshop_id: asg.wId,
          quantity: asg.qty
        };
      });

      const accessoriesToInsert: any[] = [];
      if (selectedOrder && selectedOrder.cuts) {
        selectedOrder.cuts.forEach((cut: any) => {
          let totalCutQty = 0;
          const layersProyec = cut.layers || 1;
          const layersProduced = cut.layers_produced || 0;
          
          (cut.cut_sizes || []).forEach((cs: any) => {
            let realQty = 0;
            if (cs.quantity_produced !== undefined && cs.quantity_produced !== null) {
              realQty = Number(cs.quantity_produced);
            } else {
              const proyecQty = Number(cs.quantity) || 0;
              const ppc = layersProyec > 0 ? proyecQty / layersProyec : 0;
              realQty = Math.round(ppc * layersProduced);
            }
            totalCutQty += realQty;
          });

          if (totalCutQty <= 0) return;

          const prodObj = products.find(p => String(p.id) === String(cut.product_id));
          const prodName = prodObj?.nombre_producto;
          const prodAccs = productAccessoriesList.filter(pa => {
            if (String(pa.product_id) === String(cut.product_id)) return true;
            const paProdName = pa.products?.nombre_producto;
            return paProdName && prodName && paProdName.toLowerCase().trim() === prodName.toLowerCase().trim();
          });

          prodAccs.forEach(pa => {
            const qtyPerProduct = Number(pa.cantidad) || 0;
            const totalRequired = totalCutQty * qtyPerProduct;
            
            if (totalRequired > 0) {
              accessoriesToInsert.push({
                order_id: selectedOrder.id,
                cut_id: cut.id,
                accessory_id: pa.accessory_id,
                quantity: Math.round(totalRequired)
              });
            }
          });
        });
      }

      // Try database insertion
      try {
        // Limpiar asignaciones previas
        const { data: oldSewingOrders } = await supabase.from('sewing_orders').select('id').eq('parent_order_id', selectedOrder.id);
        if (oldSewingOrders && oldSewingOrders.length > 0) {
          const oldIds = oldSewingOrders.map(so => so.id);
          await supabase.from('sewing_order_sizes').delete().in('sewing_order_id', oldIds);
        }
        await supabase.from('sewing_orders').delete().eq('parent_order_id', selectedOrder.id);
        await supabase.from('sewing_assignments').delete().eq('order_id', selectedOrder.id);
        await supabase.from('sewing_accessories').delete().eq('order_id', selectedOrder.id);

        // Agrupar asignaciones por (taller_id, producto_id)
        const sewingOrdersMap: Record<string, {
          workshopId: string;
          productId: string;
          cantidadPlaneada: number;
          sizes: { sizeId: string; qty: number }[];
          specialRate: number | null;
        }> = {};

        assignments.forEach(asg => {
          const productId = asg.categoryId; // categoryId contiene realmente el product_id
          const key = `${asg.wId}_${productId}`;
          
          const sizeObj = sizesMaster.find(s => String(s.codigo_talla).toLowerCase() === String(asg.size).toLowerCase());
          const sizeId = sizeObj ? sizeObj.id : null;

          const specialRate = specialRates[key] ? Number(specialRates[key]) : null;

          if (!sewingOrdersMap[key]) {
            sewingOrdersMap[key] = {
              workshopId: asg.wId,
              productId,
              cantidadPlaneada: 0,
              sizes: [],
              specialRate
            };
          }

          sewingOrdersMap[key].cantidadPlaneada += asg.qty;
          if (sizeId) {
            sewingOrdersMap[key].sizes.push({ sizeId, qty: asg.qty });
          }
        });

        // Si sewingOrdersMap estuviera vacío, construir un lote por defecto con el producto y taller principal de la orden
        if (Object.keys(sewingOrdersMap).length === 0 && selectedOrder.workshop_id) {
          const mainCut = (selectedOrder.cuts || [])[0];
          const prodId = mainCut ? mainCut.product_id : (products[0]?.id || null);
          if (prodId) {
            const fallbackKey = `${selectedOrder.workshop_id}_${prodId}`;
            let fallbackQty = 0;
            (selectedOrder.cuts || []).forEach((c: any) => {
              (c.cut_sizes || []).forEach((cs: any) => {
                fallbackQty += Number(cs.quantity_produced) || Number(cs.quantity) || 0;
              });
            });
            sewingOrdersMap[fallbackKey] = {
              workshopId: selectedOrder.workshop_id,
              productId: prodId,
              cantidadPlaneada: fallbackQty || selectedOrder.capas_proyectadas || 0,
              sizes: [],
              specialRate: null
            };
          }
        }

        // Generar correlativo de confección usando el código interno de la orden base (agregando sufijo si hay múltiples lotes)
        const baseCode = selectedOrder.internal_code || (selectedOrder.consecutive ? `OC-${selectedOrder.consecutive}` : '—');

        // Insertar cada orden de confección independiente
        const lotsList = Object.values(sewingOrdersMap);
        for (let idx = 0; idx < lotsList.length; idx++) {
          const lot = lotsList[idx];
          const confCode = lotsList.length > 1 ? `${baseCode}-${idx + 1}` : baseCode;

          // Insertar en sewing_orders
          const { data: insertedOrder, error: orderErr } = await supabase.from('sewing_orders').insert({
            parent_order_id: selectedOrder.id,
            confeccion_code: confCode,
            workshop_id: lot.workshopId,
            product_id: lot.productId,
            status: 'Enviado a Taller',
            cantidad_planeada: lot.cantidadPlaneada,
            cantidad_confeccionada: 0,
            tarifa_especial: lot.specialRate
          }).select().single();

          if (orderErr) throw orderErr;

          // Insertar todas las tallas asociadas en sewing_order_sizes
          if (insertedOrder && lot.sizes.length > 0) {
            const sizesToInsert = lot.sizes.map(s => ({
              sewing_order_id: insertedOrder.id,
              size_id: s.sizeId,
              cantidad_planeada: s.qty,
              cantidad_confeccionada: 0
            }));
            const { error: sizesErr } = await supabase.from('sewing_order_sizes').insert(sizesToInsert);
            if (sizesErr) console.warn("Error inserting sewing_order_sizes:", sizesErr.message);
          }
        }

        if (assignmentsToInsert.length > 0) {
          const { error: assDbErr } = await supabase.from('sewing_assignments').insert(assignmentsToInsert);
          if (assDbErr) console.warn("DB assignments insert failed:", assDbErr.message);
        }

        if (accessoriesToInsert.length > 0) {
          const { error: accDbErr } = await supabase.from('sewing_accessories').insert(accessoriesToInsert);
          if (accDbErr) console.warn("DB accessories insert failed:", accDbErr.message);
        }

        // ── MOVIMIENTOS DE INVENTARIO → estado: 'confeccion' ────────────────────────────
        await syncOrderMovements(selectedOrder.id, 'En Confección');

        // ── ARRASTRE AUTOMÁTICO DE ÓRDENES HIJAS SI LA ORDEN ES COMPUESTA ──────────
        const parentCode = selectedOrder.internal_code || '';
        const isParent = selectedOrder.is_composite || parentCode.startsWith('CMP-P-') || parentCode.startsWith('CMP-');

        if (isParent) {
          const cleanParent = parentCode.replace(/^(CMP-P-|CMP-S-[^-]+-|CMP-S-|CMP-|OC-)/i, '').trim();

          // Buscar todas las órdenes hijas en estado 'Cortado' o 'En Confección' vinculadas a esta orden padre
          const childOrders = orders.filter(o => {
            if (o.id === selectedOrder.id) return false;
            const childParentCode = (o.parent_primary_code || '').trim();
            const childInternalCode = (o.internal_code || '').trim();

            const matchExplicit = childParentCode && (
              childParentCode === parentCode ||
              childParentCode === `CMP-P-${cleanParent}` ||
              childParentCode === `OC-${cleanParent}` ||
              childParentCode.replace(/^(CMP-P-|OC-)/i, '') === cleanParent
            );

            const matchPrefix = childInternalCode.startsWith(`CMP-S-${cleanParent}`);
            return o.status === 'Cortado' && (matchExplicit || matchPrefix);
          });
          
          for (const child of childOrders) {
            // Limpiar asignaciones previas de la orden hija
            await supabase.from('sewing_orders').delete().eq('parent_order_id', child.id);

            // Actualizar estado de la orden hija a 'En Confección'
            await supabase.from('orders').update({
              status: 'En Confección',
              workshop_id: firstWorkshopId,
              observaciones: (child.observaciones || '') + `\n\n[ARRASTRE AUTOMÁTICO POR ORDEN PADRE ${parentCode}] Despachada al taller id ${firstWorkshopId}`
            }).eq('id', child.id);

            // Replicar las órdenes de confección (sewing_orders) para la orden hija asignándola al mismo taller
            const childSewingOrdersMap: Record<string, {
              workshopId: string | null;
              productId: string;
              cantidadPlaneada: number;
              sizes: { sizeId: string; qty: number }[];
              specialRate: number | null;
            }> = {};

            // Mapear cortes de la orden hija
            (child.cuts || []).forEach((c: any) => {
              const pId = c.product_id;
              const k = `${firstWorkshopId}_${pId}`;
              if (!childSewingOrdersMap[k]) {
                childSewingOrdersMap[k] = {
                  workshopId: firstWorkshopId,
                  productId: pId,
                  cantidadPlaneada: 0,
                  sizes: [],
                  specialRate: null
                };
              }
          (c.cut_sizes || []).forEach((cs: any) => {
                const q = Number(cs.quantity_produced) || Number(cs.quantity) || 0;
                childSewingOrdersMap[k].cantidadPlaneada += q;
                const sizeObj = sizesMaster.find(s => String(s.id) === String(cs.size_id));
                if (sizeObj) {
                  childSewingOrdersMap[k].sizes.push({ sizeId: sizeObj.id, qty: q });
                }
              });
            });

            // Si childSewingOrdersMap estuviera vacío, construir un lote por defecto para la orden hija
            if (Object.keys(childSewingOrdersMap).length === 0) {
              const cCut = (child.cuts || [])[0];
              const cProdId = cCut ? cCut.product_id : (products[0]?.id || null);
              if (cProdId) {
                const cKey = `${firstWorkshopId}_${cProdId}`;
                let cQty = 0;
                (child.cuts || []).forEach((c: any) => {
                  (c.cut_sizes || []).forEach((cs: any) => {
                    cQty += Number(cs.quantity_produced) || Number(cs.quantity) || 0;
                  });
                });
                childSewingOrdersMap[cKey] = {
                  workshopId: firstWorkshopId,
                  productId: cProdId,
                  cantidadPlaneada: cQty || child.capas_proyectadas || 0,
                  sizes: [],
                  specialRate: null
                };
              }
            }

            const childBaseCode = child.internal_code || (child.consecutive ? `OC-${child.consecutive}` : '—');
            const cLotsList = Object.values(childSewingOrdersMap);
            for (let idx = 0; idx < cLotsList.length; idx++) {
              const cLot = cLotsList[idx];
              const cConfCode = cLotsList.length > 1 ? `${childBaseCode}-${idx + 1}` : childBaseCode;
              const { data: cInserted, error: cErr } = await supabase.from('sewing_orders').insert({
                parent_order_id: child.id,
                confeccion_code: cConfCode,
                workshop_id: cLot.workshopId,
                product_id: cLot.productId,
                status: 'Enviado a Taller',
                cantidad_planeada: cLot.cantidadPlaneada,
                cantidad_confeccionada: 0,
                tarifa_especial: cLot.specialRate
              }).select().single();

              if (!cErr && cInserted && cLot.sizes.length > 0) {
                const cSizesToInsert = cLot.sizes.map(s => ({
                  sewing_order_id: cInserted.id,
                  size_id: s.sizeId,
                  cantidad_planeada: s.qty,
                  cantidad_confeccionada: 0
                }));
                await supabase.from('sewing_order_sizes').insert(cSizesToInsert);
              }
            }
            await syncOrderMovements(child.id, 'En Confección');
          }
        }
      } catch (dbErr: any) {
        console.error("DB operations failed:", dbErr.message);
        throw dbErr;
      }
      
      const orderWithAssignments = {
        ...selectedOrder,
        observaciones: (selectedOrder.observaciones || '') + confLog + serializedData,
        dbAssignments: assignmentsJson
      };
      
      setSelectedOrder(null);
      fetchData();
      setPrintOrder(orderWithAssignments);
      setShowPrintModal(true);
    } catch (err: any) {
      alert('Error: ' + err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleCreateCompositeSewingOrders = async () => {
    if (selectedCompositeOrderIds.length < 2) {
      alert('Debes seleccionar al menos 2 órdenes cortadas de diferentes telas/piezas para armar la prenda compuesta.');
      return;
    }
    if (!compositeWorkshopId) {
      alert('Por favor selecciona el taller satélite al cual se despachará la prenda compuesta.');
      return;
    }

    try {
      setSavingComposite(true);
      const compositeOrdersList = orders.filter(o => selectedCompositeOrderIds.includes(o.id));
      const targetWorkshop = workshops.find(w => String(w.id) === String(compositeWorkshopId));
      const compositeCodeTag = `[PRENDA COMPUESTA - ${compositeOrdersList.map(o => `OC-${o.internal_code}`).join(' + ')}]`;

      for (const ord of compositeOrdersList) {
        // 1. Actualizar estado de la orden base
        const updatedObs = (ord.observaciones || '') + `\n\n=== ENTRADA A CONFECCIÓN COMO PRENDA COMPUESTA (${new Date().toLocaleDateString('es-ES')}) ===\nDespachada a: ${targetWorkshop?.nombre_taller || 'Taller Satélite'}. Lote combinado de telas.\n`;
        await supabase.from('orders').update({
          status: 'En Confección',
          workshop_id: compositeWorkshopId,
          observaciones: updatedObs
        }).eq('id', ord.id);

        // 2. Generar sewing_orders por cada producto/tela del conjunto
        if (ord.cuts && ord.cuts.length > 0) {
          for (const cut of ord.cuts) {
            const cutQty = (cut.cut_sizes || []).reduce((sum: number, cs: any) => sum + (Number(cs.quantity_produced || cs.quantity) || 0), 0);
            const confCode = `CONF-${ord.internal_code}-${cut.product_id || 1}`;

            // Crear sewing_order
            const { data: newSewingOrder, error: soErr } = await supabase
              .from('sewing_orders')
              .insert([{
                parent_order_id: ord.id,
                confeccion_code: confCode,
                workshop_id: compositeWorkshopId,
                product_id: cut.product_id,
                cantidad_planeada: cutQty,
                status: 'Enviado a Taller',
                notes: `Prenda Compuesta (Pieza/Tela: ${ord.fabrics?.nombre_tela || 'Especial'}). ${compositeWorkshopNotes}`
              }])
              .select()
              .single();

            if (soErr) console.warn('Error inserting composite sewing order:', soErr.message);

            // Insertar sewing_order_sizes
            if (newSewingOrder && cut.cut_sizes) {
              const sizesToInsert = cut.cut_sizes.map((cs: any) => ({
                sewing_order_id: newSewingOrder.id,
                size_id: cs.size_id,
                cantidad: Number(cs.quantity_produced || cs.quantity) || 0
              }));
              await supabase.from('sewing_order_sizes').insert(sizesToInsert);
            }
          }
        }
      }

      alert(`✅ Prenda Compuesta despachada a confección con éxito. Se combinaron ${compositeOrdersList.length} órdenes y se asignaron a ${targetWorkshop?.nombre_taller || 'Taller Satélite'}.`);
      setShowCompositeModal(false);
      setSelectedCompositeOrderIds([]);
      setCompositeWorkshopId('');
      setCompositePrepNotes('');
      setCompositeWorkshopNotes('');
      fetchData();
    } catch (err: any) {
      alert('Error creando despacho de prenda compuesta: ' + err.message);
    } finally {
      setSavingComposite(false);
    }
  };

  const handleRevertToCortado = async (order: any) => {
    if (!window.confirm(`¿Seguro que deseas revertir el estado de la orden (OC-${(order.internal_code || '').replace(/^OC-?/i, '')}) a 'Cortado' y desasignar todos los talleres?`)) return;
    
    try {
      setSaving(true);
      
      // Limpiar logs y metadatos JSON de las observaciones de la orden
      let cleanObs = order.observaciones || '';
      cleanObs = cleanObs.replace(/=== ENTRADA A CONFECCIÓN[\s\S]*?(?=\n\n|$)/g, '');
      cleanObs = cleanObs.replace(/<!--ASSIGNMENTS_JSON:[\s\S]*?-->/g, '');
      cleanObs = cleanObs.trim();

      // Cambiar estado principal en Supabase
      const { error } = await supabase.from('orders').update({
        status: 'Cortado',
        workshop_id: null,
        observaciones: cleanObs
      }).eq('id', order.id);

      if (error) throw error;

      // Limpiar tablas relacionales
      try {
        await supabase.from('sewing_orders').delete().eq('parent_order_id', order.id);
        await supabase.from('sewing_assignments').delete().eq('order_id', order.id);
        await supabase.from('sewing_accessories').delete().eq('order_id', order.id);
      } catch (dbErr) {
        console.warn("DB assignments delete warning:", dbErr);
      }

      // Sincronizar movimientos de inventario a estado 'corte'
      await syncOrderMovements(order.id, 'Cortado');

      alert('La orden ha sido revertida a Cortado y los talleres han sido desasignados.');
      fetchData();
    } catch (err: any) {
      alert('Error al revertir la orden: ' + err.message);
    } finally {
      setSaving(false);
    }
  };

  const fetchOrderAssignmentsFromDB = async (orderId: string) => {
    return null;
  };

  const getAssignmentsFromJson = (order: any) => {
    if (!order || !order.observaciones) return null;
    const matches = Array.from(order.observaciones.matchAll(/<!--ASSIGNMENTS_JSON:(.*?)-->/g));
    if (!matches || matches.length === 0) return null;
    const lastMatch: any = matches[matches.length - 1];
    try {
      return JSON.parse(lastMatch[1]);
    } catch (e) {
      return null;
    }
  };

  const getAssignmentsData = (order: any) => {
    if (!order) return { rowWorkshops: {}, cutAccessories: {}, prepNotes: '', workshopNotes: '', deliveryDate: '' };
    
    let rawAss: any = null;
    if (order.dbAssignments) {
      rawAss = order.dbAssignments;
    } else {
      rawAss = getAssignmentsFromJson(order);
    }

    if (rawAss) {
      const rowWorkshops: Record<string, string> = {};
      if (rawAss.rowWorkshops) {
        Object.entries(rawAss.rowWorkshops).forEach(([key, wId]) => {
          rowWorkshops[key] = String(wId);
          const parts = key.split('_');
          if (parts.length >= 2) {
            const idPart = parts[0];
            const sizePart = parts.slice(1).join('_');
            
            const matchingProducts = products.filter(p => String(p.category_id) === String(idPart));
            matchingProducts.forEach(p => {
              rowWorkshops[`${p.id}_${sizePart}`] = String(wId);
            });
          }
        });
      }
      return {
        ...rawAss,
        rowWorkshops
      };
    }

    // Fallback: assign everything to order.workshop_id
    const rowWorkshops: Record<string, string> = {};
    if (order && order.cuts) {
      order.cuts.forEach((cut: any) => {
        const prod = products.find(p => String(p.id) === String(cut.product_id));
        const catId = prod ? String(prod.id) : 'sin_prod';
        
        (cut.cut_sizes || []).forEach((cs: any) => {
          const sizeObj = sizesMaster.find(s => String(s.id) === String(cs.size_id));
          const sz = sizeObj ? sizeObj.codigo_talla : 'S/T';
          const cellKey = `${catId}_${sz}`;
          rowWorkshops[cellKey] = String(order.workshop_id || '');
        });
      });
    }

    return {
      rowWorkshops,
      cutAccessories: {},
      prepNotes: 'Orden anterior (previa a actualización).',
      workshopNotes: 'Sin notas adicionales.',
      deliveryDate: order.fecha_entrega || new Date(Date.now() + 7 * 86400000).toISOString().split('T')[0]
    };
  };

  const handleOpenPrintModal = async (order: any, sewingOrderId?: string) => {
    setLoading(true);
    const dbAssignments = await fetchOrderAssignmentsFromDB(order.id);
    
    let finalAssignments = dbAssignments;
    if (!finalAssignments) {
      finalAssignments = getAssignmentsData(order);
    }
    
    setPrintOrder({
      ...order,
      dbAssignments: finalAssignments
    });
    setFilterSewingOrderId(sewingOrderId || null);
    setShowPrintModal(true);
    setLoading(false);
  };

  const getWorkshopItems = (order: any, targetWorkshopId: string, rowWorkshopsData: Record<string, string>) => {
    const items: {
      productName: string;
      colorName: string;
      categoryName: string;
      fabricName: string;
      sizeCode: string;
      quantity: number;
      cutId: string;
    }[] = [];

    if (!order || !order.cuts) return items;

    order.cuts.forEach((cut: any) => {
      const prod = products.find(p => String(p.id) === String(cut.product_id));
      const catId = prod ? String(prod.id) : 'sin_prod';
      
      const categoryObj = prod ? categoriesMaster.find(c => String(c.id) === String(prod.category_id)) : null;
      const categoryName = categoryObj ? categoryObj.categoria : (prod ? (prod.categoria || 'Sin Categoría') : 'Sin Categoría');
      
      let colorObj = colorsMaster.find(c => String(c.id) === String(cut.color_id));
      let colorName = colorObj ? colorObj.nombre_color : 'Sin Color';

      const fabricObj = fabricsMaster.find(f => String(f.id) === String(cut.fabric_id));
      let fabricName = fabricObj ? fabricObj.nombre_tela : '—';

      // Si el color viene como 'Sin Color', intentar extraerlo del nombre de la tela
      // Ej: "JABON/, CAFE 80431" -> Separar por comas, barras o espacios y buscar coincidencias con el maestro de colores
      if ((!colorName || colorName === 'Sin Color' || !isNaN(Number(colorName))) && fabricName && fabricName !== '—') {
        const fabricNameUpper = fabricName.toUpperCase();
        
        // Unir el maestro de colores de base de datos con un listado estático básico de respaldo (para asegurar detección de colores comunes)
        const baseColorsList = [
          'VERDE OLIVA', 'VERDE MILITAR', 'AZUL TURQUESA', 'AZUL REY', 'AZUL MARINO',
          'VINO', 'CAFE', 'CAFÉ', 'CAMEL', 'VERDE', 'AZUL', 'ROJO', 'NEGRO', 'BLANCO',
          'GRIS', 'AMARILLO', 'ROSA', 'BEIGE', 'HUESO', 'MOSTAZA', 'LILA', 'FUCSIA'
        ];

        const dbColors = (colorsMaster || []).map(c => c.nombre_color).filter(Boolean);
        const combinedColorNames = Array.from(new Set([...dbColors, ...baseColorsList]))
          .sort((a, b) => b.length - a.length);

        const matchedColorName = combinedColorNames.find(color => {
          const masterColorUpper = color.toUpperCase().trim();
          // regex flexible que busca el color como palabra completa o aislado por espacios, comas o barras
          const regex = new RegExp(`(?:^|[^A-ZÀ-ÿ])(${masterColorUpper})(?:$|[^A-ZÀ-ÿ])`, 'i');
          return regex.test(fabricNameUpper);
        });

        if (matchedColorName) {
          colorName = matchedColorName;
          // Limpiar la tela para quitar la parte del color si es necesario o dejar la tela limpia
          const regex = new RegExp(matchedColorName, 'gi');
          fabricName = fabricName.replace(regex, '').replace(/[\s,\/]+$/, '').trim();
        }
      }

      // Si por alguna razón el colorName sigue siendo un número o nulo, reestablecer a "Sin Color"
      if (!colorName || !isNaN(Number(colorName)) || String(colorName).trim() === '') {
        colorName = 'Sin Color';
      }

      const layersProyec = cut.layers || 1;
      const layersProduced = cut.layers_produced || 0;

      (cut.cut_sizes || []).forEach((cs: any) => {
        const sizeObj = sizesMaster.find(s => String(s.id) === String(cs.size_id));
        const sz = sizeObj ? sizeObj.codigo_talla : 'S/T';

        const cellKey = `${catId}_${sz}`;
        const assignedWorkshopId = rowWorkshopsData[cellKey];

        if (String(assignedWorkshopId).toLowerCase() === String(targetWorkshopId).toLowerCase()) {
          const proyecQty = Number(cs.quantity) || 0;
          const ppc = proyecQty / layersProyec;
          const realQty = Math.round(ppc * layersProduced);
          
          if (realQty > 0) {
            items.push({
              productName: prod ? prod.nombre_producto : 'Sin Referencia',
              colorName,
              categoryName,
              fabricName,
              sizeCode: sz,
              quantity: realQty,
              cutId: String(cut.id)
            });
          }
        }
      });
    });

    return items;
  };

  const handleUpdateStatus = async (id: string, status: string) => {
    try {
      const { data: currentOrder } = await supabase
        .from('orders')
        .select('observaciones')
        .eq('id', id)
        .single();

      const timestamp = new Date().toLocaleString('es-ES');
      let observaciones = currentOrder?.observaciones || '';
      
      if (status === 'Enviada' && !observaciones.includes('=== ENVIADA')) {
        observaciones += `\n\n=== ENVIADA (${timestamp}) ===\n`;
      } else if (status === 'En Confección' && !observaciones.includes('=== ENTRADA A CONFECCIÓN')) {
        observaciones += `\n\n=== ENTRADA A CONFECCIÓN (${timestamp}) ===\n`;
      } else if (status === 'Terminada' && !observaciones.includes('=== RECIBIDO DE CONFECCIÓN')) {
        observaciones += `\n\n=== RECIBIDO DE CONFECCIÓN (${timestamp}) ===\n`;
      }

      const { error } = await supabase.from('orders').update({ status, observaciones }).eq('id', id);
      if (error) throw error;

      // Automatically create a quality inspection if the order is completed/received in sewing ('Terminada')
      if (status === 'Terminada') {
        const { data: fullOrder } = await supabase
          .from('orders')
          .select('*, workshops(nombre_taller), cuts(*, cut_sizes(*))')
          .eq('id', id)
          .single();

        const { data: childSewingOrders } = await supabase
          .from('sewing_orders')
          .select('*, workshops(nombre_taller)')
          .eq('parent_order_id', id);

        if (childSewingOrders && childSewingOrders.length > 0) {
          for (const so of childSewingOrders) {
            const { data: existingInspections } = await supabase
              .from('quality_inspections')
              .select('id')
              .eq('sewing_order_id', so.id);

            if (!existingInspections || existingInspections.length === 0) {
              const workshopName = so.workshops?.nombre_taller || 'Taller Satélite';
              await supabase
                .from('quality_inspections')
                .insert([{
                  order_id: id,
                  sewing_order_id: so.id,
                  workshop_name: workshopName,
                  items_inspected: so.cantidad_planeada || 0,
                  items_approved: 0,
                  items_rejected: 0,
                  status: 'Pendiente',
                  notes: 'Creado automáticamente al recibir de confección.'
                }]);
            }
          }
        } else {
          // Fallback to parent order if no child sewing orders exist
          const totalQty = fullOrder ? getTotalPrendas(fullOrder) : 0;
          const workshopName = fullOrder?.workshops?.nombre_taller || 'Taller Satélite';

          const { data: existingInspections } = await supabase
            .from('quality_inspections')
            .select('id')
            .eq('order_id', id);

          if (!existingInspections || existingInspections.length === 0) {
            await supabase
              .from('quality_inspections')
              .insert([{
                order_id: id,
                workshop_name: workshopName,
                items_inspected: totalQty,
                items_approved: 0,
                items_rejected: 0,
                status: 'Pendiente',
                notes: 'Creado automáticamente al recibir de confección.'
              }]);
          }
        }
      }

      fetchData();
    } catch (err: any) {
      alert('Error: ' + err.message);
    }
  };

  const handleConfirmEnvioToCalidad = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedSewingOrderForEnvio) return;
    setSavingEnvio(true);
    try {
      const so = selectedSewingOrderForEnvio;
      let targetSewingOrderId: string | null = String(so.id).startsWith('fallback-') ? null : so.id;

      if (!targetSewingOrderId) {
        let existingSo: any = null;
        if (so.confeccion_code) {
          const { data: byCode } = await supabase
            .from('sewing_orders')
            .select('id')
            .eq('confeccion_code', so.confeccion_code)
            .maybeSingle();
          existingSo = byCode;
        }

        if (!existingSo && so.parent_order_id && so.workshop_id) {
          let query = supabase
            .from('sewing_orders')
            .select('id')
            .eq('parent_order_id', so.parent_order_id)
            .eq('workshop_id', so.workshop_id);
          if (so.product_id) query = query.eq('product_id', so.product_id);
          const { data: byRel } = await query.maybeSingle();
          existingSo = byRel;
        }

        if (existingSo) {
          targetSewingOrderId = existingSo.id;
          await supabase
            .from('sewing_orders')
            .update({ status: 'Enviado a Calidad', workshop_id: so.workshop_id || undefined })
            .eq('id', targetSewingOrderId);
        } else {
          let safeCode = so.confeccion_code || 'ORDEN';
          if (safeCode) {
            const { data: checkCode } = await supabase
              .from('sewing_orders')
              .select('id')
              .eq('confeccion_code', safeCode)
              .maybeSingle();
            if (checkCode) {
              safeCode = `${safeCode}-${Math.floor(100 + Math.random() * 900)}`;
            }
          }

          const { data: newSo, error: insertSoErr } = await supabase
            .from('sewing_orders')
            .insert([{
              parent_order_id: so.parent_order_id,
              workshop_id: so.workshop_id,
              product_id: so.product_id || null,
              confeccion_code: safeCode,
              cantidad_planeada: so.cantidad_planeada || 0,
              cantidad_confeccionada: so.cantidad_confeccionada || 0,
              status: 'Enviado a Calidad'
            }])
            .select('id')
            .single();

          if (insertSoErr) throw insertSoErr;
          targetSewingOrderId = newSo.id;
        }
      } else {
        const { error: statusErr } = await supabase
          .from('sewing_orders')
          .update({ status: 'Enviado a Calidad' })
          .eq('id', targetSewingOrderId);
        if (statusErr) throw statusErr;
      }

      // Actualizar la orden principal solo si todas sus órdenes de confección ya fueron enviadas o terminadas
      if (so.parent_order_id) {
        const { data: siblingOrders } = await supabase
          .from('sewing_orders')
          .select('id, status')
          .eq('parent_order_id', so.parent_order_id);

        const allReported = siblingOrders && siblingOrders.every(s => 
          (s.id === targetSewingOrderId ? 'Enviado a Calidad' : s.status) === 'Enviado a Calidad' || 
          s.status === 'Terminada'
        );

        if (allReported) {
          await supabase
            .from('orders')
            .update({ status: 'Enviado a Calidad' })
            .eq('id', so.parent_order_id);
        }
      }

      // 2. Create quality inspection
      const { data: existingInspections } = await supabase
        .from('quality_inspections')
        .select('id')
        .eq('sewing_order_id', targetSewingOrderId);

      if (!existingInspections || existingInspections.length === 0) {
        const workshopName = so.workshops?.nombre_taller || 'Taller Satélite';
        await supabase
          .from('quality_inspections')
          .insert([{
            order_id: so.parent_order_id,
            sewing_order_id: targetSewingOrderId,
            workshop_name: workshopName,
            items_inspected: so.cantidad_planeada || 0,
            items_approved: 0,
            items_rejected: 0,
            status: 'Pendiente',
            notes: envioNotes || 'Envío confirmado por el satélite sin observaciones.'
          }]);
      } else {
        await supabase
          .from('quality_inspections')
          .update({
            notes: envioNotes || 'Envío confirmado por el satélite sin observaciones.'
          })
          .eq('sewing_order_id', targetSewingOrderId);
      }

      alert('✓ Envío confirmado y reportado al módulo de Calidad con éxito.');
      setShowEnvioModal(false);
      fetchData();
    } catch (err: any) {
      alert('Error al confirmar envío: ' + err.message);
    } finally {
      setSavingEnvio(false);
    }
  };

  const handleConfirmReceiptInWorkshop = async (so: any) => {
    if (!confirm(`¿Confirmar que el satélite recibió los cortes/insumos de la orden ${so.confeccion_code} para iniciar la confección?`)) return;
    try {
      const { error } = await supabase
        .from('sewing_orders')
        .update({ status: 'En Confección' })
        .eq('id', so.id);

      if (error) throw error;
      alert('✓ Confirmado. La orden ahora está en estado "En Confección".');
      fetchData();
    } catch (err: any) {
      alert('Error al confirmar recibo en taller: ' + err.message);
    }
  };

  const handleReceiveSewingOrder = async (so: any) => {
    try {
      // 1. Update status in sewing_orders table
      const { error } = await supabase
        .from('sewing_orders')
        .update({ status: 'Terminada' })
        .eq('id', so.id);
      if (error) throw error;

      // 2. Automatically create a quality inspection for this child order
      const { data: existingInspections } = await supabase
        .from('quality_inspections')
        .select('id')
        .eq('sewing_order_id', so.id);

      if (!existingInspections || existingInspections.length === 0) {
        const workshopName = so.workshops?.nombre_taller || 'Taller Satélite';
        await supabase
          .from('quality_inspections')
          .insert([{
            order_id: so.parent_order_id,
            sewing_order_id: so.id,
            workshop_name: workshopName,
            items_inspected: so.cantidad_planeada || 0,
            items_approved: 0,
            items_rejected: 0,
            status: 'Pendiente',
            notes: 'Creado automáticamente al recibir de confección.'
          }]);
      }

      // 3. Check if all sewing orders for this parent_order are 'Terminada'
      // If so, update parent order status to 'Terminada'
      const { data: siblingOrders } = await supabase
        .from('sewing_orders')
        .select('status')
        .eq('parent_order_id', so.parent_order_id);

      const allFinished = siblingOrders && siblingOrders.every(s => s.status === 'Terminada');
      if (allFinished) {
        await supabase
          .from('orders')
          .update({ status: 'Terminada' })
          .eq('id', so.parent_order_id);
      }

      // Refresh data
      fetchData();
    } catch (err: any) {
      alert('Error al recibir de taller: ' + err.message);
    }
  };

  const handleRollbackToCortado = async (so: any) => {
    const code = so.confeccion_code || so.parent_order?.internal_code || 'esta orden';
    if (!window.confirm(`⚠️ ACCIÓN SUPERADMINISTRADOR: ¿Estás seguro de revertir la orden ${code} al paso anterior ("Cortado")?\n\nEsto eliminará la asignación de taller y devolverá la orden a la lista de órdenes cortadas pendientes por despachar.`)) {
      return;
    }

    try {
      const parentId = so.parent_order_id;

      // 1. Eliminar los registros de confección asociados en sewing_orders y sewing_order_sizes
      await supabase.from('sewing_order_sizes').delete().eq('sewing_order_id', so.id);
      await supabase.from('sewing_orders').delete().eq('id', so.id);
      await supabase.from('sewing_assignments').delete().eq('order_id', parentId);
      await supabase.from('sewing_accessories').delete().eq('order_id', parentId);

      // 2. Verificar si quedan otras órdenes de confección activas para este parent_order
      const { data: remainingSewing } = await supabase
        .from('sewing_orders')
        .select('id')
        .eq('parent_order_id', parentId);

      if (!remainingSewing || remainingSewing.length === 0) {
        // Si no quedan más lotes, actualizar la orden principal de vuelta a 'Cortado'
        const timestamp = new Date().toLocaleString('es-ES');
        const rollbackLog = `\n\n[REVERSIÓN A CORTADO (${timestamp})] Revertida por Superadministrador.`;

        const parentOrder = orders.find(o => o.id === parentId);
        const cleanObs = (parentOrder?.observaciones || '').replace(/<!--ASSIGNMENTS_JSON:[\s\S]*?-->/g, '');
        await supabase
          .from('orders')
          .update({
            status: 'Cortado',
            workshop_id: null,
            observaciones: cleanObs + rollbackLog
          })
          .eq('id', parentId);
      }

      alert(`✅ La orden ${code} ha sido revertida exitosamente al estado "Cortado".`);
      fetchData();
    } catch (err: any) {
      alert('Error al revertir la orden: ' + err.message);
    }
  };

  const handleReassignWorkshop = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedOrderForReassign || !reassignWorkshopId || savingReassign) return;
    setSavingReassign(true);
    try {
      const so = selectedOrderForReassign;
      const ws = workshops.find(w => String(w.id) === String(reassignWorkshopId));
      const workshopName = ws ? ws.nombre_taller : 'Nuevo Taller';

      const timestamp = new Date().toLocaleDateString('es-ES');
      const updatedNotes = `${so.workshop_notes || ''}\n[Reasignado a ${workshopName} el ${timestamp}]. Obs: ${reassignNotes}`.trim();

      // 1. Actualizar taller y estado de la orden en la base de datos
      const { error: updateErr } = await supabase
        .from('sewing_orders')
        .update({
          workshop_id: reassignWorkshopId,
          status: 'Enviado a Taller',
          workshop_notes: updatedNotes
        })
        .eq('id', so.id);

      if (updateErr) throw updateErr;

      // 1.5. Sincronizar ASSIGNMENTS_JSON en la orden padre para que prendas/tallas correspondan al nuevo taller
      if (so.parent_order_id && so.product_id) {
        const { data: parentOrd } = await supabase
          .from('orders')
          .select('id, observaciones')
          .eq('id', so.parent_order_id)
          .single();
        if (parentOrd?.observaciones) {
          const match = parentOrd.observaciones.match(/<!--ASSIGNMENTS_JSON:([\s\S]*?)-->/);
          if (match) {
            try {
              const json = JSON.parse(match[1]);
              if (json?.rowWorkshops) {
                Object.keys(json.rowWorkshops).forEach(cellKey => {
                  if (cellKey.startsWith(`${so.product_id}_`)) {
                    json.rowWorkshops[cellKey] = reassignWorkshopId;
                  }
                });
                const updatedObs = parentOrd.observaciones.replace(match[0], `<!--ASSIGNMENTS_JSON:${JSON.stringify(json)}-->`);
                await supabase.from('orders').update({ observaciones: updatedObs }).eq('id', parentOrd.id);
              }
            } catch (parseErr) {
              console.warn('No se pudo sincronizar ASSIGNMENTS_JSON al reasignar:', parseErr);
            }
          }
        }
      }

      // 2. Marcar la novedad del taller anterior como resuelta
      await supabase
        .from('novelties')
        .update({ estado: 'resuelto' })
        .eq('cod_novedad', `Orden ${so.confeccion_code} devuelta`)
        .eq('estado', 'pendiente');

      alert(`✓ Orden ${so.confeccion_code} reasignada con éxito al taller ${workshopName}.`);
      setShowReassignModal(false);
      setReassignNotes('');
      fetchData();
    } catch (err: any) {
      alert('Error al reasignar orden: ' + err.message);
    } finally {
      setSavingReassign(false);
    }
  };

  const handleToggleSewingOrderFlag = async (soId: string, field: 'tarifa_especial' | 'empaque' | 'lavanderia', currentVal: boolean) => {
    const nextVal = !currentVal;
    const dbValue = field === 'tarifa_especial' ? (nextVal ? 1 : 0) : nextVal;

    // Optimistic update
    setSewingOrders(prev => prev.map(so =>
      so.id === soId ? { ...so, [field]: dbValue } : so
    ));

    const { error } = await supabase
      .from('sewing_orders')
      .update({ [field]: dbValue })
      .eq('id', soId);

    if (error) {
      // Revert on failure
      const revertValue = field === 'tarifa_especial' ? (currentVal ? 1 : 0) : currentVal;
      setSewingOrders(prev => prev.map(so =>
        so.id === soId ? { ...so, [field]: revertValue } : so
      ));
      console.error('Error updating flag:', error.message);
    }
  };


  const getConfectionDates = (order: any) => {
    let fechaGenerada = '—';
    let fechaEnviada = '—';

    if (order.observaciones) {
      const matchGen = order.observaciones.match(/=== ENTRADA A CONFECCIÓN \((.*?)\) ===/);
      if (matchGen && matchGen[1]) {
        fechaGenerada = matchGen[1].split(' ')[0] || matchGen[1];
      } else {
        if (order.status !== 'Cortado' && order.created_at) {
          fechaGenerada = new Date(order.created_at).toLocaleDateString('es-ES');
        }
      }

      const matchEnv = order.observaciones.match(/=== ENVIADA \((.*?)\) ===/);
      if (matchEnv && matchEnv[1]) {
        fechaEnviada = matchEnv[1].split(' ')[0] || matchEnv[1];
      }
    } else {
      if (order.status !== 'Cortado' && order.created_at) {
        fechaGenerada = new Date(order.created_at).toLocaleDateString('es-ES');
      }
    }

    return { fechaGenerada, fechaEnviada };
  };


  const getTotalPrendas = (order: any) => {
    if (!order.cuts) return order.capas_proyectadas || 0;
    return order.cuts.reduce((sum: number, c: any) => {
      return sum + (c.cut_sizes || []).reduce((s: number, cs: any) => {
        const qtyReal = (cs.quantity_produced !== undefined && cs.quantity_produced !== null)
          ? Number(cs.quantity_produced)
          : (Number(cs.quantity) || 0);
        return s + qtyReal;
      }, 0);
    }, 0);
  };

  const getSewingOrderTotalUnits = (so: any) => {
    if (!so.parent_order) return so.cantidad_planeada || 0;
    const dataAss = getAssignmentsData(so.parent_order);
    const rowWorkshopsMap = dataAss?.rowWorkshops || {};
    let total = 0;
    
    (so.parent_order.cuts || []).forEach((cut: any) => {
      const targetProdId = cut.product_id;
      if (String(targetProdId) !== String(so.product_id)) return;
      
      const layersProyec = cut.layers || 1;
      const layersProduced = cut.layers_produced || 0;
      
      (cut.cut_sizes || []).forEach((cs: any) => {
        const sizeObj = sizesMaster.find(s => String(s.id) === String(cs.size_id));
        const sz = sizeObj ? sizeObj.codigo_talla : 'S/T';
        const cellKey = `${targetProdId}_${sz}`;
        const assignedWId = rowWorkshopsMap[cellKey];
        
        if (!assignedWId || String(assignedWId) !== String(so.workshop_id)) return;
        
        let realQty = 0;
        if (cs.quantity_produced !== undefined && cs.quantity_produced !== null) {
          realQty = Number(cs.quantity_produced);
        } else {
          const proyecQty = Number(cs.quantity) || 0;
          const ppc = layersProyec > 0 ? proyecQty / layersProyec : 0;
          realQty = Math.round(ppc * layersProduced);
        }
        if (realQty > 0) {
          total += realQty;
        }
      });
    });
    
    return total || so.cantidad_planeada || 0;
  };

  // Paginación local para la tabla principal (10 en 10)
  const [currentPage, setCurrentPage] = useState(1);
  const [cortadasPage, setCortadasPage] = useState(0);
  const itemsPerPage = 10;

  // Cortadas son las órdenes de corte que están listas para iniciar confección
  const cortadasBase = orders.filter(o => o.status === 'Cortado');
  const totalCortadasCount = cortadasBase.length;
  const cortadas = cortadasBase
    .filter(o => {
      const term = searchCortadas.toLowerCase();
      return (
        (o.internal_code || '').toLowerCase().includes(term) ||
        (o.client_name || '').toLowerCase().includes(term) ||
        (o.fabrics?.nombre_tela || '').toLowerCase().includes(term)
      );
    })
    .sort((a, b) => (a.client_name || '').localeCompare(b.client_name || ''));

  // Lista de órdenes para la tabla principal (sewing_orders + fallback de orders en estado 'En Confección')
  const rawTableList: any[] = [...sewingOrders];
  orders.filter(o => o.status === 'En Confección' || o.status === 'Terminada' || o.status === 'Enviada').forEach(o => {
    const hasExisting = sewingOrders.some(so => String(so.parent_order_id) === String(o.id));
    if (hasExisting) return;

    const rawAss = getAssignmentsFromJson(o);
    const rawMap = rawAss?.rowWorkshops || {};
    let uniqueWIds = Array.from(new Set(Object.values(rawMap).map(v => String(v).toLowerCase().trim()))).filter(Boolean);
    if (uniqueWIds.length === 0 && o.workshop_id) {
      uniqueWIds = [String(o.workshop_id).toLowerCase().trim()];
    }

    if (uniqueWIds.length === 0) {
      rawTableList.push({
        id: `fallback-${o.id}`,
        parent_order_id: o.id,
        confeccion_code: o.internal_code,
        workshop_id: o.workshop_id,
        status: o.status,
        created_at: o.created_at,
        parent_order: o,
        workshops: o.workshops
      });
    } else {
      uniqueWIds.forEach((wId, idx) => {
        const wObj = workshops.find(w => String(w.id).toLowerCase().trim() === String(wId).toLowerCase().trim());
        const rawCode = o.internal_code || (o.consecutive ? `${o.consecutive}` : '—');
        const cleanCode = rawCode.replace(/^(OC-|CMP-P-|CMP-S-|CMP-)/i, '').trim();
        const confCode = uniqueWIds.length > 1 ? `${cleanCode}-${idx + 1}` : cleanCode;
        rawTableList.push({
          id: `fallback-${o.id}-${wId}`,
          parent_order_id: o.id,
          confeccion_code: confCode,
          workshop_id: wId,
          status: o.status,
          created_at: o.created_at,
          parent_order: o,
          workshops: wObj || o.workshops
        });
      });
    }
  });

  // Deduplicación estricta por ID único de orden de confección
  const seenKeys = new Set<string>();
  const baseTableList: any[] = [];
  rawTableList.forEach(item => {
    const key = String(item.id || item.confeccion_code || `${item.parent_order_id}_${item.workshop_id}`);
    if (!seenKeys.has(key)) {
      seenKeys.add(key);
      baseTableList.push(item);
    }
  });

  // Filtrado de las órdenes de confección para la tabla (mostrando únicamente la Orden Principal por lote)
  const filteredSewingOrders = baseTableList.filter(so => {
    const parentCode = so.parent_order?.internal_code || '';
    const currentStatus = so.status || so.parent_order?.status || '';

    // Si la orden o su orden padre está Anulada, no se muestra en la lista principal
    if (currentStatus === 'Anulada') return false;

    const consecutive = so.parent_order?.consecutive?.toString() || '';
    const client = so.parent_order?.client_name || '';
    const code = so.confeccion_code || '';
    const workshop = so.workshops?.nombre_taller || '';
    const ref = so.products?.nombre_producto || '';
    
    const matchSearch = 
      parentCode.toLowerCase().includes(search.toLowerCase()) ||
      consecutive.toLowerCase().includes(search.toLowerCase()) ||
      client.toLowerCase().includes(search.toLowerCase()) ||
      code.toLowerCase().includes(search.toLowerCase()) ||
      ref.toLowerCase().includes(search.toLowerCase()) ||
      workshop.toLowerCase().includes(search.toLowerCase());

    const matchStatus = filterStatus === 'all' ? true : so.status === filterStatus;
    return matchSearch && matchStatus;
  }).sort((a, b) => {
    const dateA = a.created_at ? new Date(a.created_at).getTime() : 0;
    const dateB = b.created_at ? new Date(b.created_at).getTime() : 0;
    return dateB - dateA;
  });

  const enConfeccion = baseTableList.filter(so => so.status === 'En Confección');
  const terminadas = baseTableList.filter(so => so.status === 'Terminada');

  const totalItems = filteredSewingOrders.length;
  const totalPages = Math.ceil(totalItems / itemsPerPage);

  // Se muestran las cantidades de la orden de confección específica
  
  // Obtener los items de la página activa
  const paginatedTableOrders = filteredSewingOrders.slice(
    (currentPage - 1) * itemsPerPage,
    currentPage * itemsPerPage
  );

  const stageConfig: { id: Stage; label: string; icon: any }[] = [
    { id: 'matriz_corte', label: 'Matriz de Corte', icon: Clipboard },
    { id: 'talleres', label: 'Asignación de Talleres', icon: Factory },
  ];
  const stageIndex = stageConfig.findIndex(s => s.id === currentStage);

  const { uniqueSizes, matrixRows } = getMatrixData(selectedOrder);
  const matrixRowEntries = Object.entries(matrixRows);
  const { orderCategories, categorySizes, colorRows, categoryRatios } = getSpreadsheetMatrixData(selectedOrder);
  const categoryAssignments = getCategoryAssignmentsData(selectedOrder);
  const categoryAssignmentEntries = Object.entries(categoryAssignments);

  // Reiniciar a la página 1 cuando cambie la búsqueda o filtro
  useEffect(() => {
    setCurrentPage(1);
  }, [search, filterStatus]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '2rem', paddingBottom: '4rem' }}>
      {/* ── Header ── */}
      {breiner2 ? (
        <BrainerHeroBanner
          title="Confección"
          subtitle="Gestión del flujo de órdenes cortadas hacia talleres satélite"
          icon={<Truck size={28} />}
        />
      ) : (
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
          <div>
            <span style={{ fontSize: '0.75rem', fontWeight: '800', color: '#80082E', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
              Etapa de Producción
            </span>
            <h1 style={{ fontSize: '1.75rem', fontWeight: '950', margin: '0.25rem 0 0', color: '#0f172a', display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
              <div style={{ padding: '0.5rem', backgroundColor: '#80082E', borderRadius: '12px', color: 'white', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <Truck size={24} />
              </div>
              Confección
            </h1>
            <p style={{ color: 'var(--text-muted)', fontSize: '0.875rem', marginTop: '0.25rem' }}>
              Gestión del flujo de órdenes cortadas hacia talleres satélite.
            </p>
          </div>
        </div>
      )}

      {/* ── Dashboard de Confección al Inicio ── */}
      <SewingDashboard
        sewingOrders={sewingOrders}
        workshops={workshops}
        cortadasCount={totalCortadasCount}
      />

      {/* ── KPI Row ── */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '1.25rem' }}>
        {[
          { label: 'Listas para Confección', value: totalCortadasCount, color: '#d97706', bg: 'linear-gradient(135deg, #fffbeb 0%, #fef3c7 100%)', icon: Scissors, desc: 'Cortadas pendientes de despacho' },
          { label: 'En Taller', value: enConfeccion.length, color: '#80082E', bg: 'linear-gradient(135deg, #fdf2f8 0%, #fce7f3 100%)', icon: Factory, desc: 'Órdenes en proceso de costura' },
          { label: 'Terminadas', value: terminadas.length, color: '#059669', bg: 'linear-gradient(135deg, #ecfdf5 0%, #d1fae5 100%)', icon: CheckCircle, desc: 'Recibidas del taller' }
        ].map((k, i) => (
          <div key={i} className="card" style={{
            padding: '1.5rem 1.75rem',
            display: 'flex',
            alignItems: 'center',
            gap: '1.35rem',
            background: breiner2 ? k.bg : 'white',
            border: breiner2 ? `2px solid ${k.color}55` : `1px solid ${k.color}25`,
            borderRadius: '18px',
            boxShadow: breiner2 ? `0 8px 22px -6px ${k.color}30` : 'var(--shadow-sm)',
            position: 'relative',
            overflow: 'hidden'
          }}>
            <div style={{
              width: '60px',
              height: '60px',
              backgroundColor: breiner2 ? k.color : `${k.color}15`,
              color: breiner2 ? 'white' : k.color,
              borderRadius: '16px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
              boxShadow: breiner2 ? `0 8px 18px ${k.color}45` : 'none'
            }}>
              <k.icon size={30} />
            </div>
            <div style={{ flex: 1 }}>
              <p style={{ fontSize: '0.74rem', fontWeight: '800', color: '#475569', textTransform: 'uppercase', letterSpacing: '0.05em', margin: 0 }}>{k.label}</p>
              <h3 style={{ fontSize: '2.35rem', fontWeight: '950', margin: '0.15rem 0', color: k.color, lineHeight: 1.05 }}>{k.value}</h3>
              <p style={{ fontSize: '0.72rem', fontWeight: '600', color: '#64748b', margin: 0 }}>{k.desc}</p>
            </div>
          </div>
        ))}
      </div>

      {/* ── Cortadas list ── */}
      {totalCortadasCount > 0 && (
        <div className="card" style={{ padding: 0, border: '1px solid #fef3c7', borderRadius: '16px', overflow: 'hidden' }}>
          <div style={{ padding: '1rem 1.5rem', backgroundColor: '#fef3c7', borderBottom: '1px solid #fde68a', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem' }}>
            <h3 style={{ fontSize: '0.85rem', fontWeight: '900', color: '#92400e', margin: 0, textTransform: 'uppercase' }}>
              Órdenes listas para iniciar Confección ({totalCortadasCount})
            </h3>
            <button
              onClick={() => {
                setSelectedCompositeOrderIds([]);
                setCompositeWorkshopId('');
                setShowCompositeModal(true);
              }}
              style={{
                backgroundColor: '#7c3aed', color: 'white', border: 'none', borderRadius: '8px',
                padding: '0.5rem 1rem', fontSize: '0.78rem', fontWeight: 800, cursor: 'pointer',
                display: 'flex', alignItems: 'center', gap: '0.4rem', boxShadow: '0 2px 8px rgba(124, 58, 237, 0.25)'
              }}
            >
              🧩 Armar Prenda Compuesta (Varias Telas)
            </button>
          </div>
          
          {/* Barra de Filtro para Cortadas */}
          <div style={{ padding: '0.75rem 1.5rem', backgroundColor: '#fffbeb', borderBottom: '1px solid #fde68a', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <Search size={14} style={{ color: '#b45309' }} />
            <input
              type="text"
              placeholder="Filtrar órdenes listas por código, cliente o tela..."
              value={searchCortadas}
              onChange={e => setSearchCortadas(e.target.value)}
              style={{
                flex: 1,
                border: 'none',
                backgroundColor: 'transparent',
                fontSize: '0.8rem',
                color: '#b45309',
                outline: 'none',
              }}
            />
            {searchCortadas && (
              <button
                onClick={() => setSearchCortadas('')}
                style={{ border: 'none', backgroundColor: 'transparent', color: '#b45309', cursor: 'pointer' }}
              >
                <X size={14} />
              </button>
            )}
          </div>

          <div style={{ display: 'flex', flexDirection: 'column' }}>
            {cortadas.length === 0 ? (
              <div style={{ padding: '1.5rem', textAlign: 'center', color: '#b45309', fontSize: '0.85rem' }}>
                No se encontraron órdenes que coincidan con la búsqueda.
              </div>
            ) : (
              <>
                {cortadas.slice(cortadasPage * 10, (cortadasPage + 1) * 10).map(order => (
                  <div key={order.id} style={{
                    padding: '1rem 1.5rem', borderBottom: '1px solid #fef3c7',
                    display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                    backgroundColor: order.internal_code?.startsWith('CMP-P-') ? '#f0fdf4' : order.internal_code?.startsWith('CMP-S-') ? '#fffbeb' : 'white'
                  }}>
                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.2rem', flexWrap: 'wrap' }}>
                         <span style={{ fontWeight: '900', color: '#0f172a' }}>OC-{order.internal_code}</span>
                        <span style={{ fontSize: '0.65rem', backgroundColor: '#fef3c7', color: '#92400e', padding: '0.15rem 0.4rem', borderRadius: '4px', fontWeight: '700' }}>CORTADO</span>
                        {order.internal_code?.startsWith('CMP-P-') && (
                          <span style={{ fontSize: '0.68rem', fontWeight: '900', color: '#15803d', backgroundColor: '#dcfce7', padding: '0.15rem 0.5rem', borderRadius: '6px', border: '1px solid #86efac' }}>
                            ⭐ Prenda Compuesta · Tela Primaria (Padre)
                          </span>
                        )}
                        {order.internal_code?.startsWith('CMP-S-') && (
                          <div style={{ display: 'inline-flex', gap: '0.3rem', alignItems: 'center' }}>
                            <span style={{ fontSize: '0.68rem', fontWeight: '900', color: '#b45309', backgroundColor: '#fef3c7', padding: '0.15rem 0.5rem', borderRadius: '6px', border: '1px solid #fde68a' }}>
                              🎨 Prenda Compuesta · Tela Secundaria (Hijo)
                            </span>
                            {order.parent_primary_code && (
                              <span style={{ fontSize: '0.68rem', fontWeight: '800', color: '#1d4ed8', backgroundColor: '#eff6ff', padding: '0.1rem 0.4rem', borderRadius: '4px', border: '1px solid #bfdbfe' }}>
                                🔗 Hija de: {order.parent_primary_code}
                              </span>
                            )}
                          </div>
                        )}
                      </div>
                      <span style={{ fontSize: '0.75rem', color: '#64748b' }}>{order.client_name} · {order.fabrics?.nombre_tela} · <strong>{getTotalPrendas(order)} prendas</strong></span>

                      {/* Desglose Informativo de Órdenes Hijas que se Arrastran */}
                      {(() => {
                        const parentCode = order.internal_code || '';
                        const isParent = order.is_composite || parentCode.startsWith('CMP-P-') || parentCode.startsWith('CMP-');
                        if (!isParent && !order.parent_primary_code) return null;

                        const cleanParent = parentCode.replace(/^(CMP-P-|CMP-S-[^-]+-|CMP-S-|CMP-|OC-)/i, '').trim();

                        // Buscar hijas por parent_primary_code exacto, o por prefijo de código interno o consecutivos vinculados
                        const childOrders = orders.filter(o => {
                          if (o.id === order.id) return false;
                          const childParentCode = (o.parent_primary_code || '').trim();
                          const childInternalCode = (o.internal_code || '').trim();
                          
                          const matchExplicit = childParentCode && (
                            childParentCode === parentCode ||
                            childParentCode === `CMP-P-${cleanParent}` ||
                            childParentCode === `OC-${cleanParent}` ||
                            childParentCode.replace(/^(CMP-P-|OC-)/i, '') === cleanParent
                          );

                          const matchPrefix = childInternalCode.startsWith(`CMP-S-${cleanParent}`);

                          return (o.status === 'Cortado' || o.status === 'En Confección') && (matchExplicit || matchPrefix);
                        });

                        if (childOrders.length === 0) {
                          if (parentCode.startsWith('CMP-P-')) {
                            return (
                              <div style={{ marginTop: '0.4rem', padding: '0.35rem 0.65rem', backgroundColor: '#fef2f2', borderRadius: '8px', border: '1px solid #fecdd3' }}>
                                <span style={{ fontSize: '0.68rem', fontWeight: '900', color: '#991b1b' }}>
                                  ⚠️ Prenda Compuesta Padre: No se encontraron órdenes hijas creadas o en estado Cortado.
                                </span>
                              </div>
                            );
                          }
                          return null;
                        }

                        return (
                          <div style={{ marginTop: '0.45rem', padding: '0.5rem 0.75rem', backgroundColor: '#ecfdf5', borderRadius: '10px', border: '1.5px solid #6ee7b7', boxShadow: '0 2px 4px rgba(0,0,0,0.03)', display: 'flex', flexDirection: 'column', gap: '0.3rem' }}>
                            <span style={{ fontSize: '0.72rem', fontWeight: '950', color: '#047857', display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                              🔗 ÓRDENES HIJAS (TELAS COMPLEMENTARIAS) QUE SE ARRASTRAN AUTOMÁTICAMENTE ({childOrders.length}):
                            </span>
                            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem' }}>
                              {childOrders.map(ch => (
                                <span key={ch.id} style={{ fontSize: '0.7rem', fontWeight: '850', backgroundColor: '#ffffff', color: '#065f46', padding: '0.2rem 0.6rem', borderRadius: '6px', border: '1px solid #a7f3d0', boxShadow: '0 1px 2px rgba(0,0,0,0.05)' }}>
                                  🎨 OC-{ch.internal_code} — {ch.fabrics?.nombre_tela || 'Tela Secund.'} ({getTotalPrendas(ch)} uds)
                                </span>
                              ))}
                            </div>
                          </div>
                        );
                      })()}
                    </div>
                    <button
                      className="btn btn-primary"
                      onClick={() => openWizard(order)}
                      style={{ backgroundColor: '#7c3aed', borderColor: '#7c3aed', padding: '0.6rem 1.25rem', fontSize: '0.8rem', fontWeight: '800', display: 'flex', alignItems: 'center', gap: '0.5rem' }}
                    >
                      <ArrowRight size={15} />
                      Iniciar Confección
                    </button>
                  </div>
                ))}
                {cortadas.length > 10 && (
                  <div style={{ padding: '0.75rem 1.5rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center', backgroundColor: '#fffbeb', borderTop: '1px solid #fef3c7' }}>
                    <span style={{ fontSize: '0.75rem', color: '#b45309', fontWeight: '600' }}>
                      Mostrando {cortadasPage * 10 + 1} - {Math.min((cortadasPage + 1) * 10, cortadas.length)} de {cortadas.length} órdenes cortadas
                    </span>
                    <div style={{ display: 'flex', gap: '0.5rem' }}>
                      <button
                        onClick={() => setCortadasPage(p => Math.max(0, p - 1))}
                        disabled={cortadasPage === 0}
                        style={{ padding: '0.35rem 0.75rem', borderRadius: '6px', border: '1px solid #fcd34d', backgroundColor: cortadasPage === 0 ? '#fef3c7' : 'white', color: '#92400e', cursor: cortadasPage === 0 ? 'not-allowed' : 'pointer', fontSize: '0.75rem', fontWeight: '700' }}
                      >
                        Anterior
                      </button>
                      <span style={{ fontSize: '0.75rem', fontWeight: '700', color: '#92400e', display: 'flex', alignItems: 'center', padding: '0 0.25rem' }}>
                        Pág. {cortadasPage + 1} de {Math.ceil(cortadas.length / 10)}
                      </span>
                      <button
                        onClick={() => setCortadasPage(p => Math.min(Math.ceil(cortadas.length / 10) - 1, p + 1))}
                        disabled={(cortadasPage + 1) * 10 >= cortadas.length}
                        style={{ padding: '0.35rem 0.75rem', borderRadius: '6px', border: '1px solid #fcd34d', backgroundColor: (cortadasPage + 1) * 10 >= cortadas.length ? '#fef3c7' : 'white', color: '#92400e', cursor: (cortadasPage + 1) * 10 >= cortadas.length ? 'not-allowed' : 'pointer', fontSize: '0.75rem', fontWeight: '700' }}
                      >
                        Siguiente
                      </button>
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      )}

      {/* ── En Confección / Terminadas list ── */}
      <div className="card" style={{ padding: 0, borderRadius: '16px', overflow: 'hidden' }}>
        <div style={{ padding: '1.25rem 1.5rem', backgroundColor: '#f8fafc', borderBottom: '1px solid var(--border)', display: 'flex', justifyContent: 'space-between', gap: '1rem', flexWrap: 'wrap' }}>
          <div style={{ position: 'relative', flex: 1, minWidth: '200px' }}>
            <Search size={16} style={{ position: 'absolute', left: '0.875rem', top: '50%', transform: 'translateY(-50%)', color: '#94a3b8' }} />
            <input
              type="text"
              placeholder="Buscar por código o cliente..."
              value={search}
              onChange={e => setSearch(e.target.value)}
              style={{ width: '100%', padding: '0.65rem 1rem 0.65rem 2.5rem', borderRadius: '10px', border: '1.5px solid var(--border)', fontSize: '0.85rem' }}
            />
          </div>
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            {['all', 'Enviado a Taller', 'En Confección', 'Terminada', 'Enviada', 'Devuelta por Taller'].map(s => (
              <button key={s} onClick={() => setFilterStatus(s)} className="btn" style={{
                fontSize: '0.72rem', fontWeight: '700', padding: '0.5rem 0.875rem',
                backgroundColor: filterStatus === s ? '#7c3aed' : 'white',
                color: filterStatus === s ? 'white' : 'var(--text)',
                border: '1px solid var(--border)', borderRadius: '8px'
              }}>{s === 'all' ? 'Todas' : s === 'Enviado a Taller' ? '📩 Por Recibir' : s === 'Devuelta por Taller' ? '🛑 Devueltas' : s}</button>
            ))}
          </div>
        </div>

        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse' }}>
            <thead>
              <tr style={{ backgroundColor: '#f8fafc', borderBottom: '2px solid var(--border)' }}>
                {['Orden', 'Cliente / Tela', 'Prendas', 'Taller', 'Fechas', 'Estado', 'Opciones', 'Acción'].map(h => (
                  <th key={h} style={{ padding: '0.875rem 1.25rem', fontSize: '0.68rem', fontWeight: '900', color: '#64748b', textTransform: 'uppercase', textAlign: h === 'Acción' ? 'right' : 'left' }}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={7} style={{ padding: '4rem', textAlign: 'center' }}><Loader2 className="animate-spin" size={28} style={{ margin: 'auto', color: '#7c3aed' }} /></td></tr>
              ) : paginatedTableOrders.length === 0 ? (
                <tr><td colSpan={7} style={{ padding: '4rem', textAlign: 'center', color: '#94a3b8', fontSize: '0.875rem' }}>No hay órdenes en este estado.</td></tr>
                            ) : paginatedTableOrders.map(so => {
                const statusColor = so.status === 'Enviado a Taller' ? { bg: '#fff7ed', color: '#ea580c' }
                  : so.status === 'En Confección' ? { bg: '#eff6ff', color: '#2563eb' }
                  : so.status === 'Terminada' ? { bg: '#f0fdf4', color: '#16a34a' }
                  : so.status === 'Devuelta por Taller' ? { bg: '#fee2e2', color: '#b91c1c' }
                  : { bg: '#f5f3ff', color: '#7c3aed' };
                return (
                  <tr key={so.id} style={{ borderBottom: '1px solid var(--border)' }}>
                    <td 
                      onClick={() => {
                        const pOrder = so.parent_order || orders.find(o => o.id === so.parent_order_id);
                        if (pOrder) {
                          handleOpenPrintModal(pOrder, so.id);
                        } else {
                          alert('No se encontró la orden base para este lote');
                        }
                      }}
                      style={{ 
                        padding: '1rem 1.25rem', 
                        fontWeight: '900', 
                        color: '#7c3aed', 
                        fontSize: '0.9rem',
                        cursor: 'pointer',
                        textDecoration: 'underline'
                      }}
                    >
                      <div>{so.confeccion_code || '—'}</div>
                      {so.parent_order?.internal_code?.startsWith('CMP-P-') && (
                        <div style={{ fontSize: '0.65rem', fontWeight: '900', color: '#15803d', backgroundColor: '#dcfce7', padding: '0.1rem 0.4rem', borderRadius: '4px', border: '1px solid #86efac', marginTop: '0.2rem', textDecoration: 'none', display: 'inline-block' }}>
                          ⭐ Padre (Tela Primaria)
                        </div>
                      )}
                      {so.parent_order?.internal_code?.startsWith('CMP-S-') && (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.15rem', marginTop: '0.2rem', textDecoration: 'none' }}>
                          <span style={{ fontSize: '0.65rem', fontWeight: '900', color: '#b45309', backgroundColor: '#fef3c7', padding: '0.1rem 0.4rem', borderRadius: '4px', border: '1px solid #fde68a', display: 'inline-block' }}>
                            🎨 Hijo (Tela Secundaria)
                          </span>
                          {so.parent_order?.parent_primary_code && (
                            <span style={{ fontSize: '0.64rem', fontWeight: '800', color: '#1d4ed8', backgroundColor: '#eff6ff', padding: '0.1rem 0.35rem', borderRadius: '4px', border: '1px solid #bfdbfe', display: 'inline-block' }}>
                              🔗 Hija de: {so.parent_order.parent_primary_code}
                            </span>
                          )}
                        </div>
                      )}
                    </td>
                    <td style={{ padding: '1rem 1.25rem' }}>
                      <div style={{ fontWeight: '700', fontSize: '0.85rem', color: '#0f172a' }}>{so.parent_order?.client_name || '—'}</div>
                      <div style={{ fontSize: '0.72rem', color: '#64748b' }}>
                        Ref: {so.products?.nombre_producto || '—'} | Tela: {so.parent_order?.fabrics?.nombre_tela || '—'}
                      </div>
                      
                      {/* Desglose Informativo de Órdenes Hijas Asociadas al mismo Lote */}
                      {so.parent_order?.internal_code?.startsWith('CMP-P-') && (() => {
                        const parentCode = so.parent_order.internal_code || '';
                        const cleanParent = parentCode.replace(/^CMP-P-/i, '').replace(/^OC-/i, '').trim();
                        const linkedChildren = sewingOrders.filter(otherSo => {
                          if (otherSo.id === so.id) return false;
                          const otherParent = otherSo.parent_order || {};
                          const otherInternal = (otherParent.internal_code || otherSo.confeccion_code || '').trim();

                          return otherInternal.startsWith(`CMP-S-${cleanParent}`);
                        });

                        if (linkedChildren.length === 0) return null;

                        return (
                          <div style={{ marginTop: '0.4rem', padding: '0.35rem 0.6rem', backgroundColor: '#ecfdf5', borderRadius: '8px', border: '1px solid #a7f3d0', display: 'flex', flexDirection: 'column', gap: '0.2rem' }}>
                            <span style={{ fontSize: '0.66rem', fontWeight: '900', color: '#065f46' }}>
                              🔗 Telas Secundarias / Órdenes Hijas Arrastradas ({linkedChildren.length}):
                            </span>
                            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.25rem' }}>
                              {linkedChildren.map(chSo => (
                                <span key={chSo.id} style={{ fontSize: '0.64rem', fontWeight: '800', backgroundColor: '#ffffff', color: '#047857', padding: '0.1rem 0.45rem', borderRadius: '4px', border: '1px solid #6ee7b7' }}>
                                  🎨 {chSo.confeccion_code || chSo.parent_order?.internal_code} ({chSo.parent_order?.fabrics?.nombre_tela || 'Tela Secund.'})
                                </span>
                              ))}
                            </div>
                          </div>
                        );
                      })()}
                    </td>
                    <td style={{ padding: '1rem 1.25rem' }}>
                      <>
                        <span style={{ fontWeight: '800', fontSize: '0.9rem' }}>{getSewingOrderTotalUnits(so)}</span>
                        <span style={{ fontSize: '0.7rem', color: '#94a3b8', marginLeft: '0.25rem' }}>uds</span>
                      </>
                    </td>
                    <td style={{ padding: '1rem 1.25rem' }}>
                      <div style={{ fontWeight: '700', fontSize: '0.82rem' }}>{so.workshops?.nombre_taller || '—'}</div>
                      <div style={{ fontSize: '0.72rem', color: '#64748b' }}>{so.workshops?.responsable || '—'}</div>
                      {so.status === 'Devuelta por Taller' && (
                        <div style={{ fontSize: '0.7rem', color: '#b91c1c', fontWeight: '800', marginTop: '0.25rem', padding: '0.2rem 0.4rem', backgroundColor: '#fef2f2', border: '1px solid #fca5a5', borderRadius: '4px', maxWidth: '200px', wordBreak: 'break-word' }}>
                          ⚠️ {so.workshop_notes || 'Devuelta por taller'}
                        </div>
                      )}
                    </td>
                    <td style={{ padding: '1rem 1.25rem' }}>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.15rem', fontSize: '0.72rem' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.25rem', color: '#475569' }}>
                          <span style={{ fontWeight: '600', color: '#94a3b8' }}>Enviada:</span>
                          <span style={{ fontWeight: '700' }}>{so.created_at ? new Date(so.created_at).toLocaleDateString('es-ES') : '—'}</span>
                        </div>
                      </div>
                    </td>
                    <td style={{ padding: '1rem 1.25rem' }}>
                      <span style={{ padding: '0.3rem 0.75rem', borderRadius: '999px', fontSize: '0.65rem', fontWeight: '800', backgroundColor: statusColor.bg, color: statusColor.color }}>
                        {so.status.toUpperCase()}
                      </span>
                    </td>
                    {/* Opciones: checkboxes por orden */}
                    <td style={{ padding: '0.75rem 1.25rem' }}>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
                        {[  
                          { field: 'tarifa_especial' as const, label: '💲 Precio Especial', color: '#7c3aed' },
                          { field: 'empaque' as const, label: '📦 Empaque', color: '#10b981' },
                          { field: 'lavanderia' as const, label: '🧺 Lavandería', color: '#0ea5e9' },
                        ].map(({ field, label, color }) => (
                          <label key={field} style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', cursor: 'pointer', userSelect: 'none' }}>
                            <input
                              type="checkbox"
                              checked={!!so[field]}
                              onChange={() => handleToggleSewingOrderFlag(so.id, field, !!so[field])}
                              style={{ width: '14px', height: '14px', accentColor: color, cursor: 'pointer' }}
                            />
                            <span style={{ fontSize: '0.68rem', fontWeight: '700', color: so[field] ? color : '#94a3b8', transition: 'color 0.15s' }}>{label}</span>
                          </label>
                        ))}
                      </div>
                    </td>
                    <td style={{ padding: '1rem 1.25rem', textAlign: 'right' }}>
                      <div style={{ display: 'flex', gap: '0.5rem', justifyContent: 'flex-end', alignItems: 'center', flexWrap: 'wrap' }}>
                        {/* 1. Botón Ficha (Icono Circular) */}
                        {(() => {
                          const prodObj = products.find(p => String(p.id) === String(so.product_id));
                          const catObj = prodObj ? categoriesMaster.find(c => String(c.id) === String(prodObj.category_id)) : null;
                          const fichaUrl = catObj?.ficha_tecnica_url;
                          return (
                            <button
                              style={{ 
                                width: '36px',
                                height: '36px',
                                borderRadius: '50%',
                                backgroundColor: '#f8fafc',
                                border: '1px solid #cbd5e1',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                cursor: 'pointer',
                                boxShadow: '0 2px 4px rgba(0,0,0,0.05)',
                                transition: 'all 0.2s',
                                fontSize: '1rem'
                              }}
                              onClick={() => {
                                if (fichaUrl) {
                                  window.open(fichaUrl, '_blank');
                                } else {
                                  alert('Este producto no tiene una ficha técnica configurada en su categoría.');
                                }
                              }}
                              title={fichaUrl ? "Ver Ficha Técnica" : "Sin Ficha Técnica"}
                              onMouseEnter={e => {
                                e.currentTarget.style.backgroundColor = '#e2e8f0';
                                e.currentTarget.style.transform = 'scale(1.05)';
                              }}
                              onMouseLeave={e => {
                                e.currentTarget.style.backgroundColor = '#f8fafc';
                                e.currentTarget.style.transform = 'scale(1)';
                              }}
                            >
                              📄
                            </button>
                          );
                        })()}

                        {/* 2. Botón Ver Orden (Icono Circular) */}
                        {so.parent_order && (
                          <button
                            style={{ 
                              width: '36px',
                              height: '36px',
                              borderRadius: '50%',
                              backgroundColor: '#f8fafc',
                              border: '1px solid #cbd5e1',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              cursor: 'pointer',
                              boxShadow: '0 2px 4px rgba(0,0,0,0.05)',
                              transition: 'all 0.2s',
                              fontSize: '1rem'
                            }}
                            onClick={() => handleOpenPrintModal(so.parent_order, so.id)}
                            title="Ver Detalle de la Orden"
                            onMouseEnter={e => {
                              e.currentTarget.style.backgroundColor = '#e2e8f0';
                              e.currentTarget.style.transform = 'scale(1.05)';
                            }}
                            onMouseLeave={e => {
                              e.currentTarget.style.backgroundColor = '#f8fafc';
                              e.currentTarget.style.transform = 'scale(1)';
                            }}
                          >
                            👁️
                          </button>
                        )}

                        {/* 3. Botón Revertir a Cortado (SuperAdministrador) */}
                        {isSuperAdmin && (so.status === 'En Confección' || so.status === 'Enviado a Taller' || so.status === 'Devuelta por Taller') && (
                          <button
                            style={{ 
                              padding: '0.4rem 0.75rem',
                              borderRadius: '8px',
                              backgroundColor: '#fff1f2',
                              color: '#e11d48',
                              border: '1px solid #fecdd3',
                              fontSize: '0.72rem',
                              fontWeight: '800',
                              cursor: 'pointer',
                              display: 'flex',
                              alignItems: 'center',
                              gap: '0.3rem',
                              boxShadow: '0 1px 2px rgba(0,0,0,0.05)',
                              transition: 'all 0.2s',
                              whiteSpace: 'nowrap'
                            }}
                            onClick={() => handleRollbackToCortado(so)}
                            title="Revertir orden al paso anterior (Cortado)"
                            onMouseEnter={e => {
                              e.currentTarget.style.backgroundColor = '#ffe4e6';
                              e.currentTarget.style.transform = 'scale(1.03)';
                            }}
                            onMouseLeave={e => {
                              e.currentTarget.style.backgroundColor = '#fff1f2';
                              e.currentTarget.style.transform = 'scale(1)';
                            }}
                          >
                            <RotateCcw size={13} /> Revertir a Cortado
                          </button>
                        )}

                        {/* 4. Botones Aceptar / Rechazar Confección cuando está 'Enviado a Taller' */}
                        {so.status === 'Enviado a Taller' && (
                          <div style={{ display: 'flex', gap: '0.4rem' }}>
                            <button
                              onClick={() => handleAcceptByWorkshop(so)}
                              style={{
                                padding: '0.4rem 0.75rem',
                                borderRadius: '8px',
                                backgroundColor: '#16a34a',
                                color: 'white',
                                border: 'none',
                                fontSize: '0.72rem',
                                fontWeight: '900',
                                cursor: 'pointer',
                                boxShadow: '0 2px 4px rgba(22,163,74,0.2)',
                                transition: 'all 0.2s',
                                whiteSpace: 'nowrap',
                                display: 'flex',
                                alignItems: 'center',
                                gap: '0.25rem'
                              }}
                              title="Aceptar orden para iniciar confección"
                            >
                              <CheckCircle size={13} /> Aceptar Taller
                            </button>
                            <button
                              onClick={() => {
                                setRejectingOrder(so);
                                setRejectReason('');
                                setShowRejectModal(true);
                              }}
                              style={{
                                padding: '0.4rem 0.75rem',
                                borderRadius: '8px',
                                backgroundColor: '#dc2626',
                                color: 'white',
                                border: 'none',
                                fontSize: '0.72rem',
                                fontWeight: '900',
                                cursor: 'pointer',
                                boxShadow: '0 2px 4px rgba(220,38,38,0.2)',
                                transition: 'all 0.2s',
                                whiteSpace: 'nowrap',
                                display: 'flex',
                                alignItems: 'center',
                                gap: '0.25rem'
                              }}
                              title="Rechazar orden y devolver a administración"
                            >
                              <X size={13} /> Rechazar
                            </button>
                          </div>
                        )}

                        {so.status === 'Devuelta por Taller' && (
                          <button
                            style={{ 
                              padding: '0.4rem 0.85rem',
                              borderRadius: '8px',
                              backgroundColor: '#dc2626',
                              color: 'white',
                              border: 'none',
                              fontSize: '0.72rem',
                              fontWeight: '900',
                              cursor: 'pointer',
                              boxShadow: '0 2px 4px rgba(220,38,38,0.2)',
                              transition: 'all 0.2s',
                              whiteSpace: 'nowrap'
                            }}
                            onClick={() => {
                              setSelectedOrderForReassign(so);
                              setReassignWorkshopId(so.workshop_id || '');
                              setReassignNotes('');
                              setShowReassignModal(true);
                            }}
                            title="Reasignar a otro taller satélite"
                            onMouseEnter={e => {
                              e.currentTarget.style.backgroundColor = '#b91c1c';
                              e.currentTarget.style.transform = 'scale(1.03)';
                            }}
                            onMouseLeave={e => {
                              e.currentTarget.style.backgroundColor = '#dc2626';
                              e.currentTarget.style.transform = 'scale(1)';
                            }}
                          >
                            🔄 Reasignar Taller
                          </button>
                        )}

                        {so.status === 'Enviado a Calidad' && (
                          <span style={{
                            padding: '0.4rem 0.75rem',
                            borderRadius: '8px',
                            fontSize: '0.7rem',
                            fontWeight: '800',
                            backgroundColor: '#fef3c7',
                            color: '#d97706',
                            border: '1px solid #fcd34d',
                            whiteSpace: 'nowrap'
                          }}>
                            En Calidad
                          </span>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Controles de Paginación */}
        {totalPages > 1 && (
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '1rem 1.5rem', backgroundColor: '#f8fafc', borderTop: '1px solid var(--border)' }}>
            <span style={{ fontSize: '0.75rem', color: '#64748b', fontWeight: '700' }}>
              Mostrando página <strong>{currentPage}</strong> de {totalPages} ({totalItems} órdenes en total)
            </span>
            <div style={{ display: 'flex', gap: '0.5rem' }}>
              <button
                onClick={() => setCurrentPage(prev => Math.max(prev - 1, 1))}
                disabled={currentPage === 1}
                className="btn"
                style={{
                  fontSize: '0.72rem', fontWeight: '800', padding: '0.4rem 0.8rem',
                  backgroundColor: 'white', color: currentPage === 1 ? '#cbd5e1' : '#4f46e5',
                  border: '1px solid #e2e8f0', borderRadius: '6px', cursor: currentPage === 1 ? 'not-allowed' : 'pointer'
                }}
              >
                Anterior
              </button>
              <button
                onClick={() => setCurrentPage(prev => Math.min(prev + 1, totalPages))}
                disabled={currentPage === totalPages}
                className="btn"
                style={{
                  fontSize: '0.72rem', fontWeight: '800', padding: '0.4rem 0.8rem',
                  backgroundColor: 'white', color: currentPage === totalPages ? '#cbd5e1' : '#4f46e5',
                  border: '1px solid #e2e8f0', borderRadius: '6px', cursor: currentPage === totalPages ? 'not-allowed' : 'pointer'
                }}
              >
                Siguiente
              </button>
            </div>
          </div>
        )}
      </div>

      {/* ── WIZARD MODAL ── */}
      {selectedOrder && (
        <div style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(15,23,42,0.85)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000, backdropFilter: 'blur(8px)', padding: '1rem' }}>
          <div className="card" style={{ width: '100%', maxWidth: '780px', padding: 0, maxHeight: '95vh', display: 'flex', flexDirection: 'column', borderRadius: '20px', overflow: 'hidden' }}>

            {/* Modal header */}
            <div style={{ padding: '1.5rem 2rem', background: 'linear-gradient(135deg, #7c3aed 0%, #4f46e5 100%)', color: 'white', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div>
                <p style={{ fontSize: '0.65rem', fontWeight: '800', opacity: 0.8, textTransform: 'uppercase', letterSpacing: '0.1em' }}>Proceso de Confección</p>
                <h2 style={{ fontSize: '1.25rem', fontWeight: '950', color: 'white', margin: '0.25rem 0 0' }}>OC-{selectedOrder.internal_code} — {getTotalPrendas(selectedOrder)} prendas cortadas</h2>
              </div>
              <button onClick={() => setSelectedOrder(null)} style={{ background: 'rgba(255,255,255,0.15)', border: 'none', color: 'white', cursor: 'pointer', borderRadius: '8px', padding: '0.5rem' }}>
                <X size={20} />
              </button>
            </div>

            {/* Banner Informativo de Órdenes Hijas que se Arrastran */}
            {(() => {
              const parentCode = selectedOrder.internal_code || '';
              const isParent = selectedOrder.is_composite || parentCode.startsWith('CMP-P-') || parentCode.startsWith('CMP-');
              if (!isParent && !selectedOrder.parent_primary_code) return null;

              const cleanParent = parentCode.replace(/^(CMP-P-|CMP-S-[^-]+-|CMP-S-|CMP-|OC-)/i, '').trim();

              const childOrders = orders.filter(o => {
                if (o.id === selectedOrder.id) return false;
                const childParentCode = (o.parent_primary_code || '').trim();
                const childInternalCode = (o.internal_code || '').trim();

                const matchExplicit = childParentCode && (
                  childParentCode === parentCode ||
                  childParentCode === `CMP-P-${cleanParent}` ||
                  childParentCode === `OC-${cleanParent}` ||
                  childParentCode.replace(/^(CMP-P-|OC-)/i, '') === cleanParent
                );

                const matchPrefix = childInternalCode.startsWith(`CMP-S-${cleanParent}`);
                return (o.status === 'Cortado' || o.status === 'En Confección') && (matchExplicit || matchPrefix);
              });

              if (childOrders.length === 0) return null;

              return (
                <div style={{ padding: '0.9rem 2rem', backgroundColor: '#ecfdf5', borderBottom: '1.5px solid #a7f3d0', display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
                  <span style={{ fontSize: '0.78rem', fontWeight: '950', color: '#047857', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                    ✨ ATENCIÓN: Esta Orden Padre arrastrará automáticamente {childOrders.length} orden(es) hija(s) al taller seleccionado:
                  </span>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem' }}>
                    {childOrders.map(ch => (
                      <span key={ch.id} style={{ fontSize: '0.72rem', fontWeight: '850', backgroundColor: '#ffffff', color: '#065f46', padding: '0.25rem 0.65rem', borderRadius: '6px', border: '1px solid #6ee7b7', boxShadow: '0 1px 3px rgba(0,0,0,0.05)' }}>
                        🎨 OC-{ch.internal_code} — Tela: {ch.fabrics?.nombre_tela || 'Secundaria'} ({getTotalPrendas(ch)} uds)
                      </span>
                    ))}
                  </div>
                </div>
              );
            })()}

            {/* Step indicator */}
            <div style={{ padding: '1.25rem 2rem', backgroundColor: '#f8fafc', borderBottom: '1px solid #e2e8f0', display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
              {stageConfig.map((s, i) => {
                const done = i < stageIndex;
                const active = i === stageIndex;
                return (
                  <div key={s.id} style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flex: i < 2 ? 1 : 'none' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                      <div style={{
                        width: '28px', height: '28px', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0,
                        backgroundColor: done ? '#10b981' : active ? '#7c3aed' : '#e2e8f0',
                        color: done || active ? 'white' : '#94a3b8',
                        fontSize: '0.75rem', fontWeight: '900',
                        boxShadow: active ? '0 0 0 4px #7c3aed25' : 'none'
                      }}>
                        {done ? <CheckCircle size={14} /> : i + 1}
                      </div>
                      <span style={{ fontSize: '0.7rem', fontWeight: active ? '900' : '600', color: active ? '#7c3aed' : done ? '#10b981' : '#94a3b8', whiteSpace: 'nowrap' }}>
                        {s.label}
                      </span>
                    </div>
                    {i < 2 && <div style={{ flex: 1, height: '2px', backgroundColor: done ? '#10b981' : '#e2e8f0', borderRadius: '2px', minWidth: '20px' }} />}
                  </div>
                );
              })}
            </div>

            {/* Stage content */}
            <div style={{ flex: 1, overflowY: 'auto', padding: '2rem' }}>

              {/* ── STAGE 1: Matriz de Corte Final (Transpuesta & Informativo) ── */}
              {currentStage === 'matriz_corte' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
                  <div style={{ padding: '1.25rem', backgroundColor: '#f5f3ff', borderRadius: '12px', border: '1.5px solid #ddd6fe' }}>
                    <h3 style={{ fontSize: '0.85rem', fontWeight: '900', color: '#4c1d95', margin: '0 0 0.5rem' }}>Matriz de Corte Final</h3>
                    <p style={{ fontSize: '0.75rem', color: '#6d28d9', margin: '0 0 1rem' }}>
                      Unidades reales obtenidas del corte (no proyectado).
                    </p>

                    {colorRows.length > 0 ? (
                      <div style={{ overflowX: 'auto', backgroundColor: 'white', borderRadius: '8px', border: '1px solid #ddd6fe', padding: '0.5rem' }}>
                        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.78rem' }}>
                          <thead>
                            {/* Fila única: Solo nombre de referencia */}
                            <tr style={{ backgroundColor: '#f8fafc', borderBottom: '2px solid #cbd5e1' }}>
                              <th style={{ padding: '0.6rem', textAlign: 'left', fontWeight: '900', color: '#475569', borderBottom: '2px solid #cbd5e1' }}>Tela</th>
                              <th style={{ padding: '0.6rem', textAlign: 'center', fontWeight: '900', color: '#475569', borderBottom: '2px solid #cbd5e1' }}>Kilos</th>
                              {orderCategories.map((cat: any) => (
                                <th key={cat.id} style={{ padding: '0.6rem', textAlign: 'center', fontWeight: '950', color: '#1e1b4b', borderLeft: '2px solid #cbd5e1', borderBottom: '2px solid #7c3aed', backgroundColor: '#faf5ff' }}>
                                  {cat.categoria}
                                </th>
                              ))}
                              <th style={{ padding: '0.6rem', textAlign: 'center', fontWeight: '950', color: '#475569', backgroundColor: '#f1f5f9', borderBottom: '2px solid #cbd5e1' }}>Total</th>
                            </tr>
                          </thead>
                          <tbody>
                            {/* Fila de Ratios / Marcación de Trazos */}
                            <tr style={{ backgroundColor: '#fdf4ff', fontWeight: '700', borderBottom: '2px solid #ddd6fe' }}>
                              <td style={{ padding: '0.6rem', fontWeight: '900', color: '#701a75' }}>Marcación (Molds)</td>
                              <td style={{ padding: '0.6rem', textAlign: 'center', color: '#a21caf' }}>—</td>
                              {orderCategories.map((cat: any) => {
                                const catTotal = (categorySizes[cat.id] || []).reduce((sum, sz) => sum + (categoryRatios[`${cat.id}_${sz}`] || 0), 0);
                                return (
                                  <td key={`ratio_${cat.id}`} style={{ padding: '0.5rem', textAlign: 'center', borderLeft: '2px solid #cbd5e1', color: '#701a75', fontWeight: '900' }}>
                                    {catTotal}
                                  </td>
                                );
                              })}
                              <td style={{ padding: '0.6rem', textAlign: 'center', fontWeight: '900', backgroundColor: '#f5d0fe', color: '#701a75' }}>
                                {orderCategories.reduce((accTotal: number, cat: any) => {
                                  return accTotal + (categorySizes[cat.id] || []).reduce((subSum: number, sz: string) => subSum + (categoryRatios[`${cat.id}_${sz}`] || 0), 0);
                                }, 0)}
                              </td>
                            </tr>

                            {/* Filas de Datos por Color */}
                            {colorRows.map((colorRow: any) => {
                              let rowTotal = 0;
                              return (
                                <tr key={colorRow.fabricId} style={{ borderBottom: '1px solid #f1f5f9' }}>
                                  <td style={{ padding: '0.6rem', fontWeight: '700', color: '#475569' }}>{colorRow.fabricName}</td>
                                  <td style={{ padding: '0.6rem', textAlign: 'center', fontWeight: '600', color: '#475569' }}>{colorRow.kilos.toFixed(2)} kg</td>
                                  {orderCategories.map((cat: any) => {
                                    const catQty = (categorySizes[cat.id] || []).reduce((sum: number, sz: string) => sum + (colorRow.quantities[`${cat.id}_${sz}`] || 0), 0);
                                    rowTotal += catQty;
                                    return (
                                      <td key={`qty_${colorRow.fabricId}_${cat.id}`} style={{ padding: '0.6rem', textAlign: 'center', borderLeft: '2px solid #cbd5e1', fontWeight: '700', color: catQty > 0 ? '#1e293b' : '#cbd5e1' }}>
                                        {catQty}
                                      </td>
                                    );
                                  })}
                                  <td style={{ padding: '0.6rem', textAlign: 'center', fontWeight: '900', color: '#0f172a', backgroundColor: '#f8fafc' }}>
                                    {rowTotal}
                                  </td>
                                </tr>
                              );
                            })}

                            {/* Totales de Columnas */}
                            <tr style={{ backgroundColor: '#f8fafc', fontWeight: '950', borderTop: '2px solid #cbd5e1' }}>
                              <td style={{ padding: '0.6rem', color: '#1e293b' }}>TOTALES</td>
                              <td style={{ padding: '0.6rem', textAlign: 'center', color: '#7c3aed' }}>
                                {colorRows.reduce((sum: number, r: any) => sum + r.kilos, 0).toFixed(2)} kg
                              </td>
                              {orderCategories.map((cat: any) => {
                                const catTotal = colorRows.reduce((sum: number, r: any) => sum + (categorySizes[cat.id] || []).reduce((s: number, sz: string) => s + (r.quantities[`${cat.id}_${sz}`] || 0), 0), 0);
                                return (
                                  <td key={`tot_${cat.id}`} style={{ padding: '0.6rem', textAlign: 'center', color: '#7c3aed', fontWeight: '900', borderLeft: '2px solid #cbd5e1' }}>
                                    {catTotal}
                                  </td>
                                );
                              })}
                              <td style={{ padding: '0.6rem', textAlign: 'center', color: '#7c3aed', fontWeight: '950', backgroundColor: '#f1f5f9' }}>
                                {colorRows.reduce((sum: number, r: any) => {
                                  let rowSum = 0;
                                  Object.values(r.quantities || {}).forEach((val: any) => {
                                    rowSum += Number(val) || 0;
                                  });
                                  return sum + rowSum;
                                }, 0)}
                              </td>
                            </tr>
                          </tbody>
                        </table>
                      </div>
                    ) : (
                      <p style={{ fontSize: '0.8rem', color: '#94a3b8', textAlign: 'center', padding: '1rem' }}>No hay información de corte.</p>
                    )}
                  </div>
                </div>
              )}

              {/* ── STAGE 2: Asignación de Talleres por Categoría y Talla + Despacho ── */}
              {currentStage === 'talleres' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
                  
                  {/* Transposed workshop assignment grid */}
                  {categoryAssignmentEntries.length > 0 && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                      <label style={{ display: 'block', fontSize: '0.72rem', fontWeight: '800', color: '#64748b', textTransform: 'uppercase', marginBottom: '0.2rem' }}>
                        Asignación de Talleres por Categoría y Talla
                      </label>
                      {/* Barra de Asignación Rápida de Taller */}
                      <div style={{ marginBottom: '0.75rem', padding: '0.75rem 0.9rem', borderRadius: '12px', backgroundColor: '#f8fafc', border: '1px solid #e2e8f0' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.5rem', flexWrap: 'wrap', gap: '0.4rem' }}>
                          <span style={{ fontSize: '0.76rem', fontWeight: 800, color: '#0f172a' }}>
                            ⚡ Asignar taller a toda la matriz (1 clic):
                          </span>
                          <button
                            type="button"
                            onClick={() => setRowWorkshops({})}
                            style={{ fontSize: '0.7rem', fontWeight: 700, color: '#64748b', background: 'white', border: '1px solid #cbd5e1', borderRadius: '6px', padding: '0.2rem 0.55rem', cursor: 'pointer' }}
                          >
                            Limpiar todos
                          </button>
                        </div>
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem' }}>
                          {workshops.map((w) => (
                            <button
                              key={w.id}
                              type="button"
                              onClick={() => {
                                const next: Record<string, string> = {};
                                uniqueSizes.forEach((sz) => {
                                  categoryAssignmentEntries.forEach(([catId, cat]) => {
                                    if (Number(cat.sizes?.[sz] || 0) > 0) {
                                      next[`${catId}_${sz}`] = String(w.id);
                                    }
                                  });
                                });
                                setRowWorkshops(next);
                              }}
                              style={{
                                padding: '0.35rem 0.7rem',
                                borderRadius: '8px',
                                border: '1px solid #cbd5e1',
                                backgroundColor: 'white',
                                color: '#0f172a',
                                fontSize: '0.74rem',
                                fontWeight: 700,
                                cursor: 'pointer',
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '0.3rem',
                                boxShadow: '0 1px 2px rgba(0,0,0,0.03)',
                              }}
                            >
                              <span>🏭 {w.nombre_taller}</span>
                              {w.responsable && <span style={{ fontSize: '0.66rem', color: '#64748b', fontWeight: 500 }}>({w.responsable})</span>}
                            </button>
                          ))}
                        </div>
                      </div>
                      <div style={{ overflowX: 'auto', backgroundColor: 'white', borderRadius: '12px', border: '1px solid #e2e8f0', padding: '0.5rem' }}>
                        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.78rem' }}>
                          <thead>
                            <tr style={{ backgroundColor: '#f8fafc', borderBottom: '2px solid #e2e8f0' }}>
                              <th style={{ padding: '0.6rem', textAlign: 'left', fontWeight: '800', color: '#475569', minWidth: '100px' }}>Talla</th>
                              {categoryAssignmentEntries.map(([catId, cat]) => {
                                const prodAccs = productAccessoriesList.filter(pa => {
                                  if (String(pa.product_id) === String(catId)) return true;
                                  const paProdName = pa.products?.nombre_producto;
                                  return paProdName && cat.categoryName && paProdName.toLowerCase().trim() === cat.categoryName.toLowerCase().trim();
                                });
                                return (
                                  <th key={catId} style={{ padding: '0.6rem', textAlign: 'center', fontWeight: '800', color: '#475569' }}>
                                    📦 {cat.categoryName}
                                    <div style={{ fontSize: '0.65rem', color: '#64748b', fontWeight: 'normal' }}>Total: {cat.total} uds</div>
                                    {prodAccs.length > 0 ? (
                                      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.15rem', marginTop: '0.35rem', alignItems: 'center' }}>
                                        {prodAccs.map(pa => (
                                          <span key={pa.id} style={{ display: 'inline-block', backgroundColor: '#e0f2fe', color: '#0369a1', padding: '0.05rem 0.3rem', borderRadius: '4px', fontSize: '0.6rem', fontWeight: '700', border: '1px solid #bae6fd', maxWidth: '180px', textOverflow: 'ellipsis', overflow: 'hidden', whiteSpace: 'nowrap' }}>
                                            {pa.accessories?.nombre || 'Accesorio'} ({Number(pa.cantidad).toFixed(2)} {pa.accessories?.unidad_medida || 'Unidad'})
                                          </span>
                                        ))}
                                      </div>
                                    ) : (
                                      <div style={{ fontSize: '0.6rem', color: '#94a3b8', fontStyle: 'italic', marginTop: '0.2rem' }}>Sin accesorios</div>
                                    )}
                                  </th>
                                );
                              })}
                            </tr>
                          </thead>
                          <tbody>
                            {uniqueSizes.map(sz => (
                              <tr key={sz} style={{ borderBottom: '1px solid #f1f5f9' }}>
                                <td style={{ padding: '0.6rem', fontWeight: '900', color: '#7c3aed' }}>
                                  Talla {sz}
                                </td>
                                {categoryAssignmentEntries.map(([catId, cat]) => {
                                  const qty = cat.sizes[sz] || 0;
                                  const cellKey = `${catId}_${sz}`;
                                  if (qty === 0) {
                                    return (
                                      <td key={cellKey} style={{ padding: '0.6rem', textAlign: 'center', color: '#cbd5e1', backgroundColor: '#f8fafc' }}>
                                        —
                                      </td>
                                    );
                                  }
                                  return (
                                    <td key={cellKey} style={{ padding: '0.6rem', border: `1px solid ${rowWorkshops[cellKey] ? '#bbf7d0' : '#f1f5f9'}` }}>
                                      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem', alignItems: 'center' }}>
                                        <span style={{ fontSize: '0.7rem', color: '#64748b', fontWeight: 'bold' }}>
                                          {qty} uds
                                        </span>
                                        <select
                                          value={rowWorkshops[cellKey] || ''}
                                          onChange={e => setRowWorkshops(prev => ({ ...prev, [cellKey]: e.target.value }))}
                                          style={{
                                            padding: '0.4rem 0.6rem',
                                            borderRadius: '8px',
                                            border: `1.5px solid ${rowWorkshops[cellKey] ? '#10b981' : '#cbd5e1'}`,
                                            fontSize: '0.75rem',
                                            fontWeight: rowWorkshops[cellKey] ? 700 : 500,
                                            color: rowWorkshops[cellKey] ? '#065f46' : '#475569',
                                            backgroundColor: rowWorkshops[cellKey] ? '#ecfdf5' : '#ffffff',
                                            width: '100%',
                                            minWidth: '150px',
                                            cursor: 'pointer'
                                          }}
                                        >
                                          <option value="">Seleccionar Taller...</option>
                                          {workshops.map(w => (
                                            <option key={w.id} value={w.id}>{w.nombre_taller}</option>
                                          ))}
                                        </select>
                                      </div>
                                    </td>
                                  );
                                })}
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}

                  {/* Sección para Tarifas Especiales de Confección */}
                  {(() => {
                    const uniqueCombinations: { wId: string; catId: string }[] = [];
                    Object.entries(rowWorkshops).forEach(([cellKey, wId]) => {
                      if (!wId) return;
                      const [catId] = cellKey.split('_');
                      const exists = uniqueCombinations.some(c => c.wId === wId && c.catId === catId);
                      if (!exists) {
                        uniqueCombinations.push({ wId, catId });
                      }
                    });

                    if (uniqueCombinations.length === 0) return null;

                    return (
                      <div style={{ marginTop: '1.5rem', padding: '1.25rem', backgroundColor: '#fafafa', borderRadius: '12px', border: '1.5px dashed #e2e8f0' }}>
                        <h4 style={{ margin: '0 0 0.75rem 0', fontSize: '0.82rem', fontWeight: '800', color: '#475569', textTransform: 'uppercase', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                          💰 Tarifas Especiales de Confección (Opcional)
                        </h4>
                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
                          {uniqueCombinations.map(({ wId, catId }) => {
                            const ws = workshops.find(w => String(w.id) === String(wId));
                            const prod = products.find(p => String(p.id) === String(catId));
                            const prodName = prod ? prod.nombre_producto : 'Referencia';
                            const key = `${wId}_${catId}`;
                            return (
                              <div key={key} style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem', padding: '0.75rem', backgroundColor: 'white', borderRadius: '8px', border: '1px solid #f1f5f9' }}>
                                <span style={{ fontSize: '0.72rem', fontWeight: '800', color: '#1e293b' }}>
                                  🏭 {ws ? ws.nombre_taller : 'Taller'}
                                </span>
                                <span style={{ fontSize: '0.65rem', color: '#64748b', fontWeight: '600' }}>
                                  🧵 {prodName}
                                </span>
                                <input
                                  type="number"
                                  placeholder="Tarifa por ud (ej. 4500)"
                                  value={specialRates[key] || ''}
                                  onChange={e => setSpecialRates(prev => ({ ...prev, [key]: e.target.value }))}
                                  style={{
                                    marginTop: '0.25rem', padding: '0.4rem 0.6rem', borderRadius: '6px',
                                    border: '1.5px solid #e2e8f0', fontSize: '0.75rem', fontWeight: '700'
                                  }}
                                />
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })()}

                  <div style={{ marginTop: '1.5rem' }}>
                    <label style={{ display: 'block', fontSize: '0.72rem', fontWeight: '800', color: '#64748b', textTransform: 'uppercase', marginBottom: '0.5rem' }}>
                      Observaciones de Preparación
                    </label>
                    <textarea
                      placeholder="Ej. Piezas verificadas, sin faltantes, listas para empaque..."
                      value={prepNotes}
                      onChange={e => setPrepNotes(e.target.value)}
                      style={{ width: '100%', padding: '0.875rem', borderRadius: '10px', border: '1.5px solid #e2e8f0', fontSize: '0.875rem', minHeight: '60px', resize: 'vertical' }}
                    />
                  </div>

                  <div>
                    <label style={{ display: 'block', fontSize: '0.72rem', fontWeight: '800', color: '#64748b', textTransform: 'uppercase', marginBottom: '0.5rem' }}>
                      Fecha Compromiso de Entrega General
                    </label>
                    <input
                      type="date"
                      value={deliveryDate}
                      onChange={e => setDeliveryDate(e.target.value)}
                      style={{ width: '100%', padding: '0.875rem', borderRadius: '10px', border: '1.5px solid #e2e8f0', fontSize: '0.875rem' }}
                    />
                  </div>

                  <div>
                    <label style={{ display: 'block', fontSize: '0.72rem', fontWeight: '800', color: '#64748b', textTransform: 'uppercase', marginBottom: '0.5rem' }}>
                      Instrucciones Especiales de Costura / Confección
                    </label>
                    <textarea
                      placeholder="Instrucciones especiales, referencias de costuras, acabados..."
                      value={workshopNotes}
                      onChange={e => setWorkshopNotes(e.target.value)}
                      style={{ width: '100%', padding: '0.875rem', borderRadius: '10px', border: '1.5px solid #e2e8f0', fontSize: '0.875rem', minHeight: '60px', resize: 'vertical' }}
                    />
                  </div>

                  {/* Summary before confirm */}
                  <div style={{ padding: '1.25rem', backgroundColor: '#f0fdf4', borderRadius: '12px', border: '1.5px solid #bbf7d0', fontSize: '0.8rem', color: '#15803d' }}>
                    <p style={{ fontWeight: '800', marginBottom: '0.6rem', fontSize: '0.85rem' }}>✅ Resumen de la Asignación</p>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem', color: '#166534' }}>
                      <p style={{ margin: 0 }}>• <strong>Preparación:</strong> {prepNotes || 'Sin novedades'}</p>
                      {(() => {
                        let totalCutAccs = 0;
                        Object.values(cutAccessories).forEach(list => totalCutAccs += list.length);
                        return totalCutAccs > 0 ? (
                          <p style={{ margin: 0 }}>• <strong>Accesorios asignados a referencia + color:</strong> {totalCutAccs} insumos</p>
                        ) : null;
                      })()}
                      <p style={{ margin: 0 }}>• <strong>Talleres designados por Talla y Categoría:</strong></p>
                      <div style={{ marginLeft: '1rem', display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
                        {(() => {
                          const list: any[] = [];
                          Object.entries(categoryAssignments).forEach(([catId, cat]) => {
                            Object.entries(cat.sizes).forEach(([sz, qty]) => {
                              if (qty > 0) {
                                const cellKey = `${catId}_${sz}`;
                                const wId = rowWorkshops[cellKey];
                                const w = workshops.find(t => String(t.id) === String(wId));
                                list.push(
                                  <p key={cellKey} style={{ margin: 0, fontSize: '0.75rem' }}>
                                    - {cat.categoryName} - Talla <strong>{sz}</strong> ({qty} uds) ➔ <strong>{w?.nombre_taller || 'No asignado'}</strong>
                                  </p>
                                );
                              }
                            });
                          });
                          return list;
                        })()}
                      </div>
                      <p style={{ margin: 0 }}>• <strong>Fecha de Entrega:</strong> {deliveryDate}</p>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Navigation footer */}
            <div style={{ padding: '1.25rem 2rem', borderTop: '1px solid #e2e8f0', backgroundColor: '#fafafa', display: 'flex', justifyContent: 'space-between', gap: '1rem' }}>
              <button
                className="btn btn-secondary"
                onClick={() => {
                  if (stageIndex === 0) setSelectedOrder(null);
                  else setCurrentStage(stageConfig[stageIndex - 1].id);
                }}
                style={{ padding: '0.75rem 1.5rem', fontWeight: '700', display: 'flex', alignItems: 'center', gap: '0.5rem' }}
              >
                <ArrowLeft size={16} />
                {stageIndex === 0 ? 'Cancelar' : 'Atrás'}
              </button>

              {stageIndex < stageConfig.length - 1 ? (
                <button
                  className="btn btn-primary"
                  onClick={() => {
                    setCurrentStage(stageConfig[stageIndex + 1].id);
                  }}
                  style={{ padding: '0.75rem 2rem', fontWeight: '800', backgroundColor: '#7c3aed', border: 'none', display: 'flex', alignItems: 'center', gap: '0.5rem' }}
                >
                  Siguiente <ArrowRight size={16} />
                </button>
              ) : (
                <button
                  className="btn btn-primary"
                  onClick={handleFinalize}
                  disabled={saving}
                  style={{ padding: '0.75rem 2rem', fontWeight: '800', backgroundColor: '#059669', border: 'none', display: 'flex', alignItems: 'center', gap: '0.5rem' }}
                >
                  {saving ? <Loader2 className="animate-spin" size={16} /> : <Truck size={16} />}
                  {saving ? 'Enviando...' : 'Formalizar a Confección'}
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ── MODAL REASIGNAR TALLER (ADMIN PORTAL) ── */}
      {showReassignModal && selectedOrderForReassign && (
        <div style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(15,23,42,0.8)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1100, backdropFilter: 'blur(6px)', padding: '1rem' }}>
          <div className="card" style={{ width: '100%', maxWidth: '480px', padding: '2rem', display: 'flex', flexDirection: 'column', borderRadius: '24px', gap: '1.25rem', backgroundColor: 'white', border: '1px solid #e2e8f0', boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.25)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h3 style={{ fontSize: '1.2rem', fontWeight: '950', color: '#0f172a', margin: 0, display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <span>🔄</span> Reasignar Orden de Confección
              </h3>
              <button onClick={() => setShowReassignModal(false)} style={{ border: 'none', backgroundColor: 'transparent', cursor: 'pointer', color: '#94a3b8' }}>✕</button>
            </div>

            <p style={{ margin: 0, fontSize: '0.8rem', color: '#64748b', lineHeight: '1.4' }}>
              La orden <strong>{selectedOrderForReassign.confeccion_code}</strong> fue devuelta por el taller anterior. Seleccione un nuevo taller satélite para reenviarla.
            </p>

            <form onSubmit={handleReassignWorkshop} style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
              <div>
                <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: '800', color: '#334155', marginBottom: '0.4rem' }}>Nuevo Taller Destinatario</label>
                <select
                  required
                  value={reassignWorkshopId}
                  onChange={e => setReassignWorkshopId(e.target.value)}
                  style={{ width: '100%', padding: '0.625rem', borderRadius: '8px', border: '1.5px solid #cbd5e1', fontSize: '0.85rem', fontWeight: '750', backgroundColor: '#f8fafc' }}
                >
                  <option value="">Seleccione taller...</option>
                  {workshops.filter(w => w.activo).map(w => (
                    <option key={w.id} value={w.id}>{w.nombre_taller} ({w.responsable || 'Sin responsable'})</option>
                  ))}
                </select>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: '800', color: '#334155', marginBottom: '0.4rem' }}>Instrucciones / Observaciones para el nuevo taller</label>
                <textarea
                  rows={3}
                  value={reassignNotes}
                  onChange={e => setReassignNotes(e.target.value)}
                  placeholder="Ej: Prioridad urgente, insumos ya despachados..."
                  style={{ width: '100%', padding: '0.625rem', borderRadius: '8px', border: '1.5px solid #cbd5e1', fontSize: '0.85rem', outline: 'none' }}
                />
              </div>

              <div style={{ display: 'flex', gap: '0.75rem', borderTop: '1px solid #e2e8f0', paddingTop: '1.25rem', justifyContent: 'flex-end' }}>
                <button
                  type="button"
                  onClick={() => setShowReassignModal(false)}
                  disabled={savingReassign}
                  style={{ padding: '0.55rem 1.25rem', borderRadius: '8px', border: '1.5px solid #cbd5e1', backgroundColor: 'white', fontSize: '0.8rem', fontWeight: '700', cursor: 'pointer' }}
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={savingReassign || !reassignWorkshopId}
                  style={{
                    padding: '0.55rem 1.5rem',
                    borderRadius: '8px',
                    border: 'none',
                    backgroundColor: '#7c3aed',
                    color: 'white',
                    fontSize: '0.8rem',
                    fontWeight: '900',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.5rem',
                    opacity: (!reassignWorkshopId || savingReassign) ? 0.6 : 1
                  }}
                >
                  {savingReassign ? <Loader2 size={16} className="animate-spin" /> : 'Confirmar Reasignación'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── SELECCIONAR TALLER PARA IMPRIMIR ── */}
      {showPrintModal && printOrder && (
        <div className="no-print" style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(15,23,42,0.85)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1050, backdropFilter: 'blur(8px)', padding: '1rem' }}>
          <div className="card" style={{ width: '100%', maxWidth: '550px', padding: '2rem', display: 'flex', flexDirection: 'column', borderRadius: '20px', gap: '1.5rem', backgroundColor: 'white' }}>
            <div>
              <h3 style={{ fontSize: '1.25rem', fontWeight: '950', color: '#0f172a', margin: 0 }}>
                Imprimir Órdenes por Taller
              </h3>
              <p style={{ color: '#64748b', fontSize: '0.82rem', marginTop: '0.25rem' }}>
                Seleccione el taller satélite asignado para generar su relación de confección individualizada.
              </p>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem', maxHeight: '300px', overflowY: 'auto' }}>
              {(() => {
                const activeSewingOrders = sewingOrders.filter(so => 
                  String(so.parent_order_id) === String(printOrder.id) &&
                  (!filterSewingOrderId || String(so.id) === String(filterSewingOrderId))
                );
                
                if (activeSewingOrders.length === 0) {
                  const rawAss = getAssignmentsFromJson(printOrder);
                  const rawMap = rawAss?.rowWorkshops || {};
                  let uniqueWIds = Array.from(new Set(Object.values(rawMap).map(v => String(v).toLowerCase().trim()))).filter(Boolean);
                  if (uniqueWIds.length === 0 && printOrder.workshop_id) {
                    uniqueWIds = [String(printOrder.workshop_id).toLowerCase().trim()];
                  }

                  if (uniqueWIds.length === 0) {
                    return <p style={{ fontSize: '0.85rem', color: '#94a3b8', textAlign: 'center', padding: '1rem' }}>No hay talleres asignados a esta orden.</p>;
                  }

                  return uniqueWIds.map((wId: any, idx) => {
                    const workshopObj = workshops.find(w => String(w.id) === String(wId));
                    const rawCode = printOrder.internal_code || (printOrder.consecutive ? `${printOrder.consecutive}` : '—');
                    const cleanCode = rawCode.replace(/^(OC-|CMP-P-|CMP-S-|CMP-)/i, '').trim();
                    const confCode = uniqueWIds.length > 1 ? `${cleanCode}-${idx + 1}` : cleanCode;

                    return (
                      <div key={String(wId)} style={{
                        display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                        padding: '1rem', border: '1px solid #e2e8f0', borderRadius: '12px',
                        backgroundColor: '#f8fafc'
                      }}>
                        <div>
                          <h4 style={{ fontWeight: '800', fontSize: '0.875rem', color: '#0f172a', margin: 0 }}>
                            {workshopObj ? workshopObj.nombre_taller : `Taller ID: ${wId}`}
                          </h4>
                          <p style={{ fontSize: '0.75rem', color: '#64748b', margin: '0.1rem 0 0' }}>
                            Código Seguimiento: <strong style={{ color: '#7c3aed' }}>{confCode}</strong>
                          </p>
                        </div>
                        <button
                          className="btn"
                          style={{
                            backgroundColor: '#7c3aed', color: 'white', border: 'none',
                            padding: '0.5rem 1rem', borderRadius: '8px', fontSize: '0.75rem', fontWeight: '800',
                            display: 'flex', alignItems: 'center', gap: '0.25rem', cursor: 'pointer'
                          }}
                          onClick={() => {
                            setPrintWorkshop(workshopObj || { id: wId, nombre_taller: `Taller ${wId}` });
                            setPrintSewingOrder(null);
                          }}
                        >
                          <Printer size={13} /> Generar PDF
                        </button>
                      </div>
                    );
                  });
                }

                return activeSewingOrders.map((so: any) => {
                  const workshopObj = workshops.find(w => String(w.id) === String(so.workshop_id));
                  const prodObj = products.find(p => String(p.id) === String(so.product_id));
                  const totalUds = so.cantidad_planeada || 0;

                  return (
                    <div key={so.id} style={{
                      display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                      padding: '1rem', border: '1px solid #e2e8f0', borderRadius: '12px',
                      backgroundColor: '#f8fafc'
                    }}>
                      <div>
                        <h4 style={{ fontWeight: '800', fontSize: '0.875rem', color: '#0f172a', margin: 0 }}>
                          {workshopObj ? workshopObj.nombre_taller : `Taller ID: ${so.workshop_id}`}
                        </h4>
                        <p style={{ fontSize: '0.75rem', color: '#64748b', margin: '0.1rem 0 0' }}>
                          Código Seguimiento: <strong style={{ color: '#7c3aed' }}>{so.confeccion_code}</strong>
                        </p>
                        <p style={{ fontSize: '0.75rem', color: '#64748b', margin: '0.1rem 0 0' }}>
                          Referencia: <strong>{prodObj ? prodObj.nombre_producto : 'Producto'}</strong>
                        </p>
                        {/* Control de Tarifa Especial, Lavandería y Empaque Individual */}
                        <div style={{ marginTop: '0.6rem', display: 'flex', gap: '1rem', flexWrap: 'wrap' }}>
                          {/* Precio Especial */}
                          <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                            <input
                              type="checkbox"
                              id={`sp-${so.id}`}
                              checked={so.tarifa_especial !== null && so.tarifa_especial > 0}
                              onChange={async (e) => {
                                const isChecked = e.target.checked;
                                const val = isChecked ? 1 : null;
                                setSewingOrders(prev => prev.map(o => o.id === so.id ? { ...o, tarifa_especial: val } : o));
                                await supabase.from('sewing_orders').update({ tarifa_especial: val }).eq('id', so.id);
                              }}
                              style={{ width: '15px', height: '15px', cursor: 'pointer', accentColor: '#ea580c' }}
                            />
                            <label htmlFor={`sp-${so.id}`} style={{ fontSize: '0.72rem', fontWeight: '800', color: '#ea580c', cursor: 'pointer' }}>
                              ⭐ Especial
                            </label>
                          </div>

                          {/* Lavandería */}
                          <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                            <input
                              type="checkbox"
                              id={`lav-${so.id}`}
                              checked={so.lavanderia || false}
                              onChange={async (e) => {
                                const isChecked = e.target.checked;
                                setSewingOrders(prev => prev.map(o => o.id === so.id ? { ...o, lavanderia: isChecked } : o));
                                await supabase.from('sewing_orders').update({ lavanderia: isChecked }).eq('id', so.id);
                              }}
                              style={{ width: '15px', height: '15px', cursor: 'pointer', accentColor: '#2563eb' }}
                            />
                            <label htmlFor={`lav-${so.id}`} style={{ fontSize: '0.72rem', fontWeight: '800', color: '#2563eb', cursor: 'pointer' }}>
                              💧 Lavandería
                            </label>
                          </div>

                          {/* Empaque */}
                          <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                            <input
                              type="checkbox"
                              id={`emp-${so.id}`}
                              checked={so.empaque || false}
                              onChange={async (e) => {
                                const isChecked = e.target.checked;
                                setSewingOrders(prev => prev.map(o => o.id === so.id ? { ...o, empaque: isChecked } : o));
                                await supabase.from('sewing_orders').update({ empaque: isChecked }).eq('id', so.id);
                              }}
                              style={{ width: '15px', height: '15px', cursor: 'pointer', accentColor: '#16a34a' }}
                            />
                            <label htmlFor={`emp-${so.id}`} style={{ fontSize: '0.72rem', fontWeight: '800', color: '#16a34a', cursor: 'pointer' }}>
                              📦 Empaque
                            </label>
                          </div>
                        </div>
                      </div>
                      <button
                        className="btn"
                        style={{
                          backgroundColor: '#7c3aed', color: 'white', border: 'none',
                          padding: '0.5rem 1rem', borderRadius: '8px', fontSize: '0.75rem', fontWeight: '800',
                          display: 'flex', alignItems: 'center', gap: '0.25rem'
                        }}
                        onClick={() => {
                          setPrintWorkshop(workshopObj || { id: so.workshop_id, nombre_taller: `Taller ${so.workshop_id}` });
                          setPrintSewingOrder(so);
                        }}
                      >
                        <Printer size={13} /> Generar PDF
                      </button>
                    </div>
                  );
                });
              })()}
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
              <button
                className="btn btn-secondary"
                onClick={() => {
                  setShowPrintModal(false);
                  setPrintOrder(null);
                  setFilterSewingOrderId(null);
                }}
                style={{ padding: '0.6rem 1.5rem', fontWeight: '700' }}
              >
                Cerrar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── PRINTABLE WORKSHOP ORDER PREVIEW ── */}
      {printOrder && printWorkshop && (
        <div style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(15,23,42,0.85)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1100, backdropFilter: 'blur(8px)', padding: '1rem' }}>
          <div className="card" style={{ width: '100%', maxWidth: '800px', padding: 0, maxHeight: '95vh', display: 'flex', flexDirection: 'column', borderRadius: '20px', overflow: 'hidden', backgroundColor: 'white' }}>
             {/* Modal header (no-print) */}
             <div className="no-print" style={{ padding: '1rem 2rem', backgroundColor: '#f8fafc', borderBottom: '1px solid #e2e8f0', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
               <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
                 <span style={{ fontWeight: '900', fontSize: '0.85rem', color: '#0f172a' }}>Vista Previa</span>
                 <div style={{ display: 'inline-flex', backgroundColor: '#e2e8f0', padding: '0.2rem', borderRadius: '8px' }}>
                   <button
                     onClick={() => setPrintMode('report')}
                     style={{
                       border: 'none',
                       backgroundColor: printMode === 'report' ? 'white' : 'transparent',
                       color: printMode === 'report' ? '#0f172a' : '#475569',
                       padding: '0.3rem 0.75rem',
                       borderRadius: '6px',
                       fontSize: '0.72rem',
                       fontWeight: '800',
                       cursor: 'pointer',
                       boxShadow: printMode === 'report' ? '0 1px 3px rgba(0,0,0,0.1)' : 'none'
                     }}
                   >
                     📄 Reporte
                   </button>
                   <button
                     onClick={() => setPrintMode('sticker')}
                     style={{
                       border: 'none',
                       backgroundColor: printMode === 'sticker' ? 'white' : 'transparent',
                       color: printMode === 'sticker' ? '#0f172a' : '#475569',
                       padding: '0.3rem 0.75rem',
                       borderRadius: '6px',
                       fontSize: '0.72rem',
                       fontWeight: '800',
                       cursor: 'pointer',
                       boxShadow: printMode === 'sticker' ? '0 1px 3px rgba(0,0,0,0.1)' : 'none'
                     }}
                   >
                     🏷️ Sticker 10x10
                   </button>
                 </div>
               </div>
               <div style={{ display: 'flex', gap: '0.5rem' }}>
                 <button
                   className="btn"
                   onClick={() => window.print()}
                   style={{ backgroundColor: '#7c3aed', color: 'white', border: 'none', padding: '0.45rem 1rem', borderRadius: '8px', fontSize: '0.75rem', fontWeight: '800', display: 'flex', alignItems: 'center', gap: '0.25rem', cursor: 'pointer' }}
                 >
                   <Printer size={13} /> Imprimir / PDF
                 </button>
                 <button
                   className="btn btn-secondary"
                   onClick={() => {
                     setPrintWorkshop(null);
                     setPrintMode('report');
                   }}
                   style={{ padding: '0.45rem 1rem', borderRadius: '8px', fontSize: '0.75rem', fontWeight: '700' }}
                 >
                   Cerrar
                 </button>
               </div>
             </div>

             {/* Printable container */}
             <div className="printable-workshop-order" style={printMode === 'sticker' ? {
               flex: 1,
               overflowY: 'auto',
               padding: '2rem',
               backgroundColor: '#f1f5f9',
               color: 'black',
               display: 'flex',
               justifyContent: 'center',
               alignItems: 'center'
             } : {
               flex: 1,
               overflowY: 'auto',
               padding: '2.5rem',
               backgroundColor: 'white',
               color: 'black'
             }}>
              {(() => {
                const dataAss = getAssignmentsData(printOrder);
                const rowWorkshopsMap = dataAss?.rowWorkshops || {};

                // Recalculate quantities directly from cuts + assignment map (avoid stale sewing_order_sizes)
                const workshopItems: any[] = [];

                // Group quantities by cutId+sizeCode for this workshop
                const qtyByCutSize: Record<string, number> = {};

                (printOrder.cuts || []).forEach((cut: any) => {
                  const targetProdId = cut.product_id;
                  
                  // Si se está imprimiendo una orden de confección específica que tiene product_id, filtrar solo sus prendas
                  if (printSewingOrder && printSewingOrder.product_id && String(targetProdId) !== String(printSewingOrder.product_id)) return;

                  const layersProyec = cut.layers || 1;
                  const layersProduced = cut.layers_produced || 0;

                  (cut.cut_sizes || []).forEach((cs: any) => {
                    const sizeObj = sizesMaster.find(s => String(s.id) === String(cs.size_id));
                    const sz = sizeObj ? sizeObj.codigo_talla : 'S/T';
                    const cellKey = `${targetProdId}_${sz}`;
                    const assignedWId = rowWorkshopsMap[cellKey] || printWorkshop.id;

                    // Si ya filtramos por printSewingOrder.product_id, verificar si alguna celda coincide o usar fallback si el JSON histórico quedó con otro taller
                    const hasAnyMatchForProd = Object.entries(rowWorkshopsMap).some(
                      ([k, v]) => k.startsWith(`${targetProdId}_`) && String(v).toLowerCase() === String(printWorkshop.id).toLowerCase()
                    );
                    if (String(assignedWId).toLowerCase() !== String(printWorkshop.id).toLowerCase()) {
                      if (!(printSewingOrder && printSewingOrder.product_id && !hasAnyMatchForProd)) return;
                    }

                    let realQty = 0;
                    if (cs.quantity_produced !== undefined && cs.quantity_produced !== null) {
                      realQty = Number(cs.quantity_produced);
                    } else {
                      const proyecQty = Number(cs.quantity) || 0;
                      const ppc = layersProyec > 0 ? proyecQty / layersProyec : 0;
                      realQty = Math.round(ppc * layersProduced);
                    }
                    if (realQty <= 0) return;

                    const key = `${cut.id}_${sz}`;
                    qtyByCutSize[key] = (qtyByCutSize[key] || 0) + realQty;
                  });
                });

                // Build workshopItems from the aggregated quantities
                const seenCutSizes = new Set<string>();
                (printOrder.cuts || []).forEach((cut: any) => {
                  const targetProdId = cut.product_id;

                  // Si se está imprimiendo una orden de confección específica que tiene product_id, filtrar solo sus prendas
                  if (printSewingOrder && printSewingOrder.product_id && String(targetProdId) !== String(printSewingOrder.product_id)) return;

                  const prodObj = products.find(p => String(p.id) === String(targetProdId));
                  const prodName = prodObj?.nombre_producto || 'Referencia';

                  const categoryObj = prodObj ? categoriesMaster.find(c => String(c.id) === String(prodObj.category_id)) : null;
                  const categoryName = categoryObj ? categoryObj.categoria : (prodObj ? (prodObj.categoria || 'Sin Categoría') : 'Sin Categoría');

                  const fabricObj = cut?.fabric_id 
                    ? fabricsMaster.find(f => String(f.id) === String(cut.fabric_id)) 
                    : (printOrder.fabric_id ? fabricsMaster.find(f => String(f.id) === String(printOrder.fabric_id)) : (printOrder.fabrics || null));
                  const fabricName = fabricObj ? (fabricObj.nombre_tela || '—') : (printOrder.fabrics?.nombre_tela || '—');

                  const colorObj = cut?.color_id ? colorsMaster.find(c => String(c.id) === String(cut.color_id)) : null;
                  const colorName = colorObj ? colorObj.nombre_color : 'Sin Color';

                  let displayFabricName = fabricName;
                  let displayColorName = colorName;
                  if (fabricName.includes(',')) {
                    const commaIdx = fabricName.indexOf(',');
                    displayFabricName = fabricName.substring(0, commaIdx).trim();
                    const extractedColor = fabricName.substring(commaIdx + 1).trim();
                    if (extractedColor) {
                      displayColorName = extractedColor;
                    }
                  } else if (fabricName.includes('-')) {
                    const dashIdx = fabricName.lastIndexOf('-');
                    const extractedColor = fabricName.substring(dashIdx + 1).trim();
                    if (extractedColor && displayColorName === 'Sin Color') {
                      displayColorName = extractedColor;
                    }
                  }

                  (cut.cut_sizes || []).forEach((cs: any) => {
                    const sizeObj = sizesMaster.find(s => String(s.id) === String(cs.size_id));
                    const sz = sizeObj ? sizeObj.codigo_talla : 'S/T';
                    const key = `${cut.id}_${sz}`;

                    if (!qtyByCutSize[key] || seenCutSizes.has(key)) return;
                    seenCutSizes.add(key);

                    workshopItems.push({
                      productName: prodName,
                      colorName: displayColorName,
                      categoryName,
                      fabricName: displayFabricName,
                      sizeCode: sz,
                      quantity: qtyByCutSize[key],
                      cutId: cut?.id || ''
                    });
                  });
                });


                const workshopAccs: { name: string; unit: string; qty: number; originalAccName: string; colorName: string }[] = [];
                
                workshopItems.forEach((item: any) => {
                  const cut = printOrder.cuts?.find((c: any) => String(c.id) === String(item.cutId));
                  if (!cut || !cut.product_id) return;
 
                  const prodAccs = productAccessoriesList.filter(pa => {
                    if (String(pa.product_id) === String(cut.product_id)) return true;
                    const paProdName = pa.products?.nombre_producto;
                    return paProdName && item.productName && paProdName.toLowerCase().trim() === item.productName.toLowerCase().trim();
                  });
                  prodAccs.forEach((pa: any) => {
                    const originalAccName = pa.accessories?.nombre || 'Accesorio';
                    let accName = originalAccName;
                    const rawUnit = pa.accessories?.unidad_medida || '';
                    const accUnit = rawUnit && isNaN(Number(rawUnit)) ? rawUnit : 'Unidad';
                    const qtyPerProduct = Number(pa.cantidad) || 0;
                    const totalRequired = item.quantity * qtyPerProduct;
                    
                    const isGafete = accName.toLowerCase().includes('gafe') || accName.toLowerCase().includes('gafete');
                    const targetColorName = item.colorName;
                    if (isGafete) {
                      // Clave compuesta: por accesorio base + color de tela → selección independiente por color
                      const customKey = `${originalAccName}__${targetColorName}`;
                      const matchingColorGafete = accessories.find(a => {
                        const nameLower = (a.nombre || '').toLowerCase();
                        return (nameLower.includes('gafe') || nameLower.includes('gafete')) && 
                               nameLower.includes(targetColorName.toLowerCase());
                      });
 
                      const baseGafeteName = customGafetes[customKey] || (matchingColorGafete ? matchingColorGafete.nombre : originalAccName);
                      accName = `${baseGafeteName} (${targetColorName})`;
                    }
                  
                    if (totalRequired > 0) {
                      const existing = workshopAccs.find(wa => wa.name === accName && wa.colorName === targetColorName);
                      if (existing) {
                        existing.qty += totalRequired;
                      } else {
                        workshopAccs.push({
                          name: accName,
                          originalAccName, // nombre base de BD
                          colorName: targetColorName, // color de tela para esta fila
                          unit: accUnit,
                          qty: totalRequired
                        });
                      }
                    }
                  });
                });

                  if (printMode === 'sticker') {
                   const referencesGrouped: {
                     productName: string;
                     categoryName: string;
                     totalQuantity: number;
                   }[] = [];

                   workshopItems.forEach((item: any) => {
                     const existing = referencesGrouped.find(g => 
                       g.productName.toLowerCase() === item.productName.toLowerCase()
                     );
                     if (existing) {
                       existing.totalQuantity += item.quantity;
                     } else {
                       referencesGrouped.push({
                         productName: item.productName,
                         categoryName: item.categoryName,
                         totalQuantity: item.quantity
                       });
                     }
                   });
                   
                   referencesGrouped.sort((a, b) => a.productName.localeCompare(b.productName, 'es'));
                   
                   const totalUnits = referencesGrouped.reduce((sum, item) => sum + item.totalQuantity, 0);
                   return (
                     <div className="print-stickers-page" style={{
                       width: '150mm',
                       height: '150mm',
                       padding: '10mm',
                       boxSizing: 'border-box',
                       display: 'flex',
                       flexDirection: 'column',
                       justifyContent: 'space-between',
                       border: `${sewingDespatchConfig.borderWidth || 3.75}px solid ${sewingDespatchConfig.borderColor || '#000'}`,
                       backgroundColor: 'white',
                       boxShadow: '0 4px 12px rgba(0,0,0,0.1)',
                       color: sewingDespatchConfig.bodyTextColor || 'black',
                       fontFamily: 'system-ui, sans-serif'
                     }}>
                       <div style={{ display: 'flex', flexDirection: 'column', gap: `${sewingDespatchConfig.itemSpacing || 8}px` }}>
                         <div style={{ textAlign: 'center', backgroundColor: sewingDespatchConfig.monochromeMode ? 'transparent' : (sewingDespatchConfig.headerBgColor || 'transparent'), borderBottom: `${sewingDespatchConfig.borderWidth || 3.75}px solid ${sewingDespatchConfig.borderColor || '#000'}`, paddingBottom: '0.5rem', marginBottom: '0.3rem' }}>
                           <h2 style={{ fontSize: `${sewingDespatchConfig.titleFontSize ? (sewingDespatchConfig.titleFontSize * 1.6) : 28}px`, fontWeight: '950', margin: 0, textTransform: 'uppercase', letterSpacing: '0.05em', color: sewingDespatchConfig.monochromeMode ? '#000000' : (sewingDespatchConfig.titleColor || '#000') }}>
                             {sewingDespatchConfig.companyTitle || 'Cortesbreiner'}
                           </h2>
                           <p style={{ fontSize: `${sewingDespatchConfig.subtitleFontSize || 14}px`, color: sewingDespatchConfig.monochromeMode ? '#000000' : (sewingDespatchConfig.subtitleColor || '#333'), fontWeight: '750', margin: '0.1rem 0 0', letterSpacing: '0.05em' }}>
                             {sewingDespatchConfig.subtitleText || 'DESPACHO DE PRENDAS A SATÉLITE'}
                           </p>
                         </div>
                         
                         <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem', fontSize: `${sewingDespatchConfig.bodyFontSize || 14}px` }}>
                           {sewingDespatchConfig.showCutNumber !== false && (
                             <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                               <span><strong>ORDEN CONFECCIÓN:</strong></span>
                               <span style={{ fontWeight: '900', color: sewingDespatchConfig.monochromeMode ? '#000000' : (sewingDespatchConfig.titleColor || '#7c3aed'), fontSize: '1.25rem' }}>{printSewingOrder.confeccion_code}</span>
                             </div>
                           )}
                           {sewingDespatchConfig.showWorkshop !== false && (
                             <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                               <span><strong>TALLER SATÉLITE:</strong></span>
                               <span style={{ fontWeight: '800' }}>{printWorkshop.nombre_taller}</span>
                             </div>
                           )}
                           {sewingDespatchConfig.showReference !== false && (
                             <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                               <span><strong>CLIENTE:</strong></span>
                               <span>{printOrder.client_name}</span>
                             </div>
                           )}
                           {sewingDespatchConfig.showColor !== false && (
                             <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                               <span><strong>TELA PRINCIPAL:</strong></span>
                               <span>{printOrder.fabrics?.nombre_tela || '—'}</span>
                             </div>
                           )}
                           {sewingDespatchConfig.showDeliveryDate !== false && (
                             <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                               <span><strong>FECHA COMPROMISO:</strong></span>
                               <span><strong>{dataAss.deliveryDate || '—'}</strong></span>
                             </div>
                           )}
                           {sewingDespatchConfig.showCustomField1 && sewingDespatchConfig.customField1Label && (
                             <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                               <span><strong>{sewingDespatchConfig.customField1Label.toUpperCase()}:</strong></span>
                               <span>{sewingDespatchConfig.customField1Value}</span>
                             </div>
                           )}
                           {sewingDespatchConfig.showCustomField2 && sewingDespatchConfig.customField2Label && (
                             <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                               <span><strong>{sewingDespatchConfig.customField2Label.toUpperCase()}:</strong></span>
                               <span>{sewingDespatchConfig.customField2Value}</span>
                             </div>
                           )}
                         </div>

                         <div style={{ marginTop: '0.45rem', borderTop: '2.25px dashed #000', paddingTop: '0.45rem' }}>
                           <p style={{ margin: '0 0 0.225rem 0', fontSize: '0.95rem', fontWeight: '800', textTransform: 'uppercase', color: '#444' }}>DETALLE DE PRENDAS:</p>
                           <div style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem', maxHeight: '6.5rem', overflowY: 'auto' }}>
                             {referencesGrouped.map((item, idx) => (
                               <div key={idx} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                 <span style={{ fontWeight: '700', fontSize: `${sewingDespatchConfig.itemTypeFontSize || 14}px` }}>• {item.productName} ({item.categoryName})</span>
                                 <strong style={{ fontSize: `${sewingDespatchConfig.itemQtyFontSize || 16}px`, fontWeight: '950' }}>{item.totalQuantity} uds</strong>
                                </div>
                             ))}
                           </div>
                         </div>
                       </div>

                       {sewingDespatchConfig.showOperatorSig && (
                         <div style={{ borderTop: '1.5px solid #000', paddingTop: '0.35rem', display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem', textAlign: 'center', fontSize: '0.7rem' }}>
                           <div>_______________________<br/>Firma Entregado</div>
                           <div>_______________________<br/>Firma Recibido</div>
                         </div>
                       )}

                       {sewingDespatchConfig.showTotalUnits !== false && (
                         <div style={{ borderTop: '3.75px solid #000', paddingTop: '0.5rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                           <span style={{ fontSize: '0.975rem', fontWeight: '900', textTransform: 'uppercase' }}>Total Unidades:</span>
                           <span style={{ fontSize: '1.725rem', fontWeight: '950', color: sewingDespatchConfig.titleColor || '#7c3aed' }}>{totalUnits} uds</span>
                         </div>
                       )}
                     </div>
                   );
                 }

                return (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '2.5px solid #0f172a', paddingBottom: '1rem' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                        <div style={{ backgroundColor: '#0f172a', padding: '0.4rem', borderRadius: '8px', color: 'white' }}>
                          <Truck size={22} />
                        </div>
                        <div>
                          <h2 style={{ fontSize: '1.15rem', fontWeight: '950', margin: 0, letterSpacing: '-0.02em', textTransform: 'uppercase' }}>
                            Relación de Despacho a Confección
                          </h2>
                          <p style={{ fontSize: '0.7rem', color: '#475569', margin: 0 }}>
                            Cortesbreiner Sistema de Control Satélite · {new Date().toLocaleDateString('es-ES')}
                          </p>
                        </div>
                      </div>
                      <div style={{ textAlign: 'right' }}>
                        <p style={{ fontSize: '0.8rem', margin: 0, fontWeight: '750' }}>Orden de Confección</p>
                        <p style={{ fontSize: '0.95rem', fontWeight: '950', color: '#7c3aed', margin: 0 }}>
                          {printSewingOrder.confeccion_code}
                        </p>
                        {printOrder.pedido_especial && (
                          <span style={{
                            marginTop: '0.35rem', display: 'inline-block',
                            padding: '0.2rem 0.6rem', borderRadius: '6px', fontSize: '0.68rem', fontWeight: '900',
                            backgroundColor: '#ea580c', color: 'white', border: '1px solid #f97316'
                          }}>
                            ⭐ PRECIO ESPECIAL
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Workshop Info */}
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem', backgroundColor: '#f8fafc', padding: '1rem', borderRadius: '10px', border: '1px solid #e2e8f0', fontSize: '0.78rem' }}>
                      <div>
                        <p style={{ margin: '0 0 0.25rem', color: '#64748b', fontWeight: '800', textTransform: 'uppercase', fontSize: '0.625rem' }}>Taller Satélite Destinatario</p>
                        <p style={{ margin: 0, fontWeight: '900', fontSize: '0.9rem', color: '#0f172a' }}>{printWorkshop.nombre_taller}</p>
                        <p style={{ margin: '0.15rem 0 0', color: '#334155' }}>Responsable: <strong>{printWorkshop.responsable || '—'}</strong></p>
                        <p style={{ margin: '0.15rem 0 0', color: '#475569' }}>Teléfono: {printWorkshop.telefono || '—'}</p>
                      </div>
                      <div>
                        <p style={{ margin: '0 0 0.25rem', color: '#64748b', fontWeight: '800', textTransform: 'uppercase', fontSize: '0.625rem' }}>Detalle de Entrega</p>
                        <p style={{ margin: 0 }}>Cliente: <strong>{printOrder.client_name}</strong></p>
                        <p style={{ margin: '0.15rem 0 0', color: '#7c3aed' }}>Fecha de Entrega Compromiso: <strong>{dataAss.deliveryDate || '—'}</strong></p>
                        <p style={{ margin: '0.15rem 0 0' }}>Tela Principal: {printOrder.fabrics?.nombre_tela || '—'}</p>
                      </div>
                    </div>

                    {/* Items Table */}
                    <div>
                      <h3 style={{ fontSize: '0.8rem', fontWeight: '900', color: '#0f172a', textTransform: 'uppercase', margin: '0 0 0.5rem', borderBottom: '1.5px solid #cbd5e1', paddingBottom: '0.25rem' }}>
                        📋 Prendas y Cantidades
                      </h3>
                      {(() => {
                        const groupedItems: {
                          productName: string;
                          colorName: string;
                          categoryName: string;
                          fabricName: string;
                          sizes: { [size: string]: number };
                          totalQuantity: number;
                        }[] = [];

                        workshopItems.forEach((item: any) => {
                          const existing = groupedItems.find(g => 
                            g.productName.toLowerCase() === item.productName.toLowerCase() && 
                            g.colorName.toLowerCase() === item.colorName.toLowerCase()
                          );
                          if (existing) {
                            existing.sizes[item.sizeCode] = (existing.sizes[item.sizeCode] || 0) + item.quantity;
                            existing.totalQuantity += item.quantity;
                            // Aggregate fabric names if different
                            if (!existing.fabricName.split(' / ').includes(item.fabricName) && item.fabricName !== '—') {
                              existing.fabricName = existing.fabricName === '—' ? item.fabricName : `${existing.fabricName} / ${item.fabricName}`;
                            }
                          } else {
                            groupedItems.push({
                              productName: item.productName,
                              categoryName: item.categoryName,
                              colorName: item.colorName,
                              fabricName: item.fabricName,
                              sizes: { [item.sizeCode]: item.quantity },
                              totalQuantity: item.quantity
                            });
                          }
                        });

                        groupedItems.sort((a, b) => a.productName.localeCompare(b.productName, 'es'));

                        return (
                          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.75rem' }}>
                            <thead>
                              <tr style={{ backgroundColor: '#f1f5f9', borderBottom: '1.5px solid #cbd5e1' }}>
                                <th style={{ padding: '0.5rem', textAlign: 'left', fontWeight: '800' }}>Referencia / Producto</th>
                                <th style={{ padding: '0.5rem', textAlign: 'left', fontWeight: '800' }}>Color</th>
                                <th style={{ padding: '0.5rem', textAlign: 'left', fontWeight: '800' }}>Tela</th>
                                <th style={{ padding: '0.5rem', textAlign: 'center', fontWeight: '800' }}>Distribución Tallas</th>
                                <th style={{ padding: '0.5rem', textAlign: 'right', fontWeight: '900', width: '120px' }}>Cantidad Total</th>
                              </tr>
                            </thead>
                            <tbody>
                              {groupedItems.map((item, idx) => (
                                <tr key={idx} style={{ borderBottom: '1px solid #e2e8f0' }}>
                                  <td style={{ padding: '0.5rem', color: '#0f172a', fontWeight: '800' }}>
                                    {item.productName}
                                    {item.categoryName && item.categoryName !== item.productName && (
                                      <span style={{ display: 'block', fontSize: '0.65rem', color: '#64748b', fontWeight: '600' }}>{item.categoryName}</span>
                                    )}
                                  </td>
                                  <td style={{ padding: '0.5rem', fontWeight: '700', color: '#1e293b' }}>{item.colorName}</td>
                                  <td style={{ padding: '0.5rem', color: '#475569' }}>{item.fabricName}</td>
                                  <td style={{ padding: '0.5rem', textAlign: 'center', fontWeight: '800', color: '#7c3aed' }}>
                                    {Object.entries(item.sizes).map(([sz, qty]) => `${sz}(${qty})`).join(' · ')}
                                  </td>
                                  <td style={{ padding: '0.5rem', textAlign: 'right', fontWeight: '900' }}>{item.totalQuantity} uds</td>
                                </tr>
                              ))}
                              <tr style={{ backgroundColor: '#f8fafc', fontWeight: '900', borderTop: '1.5px solid #cbd5e1' }}>
                                <td colSpan={4} style={{ padding: '0.6rem 0.5rem', textTransform: 'uppercase', fontSize: '0.7rem', color: '#334155' }}>Total Unidades Enviadas</td>
                                <td style={{ padding: '0.6rem 0.5rem', textAlign: 'right', color: '#7c3aed', fontSize: '0.85rem', fontWeight: '950' }}>
                                  {groupedItems.reduce((sum, item) => sum + item.totalQuantity, 0)} uds
                                </td>
                              </tr>
                            </tbody>
                          </table>
                        );
                      })()}
                    </div>

                    {/* Accessories Table */}
                    <div>
                      <h3 style={{ fontSize: '0.8rem', fontWeight: '900', color: '#0f172a', textTransform: 'uppercase', margin: '0 0 0.5rem', borderBottom: '1.5px solid #cbd5e1', paddingBottom: '0.25rem' }}>
                        🔗 Accesorios e Insumos Entregados
                      </h3>
                      {workshopAccs.length > 0 ? (
                        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.75rem' }}>
                          <thead>
                            <tr style={{ backgroundColor: '#f1f5f9', borderBottom: '1.5px solid #cbd5e1' }}>
                              <th style={{ padding: '0.5rem', textAlign: 'left', fontWeight: '800' }}>Insumo / Accesorio</th>
                              <th style={{ padding: '0.5rem', textAlign: 'left', fontWeight: '800' }}>Unidad</th>
                              <th style={{ padding: '0.5rem', textAlign: 'right', fontWeight: '900' }}>Cantidad Proporcional</th>
                            </tr>
                          </thead>
                          <tbody>
                            {workshopAccs.map((wa, idx) => {
                              const isGafete = wa.originalAccName
                                ? (wa.originalAccName.toLowerCase().includes('gafe') || wa.originalAccName.toLowerCase().includes('gafete'))
                                : (wa.name.toLowerCase().includes('gafe') || wa.name.toLowerCase().includes('gafete'));
                              const gafeteOptions = accessories.filter(a => 
                                a.nombre?.toLowerCase().includes('gafe') || a.nombre?.toLowerCase().includes('gafete')
                              );
                              // Clave compuesta por color para selección independiente
                              const customKey = `${wa.originalAccName || wa.name}__${wa.colorName || ''}`;
                              const currentGafeteBase = wa.name.includes(' (') ? wa.name.split(' (')[0] : wa.name;

                              return (
                                <tr key={idx} style={{ borderBottom: '1px solid #e2e8f0' }}>
                                  <td style={{ padding: '0.5rem', fontWeight: '700' }}>
                                    {isGafete ? (
                                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                                        <span className="print-only">{wa.name}</span>
                                        <select
                                          className="no-print"
                                          value={currentGafeteBase}
                                          onChange={e => {
                                            const newName = e.target.value;
                                            // Clave compuesta: por accesorio + color
                                            setCustomGafetes(prev => ({
                                              ...prev,
                                              [customKey]: newName
                                            }));
                                          }}
                                          style={{ padding: '0.2rem 0.4rem', fontSize: '0.72rem', borderRadius: '4px', border: '1px solid #cbd5e1', cursor: 'pointer', backgroundColor: 'white' }}
                                        >
                                          {gafeteOptions.map(opt => (
                                            <option key={opt.id} value={opt.nombre}>{opt.nombre}</option>
                                          ))}
                                        </select>
                                        <span className="no-print" style={{ color: '#64748b', fontSize: '0.72rem', fontWeight: 'bold' }}>
                                          ({wa.name.includes(' (') ? wa.name.slice(wa.name.indexOf(' (')) : ''})
                                        </span>
                                      </div>
                                    ) : (
                                      wa.name
                                    )}
                                  </td>
                                  <td style={{ padding: '0.5rem', color: '#475569' }}>{wa.unit}</td>
                                  <td style={{ padding: '0.5rem', textAlign: 'right', fontWeight: '800', color: '#059669' }}>{Math.round(wa.qty)}</td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      ) : (
                        <p style={{ fontSize: '0.75rem', color: '#64748b', margin: 0, fontStyle: 'italic' }}>No se relacionan accesorios para este lote.</p>
                      )}
                    </div>

                    {/* Custom Fields if configured */}
                    {(sewingDespatchConfig.showCustomField1 || sewingDespatchConfig.showCustomField2) && (
                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem', backgroundColor: '#f8fafc', padding: '0.75rem', borderRadius: '8px', border: '1px solid #e2e8f0', fontSize: '0.75rem' }}>
                        {sewingDespatchConfig.showCustomField1 && sewingDespatchConfig.customField1Label && (
                          <div>
                            <span style={{ fontWeight: '800', color: '#64748b' }}>{sewingDespatchConfig.customField1Label}: </span>
                            <span style={{ fontWeight: '900', color: '#0f172a' }}>{sewingDespatchConfig.customField1Value || '—'}</span>
                          </div>
                        )}
                        {sewingDespatchConfig.showCustomField2 && sewingDespatchConfig.customField2Label && (
                          <div>
                            <span style={{ fontWeight: '800', color: '#64748b' }}>{sewingDespatchConfig.customField2Label}: </span>
                            <span style={{ fontWeight: '900', color: '#0f172a' }}>{sewingDespatchConfig.customField2Value || '—'}</span>
                          </div>
                        )}
                      </div>
                    )}

                    {/* Special notes */}
                    {sewingDespatchConfig.showNotes !== false && (
                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem', fontSize: '0.72rem' }}>
                        <div style={{ border: '1px solid #e2e8f0', borderRadius: '8px', padding: '0.75rem' }}>
                          <p style={{ fontWeight: '850', color: '#334155', margin: '0 0 0.25rem', textTransform: 'uppercase', fontSize: '0.6rem' }}>Observaciones de Preparación</p>
                          <p style={{ margin: 0, color: '#475569' }}>{dataAss.prepNotes || 'Sin novedades.'}</p>
                        </div>
                        <div style={{ border: '1px solid #e2e8f0', borderRadius: '8px', padding: '0.75rem' }}>
                          <p style={{ fontWeight: '850', color: '#334155', margin: '0 0 0.25rem', textTransform: 'uppercase', fontSize: '0.6rem' }}>Instrucciones de Costura</p>
                          <p style={{ margin: 0, color: '#475569' }}>{dataAss.workshopNotes || 'Sin instrucciones adicionales.'}</p>
                        </div>
                      </div>
                    )}

                    {/* Signature block */}
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '3rem', marginTop: '2.5rem', paddingTop: '1.5rem' }}>
                      <div style={{ textAlign: 'center' }}>
                        <div style={{ borderBottom: '1px solid #0f172a', width: '100%', marginBottom: '0.4rem' }}></div>
                        <p style={{ fontSize: '0.625rem', fontWeight: '800', textTransform: 'uppercase', margin: 0 }}>Entregado por (Planta)</p>
                        <p style={{ fontSize: '0.58rem', color: '#64748b', margin: '0.1rem 0 0' }}>Cortesbreiner Producción</p>
                      </div>
                      <div style={{ textAlign: 'center' }}>
                        <div style={{ borderBottom: '1px solid #0f172a', width: '100%', marginBottom: '0.4rem' }}></div>
                        <p style={{ fontSize: '0.625rem', fontWeight: '800', textTransform: 'uppercase', margin: 0 }}>Recibido por Taller Satélite</p>
                        <p style={{ fontSize: '0.58rem', color: '#64748b', margin: '0.1rem 0 0' }}>{printWorkshop.nombre_taller}</p>
                      </div>
                    </div>
                  </div>
                );
              })()}
            </div>
          </div>
        </div>
      )}

      {/* ── MODAL ARMAR PRENDA COMPUESTA (VARIAS TELAS) ── */}
      {showCompositeModal && (
        <div style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(15,23,42,0.65)', backdropFilter: 'blur(4px)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 9999, padding: '1.5rem' }}>
          <div style={{ backgroundColor: 'white', borderRadius: '16px', maxWidth: '750px', width: '100%', maxHeight: '90vh', display: 'flex', flexDirection: 'column', boxShadow: '0 25px 50px -12px rgba(0,0,0,0.25)' }}>
            {/* Header */}
            <div style={{ padding: '1.25rem 1.5rem', borderBottom: '1.5px solid #e2e8f0', display: 'flex', justifyContent: 'space-between', alignItems: 'center', backgroundColor: '#f8fafc', borderTopLeftRadius: '16px', borderTopRightRadius: '16px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                <div style={{ backgroundColor: '#7c3aed', padding: '0.5rem', borderRadius: '10px', color: 'white', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <Layers size={22} />
                </div>
                <div>
                  <h3 style={{ fontSize: '1.15rem', fontWeight: 950, color: '#0f172a', margin: 0 }}>
                    Módulo de Prenda Compuesta (Varias Telas)
                  </h3>
                  <p style={{ fontSize: '0.75rem', color: '#64748b', margin: '0.1rem 0 0' }}>
                    Agrupa múltiples órdenes cortadas en una sola salida a taller satélite
                  </p>
                </div>
              </div>
              <button
                onClick={() => setShowCompositeModal(false)}
                style={{ border: 'none', background: '#e2e8f0', width: '32px', height: '32px', borderRadius: '50%', fontSize: '1.1rem', color: '#475569', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
              >
                ✕
              </button>
            </div>

            {/* Body */}
            <div style={{ padding: '1.5rem', overflowY: 'auto', flex: 1, display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
              {/* Paso 1: Selección de Órdenes Cortadas */}
              <div>
                <label style={{ fontSize: '0.8rem', fontWeight: 800, color: '#0f172a', display: 'block', marginBottom: '0.5rem', textTransform: 'uppercase' }}>
                  1. Selecciona las Órdenes Cortadas a Combinar ({selectedCompositeOrderIds.length} seleccionadas)
                </label>
                <div style={{ border: '1px solid #e2e8f0', borderRadius: '12px', maxHeight: '220px', overflowY: 'auto', backgroundColor: '#fafafa' }}>
                  {cortadas.length === 0 ? (
                    <p style={{ padding: '1rem', textAlign: 'center', color: '#64748b', fontSize: '0.8rem', fontStyle: 'italic', margin: 0 }}>No hay órdenes cortadas disponibles.</p>
                  ) : (
                    cortadas.map(ord => {
                      const isChecked = selectedCompositeOrderIds.includes(ord.id);
                      return (
                        <div
                          key={ord.id}
                          onClick={() => {
                            if (isChecked) {
                              setSelectedCompositeOrderIds(selectedCompositeOrderIds.filter(id => id !== ord.id));
                            } else {
                              setSelectedCompositeOrderIds([...selectedCompositeOrderIds, ord.id]);
                            }
                          }}
                          style={{
                            padding: '0.75rem 1rem', borderBottom: '1px solid #e2e8f0', cursor: 'pointer',
                            display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                            backgroundColor: isChecked ? '#f3e8ff' : 'white', transition: 'background-color 0.15s'
                          }}
                        >
                          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                            <input
                              type="checkbox"
                              checked={isChecked}
                              readOnly
                              style={{ width: '16px', height: '16px', accentColor: '#7c3aed', cursor: 'pointer' }}
                            />
                            <div>
                              <div style={{ fontWeight: 900, color: '#0f172a', fontSize: '0.85rem' }}>
                                OC-{ord.internal_code} · {ord.client_name || 'Cliente'}
                              </div>
                              <div style={{ fontSize: '0.72rem', color: '#64748b' }}>
                                Tela: <strong style={{ color: '#7c3aed' }}>{ord.fabrics?.nombre_tela || 'Especial'}</strong> · {getTotalPrendas(ord)} prendas
                              </div>
                            </div>
                          </div>
                          {isChecked && (
                            <span style={{ fontSize: '0.7rem', fontWeight: 800, backgroundColor: '#7c3aed', color: 'white', padding: '0.15rem 0.5rem', borderRadius: '999px' }}>
                              Seleccionada
                            </span>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>
              </div>

              {/* Paso 2: Selección de Taller Satélite Destino */}
              <div>
                <label style={{ fontSize: '0.8rem', fontWeight: 800, color: '#0f172a', display: 'block', marginBottom: '0.5rem', textTransform: 'uppercase' }}>
                  2. Taller Satélite Destino
                </label>
                <select
                  value={compositeWorkshopId}
                  onChange={e => setCompositeWorkshopId(e.target.value)}
                  style={{ width: '100%', padding: '0.65rem 0.85rem', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.85rem', fontWeight: 700, backgroundColor: 'white' }}
                >
                  <option value="">-- Seleccionar Taller Satélite --</option>
                  {workshops.map(w => (
                    <option key={w.id} value={w.id}>{w.nombre_taller} ({w.responsable || 'Satélite'})</option>
                  ))}
                </select>
              </div>

              {/* Paso 3: Notas e Instrucciones para el Satélite */}
              <div>
                <label style={{ fontSize: '0.8rem', fontWeight: 800, color: '#0f172a', display: 'block', marginBottom: '0.35rem', textTransform: 'uppercase' }}>
                  3. Instrucciones Especiales de Ensamble / Costura
                </label>
                <textarea
                  value={compositeWorkshopNotes}
                  onChange={e => setCompositeWorkshopNotes(e.target.value)}
                  placeholder="Ej: Unir tela principal con tela de forro y sesgos según ficha técnica..."
                  rows={2}
                  style={{ width: '100%', padding: '0.65rem 0.85rem', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.8rem' }}
                />
              </div>

              {/* Resumen de Combinación */}
              {selectedCompositeOrderIds.length > 0 && (
                <div style={{ backgroundColor: '#f8fafc', border: '1px solid #cbd5e1', borderRadius: '10px', padding: '0.85rem 1rem' }}>
                  <span style={{ fontSize: '0.7rem', fontWeight: 800, color: '#475569', textTransform: 'uppercase' }}>Resumen del Ensamble:</span>
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: '0.35rem', fontSize: '0.85rem' }}>
                    <span style={{ fontWeight: 700 }}>Órdenes a Fusionar:</span>
                    <span style={{ fontWeight: 900, color: '#7c3aed' }}>{selectedCompositeOrderIds.length} lotes de tela</span>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: '0.2rem', fontSize: '0.85rem' }}>
                    <span style={{ fontWeight: 700 }}>Total Unidades a Confeccionar:</span>
                    <span style={{ fontWeight: 950, color: '#16a34a' }}>
                      {orders
                        .filter(o => selectedCompositeOrderIds.includes(o.id))
                        .reduce((sum, ord) => sum + getTotalPrendas(ord), 0)} prendas
                    </span>
                  </div>
                </div>
              )}
            </div>

            {/* Footer */}
            <div style={{ padding: '1rem 1.5rem', borderTop: '1.5px solid #e2e8f0', display: 'flex', justifyContent: 'flex-end', gap: '0.75rem', backgroundColor: '#f8fafc', borderBottomLeftRadius: '16px', borderBottomRightRadius: '16px' }}>
              <button
                onClick={() => setShowCompositeModal(false)}
                disabled={savingComposite}
                style={{ padding: '0.6rem 1.25rem', borderRadius: '8px', border: '1px solid #cbd5e1', backgroundColor: 'white', fontSize: '0.8rem', fontWeight: 800, cursor: 'pointer', color: '#334155' }}
              >
                Cancelar
              </button>
              <button
                onClick={handleCreateCompositeSewingOrders}
                disabled={savingComposite || selectedCompositeOrderIds.length < 2 || !compositeWorkshopId}
                style={{
                  padding: '0.6rem 1.5rem', borderRadius: '8px', border: 'none',
                  backgroundColor: (selectedCompositeOrderIds.length < 2 || !compositeWorkshopId) ? '#94a3b8' : '#7c3aed',
                  color: 'white', fontSize: '0.8rem', fontWeight: 800,
                  cursor: (selectedCompositeOrderIds.length < 2 || !compositeWorkshopId || savingComposite) ? 'not-allowed' : 'pointer',
                  boxShadow: '0 4px 12px rgba(124, 58, 237, 0.25)'
                }}
              >
                {savingComposite ? 'Despachando...' : '🚀 Despachar Prenda Compuesta'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── MODAL RECHAZAR ORDEN (DESDE TALLER) ── */}
      {showRejectModal && rejectingOrder && (
        <div style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(15,23,42,0.85)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1100, backdropFilter: 'blur(8px)', padding: '1rem' }}>
          <div className="card" style={{ width: '100%', maxWidth: '520px', padding: 0, borderRadius: '16px', overflow: 'hidden', boxShadow: '0 25px 50px -12px rgba(0,0,0,0.5)' }}>
            <div style={{ padding: '1.25rem 1.5rem', backgroundColor: '#dc2626', color: 'white', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div>
                <h3 style={{ margin: 0, fontSize: '1.1rem', fontWeight: '900', color: 'white' }}>Rechazar Confección de Orden</h3>
                <p style={{ margin: '0.2rem 0 0 0', fontSize: '0.75rem', color: 'rgba(255,255,255,0.85)' }}>Orden: {rejectingOrder.confeccion_code || 'Despachada'}</p>
              </div>
              <button onClick={() => setShowRejectModal(false)} style={{ background: 'none', border: 'none', color: 'white', cursor: 'pointer' }}><X size={20} /></button>
            </div>
            <div style={{ padding: '1.5rem', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              <div>
                <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: '800', color: '#334155', marginBottom: '0.4rem', textTransform: 'uppercase' }}>
                  Motivo de Rechazo / Devolución del Taller *
                </label>
                <textarea
                  rows={4}
                  value={rejectReason}
                  onChange={e => setRejectReason(e.target.value)}
                  placeholder="Ej: Inconsistencia en insumos, falta de tono de hilo, capacidad saturada..."
                  style={{ width: '100%', padding: '0.75rem', borderRadius: '8px', border: '1.5px solid #fca5a5', fontSize: '0.85rem', outline: 'none' }}
                />
              </div>
              <div style={{ display: 'flex', gap: '0.75rem', justifyContent: 'flex-end', marginTop: '0.5rem' }}>
                <button
                  onClick={() => setShowRejectModal(false)}
                  className="btn btn-secondary"
                  style={{ padding: '0.6rem 1.25rem', fontWeight: '800' }}
                >
                  Cancelar
                </button>
                <button
                  onClick={handleRejectByWorkshop}
                  disabled={savingReject || !rejectReason.trim()}
                  className="btn"
                  style={{ padding: '0.6rem 1.25rem', fontWeight: '900', backgroundColor: '#dc2626', color: 'white', border: 'none', borderRadius: '8px', cursor: (savingReject || !rejectReason.trim()) ? 'not-allowed' : 'pointer' }}
                >
                  {savingReject ? 'Procesando...' : 'Confirmar Rechazo y Devolver'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      <style dangerouslySetInnerHTML={{ __html: `
        .print-only {
          display: none;
        }
        @media print {
          @page {
            size: ${printMode === 'sticker' ? '150mm 150mm' : 'auto'};
            margin: 0;
          }
          body * {
            visibility: hidden !important;
          }
          .printable-workshop-order, .printable-workshop-order * {
            visibility: visible !important;
          }
          .printable-workshop-order {
            position: absolute !important;
            left: 0 !important;
            top: 0 !important;
            width: 100% !important;
            border: none !important;
            box-shadow: none !important;
            padding: 0 !important;
            margin: 0 !important;
            color: black !important;
            background: white !important;
          }
          .no-print {
            display: none !important;
          }
          .print-only {
            display: inline !important;
          }
        }
      `}} />

      {/* CONFIRMAR ENVÍO A CALIDAD MODAL */}
      {showEnvioModal && (
        <div style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.4)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 100, backdropFilter: 'blur(4px)' }}>
          <div className="card" style={{ width: '90%', maxWidth: '480px', padding: '2rem', borderRadius: '16px', backgroundColor: 'white' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '1.5rem', alignItems: 'center' }}>
              <h3 style={{ margin: 0, fontWeight: '900' }}>Confirmar Envío a Calidad</h3>
              <button onClick={() => setShowEnvioModal(false)} style={{ border: 'none', backgroundColor: 'transparent', cursor: 'pointer' }}><X size={20} /></button>
            </div>
            
            <form onSubmit={handleConfirmEnvioToCalidad} style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
              <div>
                <p style={{ fontSize: '0.85rem', color: '#64748b', margin: 0 }}>
                  Estás reportando que las prendas de la orden de confección <strong>{selectedSewingOrderForEnvio?.confeccion_code}</strong> ya se encuentran completamente armadas y listas para su inspección por Control de Calidad.
                </p>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: '700', marginBottom: '0.4rem' }}>Observaciones del Satélite / Taller</label>
                <textarea
                  placeholder="Ej. Cantidades completas, se envió una bolsa extra de botones, observaciones sobre costuras..."
                  value={envioNotes}
                  onChange={e => setEnvioNotes(e.target.value)}
                  style={{ width: '100%', minHeight: '100px', padding: '0.625rem', borderRadius: '8px', border: '1px solid var(--border)', fontSize: '0.875rem' }}
                />
              </div>

              <div style={{ display: 'flex', gap: '1rem', marginTop: '1rem' }}>
                <button type="button" onClick={() => setShowEnvioModal(false)} className="btn" style={{ flex: 1 }}>Cancelar</button>
                <button type="submit" disabled={savingEnvio} className="btn btn-primary" style={{ flex: 1, backgroundColor: '#eab308', borderColor: '#eab308' }}>
                  {savingEnvio ? 'Enviando...' : 'Confirmar Envío'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
