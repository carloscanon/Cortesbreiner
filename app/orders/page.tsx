'use client';

import React, { useState, useEffect } from 'react';
import { supabase } from '@/lib/supabase';
import { syncOrderMovements } from '@/lib/inventory-sync';
import { 
  Plus, Search, Trash2, X, Loader2, AlertTriangle, 
  Scissors, Layers, Info, ArrowRight, Factory, Droplets, Printer, Download,
  ChevronRight, Package, Palette, Activity, CheckCircle, Code, RefreshCw,
  RotateCcw, MoreVertical
} from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/hooks/useAuth';
import { downloadCuttingOrderPDF } from '@/lib/cutting-order-pdf';

function getRelativeTime(dateString: string) {
  if (!dateString) return '---';
  const now = new Date();
  const date = new Date(dateString);
  const diffMs = now.getTime() - date.getTime();
  const diffMins = Math.floor(diffMs / 60000);
  if (diffMins < 1) return 'Hace un momento';
  if (diffMins < 60) return `Hace ${diffMins} min`;
  const diffHours = Math.floor(diffMins / 60);
  if (diffHours < 24) return `Hace ${diffHours} h`;
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays === 1) return 'Ayer';
  if (diffDays < 7) return `Hace ${diffDays} días`;
  return date.toLocaleDateString('es-ES');
}

export default function OrdersPage() {
  const { profile, user } = useAuth();
  const isAdmin = profile?.roles?.name?.toLowerCase() === 'administrador';
  const isSuperAdmin = profile?.roles?.name?.toLowerCase().includes('super') || isAdmin;

  const [data, setData] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [saving, setSaving] = useState(false);
  const [filterType, setFilterType] = useState('all'); 
  const [searchQuery, setSearchQuery] = useState('');
  const [ordersPage, setOrdersPage] = useState(0);
  const [breiner2, setBreiner2] = useState(false);
  const [pageSize, setPageSize] = useState(10);
  const [filterBrand, setFilterBrand] = useState('');
  const [filterDateRange, setFilterDateRange] = useState('');
  const [openRowMenuId, setOpenRowMenuId] = useState<string | null>(null);

  useEffect(() => {
    supabase.from('company_params').select('value').eq('name', 'quality_modern_view').maybeSingle().then(({ data: p }) => {
      if (p?.value === 'true') {
        setBreiner2(true);
        setPageSize(5);
      }
    });
    const onSwitchChange = (e: Event) => {
      const enabled = Boolean((e as CustomEvent<boolean>).detail);
      setBreiner2(enabled);
      setPageSize(enabled ? 5 : 10);
      setOrdersPage(0);
    };
    window.addEventListener('quality-modern-view-changed', onSwitchChange);
    return () => window.removeEventListener('quality-modern-view-changed', onSwitchChange);
  }, []);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [currentOrderId, setCurrentOrderId] = useState<string | null>(null);
  const [viewingOrder, setViewingOrder] = useState<any | null>(null);
  const [viewCuts, setViewCuts] = useState<any[]>([]);
  const router = useRouter();
  
  // Parametrización: máximo de marcaciones
  const [maxMarcaciones, setMaxMarcaciones] = useState<number>(7);

  // Form State
  const [step, setStep] = useState(1);
  const [formData, setFormData] = useState<any>({
    client_name: '',
    brand: '',
    product_id: '',
    factura_relacionada: '',
    workshop_id: '',
    status: 'Planeada',
    priority: 'Media',
    order_type: 'corte',
    internal_code: '',
    cortador_name: '',
    observaciones: '',
    scheduled_date: new Date().toISOString().split('T')[0]
  });

  // Step 2 Matrix State
  const [matrixCols, setMatrixCols] = useState<any[]>([{ id: Date.now(), product_id: '', size1_id: '', size2_id: '', marker1: '0', marker2: '0' }]);
  const [matrixCells, setMatrixCells] = useState<Record<string, number>>({});
  const [longitud, setLongitud] = useState<string>('1');

  const handleLongitudChange = (valStr: string) => {
    // Normalizar coma por punto para teclados numéricos en español/latinoamérica
    const normalized = valStr.replace(',', '.');
    if (normalized === '' || /^\d*\.?\d*$/.test(normalized)) {
      setLongitud(normalized);
      const valNum = parseFloat(normalized) || 0;
      setFabricColors(prev => prev.map(fc => {
        const rowLng = fc.longitud_row && Number(fc.longitud_row) > 0 ? Number(fc.longitud_row) : 0;
        const layers = rowLng > 0 && valNum > 0 ? Math.round(rowLng / valNum) : '';
        return {
          ...fc,
          layers: layers ? String(layers) : ''
        };
      }));
    }
  };

  const longitudNum = parseFloat(longitud) || 1;


  const addMatrixCol = () => {
    if (matrixCols.length < 8) {
      const newCol = { id: Date.now(), product_id: '', size1_id: '', size2_id: '', marker1: '0', marker2: '0' };
      setMatrixCols([...matrixCols, newCol]);
      setCortesAdicionales(prev => prev.map(c => ({
        ...c,
        matrixCols: [...c.matrixCols, { ...newCol }]
      })));
    }
  };
  
  const removeMatrixCol = (id: number) => {
    setMatrixCols(matrixCols.filter(c => c.id !== id));
    setCortesAdicionales(prev => prev.map(c => ({
      ...c,
      matrixCols: c.matrixCols.filter((col: any) => col.id !== id)
    })));
  };
  
  const updateMatrixCol = (id: number, field: string, value: string) => {
    // Si se seleccionó una categoría que aún no tiene producto base creado, resolver o crear en caliente
    if (field === 'product_id' && value.startsWith('cat_')) {
      const catId = value.replace('cat_', '');
      const catObj = categories.find(c => String(c.id).toLowerCase() === String(catId).toLowerCase());
      if (catObj) {
        const existing = products.find(p => 
          (p.category_id && String(p.category_id).toLowerCase() === String(catId).toLowerCase()) ||
          (p.categoria && p.categoria.toLowerCase() === catObj.categoria.toLowerCase())
        );
        if (existing) {
          value = existing.id;
        } else {
          (async () => {
            try {
              const { count } = await supabase.from('products').select('*', { count: 'exact', head: true });
              const refCode = `REF-${String((count || 0) + 1).padStart(4, '0')}`;
              const { data: newProd, error } = await supabase.from('products').insert([{
                nombre_producto: catObj.categoria,
                codigo_referencia: refCode,
                category_id: catObj.id,
                categoria: catObj.categoria,
                genero: 'F',
                iva: 19,
                precio: 0,
                precio_con_iva: 0,
                estado: 'activo'
              }]).select().single();
              if (!error && newProd) {
                setProducts(prev => [...prev, newProd]);
                setMatrixCols(prev => prev.map(c => c.id === id ? { ...c, product_id: newProd.id } : c));
                setCortesAdicionales(prev => prev.map(corte => ({
                  ...corte,
                  matrixCols: corte.matrixCols.map((col: any) => col.id === id ? { ...col, product_id: newProd.id } : col)
                })));
              }
            } catch (e) {
              console.error('Error auto-creando producto base:', e);
            }
          })();
        }
      }
    }

    setMatrixCols(matrixCols.map(c => c.id === id ? { ...c, [field]: value } : c));
    
    // Auto-calculate quantities when marker changes: value = layers × marker
    if (field === 'marker1' || field === 'marker2') {
      const sizeIndex = field === 'marker1' ? 1 : 2;
      const markerVal = value === '' ? 0 : Number(value);
      setMatrixCells(prev => {
        const newCells = { ...prev };
        fabricColors.forEach(fc => {
          if (Number(fc.layers) > 0) {
            const key = `${fc.id}_${id}_${sizeIndex}`;
            newCells[key] = Math.round((Number(fc.layers) || 0) * markerVal);
          }
        });
        return newCells;
      });

      // Propagate marker changes and recalculate cells for additional cuts automatically
      setCortesAdicionales(prev => prev.map(corte => {
        const corteCols = corte.matrixCols.map((col: any) => col.id === id ? { ...col, [field]: value } : col);
        const corteCells = { ...corte.matrixCells };
        corte.fabricColors.forEach((fc: any) => {
          if (Number(fc.layers) > 0) {
            const key = `${fc.id}_${id}_${sizeIndex}`;
            corteCells[key] = Math.round((Number(fc.layers) || 0) * markerVal);
          }
        });
        return {
          ...corte,
          matrixCols: corteCols,
          matrixCells: corteCells
        };
      }));
    } else {
      // General field update propagation for column info like product_id, size1_id, size2_id
      setCortesAdicionales(prev => prev.map(corte => ({
        ...corte,
        matrixCols: corte.matrixCols.map((col: any) => col.id === id ? { ...col, [field]: value } : col)
      })));
    }
  };
  
  const syncCorteAdicionalMatrix = (corteId: number) => {
    const parentFabrics = fabricColors.filter(fc => fc.nombre_tela || fc.fabric_id || fc.color_id);
    setCortesAdicionales(prev => prev.map(c => {
      if (c.id === corteId) {
        const clonedCols = matrixCols.map(col => ({ ...col }));
        const corteLongitud = Number(c.longitud) || 1;

        // Sync fabric identities first!
        const updatedFabricColors = c.fabricColors.map((existingFc: any, idx: number) => {
          const parentFc = parentFabrics[idx];
          const parentLayers = parentFc ? (Number(parentFc.layers) || 0) : 0;
          return {
            ...existingFc,
            layers: parentLayers || '',
            longitud_row: String(parentLayers * corteLongitud)
          };
        });

        const corteCells = { ...c.matrixCells };
        updatedFabricColors.forEach((fc: any) => {
          clonedCols.forEach(col => {
            corteCells[`${fc.id}_${col.id}_1`] = Math.round((Number(fc.layers) || 0) * (col.marker1 === '' ? 0 : Number(col.marker1)));
            corteCells[`${fc.id}_${col.id}_2`] = Math.round((Number(fc.layers) || 0) * (col.marker2 === '' ? 0 : Number(col.marker2)));
          });
        });

        return {
          ...c,
          fabricColors: updatedFabricColors,
          matrixCols: clonedCols,
          matrixCells: corteCells
        };
      }
      return c;
    }));
  };

  const updateMatrixCell = (fabricColorId: number, colId: number, sizeIndex: number, value: string) => {
    const key = `${fabricColorId}_${colId}_${sizeIndex}`;
    setMatrixCells({ ...matrixCells, [key]: Number(value) || 0 });
  };

  // Calculated Consumo / Prenda based on longitud and matrixCols
  // Divisor counts all active markers (value >= 1) on the form (estimated / real-time)
  const totalActiveSizes = matrixCols.reduce((acc, col) => {
    let count = 0;
    if ((Number(col.marker1) || 0) >= 1) count++;
    if ((Number(col.marker2) || 0) >= 1) count++;
    return acc + count;
  }, 0);

  const totalMarcacionesActivas = matrixCols.reduce((acc, col) => {
    const m1 = Number(col.marker1) || 0;
    const m2 = Number(col.marker2) || 0;
    return acc + m1 + m2;
  }, 0);

  const consumoPrenda = totalMarcacionesActivas > 0 ? (longitudNum / totalMarcacionesActivas).toFixed(3) : '0.000';

  // Fabric colors for Step 2
  const [fabricColors, setFabricColors] = useState<any[]>([
    { id: Date.now(), color_id: '', kilos: '', layers: '', observation: '', nombre_tela: '' }
  ]);

  const addFabricColor = () =>
    setFabricColors(prev => [...prev, { id: Date.now(), color_id: '', kilos: '', layers: '', observation: '', nombre_tela: '' }]);

  const removeFabricColor = (id: number) =>
    setFabricColors(prev => prev.filter(fc => fc.id !== id));

  const updateFabricColor = (id: number, field: string, value: any) =>
    setFabricColors(prev => prev.map(fc => {
      if (fc.id === id) {
        const updated = { ...fc, [field]: value };
        if (field === 'longitud_row') {
          const rowLng = Number(value) || 0;
          const valNum = parseFloat(longitud) || 0;
          const layers = rowLng > 0 && valNum > 0 ? Math.round(rowLng / valNum) : '';
          updated.layers = layers ? String(layers) : '';
        }
        return updated;
      }
      return fc;
    }));

  // ── CORTES ADICIONALES ────────────────────────────────────────────────────
  const [cortesAdicionales, setCortesAdicionales] = useState<any[]>([]);

  const addCorteAdicional = () => {
    const newId = Date.now();
    // Clonamos la configuración actual de matrixCols del Corte 1, asignando nuevos IDs a las columnas
    const clonedMatrixCols = matrixCols.map(col => ({
      ...col,
      id: Math.random()
    }));

    const parentFabrics = fabricColors.filter(fc => fc.nombre_tela || fc.fabric_id || fc.color_id);
    const clonedFabricColors = parentFabrics.length > 0 
      ? parentFabrics.map(fc => ({
          id: Math.random(),
          color_id: fc.color_id || '',
          fabric_id: fc.fabric_id || null,
          nombre_tela: fc.nombre_tela || '',
          metros: fc.metros || '',
          kilos: fc.kilos || '',
          capas_definidas: fc.capas_definidas || '',
          layers: '',
          longitud_row: ''
        }))
      : [{ id: Math.random(), color_id: '', kilos: '', layers: '', observation: '', nombre_tela: '', longitud_row: '' }];

    setCortesAdicionales(prev => [...prev, {
      id: newId,
      nombre: `Corte ${prev.length + 2}`,
      factura: '',
      longitud: '1',
      collapsed: false,
      fabricColors: clonedFabricColors,
      matrixCols: clonedMatrixCols.length > 0 ? clonedMatrixCols : [{ id: Date.now(), product_id: '', size1_id: '', size2_id: '', marker1: '0', marker2: '0' }],
      matrixCells: {}
    }]);
  };

  const syncCorteLayers = (corteId: number) => {
    const parentFabrics = fabricColors.filter(fc => fc.nombre_tela || fc.fabric_id || fc.color_id);
    setCortesAdicionales(prev => prev.map(c => {
      if (c.id === corteId) {
        const corteLongitud = Number(c.longitud) || 1;
        const updatedFabrics = c.fabricColors.map((existingFc: any, idx: number) => {
          const parentFc = parentFabrics[idx];
          const parentLayers = parentFc ? (Number(parentFc.layers) || 0) : 0;
          return {
            ...existingFc,
            layers: parentLayers || '',
            longitud_row: String(parentLayers * corteLongitud)
          };
        });
        return { ...c, fabricColors: updatedFabrics };
      }
      return c;
    }));
  };

  const removeCorteAdicional = (id: number) =>
    setCortesAdicionales(prev => prev.filter(c => c.id !== id));

  // --- Helpers para Matrix en Cortes Adicionales ---
  const addCorteMatrixCol = (corteId: number) => {
    setCortesAdicionales(prev => prev.map(c => 
      c.id === corteId && c.matrixCols.length < 8
        ? { ...c, matrixCols: [...c.matrixCols, { id: Date.now(), product_id: '', size1_id: '', size2_id: '', marker1: '0', marker2: '0' }] }
        : c
    ));
  };

  const removeCorteMatrixCol = (corteId: number, colId: number) => {
    setCortesAdicionales(prev => prev.map(c => 
      c.id === corteId
        ? { ...c, matrixCols: c.matrixCols.filter((col: any) => col.id !== colId) }
        : c
    ));
  };

  const updateCorteMatrixCol = (corteId: number, colId: number, field: string, value: string) => {
    // Si se seleccionó una categoría que aún no tiene producto base creado, resolver o crear en caliente
    if (field === 'product_id' && value.startsWith('cat_')) {
      const catId = value.replace('cat_', '');
      const catObj = categories.find(c => String(c.id).toLowerCase() === String(catId).toLowerCase());
      if (catObj) {
        const existing = products.find(p => 
          (p.category_id && String(p.category_id).toLowerCase() === String(catId).toLowerCase()) ||
          (p.categoria && p.categoria.toLowerCase() === catObj.categoria.toLowerCase())
        );
        if (existing) {
          value = existing.id;
        } else {
          (async () => {
            try {
              const { count } = await supabase.from('products').select('*', { count: 'exact', head: true });
              const refCode = `REF-${String((count || 0) + 1).padStart(4, '0')}`;
              const { data: newProd, error } = await supabase.from('products').insert([{
                nombre_producto: catObj.categoria,
                codigo_referencia: refCode,
                category_id: catObj.id,
                categoria: catObj.categoria,
                genero: 'F',
                iva: 19,
                precio: 0,
                precio_con_iva: 0,
                estado: 'activo'
              }]).select().single();
              if (!error && newProd) {
                setProducts(prev => [...prev, newProd]);
                setCortesAdicionales(prev => prev.map(c => {
                  if (c.id === corteId) {
                    return {
                      ...c,
                      matrixCols: c.matrixCols.map((col: any) => col.id === colId ? { ...col, product_id: newProd.id } : col)
                    };
                  }
                  return c;
                }));
              }
            } catch (e) {
              console.error('Error auto-creando producto base para corte:', e);
            }
          })();
        }
      }
    }

    setCortesAdicionales(prev => prev.map(c => {
      if (c.id === corteId) {
        const updatedCols = c.matrixCols.map((col: any) => col.id === colId ? { ...col, [field]: value } : col);
        
        // Auto-calculate quantities for this cut if marker changed
        if (field === 'marker1' || field === 'marker2') {
          const newCells = { ...c.matrixCells };
          c.fabricColors.forEach((fc: any) => {
            if (Number(fc.layers) > 0) {
              const updatedCol = updatedCols.find((col: any) => col.id === colId);
              if (updatedCol) {
                if (field === 'marker1') {
                  newCells[`${fc.id}_${colId}_1`] = Math.round((Number(fc.layers) || 0) * (value === '' ? 0 : Number(value)));
                } else if (field === 'marker2') {
                  newCells[`${fc.id}_${colId}_2`] = Math.round((Number(fc.layers) || 0) * (value === '' ? 0 : Number(value)));
                }
              }
            }
          });
          return { ...c, matrixCols: updatedCols, matrixCells: newCells };
        }
        return { ...c, matrixCols: updatedCols };
      }
      return c;
    }));
  };

  const updateCorteMatrixCell = (corteId: number, fcId: number, colId: number, sizeIndex: 1 | 2, value: string) => {
    setCortesAdicionales(prev => prev.map(c => 
      c.id === corteId
        ? { ...c, matrixCells: { ...c.matrixCells, [`${fcId}_${colId}_${sizeIndex}`]: Number(value) || 0 } }
        : c
    ));
  };
  // ------------------------------------------------

  const updateCorteField = (corteId: number, field: string, value: any) =>
    setCortesAdicionales(prev => prev.map(c => {
      if (c.id === corteId) {
        let updated = { ...c, [field]: value };
        if (field === 'longitud') {
          const newLng = Number(value) || 0;
          updated.fabricColors = c.fabricColors.map((fc: any) => {
            const layersNum = Number(fc.layers) || 0;
            return {
              ...fc,
              longitud_row: layersNum > 0 && newLng > 0 ? String(layersNum * newLng) : fc.longitud_row
            };
          });
        }
        return updated;
      }
      return c;
    }));

  const updateCorteFabric = (corteId: number, fcId: number, field: string, value: any) =>
    setCortesAdicionales(prev => prev.map(c => {
      if (c.id === corteId) {
        const newFabrics = c.fabricColors.map((fc: any) => fc.id === fcId ? { ...fc, [field]: value } : fc);
        if (field === 'layers') {
           const newCells = { ...c.matrixCells };
           c.matrixCols.forEach((col: any) => {
             newCells[`${fcId}_${col.id}_1`] = Math.round((Number(value) || 0) * (col.marker1 === '' ? 0 : Number(col.marker1)));
             newCells[`${fcId}_${col.id}_2`] = Math.round((Number(value) || 0) * (col.marker2 === '' ? 0 : Number(col.marker2)));
           });
           return { ...c, fabricColors: newFabrics, matrixCells: newCells };
        }
        return { ...c, fabricColors: newFabrics };
      }
      return c;
    }));

  const removeCorteFabric = (corteId: number, fcId: number) =>
    setCortesAdicionales(prev => prev.map(c =>
      c.id === corteId
        ? { ...c, fabricColors: c.fabricColors.filter((fc: any) => fc.id !== fcId) }
        : c
    ));

  const fetchCorteAdicionalFabrics = async (corteId: number, invoiceNo: string) => {
    if (!invoiceNo) { alert('Selecciona una factura'); return; }
    setLoading(true);
    try {
      const { data, error } = await supabase
        .from('fabrics')
        .select('*')
        .eq('factura_relacionada', invoiceNo)
        .neq('is_active', false);
      if (error) throw error;
      if (data && data.length > 0) {
        const corte = cortesAdicionales.find(c => c.id === corteId);
        const corteLongitud = corte ? (Number(corte.longitud) || 1) : 1;

        const newFcs = data.map((fabric, idx) => {
          const matchedParent = fabricColors[idx];
          const parentLayers = matchedParent ? (Number(matchedParent.layers) || 0) : 0;
          const initialLongitud = parentLayers * corteLongitud;

          return {
            id: Math.random(),
            color_id: matchedParent?.color_id || '',
            kilos: fabric.kilos || '',
            metros: fabric.metros || '',
            layers: parentLayers || '',
            observation: '',
            fabric_id: fabric.id,
            nombre_tela: fabric.nombre_tela,
            longitud_row: parentLayers > 0 ? String(initialLongitud) : '',
            capas_definidas: fabric.capas ? Math.round(Number(fabric.capas)) : ''
          };
        });
        setCortesAdicionales(prev => prev.map(c =>
          c.id === corteId ? { ...c, fabricColors: newFcs } : c
        ));
      } else {
        alert('No se encontraron telas para esta factura.');
      }
    } catch (err: any) {
      alert('Error: ' + err.message);
    } finally {
      setLoading(false);
    }
  };
  // ─────────────────────────────────────────────────────────────────────────

  const [fabrics, setFabrics] = useState<any[]>([]);
  const [products, setProducts] = useState<any[]>([]);
  const [categories, setCategories] = useState<any[]>([]);
  const [colors, setColors] = useState<any[]>([]);
  const [sizes, setSizes] = useState<any[]>([]);
  const [workshops, setWorkshops] = useState<any[]>([]);
  const [users, setUsers] = useState<any[]>([
    { id: 1, name: 'Juan Cortador', role: 'Cortador' },
    { id: 2, name: 'Pedro Mesa', role: 'Cortador' },
    { id: 3, name: 'Maria Tela', role: 'Cortador' }
  ]);

  useEffect(() => {
    fetchData();
    fetchMasters();
    supabase
      .from('company_params')
      .select('value')
      .eq('name', 'max_marcaciones')
      .single()
      .then(({ data }) => {
        if (data?.value) setMaxMarcaciones(Math.max(1, parseInt(data.value) || 7));
      });
  }, [filterType]);

  const fetchAllProducts = async () => {
    let allProds: any[] = [];
    let page = 0;
    const pageSize = 1000;
    while (true) {
      const { data, error } = await supabase
        .from('products')
        .select('*')
        .neq('estado', 'inactivo')
        .range(page * pageSize, (page + 1) * pageSize - 1);
      if (error || !data || data.length === 0) break;
      allProds = allProds.concat(data);
      if (data.length < pageSize) break;
      page++;
    }
    return allProds;
  };

  const fetchMasters = async () => {
    try {
      const p = await fetchAllProducts();
      const { data: c } = await supabase.from('colors').select('*');
      const { data: s } = await supabase.from('sizes').select('*').order('orden_visual', { ascending: true });
      const { data: w } = await supabase.from('workshops').select('*');
      const { data: f } = await supabase.from('fabrics').select('*');
      const { data: cat } = await supabase.from('categories').select('*').order('categoria');
      
      if (p) setProducts(p);
      if (c) setColors(c);
      if (s) setSizes(s);
      if (w) setWorkshops(w);
      if (f) setFabrics(f);
      if (cat) setCategories(cat);
    } catch (err) {
      console.error('Error fetching masters:', err);
    }
  };

  const fetchData = async () => {
    setLoading(true);
    try {
      let query = supabase
        .from('orders')
        .select(`*, workshops (nombre_taller), cuts (*, cut_sizes(*))`)
        .order('created_at', { ascending: false })
        .limit(300);

      if (filterType !== 'all') query = query.eq('status', filterType);

      const { data: result, error } = await query;
      if (error) throw error;
      setData(result || []);
    } catch (err: any) {
      console.error('Error fetching orders:', err);
    } finally {
      setLoading(false);
    }
  };

  const fetchFacturaFabrics = async () => {
    if (!formData.factura_relacionada) {
      alert('Por favor ingresa un número de factura');
      return;
    }
    setLoading(true);
    try {
      const { data, error } = await supabase
        .from('fabrics')
        .select('*')
        .eq('factura_relacionada', formData.factura_relacionada)
        .neq('is_active', false);
      
      if (error) throw error;
      
      if (data && data.length > 0) {
        const newFabricColors = data.map(fabric => {
          const cap = fabric.capas ? Math.round(Number(fabric.capas)) : 0;
          return {
            id: Math.random(),
            color_id: '', 
            kilos: fabric.kilos || '',
            metros: fabric.metros || '',
            layers: cap ? String(cap) : '',
            longitud_row: cap > 0 ? String(cap * longitudNum) : '',
            observation: '',
            fabric_id: fabric.id,
            nombre_tela: fabric.nombre_tela,
            capas_definidas: cap ? String(cap) : ''
          };
        });
        setFabricColors(newFabricColors);
      } else {
        alert('No se encontraron telas asociadas a este número de factura.');
      }
    } catch (err: any) {
      alert('Error consultando factura: ' + err.message);
    } finally {
      setLoading(false);
    }
  };

  const fetchAndAppendFacturaFabrics = async (invoiceNo: string) => {
    if (!invoiceNo) {
      alert('Por favor selecciona una factura');
      return;
    }
    setLoading(true);
    try {
      const { data, error } = await supabase
        .from('fabrics')
        .select('*')
        .eq('factura_relacionada', invoiceNo);
      
      if (error) throw error;
      
      if (data && data.length > 0) {
        const newFabricColors = data.map(fabric => {
          const cap = fabric.capas ? Math.round(Number(fabric.capas)) : 0;
          return {
            id: Math.random(),
            color_id: '', 
            kilos: fabric.kilos || '',
            metros: fabric.metros || '',
            layers: cap ? String(cap) : '',
            longitud_row: cap > 0 ? String(cap * longitudNum) : '',
            observation: '',
            fabric_id: fabric.id,
            nombre_tela: fabric.nombre_tela,
            capas_definidas: cap ? String(cap) : ''
          };
        });
        
        setFabricColors(prev => {
          const filteredPrev = prev.filter(fc => fc.nombre_tela || fc.fabric_id);
          return [...filteredPrev, ...newFabricColors];
        });

        setFormData((prev: any) => {
          const current = prev.factura_relacionada ? prev.factura_relacionada.split(', ') : [];
          if (!current.includes(invoiceNo)) {
            current.push(invoiceNo);
          }
          return { ...prev, factura_relacionada: current.join(', ') };
        });
      } else {
        alert('No se encontraron telas asociadas a este número de factura.');
      }
    } catch (err: any) {
      alert('Error consultando factura: ' + err.message);
    } finally {
      setLoading(false);
    }
  };



  const getFcLayers = (fc: any) => {
    if (fc.layers !== undefined && fc.layers !== '' && !isNaN(Number(fc.layers))) {
      return Number(fc.layers);
    }
    if (fc.capas_definidas !== undefined && fc.capas_definidas !== '' && !isNaN(Number(fc.capas_definidas))) {
      return Number(fc.capas_definidas);
    }
    if (fc.longitud_row && Number(fc.longitud_row) > 0 && longitudNum > 0) {
      return Math.round(Number(fc.longitud_row) / longitudNum);
    }
    return 0;
  };

  const step2TotalLayers = fabricColors.reduce((acc, fc) => acc + getFcLayers(fc), 0);

  const totalCapasEstimadas = fabricColors.reduce((acc, fc) => acc + (Number(fc.capas_definidas) || getFcLayers(fc)), 0);

  const totalUnits = (() => {
    let sum = 0;
    fabricColors.forEach(fc => {
      matrixCols.forEach(col => {
        sum += Number(matrixCells[`${fc.id}_${col.id}_1`]) || 0;
        sum += Number(matrixCells[`${fc.id}_${col.id}_2`]) || 0;
      });
    });
    return sum;
  })();

  const totalLayersSummary = step2TotalLayers;
  
  const totalKilos = fabricColors.reduce((sum, fc) => sum + (fc.longitud_row && Number(fc.longitud_row) > 0 ? Number(fc.longitud_row) : (Number(fc.metros) || 0)), 0);
  
  const isOverLimit = step2TotalLayers > 200;

  const orderItems: any[] = [];
  fabricColors.forEach(fc => {
    matrixCols.forEach(col => {
      const qty1 = matrixCells[`${fc.id}_${col.id}_1`] || 0;
      const qty2 = matrixCells[`${fc.id}_${col.id}_2`] || 0;
      
      const colData = colors.find(c => String(c.id) === String(fc.color_id));
      const finalFabricName = fc.nombre_tela || colData?.nombre_color || 'Tela Base';

      if (qty1 > 0) orderItems.push({ product_id: col.product_id || '', color_id: fc.color_id, nombre_tela: finalFabricName, size_id: col.size1_id || '', layers: fc.layers || 0, marker: col.marker1 || 0, total: qty1 });
      if (qty2 > 0) orderItems.push({ product_id: col.product_id || '', color_id: fc.color_id, nombre_tela: finalFabricName, size_id: col.size2_id || '', layers: fc.layers || 0, marker: col.marker2 || 0, total: qty2 });
    });
  });
  
  cortesAdicionales.forEach(corte => {
    corte.fabricColors.forEach((fc: any) => {
      corte.matrixCols.forEach((col: any) => {
        const qty1 = corte.matrixCells[`${fc.id}_${col.id}_1`] || 0;
        const qty2 = corte.matrixCells[`${fc.id}_${col.id}_2`] || 0;
        
        const colData = colors.find(c => String(c.id) === String(fc.color_id));
        const finalFabricName = fc.nombre_tela || colData?.nombre_color || 'Tela Base';

        if (qty1 > 0) orderItems.push({ product_id: col.product_id || '', color_id: fc.color_id, nombre_tela: `${corte.nombre} - ${finalFabricName}`, size_id: col.size1_id || '', layers: fc.layers || 0, marker: col.marker1 || 0, total: qty1 });
        if (qty2 > 0) orderItems.push({ product_id: col.product_id || '', color_id: fc.color_id, nombre_tela: `${corte.nombre} - ${finalFabricName}`, size_id: col.size2_id || '', layers: fc.layers || 0, marker: col.marker2 || 0, total: qty2 });
      });
    });
  });

  const handleDeleteOrder = async (id: number, code: string) => {
    if (!confirm(`¿Eliminar la orden OC-${code || id}? Esta acción no se puede deshacer y restaurará las capas y metros de tela al inventario.`)) return;
    
    try {
      const { data: orderData } = await supabase.from('orders').select('status').eq('id', id).single();
      const isPlaneada = orderData?.status === 'Planeada';

      // 1. Obtener los cortes de la orden para saber qué telas y cantidades restaurar
      const { data: orderCuts, error: cutsError } = await supabase
        .from('cuts')
        .select('fabric_id, layers, stroke_length')
        .eq('order_id', id);
        
      if (cutsError) throw cutsError;

      if (orderCuts && orderCuts.length > 0 && !isPlaneada) {
        // Agrupar por fabric_id y stroke_length para evitar duplicar capas si hay múltiples cortes en la misma tendida
        const layoutGroups: Record<string, { fabric_id: string, layers: number, stroke_length: number }> = {};
        
        orderCuts.forEach((cut: any) => {
          if (!cut.fabric_id) return;
          const key = `${cut.fabric_id}_${cut.stroke_length}`;
          if (!layoutGroups[key]) {
            layoutGroups[key] = {
              fabric_id: cut.fabric_id,
              layers: Number(cut.layers || 0),
              stroke_length: Number(cut.stroke_length || 0)
            };
          } else {
            layoutGroups[key].layers = Math.max(layoutGroups[key].layers, Number(cut.layers || 0));
          }
        });

        // Calcular la acumulación de restauración por tela
        const restoreUsage: Record<string, { capas: number, metros: number }> = {};
        Object.values(layoutGroups).forEach(group => {
          if (!restoreUsage[group.fabric_id]) {
            restoreUsage[group.fabric_id] = { capas: 0, metros: 0 };
          }
          restoreUsage[group.fabric_id].capas += group.layers;
          restoreUsage[group.fabric_id].metros += (group.layers * group.stroke_length);
        });

        // 2. Ejecutar la restauración de capas y metros en la tabla fabrics
        for (const [fabricId, usage] of Object.entries(restoreUsage)) {
          const { data: fab } = await supabase
            .from('fabrics')
            .select('capas, metros')
            .eq('id', fabricId)
            .single();
            
          if (fab) {
            const restoredCapas = (Number(fab.capas) || 0) + usage.capas;
            const restoredMetros = (Number(fab.metros) || 0) + usage.metros;
            await supabase
              .from('fabrics')
              .update({ capas: restoredCapas, metros: restoredMetros })
              .eq('id', fabricId);
          }
        }

        // 3. Eliminar los registros relacionados en cut_sizes y cuts
        const cutIds = orderCuts.map((c: any) => c.id).filter(Boolean);
        // Volver a consultar todos los cuts para asegurar obtener los IDs para borrar cut_sizes
        const { data: dbCuts } = await supabase.from('cuts').select('id').eq('order_id', id);
        if (dbCuts && dbCuts.length > 0) {
          const allCutIds = dbCuts.map((c: any) => c.id);
          await supabase.from('cut_sizes').delete().in('cut_id', allCutIds);
          await supabase.from('cuts').delete().in('id', allCutIds);
        }
      }
      
      const { error: deleteError } = await supabase.from('orders').delete().eq('id', id);
      if (deleteError) throw deleteError;

      fetchData();
    } catch (err: any) {
      alert('Error al eliminar la orden: ' + err.message);
    }
  };

  const handleRevertOrder = async (id: number, code: string) => {
    if (!confirm(`¿Estás seguro de revertir la orden OC-${code || id} al estado 'En Corte'? Esto eliminará el reporte de corte de las observaciones.`)) return;
    
    try {
      // 1. Obtener las observaciones actuales de la orden
      const { data: order, error: fetchError } = await supabase
        .from('orders')
        .select('observaciones')
        .eq('id', id)
        .single();
        
      if (fetchError) throw fetchError;

      // 2. Limpiar las observaciones eliminando el bloque del reporte de corte
      let cleanedObservations = order?.observaciones || '';
      const idx = cleanedObservations.indexOf('=== REPORTE DE CORTE');
      if (idx !== -1) {
        cleanedObservations = cleanedObservations.substring(0, idx).trim();
      }

      // 3. Actualizar estado a 'En Corte'
      const { error: updateError } = await supabase
        .from('orders')
        .update({
          status: 'En Corte',
          observaciones: cleanedObservations
        })
        .eq('id', id);

      if (updateError) throw updateError;

      alert('La orden ha sido revertida al estado "En Corte" exitosamente.');
      fetchData();
    } catch (err: any) {
      alert('Error al revertir la orden: ' + err.message);
    }
  };

  const handleRevertToPlaneada = async (id: number, code: string) => {
    // Fetch current status first to show appropriate message
    const { data: statusCheck } = await supabase.from('orders').select('status').eq('id', id).single();
    const currentStatus = statusCheck?.status;
    const isAlreadyPlaneada = currentStatus === 'Planeada';

    const confirmMsg = isAlreadyPlaneada
      ? `¿Limpiar todos los datos residuales de la orden OC-${code || id}? Se eliminarán cortes, asignaciones y observaciones de proceso, y se restaurará el inventario de tela si aplica.`
      : `¿Revertir la orden OC-${code || id} al estado 'Planeada'? Esto eliminará todos los registros de corte, asignaciones de confección, y restaurará el inventario de tela (capas y metros).`;

    if (!confirm(confirmMsg)) return;
    
    try {
      // 1. Obtener la orden actual
      const { data: orderData, error: fetchError } = await supabase
        .from('orders')
        .select('status, observaciones')
        .eq('id', id)
        .single();
        
      if (fetchError) throw fetchError;

      // 2. Obtener los cortes de la orden para saber qué telas y cantidades restaurar
      const { data: orderCuts, error: cutsError } = await supabase
        .from('cuts')
        .select('id, fabric_id, layers, stroke_length')
        .eq('order_id', id);
        
      if (cutsError) throw cutsError;

      if (orderCuts && orderCuts.length > 0) {
        // Agrupar por fabric_id y stroke_length para evitar duplicar capas si hay múltiples cortes en la misma tendida
        const layoutGroups: Record<string, { fabric_id: string, layers: number, stroke_length: number }> = {};
        
        orderCuts.forEach((cut: any) => {
          if (!cut.fabric_id) return;
          const key = `${cut.fabric_id}_${cut.stroke_length}`;
          if (!layoutGroups[key]) {
            layoutGroups[key] = {
              fabric_id: cut.fabric_id,
              layers: Number(cut.layers || 0),
              stroke_length: Number(cut.stroke_length || 0)
            };
          } else {
            layoutGroups[key].layers = Math.max(layoutGroups[key].layers, Number(cut.layers || 0));
          }
        });

        // Calcular la acumulación de restauración por tela
        const restoreUsage: Record<string, { capas: number, metros: number }> = {};
        Object.values(layoutGroups).forEach(group => {
          if (!restoreUsage[group.fabric_id]) {
            restoreUsage[group.fabric_id] = { capas: 0, metros: 0 };
          }
          restoreUsage[group.fabric_id].capas += group.layers;
          restoreUsage[group.fabric_id].metros += (group.layers * group.stroke_length);
        });

        // 3. Ejecutar la restauración de capas y metros en la tabla fabrics
        for (const [fabricId, usage] of Object.entries(restoreUsage)) {
          const { data: fab } = await supabase
            .from('fabrics')
            .select('capas, metros')
            .eq('id', fabricId)
            .single();
            
          if (fab) {
            const restoredCapas = (Number(fab.capas) || 0) + usage.capas;
            const restoredMetros = (Number(fab.metros) || 0) + usage.metros;
            await supabase
              .from('fabrics')
              .update({ capas: restoredCapas, metros: restoredMetros })
              .eq('id', fabricId);
          }
        }

        // 4. Eliminar los registros relacionados en cut_sizes y cuts
        const allCutIds = orderCuts.map((c: any) => c.id);
        await supabase.from('cut_sizes').delete().in('cut_id', allCutIds);
        await supabase.from('cuts').delete().in('id', allCutIds);
      }

      // 5. Limpiar las observaciones de reportes de corte y asignaciones
      let cleanedObservations = orderData?.observaciones || '';
      const idxReporte = cleanedObservations.indexOf('=== REPORTE DE CORTE');
      if (idxReporte !== -1) {
        cleanedObservations = cleanedObservations.substring(0, idxReporte).trim();
      }
      const idxAssignments = cleanedObservations.indexOf('<!--ASSIGNMENTS_JSON:');
      if (idxAssignments !== -1) {
        cleanedObservations = cleanedObservations.substring(0, idxAssignments).trim();
      }
      const idxCosts = cleanedObservations.indexOf('<!--COSTS_JSON:');
      if (idxCosts !== -1) {
        cleanedObservations = cleanedObservations.substring(0, idxCosts).trim();
      }

      // También eliminar de la tabla sewing_assignments si existe
      await supabase.from('sewing_assignments').delete().eq('order_id', id);

      // 6. Actualizar orden al estado 'Planeada'
      const { error: updateError } = await supabase
        .from('orders')
        .update({
          status: 'Planeada',
          observaciones: cleanedObservations,
          cortador_name: null,
          largo_trazo: null
        })
        .eq('id', id);

      if (updateError) throw updateError;

      alert('La orden ha sido revertida al estado "Planeada" exitosamente.');
      fetchData();
    } catch (err: any) {
      alert('Error al revertir la orden a Planeada: ' + err.message);
    }
  };

  const handleCancelOrder = async (id: number, code: string) => {
    if (!confirm(`⚠️ ACCIÓN SUPERADMINISTRADOR: ¿Estás seguro de ANULAR la orden OC-${code || id}?\n\nLa orden cambiará su estado a 'Anulada', se deshabilitará su procesamiento en Corte y Confección y se liberará el inventario reservado de tela.`)) return;

    try {
      setLoading(true);

      // 1. Obtener los cortes de la orden para restaurar telas a inventario
      const { data: orderCuts } = await supabase
        .from('cuts')
        .select('fabric_id, layers, stroke_length')
        .eq('order_id', id);

      if (orderCuts && orderCuts.length > 0) {
        const layoutGroups: Record<string, { fabric_id: string, layers: number, stroke_length: number }> = {};
        orderCuts.forEach((cut: any) => {
          if (!cut.fabric_id) return;
          const key = `${cut.fabric_id}_${cut.stroke_length}`;
          if (!layoutGroups[key]) {
            layoutGroups[key] = {
              fabric_id: cut.fabric_id,
              layers: Number(cut.layers || 0),
              stroke_length: Number(cut.stroke_length || 0)
            };
          } else {
            layoutGroups[key].layers = Math.max(layoutGroups[key].layers, Number(cut.layers || 0));
          }
        });

        // Restaurar inventarios en la tabla fabrics
        for (const group of Object.values(layoutGroups)) {
          const { data: fab } = await supabase
            .from('fabrics')
            .select('capas, metros')
            .eq('id', group.fabric_id)
            .single();

          if (fab) {
            const restoredCapas = (Number(fab.capas) || 0) + group.layers;
            const restoredMetros = (Number(fab.metros) || 0) + (group.layers * group.stroke_length);
            await supabase
              .from('fabrics')
              .update({ capas: restoredCapas, metros: restoredMetros })
              .eq('id', group.fabric_id);
          }
        }
      }

      // 2. Cancelar sub-órdenes de confección relacionadas en sewing_orders si existen
      const { data: sewingOrds } = await supabase.from('sewing_orders').select('id').eq('parent_order_id', id);
      if (sewingOrds && sewingOrds.length > 0) {
        const sIds = sewingOrds.map(s => s.id);
        await supabase.from('sewing_order_sizes').delete().in('sewing_order_id', sIds);
        await supabase.from('sewing_orders').update({ status: 'Anulada' }).eq('parent_order_id', id);
      }

      // 3. Marcar la orden como 'Cerrada' (Anulada) para cumplir la restricción CHECK de Postgres
      const timestamp = new Date().toLocaleString('es-ES');
      const cancelLog = `\n\n[ANULACIÓN (${timestamp})] === ORDEN ANULADA POR SUPERADMINISTRADOR ===`;
      const { data: currentOrder } = await supabase.from('orders').select('observaciones').eq('id', id).single();
      const currentObs = currentOrder?.observaciones || '';

      const { error: cancelError } = await supabase
        .from('orders')
        .update({
          status: 'Cerrada',
          observaciones: currentObs + cancelLog
        })
        .eq('id', id);

      if (cancelError) throw cancelError;

      alert(`✓ La orden OC-${code || id} ha sido ANULADA exitosamente.`);
      fetchData();
    } catch (err: any) {
      alert('Error al anular la orden: ' + err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleEdit = async (order: any) => {
    setEditingId(order.id);
    
    try {
      // Recargar maestros en tiempo real para evitar inconsistencias con productos dinámicos
      const latestProducts = await fetchAllProducts();
      const currentProducts = latestProducts || products;
      if (latestProducts) setProducts(latestProducts);

      const { data: latestFabrics } = await supabase.from('fabrics').select('*');
      if (latestFabrics) setFabrics(latestFabrics);

      const { data: cutsData } = await supabase
        .from('cuts')
        .select('*, cut_sizes(*)')
        .eq('order_id', order.id);

      console.log('Cargando orden en edición:', order.internal_code, { cutsCount: cutsData?.length, productsCount: currentProducts.length });

      const firstProductId = cutsData?.[0]?.product_id || '';
      const orderStrokeLength = cutsData?.[0]?.stroke_length || 1;
      setLongitud(order.largo_trazo ? String(order.largo_trazo) : String(orderStrokeLength));

      let fetchedFabrics: any[] = [];
      if (order.brand) {
        const { data: fabs } = await supabase
          .from('fabrics')
          .select('*')
          .eq('factura_relacionada', order.brand);
        if (fabs) fetchedFabrics = fabs;
      }

      setFormData({
        internal_code: order.internal_code || '',
        brand: order.brand || '',
        factura_relacionada: order.brand || '',
        product_id: firstProductId,
        status: order.status || 'Planeada',
        priority: order.priority || 'Media',
        order_type: order.order_type || 'Producción',
        observaciones: order.observaciones || '',
        cortador_name: order.cortador_name || '',
        scheduled_date: order.scheduled_date || new Date().toISOString().split('T')[0]
      });

      const getCategoryOfProduct = (pid: string) => {
        const prod = currentProducts.find(p => String(p.id) === String(pid));
        return prod?.category_id || '';
      };

      if (cutsData && cutsData.length > 0) {
        console.log('[handleEdit] cutsData sample:', cutsData.slice(0, 3).map(c => ({
          id: c.id, fabric_id: c.fabric_id, color_id: c.color_id, layers: c.layers, kilos: c.kilos, sizes: c.cut_sizes?.length
        })));
        console.log('[handleEdit] fetchedFabrics:', fetchedFabrics.map(f => ({ id: f.id, nombre_tela: f.nombre_tela })));

        // ── RECONSTRUIR FILAS DE TELAS ────────────────────────────────────────
        // Estrategia:
        //   1) Si hay telas de la factura → son la fuente de verdad (siempre las 4 correctas)
        //   2) Si no hay factura → agrupar por fabric_id (o color_id) de los cortes
        let fCols: any[];

        if (fetchedFabrics.length > 0) {
          // Fuente 1: telas directamente de la factura relacionada a la orden
          // Cada fabric de la factura = una fila de la matriz
          fCols = fetchedFabrics.map(f => {
            // Buscar el corte que corresponde a esta tela para sacar layers/kilos reales
            const fabricCuts = cutsData.filter(c => c.fabric_id && String(c.fabric_id) === String(f.id));
            const maxLayers = fabricCuts.length > 0 
              ? Math.max(...fabricCuts.map((c: any) => Number(c.layers) || 0))
              : (f.capas ? Math.round(Number(f.capas)) : '');
            const totalKilos = fabricCuts.length > 0
              ? fabricCuts.reduce((sum: number, c: any) => sum + (Number(c.kilos) || 0), 0)
              : (f.kilos || '');

            return {
              id: Math.random(),
              color_id: fabricCuts[0]?.color_id || '',
              kilos: totalKilos || f.kilos || '',
              metros: f.metros || '',
              layers: maxLayers || '',
              longitud_row: Number(maxLayers) > 0 ? String(Number(maxLayers) * orderStrokeLength) : '',
              observation: '',
              fabric_id: f.id,
              nombre_tela: f.nombre_tela || 'Tela Cargada',
              capas_definidas: f.capas ? Math.round(Number(f.capas)) : ''
            };
          });
        } else {
          // Fuente 2 (fallback): agrupar cortes por fabric_id o color_id
          const uniqueKeys = Array.from(new Set(cutsData.map((c: any) =>
            c.fabric_id ? `fab_${c.fabric_id}` : `col_${c.color_id || 'null'}`
          )));
           fCols = uniqueKeys.map((key: string) => {
            const isFabric = key.startsWith('fab_');
            const refId = key.substring(4);
            const colorCuts = cutsData.filter((c: any) =>
              isFabric ? String(c.fabric_id) === refId : String(c.color_id) === (refId === 'null' ? null : refId)
            );
            const firstCut = colorCuts[0];
            const totalKilosForColor = colorCuts.reduce((sum: number, c: any) => sum + (Number(c.kilos) || 0), 0);
            const maxLayersForColor = Math.max(...colorCuts.map((c: any) => Number(c.layers) || 0));
            const fabricObj = fabrics.find(f => String(f.id) === String(firstCut.fabric_id));
            const rend = fabricObj ? (Number(fabricObj.rendimiento_estimado) || 3.5) : 3.5;
            const strokeLng = Number(firstCut.stroke_length) || 1;
            const longRow = String(maxLayersForColor * strokeLng);

            return {
              id: Math.random(),
              color_id: firstCut.color_id || '',
              kilos: totalKilosForColor || '',
              metros: fabricObj ? fabricObj.metros : (firstCut.metros || ''),
              layers: maxLayersForColor || '',
              observation: '',
              fabric_id: firstCut.fabric_id || '',
              nombre_tela: fabricObj ? fabricObj.nombre_tela : 'Tela Manual',
              capas_definidas: fabricObj ? String(fabricObj.capas || '') : '',
              longitud_row: longRow,
              rendimiento_estimado: rend
            };
          });
        }

        console.log('[handleEdit] fCols generados:', fCols.length, fCols.map(f => ({ nombre_tela: f.nombre_tela, fabric_id: f.fabric_id })));
        setFabricColors(fCols.length > 0 ? fCols : [{ id: Date.now(), color_id: '', kilos: '', layers: '', observation: '', capas_definidas: '' }]);

        // 1. Recopilar columnas únicas a partir de los cortes guardados
        // Usamos un Map con clave "catId|size1|size2" (normalizado) para evitar duplicados entre telas
        const colMap = new Map<string, any>();
        cutsData.forEach(cut => {
          const prodId = cut.product_id;
          if (!prodId) return;

          // Ordenar los size_ids para normalizar (S,M == M,S)
          const allSizes = cut.cut_sizes.map((cs: any) => cs.size_id).sort();
          if (allSizes.length === 0) return;

          const size1 = allSizes[0] || '';
          const size2 = allSizes[1] || '';
          const colKey = `${prodId}|${size1}|${size2}`;

          if (colMap.has(colKey)) return; // Ya existe esta combinación de tallas, no duplicar

          const layers = Number(cut.layers) || 1;
          const cs1 = cut.cut_sizes.find((cs: any) => String(cs.size_id) === String(size1));
          const cs2 = cut.cut_sizes.find((cs: any) => String(cs.size_id) === String(size2));
          const m1 = cs1 ? Math.round(cs1.quantity / layers) : 0;
          const m2 = cs2 ? Math.round(cs2.quantity / layers) : 0;

          colMap.set(colKey, {
            id: Math.random(),
            product_id: prodId,
            size1_id: size1,
            size2_id: size2,
            marker1: String(m1),
            marker2: String(m2),
            _colKey: colKey // guardar la clave para localizar la columna al reconstruir celdas
          });
        });

        const newCols: any[] = Array.from(colMap.values());
        setMatrixCols(newCols.length > 0 ? newCols : [{ id: Date.now(), product_id: '', size1_id: '', size2_id: '', marker1: '0', marker2: '0' }]);

        const newCells: Record<string, number> = {};

        // Agrupar los cortes por fabric_id para reconstruir celdas correctamente
        // Para datos legados sin fabric_id, hacer fallback posicional agrupando por posición relativa
        const hasFabricIds = cutsData.some((c: any) => !!c.fabric_id);

        if (hasFabricIds) {
          // Caso moderno: los cortes tienen fabric_id → mapeo directo
          cutsData.forEach((cut: any) => {
            const fc = fCols.find((f: any) => cut.fabric_id && String(f.fabric_id) === String(cut.fabric_id));
            if (!fc) return;

            const cutProdId = cut.product_id;
            if (!cutProdId) return;

            const allSizes = cut.cut_sizes.map((cs: any) => cs.size_id).sort();
            if (allSizes.length === 0) return;
            const lookupKey = `${cutProdId}|${allSizes[0] || ''}|${allSizes[1] || ''}`;
            const col = newCols.find((c: any) => c._colKey === lookupKey);
            if (!col) return;

            cut.cut_sizes.forEach((cs: any) => {
              if (String(cs.size_id) === String(col.size1_id)) {
                newCells[`${fc.id}_${col.id}_1`] = Number(cs.quantity) || 0;
              } else if (String(cs.size_id) === String(col.size2_id)) {
                newCells[`${fc.id}_${col.id}_2`] = Number(cs.quantity) || 0;
              }
            });
          });
        } else {
          // Caso legado: cortes sin fabric_id → usar solo la primera fila de tela
          // (No podemos saber a qué tela pertenece cada corte, mostramos en la primera)
          const fallbackFc = fCols[0];
          if (fallbackFc) {
            cutsData.forEach((cut: any) => {
              const cutProdId = cut.product_id;
              if (!cutProdId) return;

              const allSizes = cut.cut_sizes.map((cs: any) => cs.size_id).sort();
              if (allSizes.length === 0) return;
              const lookupKey = `${cutProdId}|${allSizes[0] || ''}|${allSizes[1] || ''}`;
              const col = newCols.find((c: any) => c._colKey === lookupKey);
              if (!col) return;

              cut.cut_sizes.forEach((cs: any) => {
                if (String(cs.size_id) === String(col.size1_id)) {
                  newCells[`${fallbackFc.id}_${col.id}_1`] = Number(cs.quantity) || 0;
                } else if (String(cs.size_id) === String(col.size2_id)) {
                  newCells[`${fallbackFc.id}_${col.id}_2`] = Number(cs.quantity) || 0;
                }
              });
            });
          }
        }

        console.log('[handleEdit] newCells keys:', Object.keys(newCells).length);
        setMatrixCells(newCells);
      }
      setStep(1);
      setShowModal(true);
    } catch (err) {
      console.error('Error loading order details:', err);
    }
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      const orderPayload: any = {
        internal_code: formData.internal_code,
        client_name: formData.factura_relacionada || formData.internal_code,
        brand: formData.factura_relacionada || formData.internal_code,
        workshop_id: null,
        status: formData.status,
        priority: formData.priority,
        order_type: formData.order_type,
        capas_proyectadas: totalLayersSummary,
        largo_trazo: longitudNum,
        total_kilos_proyectados: (
          fabricColors.reduce((sum, fc) => {
            const metros = fc.longitud_row ? Number(fc.longitud_row) : 0;
            const rendimiento = Number(fc.rendimiento_estimado) > 0 ? Number(fc.rendimiento_estimado) : 3.5;
            return sum + (metros / rendimiento);
          }, 0)
          + cortesAdicionales.reduce((acc, c) => acc + c.fabricColors.reduce((sum: number, fc: any) => {
            const metros = fc.longitud_row ? Number(fc.longitud_row) : 0;
            const rendimiento = Number(fc.rendimiento_estimado) > 0 ? Number(fc.rendimiento_estimado) : 3.5;
            return sum + (metros / rendimiento);
          }, 0), 0)
        ),
        observaciones: formData.observaciones,
        cortador_name: formData.cortador_name,
        scheduled_date: formData.scheduled_date
      };



      let orderId = editingId || currentOrderId;

      // ── REVERSIÓN DE CAPAS Y METROS ANTERIORES (solo si es edición) ───────────────
      // Usamos fabricColors (cargados desde la factura al editar) para saber
      // cuántas capas y metros restaurar.
      if (editingId && formData.status !== 'Planeada') {
        for (const fc of fabricColors) {
          if (fc.fabric_id && Number(fc.layers) > 0) {
            const { data: fab } = await supabase.from('fabrics').select('capas, metros').eq('id', fc.fabric_id).single();
            if (fab) {
              const restoredCapas = (Number(fab.capas) || 0) + (Number(fc.layers) || 0);
              const rowLongitud = fc.longitud_row && Number(fc.longitud_row) > 0 ? Number(fc.longitud_row) : longitudNum;
              const restoredMetros = (Number(fab.metros) || 0) + rowLongitud;
              await supabase.from('fabrics').update({ capas: restoredCapas, metros: restoredMetros }).eq('id', fc.fabric_id);
            }
          }
        }

        // Actualizar la orden y borrar cortes viejos
        let { error: updateError } = await supabase
          .from('orders')
          .update(orderPayload)
          .eq('id', editingId);
        if (updateError && updateError.message?.includes('created_by')) {
          const { created_by, ...payloadWithoutCreatedBy } = orderPayload;
          const { error: retryError } = await supabase
            .from('orders')
            .update(payloadWithoutCreatedBy)
            .eq('id', editingId);
          updateError = retryError;
        }
        if (updateError) throw updateError;

        const { data: oldCuts } = await supabase.from('cuts').select('id').eq('order_id', editingId);
        if (oldCuts && oldCuts.length > 0) {
          const cutIds = oldCuts.map((c: any) => c.id);
          await supabase.from('cut_sizes').delete().in('cut_id', cutIds);
          await supabase.from('cuts').delete().in('id', cutIds);
        }
      } else {
        // Si ya tenemos un currentOrderId, actualizamos en lugar de insertar de nuevo para no duplicarla
        if (currentOrderId) {
          let { error: updateError } = await supabase
            .from('orders')
            .update(orderPayload)
            .eq('id', currentOrderId);
          if (updateError && updateError.message?.includes('created_by')) {
            const { created_by, ...payloadWithoutCreatedBy } = orderPayload;
            const { error: retryError } = await supabase
              .from('orders')
              .update(payloadWithoutCreatedBy)
              .eq('id', currentOrderId);
            updateError = retryError;
          }
          if (updateError) throw updateError;
          orderId = currentOrderId;

          // Borrar cortes anteriores de este borrador para volver a crearlos
          const { data: oldCuts } = await supabase.from('cuts').select('id').eq('order_id', currentOrderId);
          if (oldCuts && oldCuts.length > 0) {
            const cutIds = oldCuts.map((c: any) => c.id);
            await supabase.from('cut_sizes').delete().in('cut_id', cutIds);
            await supabase.from('cuts').delete().in('id', cutIds);
          }
        } else {
          let { data: newOrder, error: orderError } = await supabase
            .from('orders')
            .insert([orderPayload])
            .select()
            .single();
          if (orderError && orderError.message?.includes('created_by')) {
            const { created_by, ...payloadWithoutCreatedBy } = orderPayload;
            const { data: retryOrder, error: retryError } = await supabase
              .from('orders')
              .insert([payloadWithoutCreatedBy])
              .select()
              .single();
            newOrder = retryOrder;
            orderError = retryError;
          }
          if (orderError) throw orderError;
          orderId = newOrder.id;
        }
      }
      setCurrentOrderId(orderId);



      // ── INSERTAR NUEVOS CORTES ────────────────────────────────────────────
      // Rastrear capas y metros a descontar por fabric_id
      const usageByFabric: Record<string, { capas: number, metros: number }> = {};

      for (const fc of fabricColors) {
        if (!fc.nombre_tela && !fc.color_id && !fc.fabric_id) continue;
        const fcLayers = Number(fc.layers) || 0;
        
        // Registrar consumo para la orden principal (una sola vez por fila de tela)
        const fabricKey = fc.fabric_id ? String(fc.fabric_id) : null;
        if (fabricKey) {
          const rowLongitud = fc.longitud_row && Number(fc.longitud_row) > 0 ? Number(fc.longitud_row) : (fcLayers * longitudNum);
          if (!usageByFabric[fabricKey]) usageByFabric[fabricKey] = { capas: 0, metros: 0 };
          usageByFabric[fabricKey].capas += fcLayers;
          usageByFabric[fabricKey].metros += rowLongitud;
        }

        for (const col of matrixCols) {
          if (!col.product_id) continue;

          const qty1 = matrixCells[`${fc.id}_${col.id}_1`] || 0;
          const qty2 = matrixCells[`${fc.id}_${col.id}_2`] || 0;
          if (qty1 === 0 && qty2 === 0) continue;

          // Kilos proporcionales para este corte
          const totalUnitsForFc = (() => {
            let sum = 0;
            matrixCols.forEach((c: any) => {
              sum += matrixCells[`${fc.id}_${c.id}_1`] || 0;
              sum += matrixCells[`${fc.id}_${c.id}_2`] || 0;
            });
            return sum;
          })();
          const itemUnits = qty1 + qty2;
          const fcMetros = fc.longitud_row && Number(fc.longitud_row) > 0 ? Number(fc.longitud_row) : (fcLayers * longitudNum);
          const fcRendimiento = Number(fc.rendimiento_estimado) > 0 ? Number(fc.rendimiento_estimado) : 3.5;
          const fcKilos = fcMetros / fcRendimiento;
          const itemKilos = totalUnitsForFc > 0 ? (fcKilos * itemUnits / totalUnitsForFc) : 0;

          const { data: newCut, error: cutError } = await supabase
            .from('cuts')
            .insert([{
              order_id: orderId,
              product_id: col.product_id,
              color_id: fc.color_id || null,
              fabric_id: fc.fabric_id || null,
              kilos: itemKilos,
              layers: fcLayers,
              consumption: Number(consumoPrenda) || 0,
              // stroke_length = longitud_row / layers para que stroke_length × layers = longitud_row exactamente
              stroke_length: fcLayers > 0 ? (fcMetros / fcLayers) : longitudNum
            }])
            .select()
            .single();

          if (cutError) throw cutError;

          const sizesMap = new Map<string, number>();
          if (qty1 > 0 && col.size1_id) {
            sizesMap.set(col.size1_id, (sizesMap.get(col.size1_id) || 0) + qty1);
          }
          if (qty2 > 0 && col.size2_id) {
            sizesMap.set(col.size2_id, (sizesMap.get(col.size2_id) || 0) + qty2);
          }

          const sizesToInsert = Array.from(sizesMap.entries()).map(([size_id, quantity]) => ({
            cut_id: newCut.id,
            size_id,
            quantity
          }));

          if (sizesToInsert.length > 0) {
            const { error: sizeError } = await supabase.from('cut_sizes').insert(sizesToInsert);
            if (sizeError) throw sizeError;
          }
        }
      }

      // ── CORTES ADICIONALES ────────────────────────────────────────────────
      for (const corte of cortesAdicionales) {
        const corteLongitudNum = parseFloat(corte.longitud) || 1;
        for (const fc of corte.fabricColors) {
          if (!fc.nombre_tela && !fc.color_id && !fc.fabric_id) continue;
          const fcLayers = Number(fc.layers) || 0;

          // Registrar consumo para el corte adicional (una sola vez por fila de tela del corte adicional)
          const fabricKey = fc.fabric_id ? String(fc.fabric_id) : null;
          if (fabricKey) {
            const rowLongitud = fc.longitud_row && Number(fc.longitud_row) > 0 ? Number(fc.longitud_row) : (fcLayers * corteLongitudNum);
            if (!usageByFabric[fabricKey]) usageByFabric[fabricKey] = { capas: 0, metros: 0 };
            usageByFabric[fabricKey].capas += fcLayers;
            usageByFabric[fabricKey].metros += rowLongitud;
          }

          for (const col of corte.matrixCols) {
            if (!col.product_id) continue;
            const qty1 = corte.matrixCells[`${fc.id}_${col.id}_1`] || 0;
            const qty2 = corte.matrixCells[`${fc.id}_${col.id}_2`] || 0;
            if (qty1 === 0 && qty2 === 0) continue;

            const totalUnitsForFc = (() => {
              let sum = 0;
              corte.matrixCols.forEach((c: any) => {
                sum += corte.matrixCells[`${fc.id}_${c.id}_1`] || 0;
                sum += corte.matrixCells[`${fc.id}_${c.id}_2`] || 0;
              });
              return sum;
            })();
            const itemUnits = qty1 + qty2;
            const fcMetros = fc.longitud_row && Number(fc.longitud_row) > 0 ? Number(fc.longitud_row) : (fcLayers * corteLongitudNum);
            const fcRendimiento = Number(fc.rendimiento_estimado) > 0 ? Number(fc.rendimiento_estimado) : 3.5;
            const fcKilos = fcMetros / fcRendimiento;
            const itemKilos = totalUnitsForFc > 0 ? (fcKilos * itemUnits / totalUnitsForFc) : 0;

            const { data: newCut, error: cutError } = await supabase
              .from('cuts')
              .insert([{
                order_id: orderId,
                product_id: col.product_id,
                color_id: fc.color_id || null,
                fabric_id: fc.fabric_id || null,
                kilos: itemKilos,
                layers: fcLayers,
                consumption: Number(consumoPrenda) || 0,
                // stroke_length = fcMetros / layers para que stroke_length × layers = longitud_row exactamente
                stroke_length: fcLayers > 0 ? (fcMetros / fcLayers) : corteLongitudNum
              }])
              .select()
              .single();
            if (cutError) throw cutError;

            const sizesMap = new Map<string, number>();
            if (qty1 > 0 && col.size1_id) sizesMap.set(col.size1_id, (sizesMap.get(col.size1_id) || 0) + qty1);
            if (qty2 > 0 && col.size2_id) sizesMap.set(col.size2_id, (sizesMap.get(col.size2_id) || 0) + qty2);
            const sizesToInsert = Array.from(sizesMap.entries()).map(([size_id, quantity]) => ({ cut_id: newCut.id, size_id, quantity }));
            if (sizesToInsert.length > 0) {
              const { error: sizeError } = await supabase.from('cut_sizes').insert(sizesToInsert);
              if (sizeError) throw sizeError;
            }
          }
        }
      }
      // ─────────────────────────────────────────────────────────────────────

      setStep(3); 
    } catch (err: any) {
      alert('Error: ' + err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleFinishAndSend = async () => {
    setSaving(true);
    try {
      // Guardar los campos editados en Step 3 (prioridad, cortador, fecha) + cambiar estado
      const { error } = await supabase
        .from('orders')
        .update({ 
          status: 'En Corte',
          priority: formData.priority,
          cortador_name: formData.cortador_name,
          scheduled_date: formData.scheduled_date
        })
        .eq('id', currentOrderId || editingId);
      
      if (error) throw error;
      
      const updatedId = currentOrderId || editingId;
      if (updatedId) {
        // Descontar las capas y metros usados de la orden en la tabla fabrics al confirmar y enviar
        const { data: orderCuts } = await supabase
          .from('cuts')
          .select('fabric_id, layers, stroke_length')
          .eq('order_id', updatedId);

        if (orderCuts && orderCuts.length > 0) {
          const layoutGroups: Record<string, { fabric_id: string, layers: number, stroke_length: number }> = {};
          
          orderCuts.forEach((cut: any) => {
            if (!cut.fabric_id) return;
            const key = `${cut.fabric_id}_${cut.stroke_length}`;
            if (!layoutGroups[key]) {
              layoutGroups[key] = {
                fabric_id: cut.fabric_id,
                layers: Number(cut.layers || 0),
                stroke_length: Number(cut.stroke_length || 0)
              };
            } else {
              layoutGroups[key].layers = Math.max(layoutGroups[key].layers, Number(cut.layers || 0));
            }
          });

          const usageByFabric: Record<string, { capas: number, metros: number }> = {};
          Object.values(layoutGroups).forEach(group => {
            if (!usageByFabric[group.fabric_id]) {
              usageByFabric[group.fabric_id] = { capas: 0, metros: 0 };
            }
            usageByFabric[group.fabric_id].capas += group.layers;
            usageByFabric[group.fabric_id].metros += (group.layers * group.stroke_length);
          });

          for (const [fabricId, usage] of Object.entries(usageByFabric)) {
            const { data: fab } = await supabase.from('fabrics').select('capas, metros').eq('id', fabricId).single();
            if (fab) {
              const newCapas = Math.max(0, (Number(fab.capas) || 0) - usage.capas);
              const newMetros = Math.max(0, (Number(fab.metros) || 0) - usage.metros);
              await supabase.from('fabrics').update({ capas: newCapas, metros: newMetros }).eq('id', fabricId);
            }
          }
        }

        // Crear/actualizar los movimientos en inventory_movements
        await syncOrderMovements(String(updatedId), 'En Corte');
      }
      
      setShowModal(false);
      setStep(1);
      setEditingId(null);
      setCurrentOrderId(null);
      fetchData();
    } catch (err: any) {
      alert('Error al enviar a cortador: ' + err.message);
    } finally {
      setSaving(false);
    }
  };

  const filteredOrders = data.filter(order => {
    if (filterType !== 'all') {
      if (filterType === 'Cortado') {
        if (order.status !== 'Cortado' && order.status !== 'Completada' && order.status !== 'Terminada') return false;
      } else if (order.status !== filterType) {
        return false;
      }
    }
    if (filterBrand && (order.brand || '') !== filterBrand) return false;
    if (filterDateRange && order.created_at) {
      const createdMs = new Date(order.created_at).getTime();
      const nowMs = Date.now();
      if (filterDateRange === 'today' && new Date(order.created_at).toDateString() !== new Date().toDateString()) return false;
      if (filterDateRange === '7d' && nowMs - createdMs > 7 * 86400000) return false;
      if (filterDateRange === '30d' && nowMs - createdMs > 30 * 86400000) return false;
    }
    const query = searchQuery.toLowerCase().trim();
    if (!query) return true;
    return (
      (order.internal_code && order.internal_code.toLowerCase().includes(query)) ||
      (order.client_name && order.client_name.toLowerCase().includes(query)) ||
      (order.brand && order.brand.toLowerCase().includes(query))
    );
  });

  const uniqueBrands = Array.from(new Set(data.map((o: any) => (o.brand || '').trim()).filter(Boolean))).sort() as string[];

  const stats = {
    total: data.length,
    planeada: data.filter(o => o.status === 'Planeada').length,
    enCorte: data.filter(o => o.status === 'En Corte').length,
    cortado: data.filter(o => o.status === 'Cortado' || o.status === 'Completada' || o.status === 'Terminada').length
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: breiner2 ? '1.25rem' : '2rem', padding: '1rem', backgroundColor: breiner2 ? 'transparent' : '#fcfcfc', minHeight: '100vh' }}>
      
      {/* Dashboard Summary (solo vista clásica) */}
      {!breiner2 && (
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '1.5rem' }}>
        {[
          { label: 'Total Órdenes', value: stats.total, color: '#80082E', icon: Package },
          { label: 'Planeadas', value: stats.planeada, color: '#64748b', icon: Info },
          { label: 'En Proceso', value: stats.enCorte, color: '#f59e0b', icon: Activity },
          { label: 'Completadas', value: stats.cortado, color: '#10b981', icon: CheckCircle }
        ].map((stat, i) => (
          <div key={i} className="card" style={{ display: 'flex', alignItems: 'center', gap: '1.5rem', padding: '1.5rem', borderLeft: `6px solid ${stat.color}` }}>
            <div style={{ backgroundColor: `${stat.color}15`, padding: '1rem', borderRadius: '12px' }}>
              <stat.icon size={24} style={{ color: stat.color }} />
            </div>
            <div>
              <p style={{ fontSize: '0.75rem', fontWeight: '700', color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.05em' }}>{stat.label}</p>
              <h2 style={{ fontSize: '1.75rem', fontWeight: '900', margin: 0 }}>{stat.value}</h2>
            </div>
          </div>
        ))}
      </div>
      )}

      <div style={breiner2 ? {
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        flexWrap: 'wrap',
        gap: '1rem',
        padding: '1.35rem 1.75rem',
        borderRadius: '18px',
        position: 'relative',
        overflow: 'hidden',
        backgroundColor: '#3a041d',
        boxShadow: '0 10px 28px rgba(72, 4, 34, 0.28)',
        border: '1px solid rgba(255,255,255,0.16)'
      } : { display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
        {breiner2 && (
          <div style={{
            position: 'absolute',
            inset: 0,
            backgroundImage: 'linear-gradient(90deg, rgba(48,4,26,0.76) 0%, rgba(157,23,77,0.12) 55%, rgba(48,4,26,0.45) 100%), url(/images/textile-fashion-bg.jpg)',
            backgroundSize: 'cover',
            backgroundPosition: 'center',
            filter: 'brightness(1.42) contrast(1.18) saturate(1.3)',
            pointerEvents: 'none',
            zIndex: 0
          }} />
        )}
        <div style={breiner2 ? { display: 'flex', alignItems: 'center', gap: '1rem', position: 'relative', zIndex: 1 } : undefined}>
          {breiner2 ? (
            <>
              <div style={{ width: '54px', height: '54px', background: 'linear-gradient(135deg, #f43f5e 0%, #db2777 50%, #be185d 100%)', borderRadius: '14px', color: 'white', display: 'flex', alignItems: 'center', justifyContent: 'center', boxShadow: '0 6px 16px rgba(219, 39, 119, 0.4)' }}>
                <Scissors size={26} style={{ transform: 'rotate(-45deg)' }} />
              </div>
              <div>
                <h1 style={{ fontSize: '1.65rem', fontWeight: '900', margin: 0, color: 'white', letterSpacing: '-0.02em' }}>
                  Órdenes de Corte
                </h1>
                <p style={{ color: 'rgba(255,255,255,0.85)', fontSize: '0.86rem', margin: '0.15rem 0 0', fontWeight: '500' }}>
                  Gestión, trazabilidad y control de consumo textil
                </p>
              </div>
            </>
          ) : (
            <>
              <span style={{ fontSize: '0.75rem', fontWeight: '800', color: '#80082E', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                Etapa de Producción
              </span>
              <h1 style={{ fontSize: '1.75rem', fontWeight: '950', margin: '0.25rem 0 0', color: '#0f172a', display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                <div style={{ padding: '0.5rem', backgroundColor: '#80082E', borderRadius: '12px', color: 'white', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <Scissors size={24} style={{ transform: 'rotate(-45deg)' }} />
                </div>
                Órdenes de Corte
              </h1>
              <p style={{ color: 'var(--text-muted)', fontSize: '0.875rem', marginTop: '0.25rem' }}>Gestión, trazabilidad y control de consumo textil.</p>
            </>
          )}
        </div>
        <div style={{ display: 'flex', gap: '1rem' }}>
          <button className="btn btn-secondary" onClick={fetchData}><Activity size={18} /> Actualizar</button>
          <button className="btn btn-secondary" style={{ padding: '0.75rem 1.5rem', fontSize: '1rem', fontWeight: '700', backgroundColor: '#f8fafc' }} onClick={() => router.push('/orders/design')}>
            <Code size={20} style={{ color: 'var(--primary)' }} /> Diseño (XML)
          </button>
          <button className="btn btn-primary" style={{ padding: '0.75rem 1.5rem', fontSize: '1rem', fontWeight: '700' }} onClick={() => { 
            fetchMasters();
            const randomCode = `OC-${Math.random().toString(36).substring(2, 7).toUpperCase()}`;
            const sortedFabrics = fabrics && fabrics.length > 0 ? [...fabrics].sort((a, b) => b.id - a.id) : [];
            const latestFactura = sortedFabrics.length > 0 ? (sortedFabrics[0].factura_relacionada ?? '') : '';
            setFormData({ 
              status: 'Planeada', 
              priority: 'Media', 
              client_name: '', 
              brand: '', 
              product_id: '',
              factura_relacionada: latestFactura,
              workshop_id: '',
              internal_code: randomCode, 
              order_type: 'corte', 
              observaciones: '',
              cortador_name: '',
              scheduled_date: new Date().toISOString().split('T')[0] 
            });
            setEditingId(null);
            setCurrentOrderId(null);
            setStep(1); 
            setFabricColors([{ id: Date.now(), color_id: '', kilos: '', layers: '', observation: '', capas_definidas: '' }]);
            setMatrixCols([{ id: Date.now(), product_id: '', size1_id: '', size2_id: '', marker1: '0', marker2: '0' }]);
            setMatrixCells({});
            setCortesAdicionales([]);
            setShowModal(true); 
            
            // Auto-fetch if there is a latest factura
            if (latestFactura) {
              setTimeout(() => {
                const btn = document.getElementById('btn-buscar-telas');
                if (btn) btn.click();
              }, 100);
            }
          }}>
            <Plus size={20} /> Nueva Orden de Corte
          </button>
        </div>
      </div>

      {/* KPIs Ejecutivos Breiner 2.0 */}
      {breiner2 && (() => {
        const totalOrds = stats.total;
        const planCount = stats.planeada;
        const cutCount = stats.enCorte;
        const doneCount = stats.cortado;
        return (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(230px, 1fr))', gap: '1.15rem' }}>
            <div className="card" style={{ padding: '1.45rem 1.5rem', display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '1rem' }}>
                <div>
                  <p style={{ fontSize: '0.76rem', fontWeight: '800', color: '#475569', margin: 0, textTransform: 'uppercase', letterSpacing: '0.04em' }}>Total Órdenes</p>
                  <h3 style={{ fontSize: '2.55rem', fontWeight: '950', margin: '0.2rem 0', color: '#0f172a', lineHeight: 1, letterSpacing: '-0.03em' }}>{totalOrds}</h3>
                  <p style={{ fontSize: '0.74rem', fontWeight: '700', color: '#2563eb', margin: 0 }}>En historial activo</p>
                </div>
                <div style={{ width: '58px', height: '58px', borderRadius: '16px', backgroundColor: 'rgba(255,255,255,0.94)', border: '2px solid #93c5fd', color: '#2563eb', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, boxShadow: '0 6px 14px rgba(37, 99, 235, 0.16)' }}>
                  <Scissors size={28} />
                </div>
              </div>
              <div style={{ height: '6px', borderRadius: '999px', overflow: 'hidden', backgroundColor: 'rgba(255,255,255,0.7)' }}>
                <div style={{ width: '100%', height: '100%', backgroundColor: '#2563eb', borderRadius: '999px' }} />
              </div>
            </div>

            <div className="card" style={{ padding: '1.45rem 1.5rem', display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '1rem' }}>
                <div>
                  <p style={{ fontSize: '0.76rem', fontWeight: '800', color: '#475569', margin: 0, textTransform: 'uppercase', letterSpacing: '0.04em' }}>Planeadas</p>
                  <h3 style={{ fontSize: '2.55rem', fontWeight: '950', margin: '0.2rem 0', color: '#0f172a', lineHeight: 1, letterSpacing: '-0.03em' }}>{planCount}</h3>
                  <p style={{ fontSize: '0.74rem', fontWeight: '700', color: '#d97706', margin: 0 }}>{totalOrds > 0 ? Math.round((planCount / totalOrds) * 100) : 0}% listas para mesa</p>
                </div>
                <div style={{ width: '58px', height: '58px', borderRadius: '16px', backgroundColor: 'rgba(255,255,255,0.94)', border: '2px solid #fbbf24', color: '#d97706', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, boxShadow: '0 6px 14px rgba(217, 119, 6, 0.16)' }}>
                  <Layers size={28} />
                </div>
              </div>
              <div style={{ height: '6px', borderRadius: '999px', overflow: 'hidden', backgroundColor: 'rgba(255,255,255,0.7)' }}>
                <div style={{ width: `${totalOrds > 0 ? (planCount / totalOrds) * 100 : 0}%`, height: '100%', backgroundColor: '#d97706', borderRadius: '999px' }} />
              </div>
            </div>

            <div className="card" style={{ padding: '1.45rem 1.5rem', display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '1rem' }}>
                <div>
                  <p style={{ fontSize: '0.76rem', fontWeight: '800', color: '#475569', margin: 0, textTransform: 'uppercase', letterSpacing: '0.04em' }}>En Corte</p>
                  <h3 style={{ fontSize: '2.55rem', fontWeight: '950', margin: '0.2rem 0', color: '#0f172a', lineHeight: 1, letterSpacing: '-0.03em' }}>{cutCount}</h3>
                  <p style={{ fontSize: '0.74rem', fontWeight: '700', color: '#e11d48', margin: 0 }}>{totalOrds > 0 ? Math.round((cutCount / totalOrds) * 100) : 0}% en proceso físico</p>
                </div>
                <div style={{ width: '58px', height: '58px', borderRadius: '16px', backgroundColor: 'rgba(255,255,255,0.94)', border: '2px solid #fda4af', color: '#e11d48', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, boxShadow: '0 6px 14px rgba(225, 29, 72, 0.16)' }}>
                  <Activity size={28} />
                </div>
              </div>
              <div style={{ height: '6px', borderRadius: '999px', overflow: 'hidden', backgroundColor: 'rgba(255,255,255,0.7)' }}>
                <div style={{ width: `${totalOrds > 0 ? (cutCount / totalOrds) * 100 : 0}%`, height: '100%', backgroundColor: '#e11d48', borderRadius: '999px' }} />
              </div>
            </div>

            <div className="card" style={{ padding: '1.45rem 1.5rem', display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '1rem' }}>
                <div>
                  <p style={{ fontSize: '0.76rem', fontWeight: '800', color: '#475569', margin: 0, textTransform: 'uppercase', letterSpacing: '0.04em' }}>Cortadas</p>
                  <h3 style={{ fontSize: '2.55rem', fontWeight: '950', margin: '0.2rem 0', color: '#0f172a', lineHeight: 1, letterSpacing: '-0.03em' }}>{doneCount}</h3>
                  <p style={{ fontSize: '0.74rem', fontWeight: '700', color: '#16a34a', margin: 0 }}>{totalOrds > 0 ? Math.round((doneCount / totalOrds) * 100) : 0}% completadas</p>
                </div>
                <div style={{ width: '58px', height: '58px', borderRadius: '16px', backgroundColor: 'rgba(255,255,255,0.94)', border: '2px solid #86efac', color: '#16a34a', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, boxShadow: '0 6px 14px rgba(22, 163, 74, 0.16)' }}>
                  <CheckCircle size={28} />
                </div>
              </div>
              <div style={{ height: '6px', borderRadius: '999px', overflow: 'hidden', backgroundColor: 'rgba(255,255,255,0.7)' }}>
                <div style={{ width: `${totalOrds > 0 ? (doneCount / totalOrds) * 100 : 0}%`, height: '100%', backgroundColor: '#16a34a', borderRadius: '999px' }} />
              </div>
            </div>
          </div>
        );
      })()}

      {/* Tabs Filtros */}
      <div style={{ display: 'flex', gap: '0.6rem', backgroundColor: breiner2 ? 'transparent' : 'white', padding: breiner2 ? '0' : '0.5rem', borderRadius: '12px', width: 'fit-content', border: breiner2 ? 'none' : '1px solid var(--border)', flexWrap: 'wrap' }}>
        {['all', 'Planeada', 'En Corte', 'Cortado'].map(state => {
          const active = filterType === state || (state === 'all' && filterType === 'all');
          return (
            <button key={state} onClick={() => { setFilterType(state === 'all' ? 'all' : state); setOrdersPage(0); }}
              className="btn"
              style={{
                borderRadius: '10px',
                padding: '0.52rem 1.1rem',
                backgroundColor: active ? '#74082a' : 'white',
                color: active ? 'white' : '#334155',
                border: active ? 'none' : '1px solid #e2e8f0',
                fontWeight: active ? '800' : '600',
                fontSize: '0.82rem',
                boxShadow: active ? '0 4px 10px rgba(116, 8, 42, 0.2)' : 'none'
              }}>
              {state === 'all' ? 'Todas' : state}
            </button>
          );
        })}
      </div>

      {/* Tabla Principal */}
      <div className="card" style={{ padding: '0', overflow: 'hidden', border: '1px solid #e2e8f0', borderRadius: '16px', backgroundColor: 'white' }}>
        {breiner2 ? (
          <div style={{ padding: '1rem 1.25rem', borderBottom: '1px solid #e2e8f0', backgroundColor: 'white', display: 'flex', gap: '0.65rem', flexWrap: 'wrap', alignItems: 'center' }}>
            <div style={{ position: 'relative', flex: '1 1 240px' }}>
              <Search size={16} style={{ position: 'absolute', left: '0.875rem', top: '50%', transform: 'translateY(-50%)', color: '#94a3b8' }} />
              <input
                type="text"
                placeholder="Buscar por código, cliente o marca..."
                value={searchQuery}
                onChange={e => { setSearchQuery(e.target.value); setOrdersPage(0); }}
                style={{ width: '100%', padding: '0.56rem 1rem 0.56rem 2.4rem', borderRadius: '10px', border: '1px solid #e2e8f0', fontSize: '0.82rem', backgroundColor: '#f8fafc', color: '#0f172a' }}
              />
            </div>
            <select
              value={filterType}
              onChange={e => { setFilterType(e.target.value); setOrdersPage(0); }}
              style={{ padding: '0.56rem 0.85rem', borderRadius: '10px', border: '1px solid #e2e8f0', fontSize: '0.8rem', fontWeight: '600', color: '#334155', backgroundColor: 'white', cursor: 'pointer' }}
            >
              <option value="all">Todos los Estados</option>
              <option value="Planeada">Planeada</option>
              <option value="En Corte">En Corte</option>
              <option value="Cortado">Cortado</option>
            </select>
            <select
              value={filterBrand}
              onChange={e => { setFilterBrand(e.target.value); setOrdersPage(0); }}
              style={{ padding: '0.56rem 0.85rem', borderRadius: '10px', border: '1px solid #e2e8f0', fontSize: '0.8rem', fontWeight: '600', color: '#334155', backgroundColor: 'white', cursor: 'pointer', maxWidth: '185px' }}
            >
              <option value="">Todas las Marcas</option>
              {uniqueBrands.map(b => (
                <option key={b} value={b}>{b}</option>
              ))}
            </select>
            <select
              value={filterDateRange}
              onChange={e => { setFilterDateRange(e.target.value); setOrdersPage(0); }}
              style={{ padding: '0.56rem 0.85rem', borderRadius: '10px', border: '1px solid #e2e8f0', fontSize: '0.8rem', fontWeight: '600', color: '#334155', backgroundColor: 'white', cursor: 'pointer' }}
            >
              <option value="">Rango de Fechas</option>
              <option value="today">Hoy</option>
              <option value="7d">Últimos 7 días</option>
              <option value="30d">Últimos 30 días</option>
            </select>
            <button
              type="button"
              onClick={() => { setSearchQuery(''); setFilterType('all'); setFilterBrand(''); setFilterDateRange(''); setOrdersPage(0); }}
              style={{ padding: '0.56rem 0.9rem', borderRadius: '10px', border: '1px solid #e2e8f0', backgroundColor: 'white', color: '#334155', fontSize: '0.8rem', fontWeight: '700', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}
            >
              <RotateCcw size={14} /> Limpiar
            </button>
          </div>
        ) : (
        <div style={{ padding: '1.5rem', borderBottom: '1px solid var(--border)', backgroundColor: '#fcfcfc' }}>
          <div style={{ position: 'relative', width: '400px' }}>
            <Search size={18} style={{ position: 'absolute', left: '1rem', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
            <input 
              type="text" 
              placeholder="Buscar por código, cliente o referencia..." 
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              style={{ width: '100%', padding: '0.75rem 1rem 0.75rem 3rem', borderRadius: '10px', border: '1.5px solid var(--border)', fontSize: '0.875rem' }} 
            />
          </div>
        </div>
        )}
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: breiner2 ? '0.82rem' : undefined }}>
            <thead>
              {breiner2 ? (
                <tr style={{ textAlign: 'left', borderBottom: '1px solid #e2e8f0', backgroundColor: '#f8fafc', color: '#475569', fontSize: '0.73rem', fontWeight: '700' }}>
                  <th style={{ padding: '0.8rem 0.6rem 0.8rem 1.25rem', width: '32px' }}><input type="checkbox" aria-label="Seleccionar todos" /></th>
                  <th style={{ padding: '0.8rem 0.75rem' }}>Orden</th>
                  <th style={{ padding: '0.8rem 0.75rem' }}>Cliente / Marca</th>
                  <th style={{ padding: '0.8rem 0.6rem', textAlign: 'right' }}>Capas</th>
                  <th style={{ padding: '0.8rem 0.6rem', textAlign: 'right' }}>Kilos</th>
                  <th style={{ padding: '0.8rem 0.6rem', textAlign: 'center' }}>Avance</th>
                  <th style={{ padding: '0.8rem 0.75rem' }}>Estado</th>
                  <th style={{ padding: '0.8rem 0.75rem' }}>Fecha</th>
                  <th style={{ padding: '0.8rem 1.25rem 0.8rem 0.75rem', textAlign: 'right' }}>Acciones</th>
                </tr>
              ) : (
                <tr style={{ textAlign: 'left', borderBottom: '1px solid var(--border)', backgroundColor: '#f8fafc' }}>
                  <th style={{ padding: '1.25rem 1.5rem', fontSize: '0.7rem', fontWeight: '800', color: '#64748b', textTransform: 'uppercase' }}>Cód. Interno</th>
                  <th style={{ padding: '1.25rem 1.5rem', fontSize: '0.7rem', fontWeight: '800', color: '#64748b', textTransform: 'uppercase' }}>Fecha</th>
                  <th style={{ padding: '1.25rem 1.5rem', fontSize: '0.7rem', fontWeight: '800', color: '#64748b', textTransform: 'uppercase' }}>Cliente / Marca</th>
                  <th style={{ padding: '1.25rem 1.5rem', fontSize: '0.7rem', fontWeight: '800', color: '#64748b', textTransform: 'uppercase' }}>Capas</th>
                  <th style={{ padding: '1.25rem 1.5rem', fontSize: '0.7rem', fontWeight: '800', color: '#64748b', textTransform: 'uppercase' }}>Kilos</th>
                  <th style={{ padding: '1.25rem 1.5rem', fontSize: '0.7rem', fontWeight: '800', color: '#64748b', textTransform: 'uppercase' }}>Estado</th>
                  <th style={{ padding: '1.25rem 1.5rem', fontSize: '0.7rem', fontWeight: '800', color: '#64748b', textTransform: 'uppercase', textAlign: 'right' }}>Acciones</th>
                </tr>
              )}
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={breiner2 ? 9 : 7} style={{ padding: '5rem', textAlign: 'center' }}><Loader2 className="animate-spin" size={48} style={{ color: 'var(--primary)', opacity: 0.5 }} /></td></tr>
              ) : breiner2 ? (
                filteredOrders.slice(ordersPage * pageSize, (ordersPage + 1) * pageSize).map(order => {
                  const cutsLayers = order.cuts?.reduce((acc: number, c: any) => acc + (c.layers || 0), 0) || 0;
                  const finalLayers = cutsLayers > 0 ? cutsLayers : (order.capas_proyectadas || 0);
                  const cutsKilos = order.cuts?.reduce((acc: number, c: any) => acc + (c.kilos || 0), 0) || 0;
                  const finalKilos = cutsKilos > 0 ? cutsKilos : (Number(order.total_kilos_proyectados) || 0);
                  const isCancelled = order.status === 'Cerrada' && (order.observaciones || '').includes('ORDEN ANULADA POR SUPERADMINISTRADOR');
                  const statusLabel = isCancelled ? 'Anulada' : (order.status || 'Planeada');
                  const pct = isCancelled ? 0 : order.status === 'Cortado' || order.status === 'Completada' || order.status === 'Terminada' ? 100 : order.status === 'En Corte' ? 60 : 20;
                  const stColors = isCancelled
                    ? { bg: '#fee2e2', color: '#dc2626', border: '#fecaca', dot: '#dc2626' }
                    : order.status === 'Planeada'
                      ? { bg: '#eff6ff', color: '#1d4ed8', border: '#dbeafe', dot: '#2563eb' }
                      : order.status === 'En Corte'
                        ? { bg: '#fef3c7', color: '#b45309', border: '#fde68a', dot: '#d97706' }
                        : { bg: '#dcfce7', color: '#15803d', border: '#bbf7d0', dot: '#16a34a' };
                  return (
                    <tr
                      key={order.id}
                      style={{ borderBottom: '1px solid #f1f5f9', transition: 'background 0.15s' }}
                      onMouseEnter={e => { e.currentTarget.style.backgroundColor = '#f8fafc'; }}
                      onMouseLeave={e => { e.currentTarget.style.backgroundColor = 'white'; }}
                    >
                      <td style={{ padding: '0.85rem 0.6rem 0.85rem 1.25rem' }}><input type="checkbox" aria-label={order.internal_code} /></td>
                      <td style={{ padding: '0.85rem 0.75rem' }}>
                        <div style={{ fontWeight: '900', color: order.internal_code?.startsWith('CMP') ? '#1d4ed8' : '#74082a', fontSize: '0.86rem' }}>
                          {order.internal_code}
                        </div>
                        {order.internal_code?.startsWith('CMP-P-') && (
                          <span style={{ fontSize: '0.66rem', fontWeight: '800', color: '#15803d', backgroundColor: '#dcfce7', padding: '0.1rem 0.45rem', borderRadius: '6px', display: 'inline-block', marginTop: '0.15rem' }}>
                            Prenda Compuesta • Primaria
                          </span>
                        )}
                        {order.internal_code?.startsWith('CMP-S-') && (
                          <span style={{ fontSize: '0.66rem', fontWeight: '800', color: '#b45309', backgroundColor: '#fef3c7', padding: '0.1rem 0.45rem', borderRadius: '6px', display: 'inline-block', marginTop: '0.15rem' }}>
                            Compuesta • Secundaria {order.parent_primary_code ? `(${order.parent_primary_code})` : ''}
                          </span>
                        )}
                      </td>
                      <td style={{ padding: '0.75rem 0.75rem' }}>
                        <div style={{ fontWeight: '800', color: '#0f172a', fontSize: '0.84rem' }}>{order.client_name || '—'}</div>
                        <div style={{ fontSize: '0.72rem', fontWeight: '600', color: '#64748b' }}>{order.brand || 'Sin marca'}</div>
                      </td>
                      <td style={{ padding: '0.75rem 0.6rem', textAlign: 'right', fontWeight: '800', color: '#0f172a', fontSize: '0.84rem' }}>{finalLayers}</td>
                      <td style={{ padding: '0.75rem 0.6rem', textAlign: 'right', fontWeight: '800', color: '#334155', fontSize: '0.84rem' }}>{finalKilos.toFixed(1)} kg</td>
                      <td style={{ padding: '0.75rem 0.6rem', textAlign: 'center' }}>
                        <div style={{ position: 'relative', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: '38px', height: '38px' }}>
                          <svg width="38" height="38" viewBox="0 0 38 38" style={{ transform: 'rotate(-90deg)' }}>
                            <circle cx="19" cy="19" r="15" fill="none" stroke="#e2e8f0" strokeWidth="3.5" />
                            <circle cx="19" cy="19" r="15" fill="none" stroke={pct === 100 ? '#10b981' : pct >= 50 ? '#f59e0b' : '#3b82f6'} strokeWidth="3.5" strokeDasharray={94.2} strokeDashoffset={94.2 - (94.2 * pct) / 100} strokeLinecap="round" />
                          </svg>
                          <span style={{ position: 'absolute', fontSize: '0.66rem', fontWeight: '800', color: '#0f172a' }}>{pct}%</span>
                        </div>
                      </td>
                      <td style={{ padding: '0.75rem 0.75rem', whiteSpace: 'nowrap' }}>
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', fontSize: '0.72rem', padding: '0.24rem 0.6rem', borderRadius: '999px', backgroundColor: stColors.bg, color: stColors.color, border: `1px solid ${stColors.border}`, fontWeight: '700' }}>
                          <span style={{ width: '6px', height: '6px', borderRadius: '50%', backgroundColor: stColors.dot }} />
                          {statusLabel}
                        </span>
                      </td>
                      <td style={{ padding: '0.75rem 0.75rem', color: '#475569', fontSize: '0.76rem', whiteSpace: 'nowrap' }}>
                        {order.created_at ? new Date(order.created_at).toLocaleDateString('es-CO') : '—'}
                      </td>
                      <td style={{ padding: '0.75rem 1.25rem 0.75rem 0.75rem', textAlign: 'right', whiteSpace: 'nowrap', position: 'relative' }}>
                        <div style={{ display: 'inline-flex', gap: '0.35rem', alignItems: 'center' }}>
                          <button
                            type="button"
                            onClick={async () => {
                              const { data: cuts } = await supabase.from('cuts').select('*, cut_sizes(*)').eq('order_id', order.id);
                              setViewCuts(cuts || []);
                              setViewingOrder(order);
                            }}
                            style={{ padding: '0.42rem 0.95rem', fontSize: '0.75rem', fontWeight: '800', backgroundColor: '#74082a', color: 'white', border: 'none', borderRadius: '8px', cursor: 'pointer' }}
                          >
                            Ver Detalle
                          </button>
                          {(isAdmin || isSuperAdmin) && (
                            <button
                              type="button"
                              onClick={() => setOpenRowMenuId(prev => prev === order.id ? null : order.id)}
                              style={{ padding: '0.35rem', backgroundColor: 'transparent', color: '#64748b', border: 'none', borderRadius: '6px', cursor: 'pointer', display: 'inline-flex' }}
                              title="Más acciones"
                            >
                              <MoreVertical size={16} />
                            </button>
                          )}
                        </div>
                        {openRowMenuId === order.id && (
                          <div style={{ position: 'absolute', right: '1.25rem', top: '100%', zIndex: 30, backgroundColor: 'white', border: '1px solid #e2e8f0', borderRadius: '10px', boxShadow: '0 10px 25px rgba(15,23,42,0.12)', padding: '0.35rem', minWidth: '175px', textAlign: 'left' }}>
                            {isAdmin && (order.status === 'Cortado' || order.status === 'Completada') && (
                              <button type="button" onClick={() => { setOpenRowMenuId(null); handleRevertOrder(order.id, order.internal_code); }} style={{ width: '100%', padding: '0.45rem 0.65rem', fontSize: '0.76rem', fontWeight: '600', color: '#d97706', backgroundColor: 'transparent', border: 'none', borderRadius: '6px', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                                <RotateCcw size={14} /> Revertir a En Corte
                              </button>
                            )}
                            {isSuperAdmin && (
                              <button type="button" onClick={() => { setOpenRowMenuId(null); handleRevertToPlaneada(order.id, order.internal_code); }} style={{ width: '100%', padding: '0.45rem 0.65rem', fontSize: '0.76rem', fontWeight: '600', color: '#7c3aed', backgroundColor: 'transparent', border: 'none', borderRadius: '6px', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                                <RotateCcw size={14} /> {order.status === 'Planeada' ? 'Limpiar' : 'Revertir a Planeada'}
                              </button>
                            )}
                            {isSuperAdmin && !isCancelled && (
                              <button type="button" onClick={() => { setOpenRowMenuId(null); handleCancelOrder(order.id, order.internal_code); }} style={{ width: '100%', padding: '0.45rem 0.65rem', fontSize: '0.76rem', fontWeight: '600', color: '#dc2626', backgroundColor: 'transparent', border: 'none', borderRadius: '6px', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                                <X size={14} /> Anular Orden
                              </button>
                            )}
                            {isAdmin && (
                              <button type="button" onClick={() => { setOpenRowMenuId(null); handleDeleteOrder(order.id, order.internal_code); }} style={{ width: '100%', padding: '0.45rem 0.65rem', fontSize: '0.76rem', fontWeight: '600', color: '#ef4444', backgroundColor: 'transparent', border: 'none', borderRadius: '6px', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                                <Trash2 size={14} /> Eliminar Orden
                              </button>
                            )}
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })
              ) : (
                filteredOrders.slice(ordersPage * (breiner2 ? pageSize : 10), (ordersPage + 1) * (breiner2 ? pageSize : 10)).map(order => (
                  <tr key={order.id} style={{ borderBottom: '1px solid var(--border)', transition: 'background 0.2s' }} className="hover-row">
                    <td style={{ padding: '1rem 1.5rem' }}>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
                        <span style={{ fontWeight: '900', color: order.internal_code?.startsWith('CMP') ? '#1d4ed8' : 'var(--primary)', fontSize: '0.95rem' }}>
                          {order.internal_code}
                        </span>
                        {order.internal_code?.startsWith('CMP-P-') && (
                          <span style={{ fontSize: '0.68rem', fontWeight: '900', color: '#15803d', backgroundColor: '#dcfce7', padding: '0.15rem 0.5rem', borderRadius: '6px', width: 'fit-content' }}>
                            ⭐ Prenda Compuesta · Tela Primaria
                          </span>
                        )}
                        {order.internal_code?.startsWith('CMP-S-') && (
                          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.15rem' }}>
                            <span style={{ fontSize: '0.68rem', fontWeight: '900', color: '#b45309', backgroundColor: '#fef3c7', padding: '0.15rem 0.5rem', borderRadius: '6px', width: 'fit-content' }}>
                              🎨 Prenda Compuesta · Tela Secundaria
                            </span>
                            {order.parent_primary_code && (
                              <span style={{ fontSize: '0.68rem', fontWeight: '800', color: '#1d4ed8', backgroundColor: '#eff6ff', padding: '0.1rem 0.4rem', borderRadius: '4px', width: 'fit-content', border: '1px solid #bfdbfe' }}>
                                🔗 Hija de: {order.parent_primary_code}
                              </span>
                            )}
                          </div>
                        )}
                      </div>
                    </td>
                    <td style={{ padding: '1rem 1.5rem', fontSize: '0.85rem', color: 'var(--text-muted)' }}>
                      {order.created_at ? new Date(order.created_at).toLocaleDateString('es-CO') : '—'}
                    </td>
                    <td style={{ padding: '1rem 1.5rem' }}>
                      <div style={{ fontWeight: '700', color: 'var(--text)' }}>{order.client_name || '—'}</div>
                      <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>{order.brand || 'Sin marca'}</div>
                    </td>
                    <td style={{ padding: '1rem 1.5rem', fontSize: '0.9rem', fontWeight: '600' }}>
                      {(() => {
                        const cutsLayers = order.cuts?.reduce((acc: number, c: any) => acc + (c.layers || 0), 0) || 0;
                        return cutsLayers > 0 ? cutsLayers : (order.capas_proyectadas || 0);
                      })()}
                    </td>
                    <td style={{ padding: '1rem 1.5rem', fontSize: '0.9rem', fontWeight: '600' }}>
                      {(() => {
                        const cutsKilos = order.cuts?.reduce((acc: number, c: any) => acc + (c.kilos || 0), 0) || 0;
                        const finalKilos = cutsKilos > 0 ? cutsKilos : (Number(order.total_kilos_proyectados) || 0);
                        return `${finalKilos.toFixed(1)} kg`;
                      })()}
                    </td>
                    <td style={{ padding: '1rem 1.5rem' }}>
                      {(() => {
                        const isCancelled = order.status === 'Cerrada' && (order.observaciones || '').includes('ORDEN ANULADA POR SUPERADMINISTRADOR');
                        const statusLabel = isCancelled ? 'ANULADA' : (order.status || 'Planeada').toUpperCase();
                        const badgeBg = isCancelled ? '#fef2f2' : order.status === 'Planeada' ? '#f1f5f9' : order.status === 'En Corte' ? '#fffbeb' : '#ecfdf5';
                        const badgeColor = isCancelled ? '#dc2626' : order.status === 'Planeada' ? '#64748b' : order.status === 'En Corte' ? '#b45309' : '#059669';

                        return (
                          <span className="badge" style={{ 
                            backgroundColor: badgeBg,
                            color: badgeColor,
                            padding: '0.4rem 0.8rem',
                            fontWeight: '800',
                            fontSize: '0.7rem',
                            borderRadius: '999px',
                            border: '1px solid currentColor'
                          }}>
                            {statusLabel}
                          </span>
                        );
                      })()}
                    </td>
                    <td style={{ padding: '1rem 1.5rem', textAlign: 'right' }}>
                      <div style={{ display: 'flex', gap: '0.5rem', justifyContent: 'flex-end', alignItems: 'center' }}>
                        <button
                          className="btn btn-secondary"
                          onClick={async () => {
                            const { data: cuts } = await supabase
                              .from('cuts')
                              .select('*, cut_sizes(*)')
                              .eq('order_id', order.id);
                            setViewCuts(cuts || []);
                            setViewingOrder(order);
                          }}
                          style={{ padding: '0.5rem 1rem', fontSize: '0.75rem', fontWeight: '700', display: 'flex', alignItems: 'center', gap: '0.4rem' }}
                        >
                          <Info size={14} /> Ver Detalle
                        </button>
                        {isAdmin && (
                          <button
                            onClick={() => handleDeleteOrder(order.id, order.internal_code)}
                            title="Eliminar orden"
                            style={{
                              padding: '0.5rem',
                              borderRadius: '8px',
                              border: '1.5px solid #fecaca',
                              backgroundColor: '#fff5f5',
                              color: '#ef4444',
                              cursor: 'pointer',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              flexShrink: 0
                            }}
                          >
                            <Trash2 size={14} />
                          </button>
                        )}
                        {isAdmin && (order.status === 'Cortado' || order.status === 'Completada') && (
                          <button
                            onClick={() => handleRevertOrder(order.id, order.internal_code)}
                            title="Revertir a En Corte"
                            style={{
                              padding: '0.5rem 0.75rem',
                              borderRadius: '8px',
                              border: '1.5px solid #fed7aa',
                              backgroundColor: '#fffbeb',
                              color: '#d97706',
                              cursor: 'pointer',
                              display: 'flex',
                              alignItems: 'center',
                              gap: '0.4rem',
                              fontSize: '0.75rem',
                              fontWeight: '700',
                              flexShrink: 0
                            }}
                          >
                            <RotateCcw size={14} /> Revertir
                          </button>
                        )}
                        {isSuperAdmin && (
                          <button
                            onClick={() => handleRevertToPlaneada(order.id, order.internal_code)}
                            title={order.status === 'Planeada' ? 'Limpiar planificación (Superadmin)' : 'Revertir a Planeada (Superadmin)'}
                            style={{
                              padding: '0.5rem 0.75rem',
                              borderRadius: '8px',
                              border: '1.5px solid #c4b5fd',
                              backgroundColor: '#f5f3ff',
                              color: '#7c3aed',
                              cursor: 'pointer',
                              display: 'flex',
                              alignItems: 'center',
                              gap: '0.4rem',
                              fontSize: '0.75rem',
                              fontWeight: '700',
                              flexShrink: 0
                            }}
                          >
                            <RotateCcw size={14} /> {order.status === 'Planeada' ? 'Limpiar' : 'A Planeada'}
                          </button>
                        )}
                        {isSuperAdmin && !((order.status === 'Cerrada' && (order.observaciones || '').includes('ORDEN ANULADA POR SUPERADMINISTRADOR'))) && (
                          <button
                            onClick={() => handleCancelOrder(order.id, order.internal_code)}
                            title="Anular Orden (Superadministrador)"
                            style={{
                              padding: '0.5rem 0.75rem',
                              borderRadius: '8px',
                              border: '1.5px solid #fca5a5',
                              backgroundColor: '#fef2f2',
                              color: '#dc2626',
                              cursor: 'pointer',
                              display: 'flex',
                              alignItems: 'center',
                              gap: '0.4rem',
                              fontSize: '0.75rem',
                              fontWeight: '700',
                              flexShrink: 0
                            }}
                          >
                            <X size={14} /> Anular
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        {(breiner2 ? filteredOrders.length > 0 : filteredOrders.length > 10) && (() => {
          const effSize = breiner2 ? pageSize : 10;
          const totalPages = Math.max(1, Math.ceil(filteredOrders.length / effSize));
          const safePage = Math.min(ordersPage, totalPages - 1);
          const startBtn = Math.max(0, Math.min(safePage - 2, totalPages - 5));
          const btnCount = Math.min(5, totalPages);
          return (
            <div style={{ padding: '0.9rem 1.25rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center', backgroundColor: breiner2 ? 'white' : '#f8fafc', borderTop: '1px solid #e2e8f0', flexWrap: 'wrap', gap: '0.75rem' }}>
              <span style={{ fontSize: '0.78rem', color: '#64748b', fontWeight: '600' }}>
                Mostrando <strong style={{ color: '#0f172a' }}>{safePage * effSize + 1} - {Math.min((safePage + 1) * effSize, filteredOrders.length)}</strong> de <strong style={{ color: '#0f172a' }}>{filteredOrders.length}</strong> órdenes
              </span>
              {breiner2 ? (
                <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', flexWrap: 'wrap' }}>
                  <div style={{ display: 'flex', gap: '0.3rem', alignItems: 'center' }}>
                    <button
                      onClick={() => setOrdersPage(p => Math.max(0, p - 1))}
                      disabled={safePage === 0}
                      style={{ width: '32px', height: '32px', borderRadius: '8px', border: '1px solid #e2e8f0', backgroundColor: 'white', color: '#334155', cursor: safePage === 0 ? 'not-allowed' : 'pointer', fontWeight: '700' }}
                    >
                      ‹
                    </button>
                    {Array.from({ length: btnCount }).map((_, idx) => {
                      const pNum = startBtn + idx;
                      const active = pNum === safePage;
                      return (
                        <button
                          key={pNum}
                          onClick={() => setOrdersPage(pNum)}
                          style={{
                            width: '32px', height: '32px', borderRadius: '8px',
                            border: active ? 'none' : '1px solid #e2e8f0',
                            backgroundColor: active ? '#74082a' : 'white',
                            color: active ? 'white' : '#334155',
                            fontSize: '0.78rem', fontWeight: '800', cursor: 'pointer'
                          }}
                        >
                          {pNum + 1}
                        </button>
                      );
                    })}
                    <button
                      onClick={() => setOrdersPage(p => Math.min(totalPages - 1, p + 1))}
                      disabled={safePage >= totalPages - 1}
                      style={{ width: '32px', height: '32px', borderRadius: '8px', border: '1px solid #e2e8f0', backgroundColor: 'white', color: '#334155', cursor: safePage >= totalPages - 1 ? 'not-allowed' : 'pointer', fontWeight: '700' }}
                    >
                      ›
                    </button>
                  </div>
                  <select
                    value={pageSize}
                    onChange={e => { setPageSize(Number(e.target.value)); setOrdersPage(0); }}
                    style={{ padding: '0.38rem 0.65rem', borderRadius: '8px', border: '1px solid #e2e8f0', backgroundColor: 'white', fontSize: '0.76rem', fontWeight: '700', color: '#334155', cursor: 'pointer' }}
                  >
                    <option value={5}>5 / pág.</option>
                    <option value={10}>10 / pág.</option>
                    <option value={20}>20 / pág.</option>
                    <option value={50}>50 / pág.</option>
                  </select>
                </div>
              ) : (
                <div style={{ display: 'flex', gap: '0.5rem' }}>
                  <button
                    onClick={() => setOrdersPage(p => Math.max(0, p - 1))}
                    disabled={safePage === 0}
                    style={{ padding: '0.35rem 0.75rem', borderRadius: '6px', border: '1px solid #cbd5e1', backgroundColor: safePage === 0 ? '#f1f5f9' : 'white', color: '#334155', cursor: safePage === 0 ? 'not-allowed' : 'pointer', fontSize: '0.75rem', fontWeight: '700' }}
                  >
                    Anterior
                  </button>
                  <span style={{ fontSize: '0.75rem', fontWeight: '700', color: '#334155', display: 'flex', alignItems: 'center', padding: '0 0.25rem' }}>
                    Pág. {safePage + 1} de {totalPages}
                  </span>
                  <button
                    onClick={() => setOrdersPage(p => Math.min(totalPages - 1, p + 1))}
                    disabled={safePage >= totalPages - 1}
                    style={{ padding: '0.35rem 0.75rem', borderRadius: '6px', border: '1px solid #cbd5e1', backgroundColor: safePage >= totalPages - 1 ? '#f1f5f9' : 'white', color: '#334155', cursor: safePage >= totalPages - 1 ? 'not-allowed' : 'pointer', fontSize: '0.75rem', fontWeight: '700' }}
                  >
                    Siguiente
                  </button>
                </div>
              )}
            </div>
          );
        })()}
      </div>

      {/* MODAL DETALLE (solo lectura) */}
      {viewingOrder && (
        <div style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(15,23,42,0.85)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1100, backdropFilter: 'blur(10px)' }}>
          <div className="card" style={{ width: '72vw', maxWidth: '1000px', padding: 0, maxHeight: '92vh', overflowY: 'hidden', display: 'flex', flexDirection: 'column', boxShadow: '0 30px 60px -10px rgba(0,0,0,0.6)', borderRadius: '20px' }}>
            
            {/* Header */}
            <div style={{ padding: '1.5rem 2rem', background: 'linear-gradient(135deg, #0f172a, #1e3a5f)', color: 'white', display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderRadius: '20px 20px 0 0' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
                <div style={{ backgroundColor: 'rgba(255,255,255,0.1)', padding: '0.75rem', borderRadius: '12px' }}>
                  <Scissors size={24} color="white" />
                </div>
                <div>
                  <h2 style={{ margin: 0, fontSize: '1.4rem', fontWeight: '950', letterSpacing: '-0.02em' }}>Orden {viewingOrder.internal_code}</h2>
                  <p style={{ margin: 0, fontSize: '0.8rem', color: 'rgba(255,255,255,0.6)' }}>
                    {viewingOrder.created_at ? new Date(viewingOrder.created_at).toLocaleDateString('es-ES', { day: '2-digit', month: 'long', year: 'numeric' }) : '---'}
                    {viewingOrder.brand ? ` · Factura ${viewingOrder.brand}` : ''}
                  </p>
                </div>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
                {viewingOrder.parent_primary_code && (
                  <span style={{
                    padding: '0.4rem 1rem', borderRadius: '999px', fontSize: '0.75rem', fontWeight: '900',
                    backgroundColor: '#1d4ed8', color: 'white', border: '1.5px solid #60a5fa',
                    display: 'flex', alignItems: 'center', gap: '0.25rem'
                  }}>
                    🔗 Hija de: {viewingOrder.parent_primary_code}
                  </span>
                )}
                {viewingOrder.pedido_especial && (
                  <span style={{
                    padding: '0.4rem 1rem', borderRadius: '999px', fontSize: '0.75rem', fontWeight: '900',
                    backgroundColor: '#ea580c', color: 'white', border: '1.5px solid #f97316',
                    display: 'flex', alignItems: 'center', gap: '0.25rem'
                  }}>
                    ⭐ PEDIDO ESPECIAL
                  </span>
                )}
                <span style={{
                  padding: '0.4rem 1rem', borderRadius: '999px', fontSize: '0.75rem', fontWeight: '800', border: '1.5px solid rgba(255,255,255,0.3)',
                  backgroundColor: viewingOrder.status === 'Planeada' ? 'rgba(100,116,139,0.3)' : viewingOrder.status === 'En Corte' ? 'rgba(245,158,11,0.3)' : 'rgba(16,185,129,0.3)',
                  color: viewingOrder.status === 'Planeada' ? '#94a3b8' : viewingOrder.status === 'En Corte' ? '#fcd34d' : '#6ee7b7'
                }}>{viewingOrder.status?.toUpperCase()}</span>
                <button onClick={() => { setViewingOrder(null); setViewCuts([]); }} style={{ color: 'white', background: 'rgba(255,255,255,0.1)', border: 'none', padding: '0.65rem', borderRadius: '10px', cursor: 'pointer' }}><X size={20} /></button>
              </div>
            </div>

            <div style={{ overflowY: 'auto', flex: 1, padding: '2rem', display: 'flex', flexDirection: 'column', gap: '1.75rem' }}>

              {/* KPIs */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '1rem' }}>
                {[
                  { label: 'Total Capas', value: viewingOrder.capas_proyectadas ?? '---', color: '#6366f1' },
                  { label: 'Total Kilos', value: `${Number(viewingOrder.total_kilos_proyectados || 0).toFixed(2)} kg`, color: '#0ea5e9' },
                  { label: 'Prioridad', value: viewingOrder.priority || '---', color: viewingOrder.priority === 'Alta' ? '#ef4444' : viewingOrder.priority === 'Baja' ? '#10b981' : '#f59e0b' },
                  { label: 'Cortador', value: viewingOrder.cortador_name || 'Sin asignar', color: '#64748b' }
                ].map((kpi, i) => (
                  <div key={i} style={{ backgroundColor: '#f8fafc', border: `2px solid ${kpi.color}22`, borderRadius: '14px', padding: '1rem', textAlign: 'center' }}>
                    <p style={{ fontSize: '0.65rem', fontWeight: '800', color: '#94a3b8', textTransform: 'uppercase', margin: '0 0 0.35rem 0' }}>{kpi.label}</p>
                    <p style={{ fontSize: '1.1rem', fontWeight: '900', color: kpi.color, margin: 0 }}>{kpi.value}</p>
                  </div>
                ))}
              </div>

              {/* Telas programadas */}
              {(() => {
                // Helper: deduplicar tendidas por stroke_length para no multiplicar metros por nº de tallas
                const calcMetrosByTendida = (cutsList: any[]) => {
                  const tendidaMap: Record<string, number> = {};
                  cutsList.forEach((c: any) => {
                    const key = String(Number(c.stroke_length) || 0);
                    const layers = Number(c.layers) || 0;
                    tendidaMap[key] = Math.max(tendidaMap[key] || 0, layers);
                  });
                  return Object.entries(tendidaMap).reduce((sum, [stroke, layers]) => sum + Number(stroke) * layers, 0);
                };

                const uniqueFabricColorKeys = Array.from(new Set(
                  viewCuts
                    .filter((c: any) => c.fabric_id)
                    .map((c: any) => `${c.fabric_id}___${c.color_id || 'none'}`)
                ));

                const fabricRows = uniqueFabricColorKeys.length > 0
                  ? uniqueFabricColorKeys.map((key: string) => {
                      const [fid, colorKey] = key.split('___');
                      const colorId = colorKey === 'none' ? null : colorKey;
                      const fc = viewCuts.filter((c: any) =>
                        String(c.fabric_id) === fid &&
                        String(c.color_id || 'none') === (colorId || 'none')
                      );
                      const first = fc[0];
                      const fabricObj = fabrics.find((f: any) => String(f.id) === fid);
                      const colorObj = colors.find((c: any) => String(c.id) === String(first?.color_id));
                      const totalMetros = calcMetrosByTendida(fc);
                      return { 
                        fabric_id: fid,
                        color_id: colorId,
                        nombre_tela: fabricObj ? fabricObj.nombre_tela : 'Tela Manual',
                        nombre_color: colorObj ? colorObj.nombre_color : '',
                        layers: Math.max(...fc.map((c: any) => Number(c.layers) || 0)), 
                        metros: totalMetros,
                        kilos: fc.reduce((s: number, c: any) => s + (Number(c.kilos) || 0), 0), 
                        firstCut: first 
                      };
                    })
                  : [{ 
                      fabric_id: null,
                      color_id: null,
                      nombre_tela: 'Tela Programada',
                      nombre_color: '',
                      layers: viewCuts[0]?.layers || 0, 
                      metros: calcMetrosByTendida(viewCuts),
                      kilos: viewCuts.reduce((s: number, c: any) => s + (Number(c.kilos) || 0), 0), 
                      firstCut: viewCuts[0] 
                    }];

                return (
                  <div>
                    <h3 style={{ fontSize: '0.85rem', fontWeight: '900', color: '#0f172a', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: '0.75rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                      <Layers size={16} style={{ color: 'var(--primary)' }} /> Telas Programadas ({fabricRows.length})
                    </h3>
                    <div style={{ border: '1px solid #e2e8f0', borderRadius: '12px', overflow: 'hidden' }}>
                      <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                        <thead>
                          <tr style={{ backgroundColor: '#f1f5f9' }}>
                            {['Tela', 'Color', 'Capas', 'Metros', 'Kilos'].map(h => <th key={h} style={{ padding: '0.65rem 1rem', fontSize: '0.7rem', fontWeight: '800', color: '#64748b', textAlign: h === 'Tela' || h === 'Color' ? 'left' : 'center', textTransform: 'uppercase' }}>{h}</th>)}
                          </tr>
                        </thead>
                        <tbody>
                          {fabricRows.map((row, i) => (
                            <tr key={i} style={{ borderTop: '1px solid #f1f5f9', backgroundColor: i % 2 === 0 ? 'white' : '#fafafa' }}>
                              <td style={{ padding: '0.75rem 1rem', fontWeight: '700', fontSize: '0.875rem' }}>{row.nombre_tela}</td>
                              <td style={{ padding: '0.75rem 1rem', fontSize: '0.8rem', color: '#475569' }}>{row.nombre_color || '---'}</td>
                              <td style={{ padding: '0.75rem', textAlign: 'center', fontWeight: '800', color: '#6366f1' }}>{Math.round(row.layers)}</td>
                              <td style={{ padding: '0.75rem', textAlign: 'center', fontWeight: '700', color: '#10b981' }}>{Number(row.metros).toFixed(2)} m</td>
                              <td style={{ padding: '0.75rem', textAlign: 'center', fontWeight: '700', color: '#0ea5e9' }}>{Number(row.kilos).toFixed(2)} kg</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                );
              })()}

              {/* Distribución por tallas */}
              {(() => {
                type SizeEntry = { size_id: string; quantity: number };
                const sizeMap: Record<string, number> = {};
                viewCuts.forEach((cut: any) => {
                  (cut.cut_sizes || []).forEach((cs: SizeEntry) => {
                    const label = sizes.find(s => String(s.id) === String(cs.size_id))?.codigo_talla || `Talla ${cs.size_id}`;
                    sizeMap[label] = (sizeMap[label] || 0) + (Number(cs.quantity) || 0);
                  });
                });
                const entries = Object.entries(sizeMap).sort((a, b) => a[0].localeCompare(b[0]));
                const totalUnds = entries.reduce((s, [, v]) => s + v, 0);
                if (entries.length === 0) return null;
                return (
                  <div>
                    <h3 style={{ fontSize: '0.85rem', fontWeight: '900', color: '#0f172a', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: '0.75rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                      <Package size={16} style={{ color: 'var(--primary)' }} /> Distribución por Tallas — <span style={{ color: '#10b981' }}>{totalUnds} unidades</span>
                    </h3>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.75rem' }}>
                      {entries.map(([talla, qty]) => (
                        <div key={talla} style={{ backgroundColor: '#f0fdf4', border: '2px solid #86efac', borderRadius: '12px', padding: '0.75rem 1.25rem', textAlign: 'center', minWidth: '80px' }}>
                          <p style={{ fontSize: '0.65rem', fontWeight: '800', color: '#16a34a', margin: '0 0 0.2rem 0', textTransform: 'uppercase' }}>{talla}</p>
                          <p style={{ fontSize: '1.5rem', fontWeight: '900', color: '#065f46', margin: 0 }}>{qty}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })()}

              {/* Relación por Categorías */}
              {(() => {
                // Agrupar cuts por categoría (vía product_id → category_id)
                const catMap: Record<string, { nombre: string; units: number; cuts: number }> = {};
                viewCuts.forEach((cut: any) => {
                  const prod = products.find((p: any) => String(p.id) === String(cut.product_id));
                  const cat = prod ? categories.find((c: any) => String(c.id).toLowerCase() === String(prod.category_id).toLowerCase()) : null;
                  const catKey = cat?.id || prod?.category_id || 'sin_categoria';
                  const catNombre = cat?.categoria || prod?.categoria || 'Sin Categoría';
                  const totalQty = (cut.cut_sizes || []).reduce((s: number, cs: any) => s + (Number(cs.quantity) || 0), 0);
                  if (!catMap[catKey]) catMap[catKey] = { nombre: catNombre, units: 0, cuts: 0 };
                  catMap[catKey].units += totalQty;
                  catMap[catKey].cuts += 1;
                });
                const catEntries = Object.entries(catMap).sort((a, b) => a[1].nombre.localeCompare(b[1].nombre));
                if (catEntries.length === 0) return null;
                const totalCatUnits = catEntries.reduce((s, [, v]) => s + v.units, 0);

                // Paleta de colores para las categorías
                const palette = ['#6366f1', '#0ea5e9', '#f59e0b', '#10b981', '#ef4444', '#8b5cf6', '#ec4899', '#14b8a6'];

                return (
                  <div>
                    <h3 style={{ fontSize: '0.85rem', fontWeight: '900', color: '#0f172a', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: '0.75rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                      <ChevronRight size={16} style={{ color: 'var(--primary)' }} /> Relación por Categorías — <span style={{ color: '#6366f1' }}>{totalCatUnits} unidades</span>
                    </h3>
                    <div style={{ border: '1px solid #e2e8f0', borderRadius: '12px', overflow: 'hidden' }}>
                      <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                        <thead>
                          <tr style={{ backgroundColor: '#f1f5f9' }}>
                            <th style={{ padding: '0.65rem 1rem', fontSize: '0.7rem', fontWeight: '800', color: '#64748b', textAlign: 'left', textTransform: 'uppercase' }}>Categoría</th>
                            <th style={{ padding: '0.65rem 1rem', fontSize: '0.7rem', fontWeight: '800', color: '#64748b', textAlign: 'center', textTransform: 'uppercase' }}>Cortes</th>
                            <th style={{ padding: '0.65rem 1rem', fontSize: '0.7rem', fontWeight: '800', color: '#64748b', textAlign: 'center', textTransform: 'uppercase' }}>Unidades</th>
                            <th style={{ padding: '0.65rem 1rem', fontSize: '0.7rem', fontWeight: '800', color: '#64748b', textAlign: 'left', textTransform: 'uppercase' }}>% del Total</th>
                          </tr>
                        </thead>
                        <tbody>
                          {catEntries.map(([key, cat], i) => {
                            const pct = totalCatUnits > 0 ? Math.round((cat.units / totalCatUnits) * 100) : 0;
                            const color = palette[i % palette.length];
                            return (
                              <tr key={key} style={{ borderTop: '1px solid #f1f5f9', backgroundColor: i % 2 === 0 ? 'white' : '#fafafa' }}>
                                <td style={{ padding: '0.75rem 1rem' }}>
                                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                                    <div style={{ width: '10px', height: '10px', borderRadius: '50%', backgroundColor: color, flexShrink: 0 }} />
                                    <span style={{ fontWeight: '700', fontSize: '0.875rem' }}>{cat.nombre}</span>
                                  </div>
                                </td>
                                <td style={{ padding: '0.75rem', textAlign: 'center', fontSize: '0.85rem', color: '#64748b', fontWeight: '700' }}>{cat.cuts}</td>
                                <td style={{ padding: '0.75rem', textAlign: 'center', fontWeight: '900', fontSize: '1rem', color: color }}>{cat.units}</td>
                                <td style={{ padding: '0.75rem 1rem' }}>
                                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                                    <div style={{ flex: 1, height: '8px', backgroundColor: '#f1f5f9', borderRadius: '999px', overflow: 'hidden' }}>
                                      <div style={{ width: `${pct}%`, height: '100%', backgroundColor: color, borderRadius: '999px', transition: 'width 0.3s' }} />
                                    </div>
                                    <span style={{ fontSize: '0.75rem', fontWeight: '800', color: '#64748b', minWidth: '32px' }}>{pct}%</span>
                                  </div>
                                </td>
                              </tr>
                            );
                          })}
                          <tr style={{ backgroundColor: '#0f172a', color: 'white' }}>
                            <td style={{ padding: '0.75rem 1rem', fontWeight: '900', fontSize: '0.8rem' }}>TOTAL</td>
                            <td style={{ padding: '0.75rem', textAlign: 'center', fontWeight: '900' }}>{catEntries.reduce((s, [, v]) => s + v.cuts, 0)}</td>
                            <td style={{ padding: '0.75rem', textAlign: 'center', fontWeight: '900', fontSize: '1rem' }}>{totalCatUnits}</td>
                            <td style={{ padding: '0.75rem 1rem', fontWeight: '800', fontSize: '0.8rem' }}>100%</td>
                          </tr>
                        </tbody>
                      </table>
                    </div>
                  </div>
                );
              })()}


              {/* Observaciones */}
              {viewingOrder.observaciones && (
                <div style={{ backgroundColor: '#fffbeb', border: '1px solid #fcd34d', borderRadius: '12px', padding: '1rem 1.25rem' }}>
                  <p style={{ fontSize: '0.7rem', fontWeight: '800', color: '#92400e', textTransform: 'uppercase', margin: '0 0 0.35rem 0' }}>Notas / Observaciones</p>
                  <p style={{ fontSize: '0.9rem', color: '#78350f', margin: 0 }}>{viewingOrder.observaciones}</p>
                </div>
              )}

            </div>

            {/* Footer */}
            <div style={{ padding: '1rem 2rem', borderTop: '1px solid #e2e8f0', display: 'flex', justifyContent: 'space-between', alignItems: 'center', backgroundColor: '#f8fafc' }}>
              <div>
                {isAdmin && (
                  <button
                    onClick={async () => {
                      const isSpecial = !viewingOrder.pedido_especial;
                      try {
                        const { error } = await supabase
                          .from('orders')
                          .update({ pedido_especial: isSpecial })
                          .eq('id', viewingOrder.id);
                        
                        if (error) throw error;
                        
                        alert(`Orden configurada como ${isSpecial ? 'PEDIDO ESPECIAL (Tarifa Especial)' : 'PEDIDO ESTÁNDAR'} exitosamente.`);
                        setViewingOrder({ ...viewingOrder, pedido_especial: isSpecial });
                        fetchData();
                      } catch (err: any) {
                        alert('Error al actualizar tipo de pedido: ' + err.message);
                      }
                    }}
                    className="btn"
                    style={{
                      padding: '0.6rem 1.25rem',
                      fontWeight: '800',
                      fontSize: '0.78rem',
                      backgroundColor: viewingOrder.pedido_especial ? '#ea580c' : '#475569',
                      color: 'white',
                      border: 'none',
                      borderRadius: '10px',
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '0.4rem'
                    }}
                  >
                    ⭐ {viewingOrder.pedido_especial ? 'Quitar Precio Especial' : 'Marcar Precio Especial'}
                  </button>
                )}
              </div>
              <div style={{ display: 'flex', gap: '0.75rem' }}>
                <button onClick={() => { setViewingOrder(null); setViewCuts([]); }} className="btn btn-secondary" style={{ padding: '0.6rem 1.5rem', fontWeight: '700' }}>Cerrar</button>
                <button onClick={() => window.print()} className="btn" style={{ padding: '0.6rem 1.25rem', fontWeight: '700', backgroundColor: '#475569', color: 'white', border: 'none', borderRadius: '10px', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  <Printer size={16} /> Imprimir
                </button>
                <button 
                  onClick={() => {
                    const uniqueFabricColorKeys = Array.from(new Set(
                      viewCuts.filter((c: any) => c.fabric_id).map((c: any) => `${c.fabric_id}___${c.color_id || 'none'}`)
                    ));
                    const fabricRows = uniqueFabricColorKeys.map((key: string) => {
                      const [fid, colorKey] = key.split('___');
                      const colorId = colorKey === 'none' ? null : colorKey;
                      const fc = viewCuts.filter((c: any) => String(c.fabric_id) === fid && String(c.color_id || 'none') === (colorId || 'none'));
                      const fabricObj = fabrics.find((f: any) => String(f.id) === fid);
                      const colorObj = colors.find((c: any) => String(c.id) === String(fc[0]?.color_id));
                      return {
                        nombre_tela: fabricObj ? fabricObj.nombre_tela : 'Tela Base',
                        nombre_color: colorObj ? colorObj.nombre_color : '',
                        layers: Math.max(...fc.map((c: any) => Number(c.layers) || 0)),
                        kilos: fc.reduce((s: number, c: any) => s + (Number(c.kilos) || 0), 0)
                      };
                    });

                    downloadCuttingOrderPDF({
                      internal_code: viewingOrder.internal_code,
                      client_name: viewingOrder.client_name,
                      brand: viewingOrder.brand,
                      scheduled_date: viewingOrder.scheduled_date,
                      cortador_name: viewingOrder.cortador_name,
                      status: viewingOrder.status,
                      largo_trazo: viewingOrder.largo_trazo,
                      capas_proyectadas: viewingOrder.capas_proyectadas,
                      total_kilos_proyectados: viewingOrder.total_kilos_proyectados,
                      observaciones: viewingOrder.observaciones,
                      created_at: viewingOrder.created_at,
                      created_by: viewingOrder.created_by,
                      fabrics: fabricRows
                    });
                  }}
                  className="btn" 
                  style={{ padding: '0.6rem 1.25rem', fontWeight: '800', backgroundColor: '#80082E', color: 'white', border: 'none', borderRadius: '10px', display: 'flex', alignItems: 'center', gap: '0.5rem', boxShadow: '0 4px 10px rgba(128, 8, 46, 0.3)' }}
                >
                  <Download size={16} /> Descargar PDF
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* WIZARD MODAL */}
      {showModal && (
        <div style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(15, 23, 42, 0.85)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000, backdropFilter: 'blur(10px)' }}>
          <div className="card" style={{ width: '72vw', maxWidth: '1400px', padding: '0', maxHeight: '92vh', overflowY: 'hidden', display: 'flex', flexDirection: 'column', boxShadow: '0 30px 60px -10px rgba(0, 0, 0, 0.6)', borderRadius: '20px' }}>
            
            {/* Wizard Header */}
            <div style={{ padding: '1.5rem 2.5rem', background: 'linear-gradient(135deg, #0f172a, #1e3a5f)', color: 'white', display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderRadius: '20px 20px 0 0' }}>
              <div>
                <h2 style={{ fontSize: '1.5rem', fontWeight: '950', color: 'white', margin: 0, letterSpacing: '-0.02em' }}>
                  {editingId ? 'Editar Orden de Corte' : 'Nueva Programación de Corte'}
                </h2>
                <div style={{ display: 'flex', gap: '2rem', marginTop: '1rem' }}>
                  {[
                    { s: 1, l: 'Info & Telas' },
                    { s: 2, l: 'Programación Técnica' },
                    { s: 3, l: 'Asignación Final' }
                  ].map(item => (
                    <div key={item.s} style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', opacity: step >= item.s ? 1 : 0.4 }}>
                      <div style={{ 
                        width: '24px', height: '24px', borderRadius: '50%', 
                        backgroundColor: step === item.s ? 'var(--primary)' : step > item.s ? '#10b981' : 'rgba(255,255,255,0.2)',
                        display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '0.75rem', fontWeight: '900'
                      }}>
                        {step > item.s ? '✓' : item.s}
                      </div>
                      <span style={{ fontSize: '0.75rem', fontWeight: '700', textTransform: 'uppercase' }}>{item.l}</span>
                    </div>
                  ))}
                </div>
              </div>
              <button onClick={() => setShowModal(false)} style={{ color: 'white', background: 'rgba(255,255,255,0.1)', border: 'none', padding: '0.75rem', borderRadius: '12px', cursor: 'pointer' }}><X size={24} /></button>
            </div>

            <div style={{ padding: '2.5rem', overflowY: 'auto', flex: 1 }}>
              
              {/* STEP 1: INFO GENERAL & TELAS */}
              {step === 1 && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '2rem' }}>
                  {/* CONFECCIÓN COMPUESTA CONTROLS */}
                  <div style={{
                    backgroundColor: formData.is_composite ? '#eff6ff' : '#f8fafc',
                    border: `2px solid ${formData.is_composite ? '#3b82f6' : '#e2e8f0'}`,
                    borderRadius: '12px',
                    padding: '1.25rem',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '1rem',
                    transition: 'all 0.2s'
                  }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '1rem' }}>
                      <label style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', cursor: 'pointer', userSelect: 'none' }}>
                        <input
                          type="checkbox"
                          checked={!!formData.is_composite}
                          onChange={e => {
                            const isChecked = e.target.checked;
                            setFormData((prev: any) => {
                              const rawCode = prev.internal_code.replace(/^(CMP-P-|CMP-S-|CMP-|OC-)/, '');
                              const currentRole = prev.fabric_role || 'Primaria';
                              const newRolePrefix = currentRole === 'Primaria' ? 'CMP-P-' : 'CMP-S-';
                              const newCode = isChecked ? `${newRolePrefix}${rawCode}` : `OC-${rawCode}`;
                              return {
                                ...prev,
                                is_composite: isChecked,
                                fabric_role: isChecked ? currentRole : undefined,
                                internal_code: newCode
                              };
                            });
                          }}
                          style={{ width: '20px', height: '20px', accentColor: '#3b82f6', cursor: 'pointer' }}
                        />
                        <div>
                          <span style={{ fontWeight: '900', fontSize: '0.95rem', color: '#0f172a', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                            🧩 Confección Compuesta (Prenda con Varias Telas)
                          </span>
                          <span style={{ fontSize: '0.78rem', color: '#64748b', display: 'block' }}>
                            Marca esta casilla si la prenda requiere combinar múltiples telas u órdenes de corte.
                          </span>
                        </div>
                      </label>

                      {formData.is_composite && (
                        <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', flexWrap: 'wrap' }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', backgroundColor: 'white', padding: '0.5rem 1rem', borderRadius: '10px', border: '1.5px solid #bfdbfe' }}>
                            <label style={{ fontWeight: '900', fontSize: '0.78rem', color: '#1e40af', textTransform: 'uppercase', whiteSpace: 'nowrap' }}>
                              Rol de esta Tela:
                            </label>
                            <select
                              value={formData.fabric_role || 'Primaria'}
                              onChange={e => {
                                const selectedRole = e.target.value;
                                setFormData((prev: any) => {
                                  let baseCode = prev.internal_code.replace(/^(CMP-P-|CMP-S-[^-]+-|CMP-S-|CMP-|OC-)/, '');
                                  if (selectedRole === 'Secundaria' && prev.parent_primary_code) {
                                    const cleanParent = prev.parent_primary_code.replace(/^(CMP-P-|OC-)/, '');
                                    baseCode = `${cleanParent}-S1`;
                                  }
                                  const newPrefix = selectedRole === 'Primaria' ? 'CMP-P-' : 'CMP-S-';
                                  return {
                                    ...prev,
                                    fabric_role: selectedRole,
                                    internal_code: `${newPrefix}${baseCode}`
                                  };
                                });
                              }}
                              style={{
                                padding: '0.4rem 0.75rem',
                                borderRadius: '8px',
                                border: '1.5px solid #3b82f6',
                                fontWeight: '900',
                                fontSize: '0.85rem',
                                color: formData.fabric_role === 'Secundaria' ? '#d97706' : '#1d4ed8',
                                backgroundColor: '#f8fafc',
                                outline: 'none',
                                cursor: 'pointer'
                              }}
                            >
                              <option value="Primaria">⭐ Tela Primaria (Cuerpo)</option>
                              <option value="Secundaria">🎨 Tela Secundaria (Complemento/Comb.)</option>
                            </select>
                          </div>

                          {/* Vinculación con Orden Primaria si es Tela Secundaria */}
                          {formData.fabric_role === 'Secundaria' && (
                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', backgroundColor: '#fffbeb', padding: '0.5rem 1rem', borderRadius: '10px', border: '1.5px solid #fde68a' }}>
                              <label style={{ fontWeight: '900', fontSize: '0.78rem', color: '#b45309', textTransform: 'uppercase', whiteSpace: 'nowrap' }}>
                                🔗 Vincular a Primaria:
                              </label>
                              <select
                                value={formData.parent_primary_code || ''}
                                onChange={e => {
                                  const parentCode = e.target.value;
                                  setFormData((prev: any) => {
                                    if (!parentCode) {
                                      const rawCode = Math.random().toString(36).substring(2, 7).toUpperCase();
                                      return { ...prev, parent_primary_code: '', internal_code: `CMP-S-${rawCode}` };
                                    }

                                    // Contar cuántas secundarias ya están vinculadas a esta misma primaria
                                    const cleanParent = parentCode.replace(/^(CMP-P-|OC-)/, '');
                                    const siblingsCount = data.filter(o => 
                                      o.internal_code?.startsWith(`CMP-S-${cleanParent}`) ||
                                      o.parent_primary_code === parentCode
                                    ).length;
                                    const nextIndex = siblingsCount + 1;

                                    return {
                                      ...prev,
                                      parent_primary_code: parentCode,
                                      internal_code: `CMP-S-${cleanParent}-P${nextIndex}`
                                    };
                                  });
                                }}
                                style={{
                                  padding: '0.4rem 0.75rem',
                                  borderRadius: '8px',
                                  border: '1.5px solid #d97706',
                                  fontWeight: '900',
                                  fontSize: '0.85rem',
                                  color: '#b45309',
                                  backgroundColor: 'white',
                                  outline: 'none',
                                  cursor: 'pointer'
                                }}
                              >
                                <option value="">-- Seleccionar Orden Primaria --</option>
                                {data
                                  .filter(o => o.internal_code?.startsWith('CMP-P-'))
                                  .map(o => (
                                    <option key={o.id} value={o.internal_code}>
                                      {o.internal_code} {o.client_name ? `(${o.client_name})` : ''}
                                    </option>
                                  ))}
                              </select>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '1.5rem' }}>
                    <div className="input-group">
                      <label style={{ fontWeight: '800', fontSize: '0.75rem', textTransform: 'uppercase', color: '#64748b' }}>Código Interno de Orden</label>
                      <div style={{ padding: '0.875rem', borderRadius: '10px', backgroundColor: formData.is_composite ? '#eff6ff' : '#f8fafc', border: `2.5px solid ${formData.is_composite ? '#3b82f6' : '#e2e8f0'}`, fontWeight: '900', color: formData.is_composite ? '#1d4ed8' : 'var(--primary)', fontSize: '1.125rem' }}>
                        {formData.internal_code}
                      </div>
                    </div>
                    <div className="input-group" style={{ gridColumn: 'span 2' }}>
                      <label style={{ fontWeight: '800', fontSize: '0.75rem', textTransform: 'uppercase', color: '#64748b' }}>Factura de Telas (Busqueda)</label>
                      <div style={{ display: 'flex', gap: '0.5rem' }}>
                        <select 
                          style={{ flex: 1, padding: '0.875rem', borderRadius: '10px', border: '2.5px solid #e2e8f0', fontWeight: '700', backgroundColor: 'white' }} 
                          value={formData.factura_relacionada} 
                          onChange={e => setFormData({...formData, factura_relacionada: e.target.value})} 
                        >
                          <option value="">Seleccionar Factura...</option>
                          {Array.from(new Set(fabrics.filter(f => f.is_active !== false && ((Number(f.metros) || 0) > 0 || (Number(f.kilos) || 0) > 0)).map(f => f.factura_relacionada).filter(Boolean))).map(factura => (
                            <option key={String(factura)} value={String(factura)}>{String(factura)}</option>
                          ))}
                        </select>
                        <button id="btn-buscar-telas" className="btn btn-primary" onClick={fetchFacturaFabrics} style={{ padding: '0 1rem', fontWeight: '800' }}>
                          <Search size={18} style={{ marginRight: '0.4rem' }} /> Cargar Telas
                        </button>
                        <button 
                          className="btn" 
                          onClick={() => fetchAndAppendFacturaFabrics(formData.factura_relacionada)} 
                          style={{ padding: '0 1rem', fontWeight: '800', backgroundColor: '#10b981', color: 'white', border: 'none', borderRadius: '10px', display: 'flex', alignItems: 'center', gap: '0.4rem' }}
                        >
                          <Plus size={18} /> Sumar Factura
                        </button>
                      </div>
                    </div>
                    <div className="input-group">
                      <label style={{ fontWeight: '800', fontSize: '0.75rem', textTransform: 'uppercase', color: '#64748b' }}>Factor Longitud (Divisor)</label>
                      <input 
                        type="text"
                        inputMode="decimal"
                        value={longitud} 
                        onChange={e => handleLongitudChange(e.target.value)} 
                        style={{ padding: '0.875rem', borderRadius: '10px', border: '2.5px solid #e2e8f0', fontWeight: '900', color: 'var(--primary)', fontSize: '1.125rem', backgroundColor: 'white', width: '100%' }} 
                      />
                    </div>
                  </div>

                  {/* CONFIGURACIÓN DE COLORES Y CAPAS (ANTES PASO 2) */}
                  <div style={{ marginTop: '1rem', borderTop: '2px solid #f1f5f9', paddingTop: '2rem' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
                      <h3 style={{ fontSize: '1.125rem', fontWeight: '900', color: '#0f172a' }}>Distribución de Colores y Capas</h3>
                    </div>

                    {isOverLimit && (
                      <div style={{ backgroundColor: '#fffbeb', border: '1px solid #f59e0b', padding: '1rem', borderRadius: '10px', display: 'flex', alignItems: 'center', gap: '1rem', color: '#92400e', marginBottom: '1.5rem' }}>
                        <AlertTriangle size={24} color="#d97706" />
                        <div>
                          <p style={{ fontWeight: '900' }}>⚠️ Advertencia: Límite de 200 Capas Superado</p>
                          <p style={{ fontSize: '0.875rem' }}>Has programado {step2TotalLayers} capas, lo cual excede el límite recomendado de 200 capas.</p>
                        </div>
                      </div>
                    )}

                    <div style={{ overflowX: 'auto' }}>
                      <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                        <thead>
                          <tr style={{ textAlign: 'left', borderBottom: '2.5px solid #e2e8f0' }}>
                            <th style={{ padding: '1rem', textAlign: 'left', fontSize: '0.75rem', fontWeight: '800', color: 'var(--text-muted)' }}>TELA (FACTURA)</th>
                            <th style={{ padding: '1rem', textAlign: 'right', fontSize: '0.75rem', fontWeight: '800', color: '#0ea5e9' }}>METROS TOTALES</th>
                            <th style={{ padding: '1rem', textAlign: 'right', fontSize: '0.75rem', fontWeight: '800', color: '#6366f1' }}>CAPAS ESTIMADAS</th>
                            <th style={{ padding: '1rem', textAlign: 'center', fontSize: '0.75rem', fontWeight: '800', color: '#f59e0b' }}>LONGITUD</th>
                            <th style={{ padding: '1rem', fontSize: '0.75rem', fontWeight: '800', color: '#64748b', textAlign: 'center' }}>N° CAPAS</th>
                            <th style={{ padding: '1rem', fontSize: '0.75rem', fontWeight: '800', color: '#64748b' }}>OBSERVACIÓN</th>
                            <th style={{ padding: '1rem' }}></th>
                          </tr>
                        </thead>
                        <tbody>
                          {fabricColors.map(fc => (
                            <tr key={fc.id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                              <td style={{ padding: '0.75rem' }}>
                                <div style={{ fontWeight: '700', fontSize: '0.875rem', color: 'var(--primary)' }}>{fc.nombre_tela || 'Manual'}</div>
                                {fc.metros && <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', fontWeight: '800' }}>{fc.metros}</div>}
                              </td>
                              <td style={{ padding: '0.75rem', textAlign: 'right' }}>
                                <div style={{ fontWeight: '800', fontSize: '0.95rem', color: '#0ea5e9' }}>
                                  {fc.metros ? Number(fc.metros).toFixed(2) : '---'}
                                </div>
                              </td>
                              <td style={{ padding: '0.75rem', textAlign: 'right' }}>
                                <div style={{ fontWeight: '900', fontSize: '0.95rem', color: '#6366f1', backgroundColor: '#eef2ff', padding: '0.35rem 0.6rem', borderRadius: '8px', border: '1px solid #a5b4fc', display: 'inline-block', minWidth: '60px' }}>
                                  {fc.metros && Number(longitud) > 0 ? (Number(fc.metros) / Number(longitud)).toFixed(2) : '---'}
                                </div>
                              </td>
                              <td style={{ padding: '0.75rem', textAlign: 'center' }}>
                                <input
                                  type="text"
                                  inputMode="decimal"
                                  placeholder={!fc.metros || Number(fc.metros) <= 0 ? "Sin Tela" : longitud}
                                  value={fc.longitud_row !== undefined && fc.longitud_row !== '' ? fc.longitud_row : (fc.layers && Number(fc.layers) > 0 && longitudNum > 0 ? (Number(fc.layers) * longitudNum).toFixed(2) : '')}
                                  onChange={e => {
                                      const val = e.target.value.replace(',', '.');
                                      if (val === '' || /^\d*\.?\d*$/.test(val)) {
                                        updateFabricColor(fc.id, 'longitud_row', val);
                                        const rowLngVal = Number(val);
                                        const newLayers = rowLngVal && longitudNum > 0 ? Math.round(rowLngVal / longitudNum) : (val === '' && fc.capas_definidas ? fc.capas_definidas : '');
                                        updateFabricColor(fc.id, 'layers', newLayers ? String(newLayers) : '');
                                      }
                                  }}
                                  disabled={!fc.metros || Number(fc.metros) <= 0}
                                  style={{ width: '75px', padding: '0.5rem', borderRadius: '8px', border: '1.5px solid #fcd34d', textAlign: 'center', fontWeight: '800', color: (!fc.metros || Number(fc.metros) <= 0) ? '#94a3b8' : '#92400e', backgroundColor: (!fc.metros || Number(fc.metros) <= 0) ? '#e2e8f0' : '#fffbeb', cursor: (!fc.metros || Number(fc.metros) <= 0) ? 'not-allowed' : 'text' }}
                                />
                              </td>
                              <td style={{ padding: '0.75rem', textAlign: 'center' }}>
                                <div style={{ fontWeight: '900', fontSize: '1rem', color: '#0f172a', backgroundColor: '#f8fafc', padding: '0.5rem 0.75rem', borderRadius: '8px', border: '1.5px solid #e2e8f0', display: 'inline-block', minWidth: '80px' }}>
                                  {fc.layers || fc.capas_definidas || (fc.longitud_row && longitudNum > 0 ? Math.round(Number(fc.longitud_row) / longitudNum) : '---')}
                                </div>
                              </td>
                              <td style={{ padding: '0.75rem' }}>
                                <input type="text" placeholder="Ej: Lote X" style={{ width: '100%', padding: '0.75rem', borderRadius: '8px', border: '1.5px solid #e2e8f0' }} value={fc.observation} onChange={e => updateFabricColor(fc.id, 'observation', e.target.value)} />
                              </td>
                              <td style={{ padding: '0.75rem', textAlign: 'center' }}>
                                <button onClick={() => removeFabricColor(fc.id)} style={{ color: '#ef4444', border: 'none', background: 'none', cursor: 'pointer' }}><Trash2 size={20} /></button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '1.5rem', backgroundColor: '#f8fafc', padding: '1.5rem', borderRadius: '12px', border: '1.5px solid #e2e8f0', marginTop: '1.5rem' }}>
                      <div style={{ textAlign: 'center' }}>
                        <p style={{ fontSize: '0.7rem', fontWeight: '800', color: '#64748b', textTransform: 'uppercase' }}>Total Metros Tela</p>
                        <h3 style={{ fontSize: '1.5rem', fontWeight: '900', color: 'var(--primary)' }}>{totalKilos.toFixed(2)}</h3>
                      </div>
                      <div style={{ textAlign: 'center' }}>
                        <p style={{ fontSize: '0.7rem', fontWeight: '800', color: '#6366f1', textTransform: 'uppercase' }}>Total Longitudes</p>
                        <h3 style={{ fontSize: '1.5rem', fontWeight: '900', color: '#6366f1' }}>
                          {fabricColors.reduce((sum, fc) => sum + (fc.longitud_row ? Number(fc.longitud_row) : 0), 0).toFixed(2)}
                        </h3>
                      </div>
                      <div style={{ textAlign: 'center' }}>
                        <p style={{ fontSize: '0.7rem', fontWeight: '800', color: isOverLimit ? '#ef4444' : '#64748b', textTransform: 'uppercase' }}>Total Capas Programadas</p>
                        <h3 style={{ fontSize: '1.5rem', fontWeight: '900', color: isOverLimit ? '#ef4444' : '#1e293b' }}>{step2TotalLayers}</h3>
                      </div>
                    </div>
                  </div>

                  {/* --- SECCIÓN DE CORTES ADICIONALES --- */}
                  <div style={{ marginTop: '2rem', borderTop: '2.5px dashed #cbd5e1', paddingTop: '2rem' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.5rem' }}>
                      <div>
                        <h3 style={{ fontSize: '1.25rem', fontWeight: '950', color: '#0f172a', margin: 0 }}>Cortes Adicionales</h3>
                        <p style={{ fontSize: '0.75rem', color: '#64748b', margin: 0 }}>Seleccione facturas y telas adicionales para otros cortes.</p>
                      </div>
                      <button type="button" className="btn btn-secondary" onClick={addCorteAdicional} style={{ padding: '0.5rem 1rem', fontSize: '0.875rem', fontWeight: '800', backgroundColor: '#eef2ff', color: '#4f46e5', border: '1px solid #c7d2fe' }}>
                        <Plus size={16} /> Adicionar Corte
                      </button>
                    </div>

                    {cortesAdicionales.map((corte, corteIdx) => {
                      return (
                        <div key={corte.id} style={{ border: '2px solid #cbd5e1', borderRadius: '12px', overflow: 'hidden', backgroundColor: 'white', marginBottom: '1.5rem' }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '1rem 1.5rem', backgroundColor: '#f8fafc', borderBottom: '1px solid #e2e8f0' }}>
                            <h3 style={{ fontSize: '1.125rem', fontWeight: '900', margin: 0, color: '#0f172a' }}>{corte.nombre}</h3>
                            <div style={{ display: 'flex', gap: '0.75rem' }}>
                              <button type="button" onClick={() => syncCorteLayers(corte.id)} style={{ padding: '0.4rem 0.8rem', fontSize: '0.8rem', fontWeight: '800', backgroundColor: '#eef2ff', color: '#4f46e5', border: '1px solid #c7d2fe', borderRadius: '8px', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '0.25rem' }}>
                                <RefreshCw size={14} /> Sincronizar Capas
                              </button>
                              <button type="button" onClick={() => removeCorteAdicional(corte.id)} style={{ color: '#ef4444', background: 'none', border: 'none', cursor: 'pointer', padding: '0.5rem', fontWeight: '800', display: 'flex', alignItems: 'center', gap: '0.25rem' }}>
                                <Trash2 size={18} /> Eliminar Corte
                              </button>
                            </div>
                          </div>

                          <div style={{ padding: '1.5rem', display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
                            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '1.5rem' }}>
                              <div className="input-group">
                                <label style={{ fontWeight: '800', fontSize: '0.75rem', textTransform: 'uppercase', color: '#64748b' }}>Factura de Telas</label>
                                <div style={{ display: 'flex', gap: '0.5rem' }}>
                                  <select 
                                    style={{ flex: 1, padding: '0.75rem', borderRadius: '8px', border: '2px solid #e2e8f0', fontWeight: '700', backgroundColor: 'white' }} 
                                    value={corte.factura} 
                                    onChange={e => updateCorteField(corte.id, 'factura', e.target.value)} 
                                  >
                                    <option value="">Seleccionar Factura...</option>
                                    {Array.from(new Set(fabrics.filter(f => (Number(f.metros) || 0) > 0).map(f => f.factura_relacionada).filter(Boolean))).map(factura => (
                                      <option key={String(factura)} value={String(factura)}>{String(factura)}</option>
                                    ))}
                                  </select>
                                  <button type="button" className="btn btn-primary" onClick={() => fetchCorteAdicionalFabrics(corte.id, corte.factura)} style={{ padding: '0 1rem', fontWeight: '800' }}>
                                    <Search size={18} /> Cargar Telas
                                  </button>
                                </div>
                              </div>
                              <div className="input-group">
                                <label style={{ fontWeight: '800', fontSize: '0.75rem', textTransform: 'uppercase', color: '#64748b' }}>Factor Longitud</label>
                                <input 
                                  type="number" 
                                  step="0.01" 
                                  min="0.01" 
                                  value={corte.longitud} 
                                  onChange={e => updateCorteField(corte.id, 'longitud', e.target.value)} 
                                  style={{ padding: '0.75rem', borderRadius: '8px', border: '2px solid #e2e8f0', fontWeight: '900', color: 'var(--primary)' }} 
                                />
                              </div>
                            </div>

                            <div style={{ overflowX: 'auto' }}>
                              <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                                <thead>
                                  <tr style={{ textAlign: 'left', borderBottom: '2.5px solid #e2e8f0', backgroundColor: '#f8fafc' }}>
                                    <th style={{ padding: '1rem', fontSize: '0.75rem', fontWeight: '800', color: 'var(--text-muted)' }}>TELA (FACTURA)</th>
                                    <th style={{ padding: '1rem', fontSize: '0.75rem', fontWeight: '800', color: '#64748b', textAlign: 'center' }}>N° CAPAS</th>
                                    <th style={{ padding: '1rem' }}></th>
                                  </tr>
                                </thead>
                                <tbody>
                                  {corte.fabricColors.map((fc: any, fcIdx: number) => {
                                    return (
                                      <tr key={fc.id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                                        <td style={{ padding: '0.75rem' }}>
                                          <select
                                            style={{ width: '100%', padding: '0.5rem', borderRadius: '8px', border: '1.5px solid #cbd5e1', fontWeight: '700', backgroundColor: 'white' }}
                                            value={fc.fabric_id || ''}
                                            onChange={e => {
                                              const selectedFabricId = e.target.value;
                                              const foundFabric = fabrics.find(f => String(f.id) === String(selectedFabricId));
                                              updateCorteFabric(corte.id, fc.id, 'fabric_id', selectedFabricId || null);
                                              updateCorteFabric(corte.id, fc.id, 'nombre_tela', foundFabric ? foundFabric.nombre_tela : '');
                                              updateCorteFabric(corte.id, fc.id, 'metros', foundFabric ? (foundFabric.metros || '') : '');
                                              updateCorteFabric(corte.id, fc.id, 'kilos', foundFabric ? (foundFabric.kilos || '') : '');
                                            }}
                                          >
                                            <option value="">Seleccionar Tela...</option>
                                            {fabrics
                                              .filter(f => !corte.factura || String(f.factura_relacionada) === String(corte.factura))
                                              .map(f => (
                                                <option key={f.id} value={f.id}>
                                                  {f.nombre_tela}
                                                </option>
                                              ))}
                                          </select>
                                        </td>
                                        <td style={{ padding: '0.75rem', textAlign: 'center' }}>
                                          <div style={{ fontWeight: '900', fontSize: '1rem', display: 'inline-block', color: '#0f172a', backgroundColor: '#f8fafc', padding: '0.5rem 0.75rem', borderRadius: '8px', border: '1.5px solid #e2e8f0', minWidth: '60px' }}>{fc.layers || 0}</div>
                                        </td>
                                        <td style={{ padding: '0.75rem', textAlign: 'center' }}>
                                          <button type="button" onClick={() => removeCorteFabric(corte.id, fc.id)} style={{ color: '#ef4444', border: 'none', background: 'none', cursor: 'pointer' }}><Trash2 size={20} /></button>
                                        </td>
                                      </tr>
                                    );
                                  })}
                                </tbody>
                              </table>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  <div className="input-group" style={{ marginTop: '1rem' }}>
                    <label style={{ fontWeight: '800', fontSize: '0.75rem', textTransform: 'uppercase', color: '#64748b' }}>Notas Adicionales</label>
                    <textarea style={{ width: '100%', padding: '1rem', borderRadius: '10px', border: '2.5px solid #e2e8f0', minHeight: '80px' }} value={formData.observaciones} onChange={e => setFormData({...formData, observaciones: e.target.value})} placeholder="Instrucciones para el cortador..." />
                  </div>

                  <button className="btn btn-primary" style={{ width: '100%', padding: '1.25rem', fontSize: '1.125rem', fontWeight: '900' }} 
                    onClick={() => {
                      const validColors = fabricColors.filter(fc => fc.nombre_tela || fc.fabric_id || fc.color_id);

                      // Validar límite de 200 capas
                      const totalCapasProgramadas = validColors.reduce((sum, fc) => sum + (Number(fc.layers) || 0), 0);
                      if (totalCapasProgramadas > 200) {
                        alert(`⚠️ El total de capas programadas es ${totalCapasProgramadas}, lo que supera el límite máximo permitido de 200 capas por orden. Por favor ajusta las capas antes de continuar.`);
                        return;
                      }

                      setFabricColors(validColors.length > 0 ? validColors : [{ id: Date.now(), color_id: '', kilos: '', layers: '', observation: '', capas_definidas: '' }]);

                      if (formData.product_id && matrixCols.length === 1 && !matrixCols[0].product_id) {
                        setMatrixCols([{ ...matrixCols[0], product_id: formData.product_id }]);
                      }
                      
                      // Auto-fill Step 2 grid: value = layers × marker (NO division by longitud)
                      const newCells: Record<string, number> = { ...matrixCells };
                      validColors.forEach(fc => {
                        if (Number(fc.layers) > 0) {
                          matrixCols.forEach(col => {
                            newCells[`${fc.id}_${col.id}_1`] = Math.round((Number(fc.layers) || 0) * (col.marker1 === '' ? 0 : Number(col.marker1)));
                            newCells[`${fc.id}_${col.id}_2`] = Math.round((Number(fc.layers) || 0) * (col.marker2 === '' ? 0 : Number(col.marker2)));
                          });
                        }
                      });
                      setMatrixCells(newCells);

                      // ALSO auto-fill additional cuts matrices (inherited identical matrix columns and symmetric layers x markers)
                      const updatedCortes = cortesAdicionales.map(corte => {
                        const corteCells = { ...corte.matrixCells };
                        const updatedFabricColors = corte.fabricColors.map((existingFc: any, fcIdx: number) => {
                          const parentFc = validColors[fcIdx];
                          const parentLayers = parentFc ? (Number(parentFc.layers) || 0) : 0;
                          const fc = {
                            ...existingFc,
                            layers: parentLayers,
                            longitud_row: String(parentLayers * (Number(corte.longitud) || 1))
                          };

                          matrixCols.forEach(col => {
                            corteCells[`${fc.id}_${col.id}_1`] = Math.round((Number(fc.layers) || 0) * (col.marker1 === '' ? 0 : Number(col.marker1)));
                            corteCells[`${fc.id}_${col.id}_2`] = Math.round((Number(fc.layers) || 0) * (col.marker2 === '' ? 0 : Number(col.marker2)));
                          });

                          return fc;
                        });
                        return {
                          ...corte,
                          fabricColors: updatedFabricColors,
                          matrixCols: matrixCols.map(col => ({ ...col })),
                          matrixCells: corteCells
                        };
                      });
                      setCortesAdicionales(updatedCortes);
                      
                      setStep(2);
                    }} 
                    disabled={fabricColors.filter(f => f.nombre_tela || f.fabric_id || f.color_id || Number(f.layers) > 0).length === 0}>
                    Continuar a Programación Técnica <ArrowRight size={24} style={{ marginLeft: '1rem' }} />
                  </button>
                </div>
              )}

              {/* STEP 2: PROGRAMACIÓN TÉCNICA (ANTES PASO 3) */}
              {step === 2 && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '2rem' }}>
                  
                  {/* --- TOTALS DASHBOARD --- */}
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '1rem' }}>
                    <div style={{ background: 'linear-gradient(135deg, #1e293b, #334155)', padding: '1.25rem', borderRadius: '16px', textAlign: 'center' }}>
                      <p style={{ fontSize: '0.65rem', color: '#94a3b8', fontWeight: '800', margin: '0 0 0.5rem 0' }}>TOTAL CAPAS</p>
                      <h3 style={{ fontSize: '1.75rem', fontWeight: '900', color: 'white', margin: 0 }}>{Math.round(totalLayersSummary)}</h3>
                    </div>
                    <div style={{ background: 'linear-gradient(135deg, #064e3b, #065f46)', padding: '1.25rem', borderRadius: '16px', textAlign: 'center' }}>
                      <p style={{ fontSize: '0.65rem', color: '#6ee7b7', fontWeight: '800', margin: '0 0 0.5rem 0' }}>TOTAL PRENDAS</p>
                      <h3 style={{ fontSize: '1.75rem', fontWeight: '900', color: '#ecfdf5', margin: 0 }}>{totalUnits} u</h3>
                    </div>
                    <div style={{ background: 'linear-gradient(135deg, #312e81, #4338ca)', padding: '1.25rem', borderRadius: '16px', textAlign: 'center' }}>
                      <p style={{ fontSize: '0.65rem', color: '#c7d2fe', fontWeight: '800', margin: '0 0 0.5rem 0' }}>REFERENCIAS SELECCIONADAS</p>
                      <h3 style={{ fontSize: '1.75rem', fontWeight: '900', color: 'white', margin: 0 }}>{matrixCols.filter(c => c.product_id).length}</h3>
                    </div>
                    <div style={{ background: 'linear-gradient(135deg, #0c4a6e, #0369a1)', padding: '1.25rem', borderRadius: '16px', textAlign: 'center' }}>
                      <p style={{ fontSize: '0.65rem', color: '#7dd3fc', fontWeight: '800', margin: '0 0 0.5rem 0' }}>METROS TELA</p>
                      <h3 style={{ fontSize: '1.75rem', fontWeight: '900', color: '#e0f2fe', margin: 0 }}>{totalKilos.toFixed(2)}</h3>
                    </div>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', backgroundColor: '#f8fafc', padding: '1rem', borderRadius: '12px', border: '1px solid #e2e8f0', gap: '1rem' }}>
                    <div>
                      <h3 style={{ fontSize: '1.25rem', fontWeight: '950', margin: 0, color: '#0f172a' }}>Matriz de Programación Técnica</h3>
                      <p style={{ fontSize: '0.75rem', color: '#64748b', margin: 0 }}>Configure las tallas y marcaciones de producción.</p>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
                      <button className="btn btn-secondary" onClick={addCorteAdicional} style={{ padding: '0.5rem 1rem', fontSize: '0.875rem', fontWeight: '800', backgroundColor: '#eef2ff', color: '#4f46e5', border: '1px solid #c7d2fe' }}>
                        <Plus size={16} /> Adicionar Corte
                      </button>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', backgroundColor: 'white', padding: '0.5rem 1rem', borderRadius: '8px', border: '1.5px solid #cbd5e1' }}>
                        <label style={{ fontSize: '0.75rem', fontWeight: '800', color: '#475569', whiteSpace: 'nowrap' }}>FACTOR LONGITUD (DIVISOR):</label>
                        <input 
                          type="text" 
                          inputMode="decimal"
                          value={longitud} 
                          onChange={e => handleLongitudChange(e.target.value)} 
                          style={{ width: '80px', padding: '0.35rem 0.5rem', borderRadius: '6px', border: '1.5px solid #cbd5e1', fontWeight: '900', textAlign: 'center', fontSize: '0.9rem', color: 'var(--primary)' }} 
                        />
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', backgroundColor: 'white', padding: '0.5rem 1rem', borderRadius: '8px', border: '1.5px solid #cbd5e1' }}>
                        <label style={{ fontSize: '0.75rem', fontWeight: '800', color: '#475569', whiteSpace: 'nowrap' }}>CONSUMO / PRENDA:</label>
                        <input 
                          type="text" 
                          readOnly 
                          value={consumoPrenda} 
                          title={`Fórmula: Longitud (${longitud}) / Divisor (${totalMarcacionesActivas})`}
                          style={{ width: '80px', padding: '0.35rem 0.5rem', borderRadius: '6px', border: '1.5px solid #cbd5e1', fontWeight: '900', textAlign: 'center', fontSize: '0.9rem', color: '#10b981', backgroundColor: '#f8fafc', cursor: 'not-allowed' }} 
                        />
                      </div>
                    </div>
                  </div>

                  <div style={{ overflowX: 'auto', border: '1px solid #e2e8f0', borderRadius: '12px' }}>
                    <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'center' }}>
                      <thead>
                        <tr style={{ borderBottom: '2px solid #e2e8f0', backgroundColor: '#f8fafc' }}>
                          <th rowSpan={3} style={{ padding: '1rem', textAlign: 'left', backgroundColor: '#0f172a', color: 'white', minWidth: '200px', fontSize: '0.75rem' }}>
                            DISTRIBUCIÓN DE<br/>COLORES Y CAPAS
                          </th>
                          {matrixCols.map(col => (
                            <th key={col.id} colSpan={2} style={{ padding: '0.5rem', borderLeft: '2px solid #e2e8f0' }}>
                              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                <select style={{ width: '100%', padding: '0.5rem', border: 'none', background: 'transparent', fontWeight: '900', fontSize: '0.875rem' }} value={col.product_id} onChange={e => updateMatrixCol(col.id, 'product_id', e.target.value)}>
                                  <option value="">Seleccionar Referencia...</option>
                                  {categories.map(cat => {
                                    const catProds = products.filter(p => 
                                      (p.category_id && String(p.category_id).toLowerCase() === String(cat.id).toLowerCase()) ||
                                      (p.categoria && p.categoria.toLowerCase() === cat.categoria.toLowerCase())
                                    );
                                    if (catProds.length === 0) {
                                      return (
                                        <optgroup key={cat.id} label={`📁 ${cat.categoria}`}>
                                          <option value={`cat_${cat.id}`}>
                                            {cat.categoria} (Crear Referencia Base)
                                          </option>
                                        </optgroup>
                                      );
                                    }
                                    return (
                                      <optgroup key={cat.id} label={`📁 ${cat.categoria} (${catProds.length})`}>
                                        {catProds.map(prod => (
                                          <option key={prod.id} value={prod.id}>
                                            {prod.codigo_referencia ? `[${prod.codigo_referencia}] ` : ''}{prod.nombre_producto || cat.categoria}
                                          </option>
                                        ))}
                                      </optgroup>
                                    );
                                  })}
                                  {(() => {
                                    const uncategorized = products.filter(p => 
                                      !p.category_id && (!p.categoria || !categories.some(c => c.categoria.toLowerCase() === p.categoria.toLowerCase()))
                                    );
                                    if (uncategorized.length === 0) return null;
                                    return (
                                      <optgroup label={`📁 Otras Referencias (${uncategorized.length})`}>
                                        {uncategorized.map(prod => (
                                          <option key={prod.id} value={prod.id}>
                                            {prod.codigo_referencia ? `[${prod.codigo_referencia}] ` : ''}{prod.nombre_producto || 'Sin Nombre'}
                                          </option>
                                        ))}
                                      </optgroup>
                                    );
                                  })()}
                                </select>
                                {matrixCols.length > 1 && (
                                  <button onClick={() => removeMatrixCol(col.id)} style={{ color: '#ef4444', background: 'none', border: 'none', cursor: 'pointer', padding: '0.25rem' }}><X size={16}/></button>
                                )}
                              </div>
                            </th>
                          ))}
                          {matrixCols.length < 8 && (
                            <th rowSpan={3} style={{ padding: '1rem', borderLeft: '2px solid #e2e8f0', backgroundColor: '#f1f5f9' }}>
                              <button className="btn btn-secondary" onClick={addMatrixCol} style={{ padding: '0.5rem', fontSize: '0.75rem' }}><Plus size={16}/> Referencia</button>
                            </th>
                          )}
                        </tr>
                        <tr style={{ borderBottom: '1px solid #e2e8f0', backgroundColor: '#f8fafc' }}>
                          {matrixCols.map(col => (
                            <React.Fragment key={`${col.id}-sizes`}>
                              <th style={{ padding: '0.5rem', borderLeft: '2px solid #e2e8f0' }}>
                                <select style={{ width: '100%', padding: '0.25rem', border: '1px solid #cbd5e1', borderRadius: '4px', fontSize: '0.75rem', fontWeight: '700' }} value={col.size1_id} onChange={e => updateMatrixCol(col.id, 'size1_id', e.target.value)}>
                                  <option value="">Talla 1...</option>
                                  {sizes.map(s => <option key={s.id} value={s.id}>{s.codigo_talla}</option>)}
                                </select>
                              </th>
                              <th style={{ padding: '0.5rem', borderLeft: '1px dashed #e2e8f0' }}>
                                <select style={{ width: '100%', padding: '0.25rem', border: '1px solid #cbd5e1', borderRadius: '4px', fontSize: '0.75rem', fontWeight: '700' }} value={col.size2_id} onChange={e => updateMatrixCol(col.id, 'size2_id', e.target.value)}>
                                  <option value="">Talla 2...</option>
                                  {sizes.map(s => <option key={s.id} value={s.id}>{s.codigo_talla}</option>)}
                                </select>
                              </th>
                            </React.Fragment>
                          ))}
                        </tr>
                        <tr style={{ borderBottom: '2px solid #e2e8f0', backgroundColor: '#eef2ff' }}>
                          {matrixCols.map(col => (
                            <React.Fragment key={`${col.id}-markers`}>
                              <th style={{ padding: '0.25rem 0.5rem', borderLeft: '2px solid #e2e8f0' }}>
                                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.25rem' }}>
                                  <span style={{ fontSize: '0.6rem', fontWeight: '700', color: '#6366f1' }}>Marc.</span>
                                  <select style={{ padding: '0.15rem 0.25rem', border: '1px solid #a5b4fc', borderRadius: '4px', fontSize: '0.75rem', fontWeight: '800', backgroundColor: '#e0e7ff', color: '#3730a3', width: '40px' }} value={col.marker1} onChange={e => updateMatrixCol(col.id, 'marker1', e.target.value)}>
                                    {Array.from({ length: maxMarcaciones + 1 }, (_, v) => v).map(v => <option key={v} value={v}>{v}</option>)}
                                  </select>
                                </div>
                              </th>
                              <th style={{ padding: '0.25rem 0.5rem', borderLeft: '1px dashed #e2e8f0' }}>
                                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.25rem' }}>
                                  <span style={{ fontSize: '0.6rem', fontWeight: '700', color: '#6366f1' }}>Marc.</span>
                                  <select style={{ padding: '0.15rem 0.25rem', border: '1px solid #a5b4fc', borderRadius: '4px', fontSize: '0.75rem', fontWeight: '800', backgroundColor: '#e0e7ff', color: '#3730a3', width: '40px' }} value={col.marker2} onChange={e => updateMatrixCol(col.id, 'marker2', e.target.value)}>
                                    {Array.from({ length: maxMarcaciones + 1 }, (_, v) => v).map(v => <option key={v} value={v}>{v}</option>)}
                                  </select>
                                </div>
                              </th>
                            </React.Fragment>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {fabricColors.map((fc, i) => {
                          const colData = colors.find(c => c.id === fc.color_id);
                          const fabricName = (fc as any).nombre_tela || colData?.nombre_color || 'Sin Nombre';
                          return (
                            <tr key={fc.id} style={{ borderBottom: '1px solid #f1f5f9', backgroundColor: i % 2 === 0 ? 'white' : '#f8fafc' }}>
                              <td style={{ padding: '0.75rem 1rem', textAlign: 'left', fontWeight: '800', borderRight: '2px solid #e2e8f0', fontSize: '0.8rem', whiteSpace: 'nowrap' }}>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                                  <div style={{ width: '14px', height: '14px', borderRadius: '50%', backgroundColor: colData?.hex_color || '#94a3b8', flexShrink: 0 }}></div>
                                  <span>{fabricName}</span>
                                  <span style={{ color: '#64748b', fontWeight: '600' }}>/ {fc.layers || 0}</span>
                                </div>
                              </td>
                              {matrixCols.map(col => {
                                 const val1 = matrixCells[`${fc.id}_${col.id}_1`] || '';
                                 const val2 = matrixCells[`${fc.id}_${col.id}_2`] || '';
                                 return (
                                   <React.Fragment key={`${col.id}-cells`}>
                                     <td style={{ padding: '0', borderLeft: '2px solid #e2e8f0', verticalAlign: 'middle' }}>
                                       <input type="number" style={{ width: '100%', height: '100%', minHeight: '40px', padding: '0.5rem', border: 'none', textAlign: 'center', fontWeight: val1 ? '900' : '500', fontSize: '1rem', outline: 'none', backgroundColor: val1 ? '#ecfdf5' : 'transparent', color: val1 ? '#065f46' : 'inherit' }} value={val1} onChange={e => updateMatrixCell(fc.id, col.id, 1, e.target.value)} />
                                     </td>
                                     <td style={{ padding: '0', borderLeft: '1px dashed #e2e8f0', verticalAlign: 'middle' }}>
                                       <input type="number" style={{ width: '100%', height: '100%', minHeight: '40px', padding: '0.5rem', border: 'none', textAlign: 'center', fontWeight: val2 ? '900' : '500', fontSize: '1rem', outline: 'none', backgroundColor: val2 ? '#ecfdf5' : 'transparent', color: val2 ? '#065f46' : 'inherit' }} value={val2} onChange={e => updateMatrixCell(fc.id, col.id, 2, e.target.value)} />
                                     </td>
                                   </React.Fragment>
                                 );
                              })}
                              {matrixCols.length < 8 && <td style={{ borderLeft: '2px solid #e2e8f0', backgroundColor: '#f8fafc' }}></td>}
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>

                  {/* ── CORTES ADICIONALES (MATRICES HEREDADAS) ── */}
                  {cortesAdicionales.map((corte, corteIdx) => {
                    const corteTotalKilos = corte.fabricColors.reduce((sum: number, fc: any) => sum + (fc.longitud_row && Number(fc.longitud_row) > 0 ? Number(fc.longitud_row) : (Number(fc.metros) || 0)), 0);
                    const corteTotalLayers = corte.fabricColors.reduce((acc: number, fc: any) => acc + (Number(fc.layers) || 0), 0);
                    const corteTotalMarcacionesActivas = corte.matrixCols.reduce((acc: number, col: any) => {
                      const m1 = Number(col.marker1) || 0;
                      const m2 = Number(col.marker2) || 0;
                      return acc + m1 + m2;
                    }, 0);
                    const corteLongitudNum = Number(corte.longitud) || 0;
                    const corteConsumoPrenda = corteTotalMarcacionesActivas > 0 ? (corteLongitudNum / corteTotalMarcacionesActivas).toFixed(3) : '0.000';

                    return (
                      <div key={corte.id} style={{ border: '2px solid #cbd5e1', borderRadius: '12px', overflow: 'hidden', backgroundColor: 'white', marginBottom: '1.5rem' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '1rem 1.5rem', backgroundColor: '#f8fafc', borderBottom: '1px solid #cbd5e1', cursor: 'pointer' }} onClick={() => updateCorteField(corte.id, 'collapsed', !corte.collapsed)}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
                            <ChevronRight size={20} style={{ transform: corte.collapsed ? 'rotate(0deg)' : 'rotate(90deg)', transition: 'transform 0.2s', color: '#64748b' }} />
                            <h3 style={{ fontSize: '1.125rem', fontWeight: '900', margin: 0, color: '#0f172a' }}>{corte.nombre}</h3>
                          </div>
                          <div style={{ display: 'flex', gap: '0.75rem', alignItems: 'center' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', backgroundColor: 'white', padding: '0.35rem 0.75rem', borderRadius: '8px', border: '1.5px solid #cbd5e1' }} onClick={e => e.stopPropagation()}>
                              <label style={{ fontSize: '0.7rem', fontWeight: '800', color: '#475569', whiteSpace: 'nowrap' }}>FACTOR LONGITUD (DIVISOR):</label>
                              <input 
                                type="number" 
                                step="0.01" 
                                min="0.01" 
                                value={corte.longitud} 
                                onChange={e => updateCorteField(corte.id, 'longitud', e.target.value)} 
                                style={{ width: '70px', padding: '0.25rem 0.4rem', borderRadius: '6px', border: '1.5px solid #cbd5e1', fontWeight: '900', textAlign: 'center', fontSize: '0.85rem', color: 'var(--primary)' }} 
                              />
                            </div>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', backgroundColor: 'white', padding: '0.35rem 0.75rem', borderRadius: '8px', border: '1.5px solid #cbd5e1' }} onClick={e => e.stopPropagation()}>
                              <label style={{ fontSize: '0.7rem', fontWeight: '800', color: '#475569', whiteSpace: 'nowrap' }}>CONSUMO / PRENDA:</label>
                              <input 
                                type="text" 
                                readOnly 
                                value={corteConsumoPrenda} 
                                title={`Fórmula: Longitud (${corte.longitud}) / Divisor (${corteTotalMarcacionesActivas})`}
                                style={{ width: '70px', padding: '0.25rem 0.4rem', borderRadius: '6px', border: '1.5px solid #cbd5e1', fontWeight: '900', textAlign: 'center', fontSize: '0.85rem', color: '#10b981', backgroundColor: '#f8fafc', cursor: 'not-allowed' }} 
                              />
                            </div>
                            <button type="button" onClick={(e) => { e.stopPropagation(); syncCorteAdicionalMatrix(corte.id); }} style={{ padding: '0.4rem 0.8rem', fontSize: '0.8rem', fontWeight: '800', backgroundColor: '#eef2ff', color: '#4f46e5', border: '1px solid #c7d2fe', borderRadius: '8px', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '0.25rem' }}>
                              <RefreshCw size={14} /> Sincronizar con Corte 1
                            </button>
                            <button type="button" onClick={(e) => { e.stopPropagation(); removeCorteAdicional(corte.id); }} style={{ color: '#ef4444', background: 'none', border: 'none', cursor: 'pointer', padding: '0.5rem', fontWeight: '800' }}>
                              <Trash2 size={18} /> Eliminar Corte
                            </button>
                          </div>
                        </div>
                        
                        {!corte.collapsed && (
                          <div style={{ padding: '1.5rem', display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
                            {/* --- MATRIZ DEL CORTE ADICIONAL --- */}
                            <div style={{ overflowX: 'auto', border: '1px solid #cbd5e1', borderRadius: '12px' }}>
                              <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'center' }}>
                                <thead>
                                  <tr style={{ borderBottom: '2px solid #cbd5e1', backgroundColor: '#f8fafc' }}>
                                    <th rowSpan={3} style={{ padding: '1rem', textAlign: 'left', backgroundColor: '#0f172a', color: 'white', minWidth: '200px', fontSize: '0.75rem' }}>
                                      MATRIZ {corte.nombre.toUpperCase()}
                                    </th>
                                    {corte.matrixCols.map((col: any) => (
                                      <th key={col.id} colSpan={2} style={{ padding: '0.5rem', borderLeft: '2px solid #e2e8f0' }}>
                                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                          <select style={{ width: '100%', padding: '0.5rem', border: 'none', background: 'transparent', fontWeight: '900', fontSize: '0.875rem' }} value={col.product_id} onChange={e => updateCorteMatrixCol(corte.id, col.id, 'product_id', e.target.value)}>
                                            <option value="">Seleccionar Referencia...</option>
                                            {categories.map(cat => {
                                              const catProds = products.filter(p => 
                                                (p.category_id && String(p.category_id).toLowerCase() === String(cat.id).toLowerCase()) ||
                                                (p.categoria && p.categoria.toLowerCase() === cat.categoria.toLowerCase())
                                              );
                                              if (catProds.length === 0) {
                                                return (
                                                  <optgroup key={cat.id} label={`📁 ${cat.categoria}`}>
                                                    <option value={`cat_${cat.id}`}>
                                                      {cat.categoria} (Crear Referencia Base)
                                                    </option>
                                                  </optgroup>
                                                );
                                              }
                                              return (
                                                <optgroup key={cat.id} label={`📁 ${cat.categoria} (${catProds.length})`}>
                                                  {catProds.map(prod => (
                                                    <option key={prod.id} value={prod.id}>
                                                      {prod.codigo_referencia ? `[${prod.codigo_referencia}] ` : ''}{prod.nombre_producto || cat.categoria}
                                                    </option>
                                                  ))}
                                                </optgroup>
                                              );
                                            })}
                                            {(() => {
                                              const uncategorized = products.filter(p => 
                                                !p.category_id && (!p.categoria || !categories.some(c => c.categoria.toLowerCase() === p.categoria.toLowerCase()))
                                              );
                                              if (uncategorized.length === 0) return null;
                                              return (
                                                <optgroup label={`📁 Otras Referencias (${uncategorized.length})`}>
                                                  {uncategorized.map(prod => (
                                                    <option key={prod.id} value={prod.id}>
                                                      {prod.codigo_referencia ? `[${prod.codigo_referencia}] ` : ''}{prod.nombre_producto || 'Sin Nombre'}
                                                    </option>
                                                  ))}
                                                </optgroup>
                                              );
                                            })()}
                                          </select>
                                          {corte.matrixCols.length > 1 && (
                                            <button type="button" onClick={() => removeCorteMatrixCol(corte.id, col.id)} style={{ color: '#ef4444', background: 'none', border: 'none', cursor: 'pointer', padding: '0.25rem' }}><X size={16}/></button>
                                          )}
                                        </div>
                                      </th>
                                    ))}
                                    {corte.matrixCols.length < 8 && (
                                      <th rowSpan={3} style={{ padding: '1rem', borderLeft: '2px solid #cbd5e1', backgroundColor: '#f8fafc' }}>
                                        <button type="button" className="btn btn-secondary" onClick={() => addCorteMatrixCol(corte.id)} style={{ padding: '0.5rem', fontSize: '0.75rem' }}><Plus size={16}/> Referencia</button>
                                      </th>
                                    )}
                                  </tr>
                                  <tr style={{ borderBottom: '1px solid #cbd5e1', backgroundColor: '#f8fafc' }}>
                                    {corte.matrixCols.map((col: any) => (
                                      <React.Fragment key={`${col.id}-sizes`}>
                                        <th style={{ padding: '0.5rem', borderLeft: '2px solid #e2e8f0' }}>
                                          <select style={{ width: '100%', padding: '0.25rem', border: '1px solid #cbd5e1', borderRadius: '4px', fontSize: '0.75rem', fontWeight: '700', backgroundColor: 'white' }} value={col.size1_id} onChange={e => updateCorteMatrixCol(corte.id, col.id, 'size1_id', e.target.value)}>
                                            <option value="">Talla 1...</option>
                                            {sizes.map(s => <option key={s.id} value={s.id}>{s.codigo_talla}</option>)}
                                          </select>
                                        </th>
                                        <th style={{ padding: '0.5rem', borderLeft: '1px dashed #e2e8f0' }}>
                                          <select style={{ width: '100%', padding: '0.25rem', border: '1px solid #cbd5e1', borderRadius: '4px', fontSize: '0.75rem', fontWeight: '700', backgroundColor: 'white' }} value={col.size2_id} onChange={e => updateCorteMatrixCol(corte.id, col.id, 'size2_id', e.target.value)}>
                                            <option value="">Talla 2...</option>
                                            {sizes.map(s => <option key={s.id} value={s.id}>{s.codigo_talla}</option>)}
                                          </select>
                                        </th>
                                      </React.Fragment>
                                    ))}
                                  </tr>
                                  <tr style={{ borderBottom: '2px solid #cbd5e1', backgroundColor: '#eef2ff' }}>
                                    {corte.matrixCols.map((col: any) => (
                                      <React.Fragment key={`${col.id}-markers`}>
                                        <th style={{ padding: '0.25rem 0.5rem', borderLeft: '2px solid #cbd5e1' }}>
                                          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.25rem' }}>
                                            <span style={{ fontSize: '0.6rem', fontWeight: '700', color: '#6366f1' }}>Marc.</span>
                                            <select style={{ padding: '0.15rem 0.25rem', border: '1px solid #a5b4fc', borderRadius: '4px', fontSize: '0.75rem', fontWeight: '800', backgroundColor: '#e0e7ff', color: '#3730a3', width: '40px' }} value={col.marker1} onChange={e => updateCorteMatrixCol(corte.id, col.id, 'marker1', e.target.value)}>
                                              {Array.from({ length: maxMarcaciones + 1 }, (_, v) => v).map(v => <option key={v} value={v}>{v}</option>)}
                                            </select>
                                          </div>
                                        </th>
                                        <th style={{ padding: '0.25rem 0.5rem', borderLeft: '1px dashed #cbd5e1' }}>
                                          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.25rem' }}>
                                            <span style={{ fontSize: '0.6rem', fontWeight: '700', color: '#6366f1' }}>Marc.</span>
                                            <select style={{ padding: '0.15rem 0.25rem', border: '1px solid #a5b4fc', borderRadius: '4px', fontSize: '0.75rem', fontWeight: '800', backgroundColor: '#e0e7ff', color: '#3730a3', width: '40px' }} value={col.marker2} onChange={e => updateCorteMatrixCol(corte.id, col.id, 'marker2', e.target.value)}>
                                              {Array.from({ length: maxMarcaciones + 1 }, (_, v) => v).map(v => <option key={v} value={v}>{v}</option>)}
                                            </select>
                                          </div>
                                        </th>
                                      </React.Fragment>
                                    ))}
                                  </tr>
                                </thead>
                                <tbody>
                                  {corte.fabricColors.map((fc: any, i: number) => {
                                    const colData = colors.find(c => c.id === fc.color_id);
                                    const fabricName = fc.nombre_tela || colData?.nombre_color || 'Tela Base';
                                    return (
                                      <tr key={fc.id} style={{ borderBottom: '1px solid #f1f5f9', backgroundColor: i % 2 === 0 ? 'white' : '#f8fafc' }}>
                                        <td style={{ padding: '0.75rem 1rem', textAlign: 'left', fontWeight: '800', borderRight: '2px solid #cbd5e1', fontSize: '0.8rem', whiteSpace: 'nowrap' }}>
                                          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                                            <div style={{ width: '14px', height: '14px', borderRadius: '50%', backgroundColor: colData?.hex_color || '#94a3b8', flexShrink: 0 }}></div>
                                            <span>{fabricName}</span>
                                            <span style={{ color: '#64748b', fontWeight: '600' }}>/ {fc.layers || 0} capas</span>
                                          </div>
                                        </td>
                                        {corte.matrixCols.map((col: any) => {
                                           const val1 = corte.matrixCells[`${fc.id}_${col.id}_1`] || '';
                                           const val2 = corte.matrixCells[`${fc.id}_${col.id}_2`] || '';
                                           return (
                                             <React.Fragment key={`${col.id}-cells`}>
                                               <td style={{ padding: '0', borderLeft: '2px solid #cbd5e1', verticalAlign: 'middle' }}>
                                                 <input type="number" style={{ width: '100%', height: '100%', minHeight: '40px', padding: '0.5rem', border: 'none', textAlign: 'center', fontWeight: val1 ? '900' : '500', fontSize: '1rem', outline: 'none', backgroundColor: val1 ? '#ecfdf5' : 'transparent', color: val1 ? '#065f46' : 'inherit' }} value={val1} onChange={e => updateCorteMatrixCell(corte.id, fc.id, col.id, 1, e.target.value)} />
                                               </td>
                                               <td style={{ padding: '0', borderLeft: '1px dashed #cbd5e1', verticalAlign: 'middle' }}>
                                                 <input type="number" style={{ width: '100%', height: '100%', minHeight: '40px', padding: '0.5rem', border: 'none', textAlign: 'center', fontWeight: val2 ? '900' : '500', fontSize: '1rem', outline: 'none', backgroundColor: val2 ? '#ecfdf5' : 'transparent', color: val2 ? '#065f46' : 'inherit' }} value={val2} onChange={e => updateCorteMatrixCell(corte.id, fc.id, col.id, 2, e.target.value)} />
                                               </td>
                                             </React.Fragment>
                                           );
                                        })}
                                      </tr>
                                    );
                                  })}
                                </tbody>
                              </table>
                            </div>
                            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '1.5rem', backgroundColor: '#f8fafc', padding: '1rem', borderRadius: '12px', border: '1px solid #e2e8f0' }}>
                              <div style={{ textAlign: 'center' }}>
                                <p style={{ fontSize: '0.7rem', fontWeight: '800', color: '#64748b' }}>TOTAL METROS TELA</p>
                                <h3 style={{ fontSize: '1.25rem', fontWeight: '900', color: 'var(--primary)' }}>{corteTotalKilos.toFixed(2)}</h3>
                              </div>
                              <div style={{ textAlign: 'center' }}>
                                <p style={{ fontSize: '0.7rem', fontWeight: '800', color: '#6366f1' }}>TOTAL LONGITUDES</p>
                                <h3 style={{ fontSize: '1.25rem', fontWeight: '900', color: '#6366f1' }}>
                                  {corte.fabricColors.reduce((sum: number, fc: any) => sum + (fc.longitud_row ? Number(fc.longitud_row) : 0), 0).toFixed(2)}
                                </h3>
                              </div>
                              <div style={{ textAlign: 'center' }}>
                                <p style={{ fontSize: '0.7rem', fontWeight: '800', color: '#64748b' }}>TOTAL CAPAS PROGRAMADAS</p>
                                <h3 style={{ fontSize: '1.25rem', fontWeight: '900', color: '#1e293b' }}>{corteTotalLayers}</h3>
                              </div>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                  {/* ────────────────────────── */}

                  <div style={{ display: 'flex', gap: '1.5rem' }}>
                    <button className="btn btn-secondary" style={{ flex: 1, padding: '1rem' }} onClick={() => setStep(1)}>Atrás</button>
                    <button className="btn btn-primary" style={{ flex: 2, padding: '1rem', fontSize: '1.125rem', fontWeight: '900' }} onClick={handleSave} disabled={saving || totalUnits === 0}>
                      {saving ? <Loader2 className="animate-spin" /> : 'Siguiente: Asignación Final'}
                    </button>
                  </div>
                </div>
              )}

              {/* STEP 3: ASIGNACIÓN Y FORMATO FINAL (ANTES PASO 4) */}
              {step === 3 && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '2.5rem' }}>
                  
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '2rem' }}>
                    <div className="card" style={{ padding: '1.5rem', border: '2px solid var(--primary)' }}>
                      <h4 style={{ fontSize: '1rem', fontWeight: '900', marginBottom: '1.5rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}><Factory size={20} /> Asignación del Cortador</h4>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                        <div className="input-group">
                          <label style={{ fontWeight: '800', fontSize: '0.7rem', color: '#64748b' }}>SELECCIONAR RESPONSABLE</label>
                          <input 
                            type="text"
                            list="cortadores-list"
                            placeholder="Ej: Juan Pérez"
                            style={{ width: '100%', padding: '0.875rem', borderRadius: '10px', border: '2.5px solid #e2e8f0', fontWeight: '700' }} 
                            value={formData.cortador_name} 
                            onChange={e => setFormData({...formData, cortador_name: e.target.value})}
                          />
                          <datalist id="cortadores-list">
                            {users.map(u => <option key={u.id} value={u.name}>{u.role}</option>)}
                          </datalist>
                        </div>
                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
                          <div className="input-group">
                            <label style={{ fontWeight: '800', fontSize: '0.7rem', color: '#64748b' }}>FECHA PROGRAMADA</label>
                            <input type="date" style={{ width: '100%', padding: '0.875rem', borderRadius: '10px', border: '2.5px solid #e2e8f0' }} value={formData.scheduled_date} onChange={e => setFormData({...formData, scheduled_date: e.target.value})} />
                          </div>
                          <div className="input-group">
                            <label style={{ fontWeight: '800', fontSize: '0.7rem', color: '#64748b' }}>PRIORIDAD</label>
                            <select style={{ width: '100%', padding: '0.875rem', borderRadius: '10px', border: '2.5px solid #e2e8f0', fontWeight: '700' }} value={formData.priority} onChange={e => setFormData({...formData, priority: e.target.value})}>
                              <option value="Alta">ALTA</option>
                              <option value="Media">MEDIA</option>
                              <option value="Baja">BAJA</option>
                            </select>
                          </div>
                        </div>
                      </div>
                    </div>

                    <div style={{ backgroundColor: '#f8fafc', padding: '1.5rem', borderRadius: '12px', border: '1px solid var(--border)', display: 'flex', flexDirection: 'column', justifyContent: 'center', textAlign: 'center' }}>
                      <p style={{ fontWeight: '800', color: '#64748b', fontSize: '0.875rem' }}>RESUMEN FINAL DE PRODUCCIÓN</p>
                      <h2 style={{ fontSize: '3rem', fontWeight: '950', color: 'var(--primary)', margin: '0.5rem 0' }}>{totalUnits}</h2>
                      <p style={{ fontWeight: '700', fontSize: '1rem', color: '#10b981' }}>UNIDADES TOTALES A CORTAR</p>
                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem', marginTop: '1rem' }}>
                        <div style={{ backgroundColor: 'white', borderRadius: '8px', padding: '0.75rem', border: '1px solid #e2e8f0' }}>
                          <p style={{ fontSize: '0.65rem', fontWeight: '800', color: '#64748b', margin: '0 0 0.25rem 0' }}>CAPAS PROGRAMADAS</p>
                          <p style={{ fontSize: '1.25rem', fontWeight: '900', margin: 0, color: isOverLimit ? '#ef4444' : '#1e293b' }}>{Math.round(totalLayersSummary)}</p>
                        </div>
                        <div style={{ backgroundColor: 'white', borderRadius: '8px', padding: '0.75rem', border: '1px solid #e2e8f0' }}>
                          <p style={{ fontSize: '0.65rem', fontWeight: '800', color: '#64748b', margin: '0 0 0.25rem 0' }}>TOTAL LONGITUDES</p>
                          <p style={{ fontSize: '1.25rem', fontWeight: '900', margin: 0, color: '#6366f1' }}>
                            {fabricColors.reduce((sum, fc) => sum + (fc.longitud_row ? Number(fc.longitud_row) : 0), 0).toFixed(2)}
                          </p>
                        </div>
                      </div>
                    </div>
                  </div>

                  <div style={{ backgroundColor: 'white', borderRadius: '16px', border: '2px solid #e2e8f0', overflow: 'hidden' }}>
                    <div style={{ backgroundColor: '#1e293b', padding: '1rem 1.5rem', display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                      <Droplets size={18} color="white" />
                      <span style={{ color: 'white', fontWeight: '900', fontSize: '0.875rem' }}>RESUMEN DE TELAS PROGRAMADAS</span>
                    </div>
                    <div style={{ padding: '1rem' }}>
                      <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                        <thead>
                          <tr style={{ backgroundColor: '#f8fafc' }}>
                            <th style={{ padding: '0.6rem 1rem', fontSize: '0.7rem', fontWeight: '800', color: '#64748b', textAlign: 'left', border: '1px solid #e2e8f0' }}>TELA</th>
                            <th style={{ padding: '0.6rem 1rem', fontSize: '0.7rem', fontWeight: '800', color: '#64748b', textAlign: 'center', border: '1px solid #e2e8f0' }}>CAPAS ESTIMADAS</th>
                            <th style={{ padding: '0.6rem 1rem', fontSize: '0.7rem', fontWeight: '800', color: '#64748b', textAlign: 'center', border: '1px solid #e2e8f0' }}>CAPAS PROGRAMADAS</th>
                            <th style={{ padding: '0.6rem 1rem', fontSize: '0.7rem', fontWeight: '800', color: '#64748b', textAlign: 'center', border: '1px solid #e2e8f0' }}>METROS</th>
                            <th style={{ padding: '0.6rem 1rem', fontSize: '0.7rem', fontWeight: '800', color: '#64748b', textAlign: 'center', border: '1px solid #e2e8f0' }}>KILOS</th>
                            <th style={{ padding: '0.6rem 1rem', fontSize: '0.7rem', fontWeight: '800', color: '#64748b', textAlign: 'center', border: '1px solid #e2e8f0' }}>ESTADO</th>
                          </tr>
                        </thead>
                        <tbody>
                          {(() => {
                             const allFabrics = [
                               ...fabricColors.filter(fc => fc.nombre_tela || fc.fabric_id).map(fc => ({ ...fc, isExtra: false, corteName: 'Corte 1' })),
                               ...cortesAdicionales.flatMap(corte => corte.fabricColors.filter((fc: any) => fc.nombre_tela || fc.fabric_id).map((fc: any) => ({ ...fc, isExtra: true, corteName: corte.nombre, longitud: corte.longitud })))
                             ];
                             return allFabrics.map((fc: any, i) => {
                              const capEst = Number(fc.capas_definidas) || 0;
                              const capProg = Math.round(Number(fc.layers) || 0);
                              const over = capEst > 0 && capProg > capEst;
                              const displayName = fc.isExtra ? `${fc.corteName} - ${fc.nombre_tela || 'Tela'}` : (fc.nombre_tela || `Tela #${i+1}`);
                              const estimatedMetros = fc.longitud_row && Number(fc.longitud_row) > 0 
                                ? Number(fc.longitud_row) 
                                : (capProg * (fc.isExtra ? (Number(fc.longitud) || 1) : longitudNum));
                              
                              const rendimiento = Number(fc.rendimiento_estimado) > 0 ? Number(fc.rendimiento_estimado) : 3.5;
                              const estimatedKilos = estimatedMetros / rendimiento;

                              return (
                                <tr key={i} style={{ borderBottom: '1px solid #f1f5f9', backgroundColor: over ? '#fef2f2' : 'white' }}>
                                  <td style={{ padding: '0.75rem 1rem', fontSize: '0.85rem', fontWeight: '700', border: '1px solid #e2e8f0' }}>{displayName}</td>
                                  <td style={{ padding: '0.75rem', textAlign: 'center', fontSize: '0.85rem', color: '#64748b', fontWeight: '700', border: '1px solid #e2e8f0' }}>{capEst || '---'}</td>
                                  <td style={{ padding: '0.75rem', textAlign: 'center', fontSize: '0.85rem', fontWeight: '900', color: over ? '#ef4444' : '#1e293b', border: '1px solid #e2e8f0' }}>{capProg}</td>
                                  <td style={{ padding: '0.75rem', textAlign: 'center', fontSize: '0.85rem', color: '#0369a1', fontWeight: '700', border: '1px solid #e2e8f0' }}>{estimatedMetros.toFixed(2)}</td>
                                  <td style={{ padding: '0.75rem', textAlign: 'center', fontSize: '0.85rem', color: '#b45309', fontWeight: '700', border: '1px solid #e2e8f0' }}>{estimatedKilos > 0 ? estimatedKilos.toFixed(2) : '---'}</td>
                                  <td style={{ padding: '0.75rem', textAlign: 'center', border: '1px solid #e2e8f0' }}>
                                    {over
                                      ? <span style={{ backgroundColor: '#fee2e2', color: '#b91c1c', fontSize: '0.7rem', fontWeight: '800', padding: '0.2rem 0.6rem', borderRadius: '999px' }}>⚠ EXCEDE</span>
                                      : <span style={{ backgroundColor: '#dcfce7', color: '#166534', fontSize: '0.7rem', fontWeight: '800', padding: '0.2rem 0.6rem', borderRadius: '999px' }}>✓ OK</span>
                                    }
                                  </td>
                                </tr>
                              );
                            });
                          })()}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  <div className="printable-order-preview" style={{ padding: '2rem', backgroundColor: 'white', borderRadius: '16px', border: '2.5px solid #0f172a', position: 'relative' }}>
                    <div style={{ position: 'absolute', top: '-16px', right: '2rem', display: 'flex', gap: '0.5rem', alignItems: 'center' }} className="no-print">
                      <div style={{ backgroundColor: '#0f172a', color: 'white', padding: '0.35rem 1rem', borderRadius: '4px', fontSize: '0.7rem', fontWeight: '900' }}>VISTA PREVIA ORDEN DE TRABAJO</div>
                      <button 
                        onClick={() => window.print()}
                        style={{ backgroundColor: '#3b82f6', color: 'white', border: 'none', borderRadius: '4px', padding: '0.35rem 0.75rem', fontSize: '0.7rem', fontWeight: '800', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '0.35rem', boxShadow: '0 2px 4px rgba(0,0,0,0.15)' }}
                      >
                        <Printer size={12} /> IMPRIMIR PDF
                      </button>
                    </div>
                    
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '2rem', borderBottom: '2px solid #e2e8f0', paddingBottom: '1rem' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
                        <div style={{ backgroundColor: '#0f172a', padding: '0.5rem', borderRadius: '8px' }}><Scissors color="white" size={24} /></div>
                        <div>
                          <h3 style={{ fontSize: '1.25rem', fontWeight: '950', color: '#0f172a', margin: 0 }}>ORDEN DE CORTE #{formData.internal_code}</h3>
                          <p style={{ fontSize: '0.75rem', color: '#64748b', margin: 0 }}>Sistema de Producción Industrial - {new Date().toLocaleDateString()}</p>
                        </div>
                      </div>
                      <div style={{ textAlign: 'right' }}>
                        <p style={{ fontSize: '0.875rem', margin: 0 }}>Referencia: <strong>{formData.internal_code}</strong></p>
                        <p style={{ fontSize: '0.75rem', color: '#64748b', margin: 0 }}>ID de Seguimiento</p>
                      </div>
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '1rem', marginBottom: '2rem' }}>
                      {[
                        { l: 'Cortador Responsable', v: formData.cortador_name || '---' },
                        { l: 'Fecha de Corte', v: formData.scheduled_date || '---' },
                        { l: 'Prioridad', v: formData.priority || '---' },
                        { l: 'Factura Telas', v: formData.factura_relacionada || '---' },
                        { l: 'Telas Programadas', v: fabricColors.filter(fc => fc.nombre_tela || fc.fabric_id).length + cortesAdicionales.reduce((sum, c) => sum + c.fabricColors.filter((fc: any) => fc.nombre_tela || fc.fabric_id).length, 0) },
                        { l: 'Total Capas', v: Math.round(totalLayersSummary) },
                        { l: 'Total Longitudes', v: fabricColors.reduce((sum, fc) => sum + (fc.longitud_row ? Number(fc.longitud_row) : 0), 0).toFixed(2) },
                        { l: 'Total Unidades', v: orderItems.reduce((sum, item) => sum + (item.total || 0), 0) }
                      ].map((item, i) => (
                        <div key={i} style={{ border: '1px solid #e2e8f0', padding: '0.75rem', borderRadius: '8px' }}>
                          <p style={{ fontSize: '0.65rem', fontWeight: '800', color: '#64748b', margin: 0, textTransform: 'uppercase' }}>{item.l}</p>
                          <p style={{ fontSize: '0.9rem', fontWeight: '700', margin: 0 }}>{item.v}</p>
                        </div>
                      ))}
                    </div>

                    <table style={{ width: '100%', borderCollapse: 'collapse', marginBottom: '2rem' }}>
                      <thead style={{ backgroundColor: '#f8fafc' }}>
                        <tr>
                          <th style={{ border: '1px solid #e2e8f0', padding: '0.5rem', fontSize: '0.7rem', textAlign: 'left' }}>PRODUCTO</th>
                          <th style={{ border: '1px solid #e2e8f0', padding: '0.5rem', fontSize: '0.7rem', textAlign: 'left' }}>TELA</th>
                          <th style={{ border: '1px solid #e2e8f0', padding: '0.5rem', fontSize: '0.7rem', textAlign: 'center' }}>TALLA</th>
                          <th style={{ border: '1px solid #e2e8f0', padding: '0.5rem', fontSize: '0.7rem', textAlign: 'center' }}>CAPAS</th>
                          <th style={{ border: '1px solid #e2e8f0', padding: '0.5rem', fontSize: '0.7rem', textAlign: 'center' }}>MARC.</th>
                          <th style={{ border: '1px solid #e2e8f0', padding: '0.5rem', fontSize: '0.7rem', textAlign: 'right' }}>TOTAL UND</th>
                        </tr>
                      </thead>
                      <tbody>
                        {orderItems.length === 0 ? (
                          <tr><td colSpan={6} style={{ padding: '1.5rem', textAlign: 'center', color: '#94a3b8', fontSize: '0.85rem' }}>No hay ítems programados con talla y marcación asignada.</td></tr>
                        ) : (
                          orderItems.map((item, i) => (
                            <tr key={i} style={{ backgroundColor: i % 2 === 0 ? 'white' : '#f8fafc' }}>
                              <td style={{ border: '1px solid #e2e8f0', padding: '0.5rem', fontSize: '0.8rem', fontWeight: '700' }}>
                                {(() => {
                                  const prod = products.find(p => String(p.id) === String(item.product_id));
                                  const cat = prod ? categories.find(c => String(c.id).toLowerCase() === String(prod.category_id).toLowerCase()) : null;
                                  const catName = cat?.categoria || prod?.categoria || '';
                                  const refOrName = prod?.codigo_referencia ? `[${prod.codigo_referencia}] ${prod.nombre_producto || ''}` : (prod?.nombre_producto || '');
                                  if (catName && refOrName) return `${catName} — ${refOrName}`;
                                  return catName || refOrName || '---';
                                })()}
                              </td>
                              <td style={{ border: '1px solid #e2e8f0', padding: '0.5rem', fontSize: '0.8rem' }}>{item.nombre_tela || '---'}</td>
                              <td style={{ border: '1px solid #e2e8f0', padding: '0.5rem', fontSize: '0.8rem', textAlign: 'center' }}>{sizes.find(s => String(s.id) === String(item.size_id))?.codigo_talla || '---'}</td>
                              <td style={{ border: '1px solid #e2e8f0', padding: '0.5rem', fontSize: '0.8rem', textAlign: 'center' }}>{Math.round(Number(item.layers))}</td>
                              <td style={{ border: '1px solid #e2e8f0', padding: '0.5rem', fontSize: '0.8rem', textAlign: 'center' }}>{item.marker}</td>
                              <td style={{ border: '1px solid #e2e8f0', padding: '0.5rem', fontSize: '0.85rem', textAlign: 'right', fontWeight: '900', color: 'var(--primary)' }}>{item.total}</td>
                            </tr>
                          ))
                        )}
                        {orderItems.length > 0 && (
                          <tr style={{ backgroundColor: '#0f172a', color: 'white' }}>
                            <td colSpan={5} style={{ padding: '0.75rem 0.5rem', fontWeight: '900', fontSize: '0.8rem' }}>TOTAL UNIDADES PROGRAMADAS</td>
                            <td style={{ padding: '0.75rem 0.5rem', fontWeight: '900', fontSize: '1rem', textAlign: 'right' }}>{orderItems.reduce((sum, item) => sum + (item.total || 0), 0)}</td>
                          </tr>
                        )}
                      </tbody>
                    </table>

                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '2rem', marginTop: '3rem' }}>
                      {['PLANEACIÓN', 'CORTADOR', 'CONTROL CALIDAD'].map(label => (
                        <div key={label} style={{ textAlign: 'center' }}>
                          <div style={{ borderBottom: '2px solid #0f172a', width: '100%', marginBottom: '0.5rem' }}></div>
                          <p style={{ fontSize: '0.7rem', fontWeight: '800' }}>{label}</p>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div style={{ display: 'flex', gap: '1rem' }} className="no-print">
                    <button className="btn btn-secondary" style={{ flex: 1, padding: '1rem' }} onClick={() => setStep(2)}>Atrás</button>
                    <button 
                      className="btn" 
                      style={{ flex: 1, padding: '1rem', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.5rem', backgroundColor: '#475569', color: 'white', border: 'none', fontWeight: '800', borderRadius: '10px' }} 
                      onClick={() => window.print()}
                    >
                      <Printer size={18} /> Imprimir
                    </button>
                    <button 
                      className="btn" 
                      style={{ flex: 1.2, padding: '1rem', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.5rem', backgroundColor: '#80082E', color: 'white', border: 'none', fontWeight: '800', borderRadius: '10px', boxShadow: '0 4px 12px rgba(128,8,46,0.3)' }} 
                      onClick={() => {
                        const itemsList = orderItems.map(item => {
                          const prodObj = products.find(p => String(p.id) === String(item.product_id));
                          const sizeObj = sizes.find(s => String(s.id) === String(item.size_id));
                          return {
                            referencia: prodObj ? (prodObj.codigo_referencia || prodObj.nombre_producto) : '---',
                            tela: item.nombre_tela || '---',
                            talla: sizeObj ? sizeObj.codigo_talla : '---',
                            capas: Number(item.layers) || 0,
                            marcacion: item.marker || 0,
                            total: item.total || 0
                          };
                        });
                        downloadCuttingOrderPDF({
                          internal_code: formData.internal_code,
                          client_name: formData.factura_relacionada || formData.internal_code,
                          brand: formData.factura_relacionada || formData.internal_code,
                          scheduled_date: formData.scheduled_date,
                          cortador_name: formData.cortador_name,
                          status: formData.status,
                          largo_trazo: longitudNum,
                          capas_proyectadas: totalLayersSummary,
                          total_kilos_proyectados: totalKilos,
                          observaciones: formData.observaciones,
                          fabrics: fabricColors.map(fc => ({
                            nombre_tela: fc.nombre_tela || 'Tela Base',
                            layers: Number(fc.layers) || 0,
                            metros: fc.longitud_row ? Number(fc.longitud_row) : 0,
                            kilos: Number(fc.kilos) || 0
                          })),
                          items: itemsList
                        });
                      }}
                    >
                      <Download size={18} /> Descargar PDF
                    </button>
                    <button className="btn btn-primary" style={{ flex: 2, padding: '1rem', fontSize: '1.125rem', fontWeight: '900', backgroundColor: '#10b981', borderColor: '#10b981' }} onClick={handleFinishAndSend} disabled={saving || !formData.cortador_name}>
                      {saving ? <Loader2 className="animate-spin" /> : 'Confirmar y Enviar a Planta'}
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      <style jsx global>{`
        .hover-row:hover {
          background-color: #f8fafc !important;
          cursor: pointer;
        }
        .input-group {
          display: flex;
          flex-direction: column;
          gap: 0.5rem;
        }
        textarea:focus, input:focus, select:focus {
          outline: none;
          border-color: var(--primary) !important;
          box-shadow: 0 0 0 4px var(--primary-light);
        }
        @media print {
          body * {
            visibility: hidden !important;
          }
          .printable-order-preview, .printable-order-preview * {
            visibility: visible !important;
          }
          .printable-order-preview {
            position: absolute !important;
            left: 0 !important;
            top: 0 !important;
            width: 100% !important;
            border: none !important;
            box-shadow: none !important;
            padding: 0 !important;
            margin: 0 !important;
          }
          .no-print {
            display: none !important;
          }
        }
      `}</style>
    </div>
  );
}
