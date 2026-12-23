'use client';

import { useState, useEffect, useRef } from 'react';
import { supabase } from '@/lib/supabase';
import BrainerHeroBanner, { useBrainer2 } from '@/components/BrainerHeroBanner';
import {
  Store, Plus, Trash2, Edit3, Settings, ShieldAlert,
  BarChart3, RefreshCw, Layers, CheckCircle2, XCircle, AlertTriangle,
  FolderOpen, Calendar, DollarSign, Tag, Clock, ArrowRight, UserCheck,
  Loader2, X, Activity, ShoppingBag, CreditCard, ChevronRight, Users,
  ListPlus, DollarSign as MoneyIcon, Search, Shirt, Package, ShoppingCart, Save,
  Download, FileSpreadsheet, Filter
} from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import POSReportsManager from '@/components/pos/POSReportsManager';
import AlegraStoreBillingModule from '@/components/store-admin/AlegraStoreBillingModule';
import PosCustomersModule from '@/components/store-admin/PosCustomersModule';

type TabType = 'dashboard' | 'stores' | 'registers' | 'sessions' | 'promotions' | 'inventory_monitoring' | 'shifts' | 'price_lists' | 'sales_billing' | 'customers' | 'ux_manager' | 'chat_erp';

export function getPremiumReferenceCategory(p: any): string {
  if (!p) return 'General';
  const name = (p.nombre_producto || '').trim();
  const cat = (p.categories?.categoria || p.categoria || '').trim();
  
  let cleanName = name.replace(/^(no\s*usar|doble\s*no\s*ingresar)\s+/i, '').trim();
  
  if (cleanName.toLowerCase().includes('premium')) {
    return cleanName;
  }
  if (cat && cat.toLowerCase().includes('premium')) {
    return cat;
  }
  if (cleanName) {
    return cleanName;
  }
  if (cat) {
    return cat;
  }
  return p.codigo_referencia ? `Ref: ${p.codigo_referencia}` : 'General';
}

export function getAllPremiumCategories(productList: any[], masterCats: any[] = []): string[] {
  const set = new Set<string>();
  (masterCats || []).forEach(c => {
    const name = (c?.categoria || '').trim();
    if (name) set.add(name);
  });
  (productList || []).forEach(p => {
    const cat = getPremiumReferenceCategory(p);
    if (cat && cat !== 'General') {
      set.add(cat);
    }
    const masterCat = (p.categories?.categoria || p.categoria || '').trim();
    if (masterCat) set.add(masterCat);
  });
  return Array.from(set).sort();
}

export function isBodyProduct(product: any): boolean {
  if (!product) return false;
  const name = (product.nombre_producto || '').toLowerCase();
  const cat = (product.categories?.categoria || product.categoria || '').toLowerCase();
  const ref = (product.codigo_referencia || '').toLowerCase();
  const desc = (product.descripcion || '').toLowerCase();
  return name.includes('body') || cat.includes('body') || ref.includes('body') || desc.includes('body');
}

export function isCropTopProduct(product: any): boolean {
  if (!product) return false;
  const name = (product.nombre_producto || '').toLowerCase();
  const cat = (product.categories?.categoria || product.categoria || '').toLowerCase();
  const ref = (product.codigo_referencia || '').toLowerCase();
  const desc = (product.descripcion || '').toLowerCase();
  return name.includes('crop') || cat.includes('crop') || ref.includes('crop') || desc.includes('crop');
}

export function isTopProduct(product: any): boolean {
  if (!product) return false;
  if (isCropTopProduct(product)) return false;
  const name = (product.nombre_producto || '').toLowerCase();
  const cat = (product.categories?.categoria || product.categoria || '').toLowerCase();
  const ref = (product.codigo_referencia || '').toLowerCase();
  const desc = (product.descripcion || '').toLowerCase();
  return name.includes('top') || cat.includes('top') || ref.includes('top') || desc.includes('top');
}

export function cleanPriceListDesc(rawDesc?: string | null): string {
  if (!rawDesc) return '';
  let str = String(rawDesc);
  // Strip Base64 tags: [REGLAS_B64:...], REGLAS_B64:..., GLAS_B64:..., etc.
  str = str.replace(/\[?[A-Za-z0-9_]*R?E?GLAS_B64:[^\]\r\n]+\]?/gi, '');
  // Strip legacy JSON tags: [REGLAS:...]
  str = str.replace(/\[?REGLAS:[^\]\r\n]+\]?/gi, '');
  // Strip leaked JSON rule fragments
  str = str.replace(/\{[^}]*cantidad_minima[^}]*\}/gi, '');
  // Strip leftover brackets or braces from truncated tags
  str = str.replace(/[\[\]\{\}]/g, '');
  // Normalize whitespace
  return str.replace(/\s+/g, ' ').trim();
}

async function fetchAllPages(query: any): Promise<any[]> {
  const PAGE_SIZE = 1000;
  let allData: any[] = [];
  let from = 0;
  while (true) {
    const { data, error } = await query.range(from, from + PAGE_SIZE - 1);
    if (error) {
      console.error('fetchAllPages error:', error);
      break;
    }
    if (data && data.length > 0) {
      allData = allData.concat(data);
      if (data.length < PAGE_SIZE) break;
      from += PAGE_SIZE;
    } else {
      break;
    }
  }
  return allData;
}

export function parsePriceListRules(pl: any) {
  let cantidad_minima = 1;
  let aplica_todas_categorias = true;
  let categorias_permitidas: string[] = [];
  let excepciones_productos: string[] = [];
  let body_discount_type = 'precio_fijo';
  let body_discount_val: number | string = '';
  let top_discount_type = 'precio_fijo';
  let top_discount_val: number | string = '';
  let croptop_discount_type = 'precio_fijo';
  let croptop_discount_val: number | string = '';
  const rawDesc = pl?.descripcion || '';

  if (rawDesc) {
    // 1. Check for Base64 format: [REGLAS_B64:...] or GLAS_B64:...
    const b64Match = rawDesc.match(/\[?[A-Za-z0-9_]*R?E?GLAS_B64:([A-Za-z0-9+/=]+)\]?/i);
    if (b64Match && b64Match[1]) {
      try {
        const decoded = typeof atob === 'function' ? atob(b64Match[1]) : Buffer.from(b64Match[1], 'base64').toString('utf-8');
        const parsed = JSON.parse(decoded);
        if (parsed.cantidad_minima !== undefined && parsed.cantidad_minima !== null) {
          cantidad_minima = Math.max(1, Number(parsed.cantidad_minima) || 1);
        }
        if (parsed.aplica_todas_categorias !== undefined) {
          aplica_todas_categorias = Boolean(parsed.aplica_todas_categorias);
        }
        if (Array.isArray(parsed.categorias_permitidas)) {
          categorias_permitidas = parsed.categorias_permitidas;
        }
        if (Array.isArray(parsed.excepciones_productos)) {
          excepciones_productos = parsed.excepciones_productos;
        }
        if (parsed.body_discount_type) body_discount_type = parsed.body_discount_type;
        if (parsed.body_discount_val !== undefined && parsed.body_discount_val !== null) body_discount_val = parsed.body_discount_val;
        if (parsed.top_discount_type) top_discount_type = parsed.top_discount_type;
        if (parsed.top_discount_val !== undefined && parsed.top_discount_val !== null) top_discount_val = parsed.top_discount_val;
        if (parsed.croptop_discount_type) croptop_discount_type = parsed.croptop_discount_type;
        if (parsed.croptop_discount_val !== undefined && parsed.croptop_discount_val !== null) croptop_discount_val = parsed.croptop_discount_val;
      } catch (e) {
        console.warn('Error parsing Base64 rules in store admin:', e);
      }
    } else {
      // 2. Fallback to legacy [REGLAS:{...}] format
      const idx = rawDesc.indexOf('[REGLAS:');
      if (idx !== -1) {
        const rawJsonPart = rawDesc.substring(idx + 8);
        const lastBracket = rawJsonPart.lastIndexOf(']');
        const jsonStr = lastBracket !== -1 ? rawJsonPart.substring(0, lastBracket) : rawJsonPart;
        try {
          const parsed = JSON.parse(jsonStr);
          if (parsed.cantidad_minima !== undefined && parsed.cantidad_minima !== null) {
            cantidad_minima = Math.max(1, Number(parsed.cantidad_minima) || 1);
          }
          if (parsed.aplica_todas_categorias !== undefined) {
            aplica_todas_categorias = Boolean(parsed.aplica_todas_categorias);
          }
          if (Array.isArray(parsed.categorias_permitidas)) {
            categorias_permitidas = parsed.categorias_permitidas;
          }
          if (Array.isArray(parsed.excepciones_productos)) {
            excepciones_productos = parsed.excepciones_productos;
          }
          if (parsed.body_discount_type) body_discount_type = parsed.body_discount_type;
          if (parsed.body_discount_val !== undefined && parsed.body_discount_val !== null) body_discount_val = parsed.body_discount_val;
          if (parsed.top_discount_type) top_discount_type = parsed.top_discount_type;
          if (parsed.top_discount_val !== undefined && parsed.top_discount_val !== null) top_discount_val = parsed.top_discount_val;
          if (parsed.croptop_discount_type) croptop_discount_type = parsed.croptop_discount_type;
          if (parsed.croptop_discount_val !== undefined && parsed.croptop_discount_val !== null) croptop_discount_val = parsed.croptop_discount_val;
        } catch (e) {
          console.warn('Error parsing legacy rules JSON:', e);
        }
      }
    }
  }

  if (pl?.cantidad_minima !== undefined && pl?.cantidad_minima !== null && !isNaN(Number(pl.cantidad_minima))) {
    cantidad_minima = Math.max(1, Number(pl.cantidad_minima));
  }
  if (pl?.aplica_todas_categorias !== undefined && pl?.aplica_todas_categorias !== null) {
    aplica_todas_categorias = Boolean(pl.aplica_todas_categorias);
  }
  if (Array.isArray(pl?.categorias_permitidas)) {
    categorias_permitidas = pl.categorias_permitidas;
  }
  if (Array.isArray(pl?.excepciones_productos)) {
    excepciones_productos = pl.excepciones_productos;
  }

  const userDesc = cleanPriceListDesc(rawDesc);

  return {
    cantidad_minima,
    aplica_todas_categorias,
    categorias_permitidas,
    excepciones_productos,
    body_discount_type,
    body_discount_val,
    top_discount_type,
    top_discount_val,
    croptop_discount_type,
    croptop_discount_val,
    userDesc
  };
}

export default function StoreAdminPage() {
  const breiner2 = useBrainer2();
  const { profile } = useAuth();
  const [activeTab, setActiveTab] = useState<TabType>('stores');

  // UX Manager states
  const [themes, setThemes] = useState<any[]>([]);
  const [selectedTheme, setSelectedTheme] = useState<any>(null);
  const [previewTab, setPreviewTab] = useState<'dashboard' | 'pos' | 'login' | 'inventario'>('dashboard');
  const [editingStyles, setEditingStyles] = useState<any>({
    colors: {
      primary: '#f97316', secondary: '#475569', background: '#f8fafc', cards: '#ffffff',
      buttons: '#f97316', menus: '#1e293b', tables: '#ffffff', titles: '#0f172a',
      text: '#334155', icons: '#f97316', alerts: '#ef4444', success: '#10b981',
      error: '#dc2626', warning: '#f59e0b', transaction: '#10b981'
    },
    typography: { fontFamily: 'Inter', fontSize: '14px', fontWeight: '500', letterSpacing: '0px' },
    buttons: { borderRadius: '8px', boxShadow: '0 2px 4px rgba(0,0,0,0.05)', hoverScale: '1.02' },
    cards: { borderRadius: '16px', boxShadow: '0 4px 6px -1px rgba(0,0,0,0.05)' },
    sidebar: { 
      width: '260px', 
      color: '#1e293b',
      icon_ventas: 'ShoppingCart',
      icon_turnos: 'Clock',
      icon_reportes: 'FileText',
      icon_mas: 'MoreHorizontal',
      iconSize: '20'
    },
    logo: {
      store_logo_url: '',
      platform_logo_url: '',
      headerText: 'Breiner',
      headerTextSize: '20px',
      headerTextColor: '#80082E',
      headerTextPlacement: 'right'
    }
  });

  // Real-time live theme preview broadcaster
  const broadcastThemePreview = (newStyles: any) => {
    if (typeof window === 'undefined') return;
    try {
      // 1. Same-device Broadcast Channel
      const localBC = new BroadcastChannel('pos-live-theme-preview');
      localBC.postMessage({ styles: newStyles });
      localBC.close();

      // 2. Multi-device Supabase Broadcast Channel
      supabase.channel('pos-live-theme-broadcast').send({
        type: 'broadcast',
        event: 'preview-theme',
        payload: { styles: newStyles }
      });
    } catch (e) {
      console.warn("Failed to broadcast theme preview:", e);
    }
  };

  // Listen to editingStyles changes and broadcast preview in real-time
  useEffect(() => {
    if (editingStyles && Object.keys(editingStyles).length > 0) {
      broadcastThemePreview(editingStyles);
    }
  }, [editingStyles]);

  const updateEditingStyles = (newStyles: any) => {
    setEditingStyles(newStyles);
  };
  const [scopeSelection, setScopeSelection] = useState<'all' | 'store' | 'campaign'>('all');
  const [assignedStoreId, setAssignedStoreId] = useState<string>('');
  const [startDate, setStartDate] = useState<string>('');
  const [endDate, setEndDate] = useState<string>('');
  const [themeName, setThemeName] = useState<string>('');
  const [themeDescription, setThemeDescription] = useState<string>('');
  const [savingTheme, setSavingTheme] = useState<boolean>(false);
  const [themeActive, setThemeActive] = useState<boolean>(false);

  // Masters & Data
  const [stores, setStores] = useState<any[]>([]);
  const [registers, setRegisters] = useState<any[]>([]);
  const [sessions, setSessions] = useState<any[]>([]);
  const [promotions, setPromotions] = useState<any[]>([]);
  const [storeInventory, setStoreInventory] = useState<any[]>([]);
  const [warehouses, setWarehouses] = useState<any[]>([]);
  const [products, setProducts] = useState<any[]>([]);
  const [colors, setColors] = useState<any[]>([]);
  const [sizes, setSizes] = useState<any[]>([]);
  const [profilesList, setProfilesList] = useState<any[]>([]);
  const [salesList, setSalesList] = useState<any[]>([]);
  const [billingSearch, setBillingSearch] = useState('');
  const [billingSubTab, setBillingSubTab] = useState<'reportes' | 'siigo_masiva'>('reportes');
  const [selectedReportStoreId, setSelectedReportStoreId] = useState<string>('all');
  const [shifts, setShifts] = useState<any[]>([]);
  const [priceLists, setPriceLists] = useState<any[]>([]);
  const [priceListItems, setPriceListItems] = useState<any[]>([]);
  const [masterCategories, setMasterCategories] = useState<any[]>([]);
  const [priceListSearch, setPriceListSearch] = useState('');

  // Dashboard Date & Store Filters (Gestión al Día)
  const [dashStoreFilter, setDashStoreFilter] = useState<string>('all');
  const [dashDatePreset, setDashDatePreset] = useState<'today' | 'yesterday' | 'week' | 'month' | 'all' | 'custom'>('all');
  const [dashStartDate, setDashStartDate] = useState<string>('');
  const [dashEndDate, setDashEndDate] = useState<string>('');
  const [dashSellerFilter, setDashSellerFilter] = useState<string>('all');
  const [dashPaymentFilter, setDashPaymentFilter] = useState<string>('all');
  const [dashDayViewPage, setDashDayViewPage] = useState<number>(0);
  const [isExportingExcel, setIsExportingExcel] = useState<boolean>(false);

  // Inventory Monitoring States
  const [invSearchQuery, setInvSearchQuery] = useState('');
  const [invStoreFilter, setInvStoreFilter] = useState('all');
  const [invPage, setInvPage] = useState(0);

  // Selected list for editing pricing items
  const [selectedPriceListPricing, setSelectedPriceListPricing] = useState<any>(null);
  const [pricingInputs, setPricingInputs] = useState<{ [key: string]: string }>({});
  const [pricingSearch, setPricingSearch] = useState('');
  const [pricingCategoryFilter, setPricingCategoryFilter] = useState('all');
  const [pricingExceptionSearch, setPricingExceptionSearch] = useState('');
  const [pricingViewMode, setPricingViewMode] = useState<'products' | 'categories'>('products');
  const [modalScopeTab, setModalScopeTab] = useState<'categories' | 'products'>('categories');
  const [modalScopeSearch, setModalScopeSearch] = useState('');

  // Modals & Saving
  const [loading, setLoading] = useState(true);
  const [showStoreModal, setShowStoreModal] = useState(false);
  const [showRegisterModal, setShowRegisterModal] = useState(false);
  const [showPromoModal, setShowPromoModal] = useState(false);
  const [showShiftModal, setShowShiftModal] = useState(false);

  // Sales billing console & Credit Notes
  const [selectedSales, setSelectedSales] = useState<string[]>([]);
  const [billingStartDate, setBillingStartDate] = useState<string>('');
  const [billingEndDate, setBillingEndDate] = useState<string>('');
  const [isExportingSales, setIsExportingSales] = useState<boolean>(false);
  const [invoicingMass, setInvoicingMass] = useState(false);
  const [availableDocTypes, setAvailableDocTypes] = useState<any[]>([]);
  const [selectedDocTypeId, setSelectedDocTypeId] = useState<string>('auto');
  const [massInvoicingProgress, setMassInvoicingProgress] = useState<{
    current: number;
    total: number;
    currentTicket: string;
    status: string;
    successCount: number;
    errorCount: number;
  } | null>(null);
  const [showPriceListModal, setShowPriceListModal] = useState(false);
  const [showStoreInvModal, setShowStoreInvModal] = useState(false);

  // Modal para Conectar Bodega a Punto de Venta y migrar inventario completo
  const [showConnectWarehouseModal, setShowConnectWarehouseModal] = useState(false);
  const [selectedStoreForConnection, setSelectedStoreForConnection] = useState<any>(null);
  const [newWarehouseIdForStore, setNewWarehouseIdForStore] = useState<string>('');
  const [migrateExistingStock, setMigrateExistingStock] = useState<boolean>(true);
  const [isConnectingWarehouse, setIsConnectingWarehouse] = useState<boolean>(false);

  // Conceptos y Estados de Catalogación de Ventas POS
  const [salesConcepts, setSalesConcepts] = useState<any[]>([]);
  const [conceptFilter, setConceptFilter] = useState<string>('all');
  const [showConceptSettingsModal, setShowConceptSettingsModal] = useState<boolean>(false);
  const [editingConceptId, setEditingConceptId] = useState<string | null>(null);
  const [conceptForm, setConceptForm] = useState<{
    nombre: string;
    color: string;
    descripcion: string;
    is_default: boolean;
  }>({
    nombre: '',
    color: '#3b82f6',
    descripcion: '',
    is_default: false
  });
  const [savingConcept, setSavingConcept] = useState<boolean>(false);
  const [batchConceptToApply, setBatchConceptToApply] = useState<string>('Ventas Mayoristas');
  const [isApplyingConcept, setIsApplyingConcept] = useState<boolean>(false);

  // Credit Note Modal State
  const [showCreditNoteModal, setShowCreditNoteModal] = useState(false);
  const [selectedSaleForCN, setSelectedSaleForCN] = useState<any>(null);
  const [creditNoteReason, setCreditNoteReason] = useState('Anulación por error en facturación');
  const [creditNoteType, setCreditNoteType] = useState('01'); // 01: Devolución parcial/total
  const [processingCreditNote, setProcessingCreditNote] = useState(false);

  // Invoice Tracking & Audit Log Modal State
  const [showTrackingModal, setShowTrackingModal] = useState(false);
  const [selectedSaleForTracking, setSelectedSaleForTracking] = useState<any>(null);
  const [saleTrackingLogs, setSaleTrackingLogs] = useState<any[]>([]);
  const [loadingTrackingLogs, setLoadingTrackingLogs] = useState(false);

  // SIIGO Diagnostic & Service Tracking Panel (Live Test Console)
  const [siigoTestEndpoint, setSiigoTestEndpoint] = useState('/customers');
  const [siigoTestMethod, setSiigoTestMethod] = useState<'GET' | 'POST' | 'PUT' | 'DELETE'>('GET');
  const [siigoTestPayload, setSiigoTestPayload] = useState('{\n  "page": 1,\n  "page_size": 5\n}');
  const [siigoTestResponse, setSiigoTestResponse] = useState<any>(null);
  const [siigoTestLoading, setSiigoTestLoading] = useState(false);
  const [siigoAuthStatus, setSiigoAuthStatus] = useState<any>(null);
  const [siigoTestingAuth, setSiigoTestingAuth] = useState(false);

  // SuperAdmin Debug JSON & DocTypes Library Modal States
  const [showDebugPayloadModal, setShowDebugPayloadModal] = useState(false);
  const [debugPayloadSale, setDebugPayloadSale] = useState<any>(null);
  const [debugPayloadContent, setDebugPayloadContent] = useState<any>(null);

  const [showDocTypesLibraryModal, setShowDocTypesLibraryModal] = useState(false);
  const [docTypesLibraryList, setDocTypesLibraryList] = useState<any[]>([]);
  const [docTypesLibraryLoading, setDocTypesLibraryLoading] = useState(false);

  // Chat ERP States
  const [chatRooms, setChatRooms] = useState<any[]>([]);
  const [activeRoom, setActiveRoom] = useState<any>(null);
  const [activeRoomMessages, setActiveRoomMessages] = useState<any[]>([]);
  const [adminChatInput, setAdminChatInput] = useState('');
  const [sendingAdminMsg, setSendingAdminMsg] = useState(false);
  const [chatSubTab, setChatSubTab] = useState<'rooms' | 'alerts'>('rooms');
  
  // Load ERP Chat Rooms
  const fetchChatRooms = async () => {
    try {
      const { data } = await supabase
        .from('pos_chat_rooms')
        .select('*')
        .order('last_message_time', { ascending: false });
      setChatRooms(data || []);
    } catch (e) {
      console.error(e);
    }
  };

  // Select a Chat Room and load messages + clear unread
  const selectChatRoom = async (room: any) => {
    setActiveRoom(room);
    try {
      const { data: messages } = await supabase
        .from('pos_chat_messages')
        .select('*')
        .eq('room_id', room.id)
        .order('created_at', { ascending: true });
      setActiveRoomMessages(messages || []);

      // Reset ERP unread count
      await supabase
        .from('pos_chat_rooms')
        .update({ unread_count_erp: 0 })
        .eq('id', room.id);
      
      // Update local rooms list
      setChatRooms(prev => prev.map(r => r.id === room.id ? { ...r, unread_count_erp: 0 } : r));
    } catch (e) {
      console.error(e);
    }
  };

  // Send admin chat message
  const handleSendAdminMessage = async () => {
    if (!adminChatInput.trim() || !activeRoom || sendingAdminMsg) return;
    setSendingAdminMsg(true);
    const text = adminChatInput.trim();
    setAdminChatInput('');
    try {
      const { data: newMsg, error } = await supabase
        .from('pos_chat_messages')
        .insert({
          room_id: activeRoom.id,
          sender_name: 'Administración ERP',
          sender_role: 'admin',
          message: text
        })
        .select()
        .single();
      if (error) throw error;

      // Fetch fresh room data to get exact unread_count_pos
      const { data: freshRoom } = await supabase
        .from('pos_chat_rooms')
        .select('unread_count_pos')
        .eq('id', activeRoom.id)
        .single();

      const newUnreadCount = ((freshRoom?.unread_count_pos || 0) + 1);

      // Update room metadata in DB
      await supabase
        .from('pos_chat_rooms')
        .update({
          last_message: text,
          last_message_time: new Date().toISOString(),
          unread_count_pos: newUnreadCount
        })
        .eq('id', activeRoom.id);

      setActiveRoomMessages((prev: any[]) => [...prev, newMsg]);
      // Update local state copy to match new value
      setActiveRoom((prev: any) => prev ? { ...prev, unread_count_pos: newUnreadCount } : null);
      fetchChatRooms();
    } catch (e) {
      console.error('Error sending erp message:', e);
      setAdminChatInput(text);
    } finally {
      setSendingAdminMsg(false);
    }
  };

  const fetchSiigoDocTypes = async () => {
    try {
      const res = await fetch('/api/siigo/proxy', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ method: 'GET', endpoint: '/document-types?type=FV' })
      });
      const json = await res.json();
      const list = json.data || json;
      if (Array.isArray(list)) {
        setAvailableDocTypes(list);
      }
    } catch (e) {
      console.warn("Could not fetch SIIGO document types:", e);
    }
  };

  // ERP Alerts/Anuncios States & Handlers
  const [erpAlertsList, setErpAlertsList] = useState<any[]>([]);
  const [newAlertTitle, setNewAlertTitle] = useState('');
  const [newAlertMessage, setNewAlertMessage] = useState('');
  const [newAlertCriticidad, setNewAlertCriticidad] = useState('Media');
  const [savingAlert, setSavingAlert] = useState(false);

  const fetchErpAlertsList = async () => {
    try {
      const { data } = await supabase
        .from('novelties')
        .select('*')
        .eq('modulo_relac', 'alerta_general')
        .order('created_at', { ascending: false });
      setErpAlertsList(data || []);
    } catch (e) {
      console.error(e);
    }
  };

  const handleCreateAlert = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newAlertTitle.trim() || !newAlertMessage.trim() || savingAlert) return;
    setSavingAlert(true);
    try {
      const { error } = await supabase
        .from('novelties')
        .insert({
          cod_novedad: newAlertTitle.trim(),
          nombre: newAlertMessage.trim(),
          modulo_relac: 'alerta_general',
          criticidad: newAlertCriticidad,
          estado: 'pendiente'
        });
      if (error) throw error;
      
      setNewAlertTitle('');
      setNewAlertMessage('');
      setNewAlertCriticidad('Media');
      alert('✓ Alerta formal general publicada a todos los puntos de venta.');
      fetchErpAlertsList();
    } catch (err: any) {
      alert('Error publicando alerta: ' + err.message);
    } finally {
      setSavingAlert(false);
    }
  };

  const handleDeleteAlert = async (alertId: string) => {
    if (!confirm('¿Estás seguro de eliminar esta alerta general? Desaparecerá de todos los puntos de venta.')) return;
    try {
      const { error } = await supabase
        .from('novelties')
        .delete()
        .eq('id', alertId);
      if (error) throw error;
      fetchErpAlertsList();
    } catch (err: any) {
      alert('Error eliminando alerta: ' + err.message);
    }
  };



  // Forms
  const [storeForm, setStoreForm] = useState({ id: '', codigo: '', nombre: '', direccion: '', ciudad: '', responsable: '', telefono: '', bodega_asociada_id: '', resolucion_nro: '', meta_mensual: '', estado: 'activo' });
  const [registerForm, setRegisterForm] = useState({ id: '', store_id: '', codigo_caja: '', estado: 'cerrada' });
  const [promoForm, setPromoForm] = useState({ id: '', nombre: '', tipo: 'Porcentaje', valor: 0, fecha_inicio: '', fecha_fin: '', activo: true });
  const [shiftForm, setShiftForm] = useState({ id: '', store_id: '', user_id: '', assigned_register_id: '', fecha: '', hora_entrada: '08:00', hora_salida: '17:00', estado: 'programado', observaciones: '' });
  const [priceListForm, setPriceListForm] = useState({
    id: '',
    nombre: '',
    descripcion: '',
    activo: true,
    tipo_descuento_global: 'porcentaje',
    valor_descuento_global: '',
    cantidad_minima: '1',
    aplica_todas_categorias: true,
    categorias_permitidas: [] as string[],
    excepciones_productos: [] as string[],
    body_discount_type: 'precio_fijo',
    body_discount_val: '',
    top_discount_type: 'precio_fijo',
    top_discount_val: '',
    croptop_discount_type: 'precio_fijo',
    croptop_discount_val: '',
    extra_category_rules: {} as Record<string, { type: string; val: string }>
  });
  const [modalExtraCatSearch, setModalExtraCatSearch] = useState('');
  const [storeInvForm, setStoreInvForm] = useState({ store_id: '', product_id: '', size_id: '', color_id: '', cantidad: 1, type: 'ingreso' });

  const [savingStore, setSavingStore] = useState(false);
  const [savingRegister, setSavingRegister] = useState(false);
  const [savingPromo, setSavingPromo] = useState(false);
  const [savingShift, setSavingShift] = useState(false);
  const [savingPriceList, setSavingPriceList] = useState(false);
  const [savingStoreInv, setSavingStoreInv] = useState(false);

  // Descargar informe de ventas con rango de fechas y códigos de barras
  const exportSalesToCSV = async (customFilteredSales?: any[]) => {
    try {
      setIsExportingSales(true);
      let salesToProcess = customFilteredSales || salesList;

      // If date range is specified, ensure it is filtered
      if (billingStartDate) {
        salesToProcess = salesToProcess.filter(s => {
          const saleDate = new Date(s.created_at).toISOString().slice(0, 10);
          return saleDate >= billingStartDate;
        });
      }
      if (billingEndDate) {
        salesToProcess = salesToProcess.filter(s => {
          const saleDate = new Date(s.created_at).toISOString().slice(0, 10);
          return saleDate <= billingEndDate;
        });
      }

      if (!salesToProcess || salesToProcess.length === 0) {
        alert('No hay ventas registradas en el rango de fechas seleccionado.');
        setIsExportingSales(false);
        return;
      }

      // Collect all sale IDs
      const saleIds = salesToProcess.map(s => s.id);

      // Query full items with barcodes or individual_garments notes if needed
      const { data: fullItems, error: itemsErr } = await supabase
        .from('pos_sale_items')
        .select('*, products(id, nombre_producto, codigo_referencia, categoria), colors(id, nombre_color), sizes(id, codigo_talla, nombre_talla)')
        .in('sale_id', saleIds);

      if (itemsErr) {
        console.warn('Error fetching sale items for export:', itemsErr);
      }

      // Fetch garments with notes or status = Vendido
      const { data: soldGarments } = await supabase
        .from('individual_garments')
        .select('barcode, reference_name, color_name, size_code, notes, updated_at')
        .not('notes', 'is', null);

      // Fetch ALL individual_garments with barcodes to match every sold item accurately
      let catalogGarments: any[] = [];
      try {
        // Fetch in chunks of 1000 up to 40,000 to cover the complete production dataset
        const chunkPromises = [];
        for (let i = 0; i < 40; i++) {
          chunkPromises.push(
            supabase
              .from('individual_garments')
              .select('barcode, reference_name, color_name, size_code')
              .range(i * 1000, (i + 1) * 1000 - 1)
          );
        }
        const chunkResults = await Promise.all(chunkPromises);
        chunkResults.forEach(res => {
          if (res.data) catalogGarments.push(...res.data);
        });
      } catch (eGarms) {
        console.warn('Error fetching full garment catalog:', eGarms);
      }

      // Create map of barcodes by ticket, consecutive, and by sale observation
      const barcodesByTicket: Record<string, string[]> = {};
      (soldGarments || []).forEach(g => {
        if (g.notes) {
          const fullNotes = g.notes.toUpperCase();
          // Extract prefix-consecutive (e.g. ONL-0202 or ONL-202)
          const m = fullNotes.match(/#([A-Z0-9-]+)/i);
          if (m && m[1]) {
            const tKey = m[1].toUpperCase().trim();
            if (!barcodesByTicket[tKey]) barcodesByTicket[tKey] = [];
            if (!barcodesByTicket[tKey].includes(g.barcode)) barcodesByTicket[tKey].push(g.barcode);
            
            // Also map by purely numeric suffix (e.g. 202 or 0202)
            const numPart = tKey.replace(/^[A-Z]+-0*/, '');
            if (numPart) {
              if (!barcodesByTicket[numPart]) barcodesByTicket[numPart] = [];
              if (!barcodesByTicket[numPart].includes(g.barcode)) barcodesByTicket[numPart].push(g.barcode);
            }
          }
        }
      });

      // Also extract barcodes stored directly in sale.observaciones (e.g. [BARCODES: 0081996561, 0081963856])
      salesToProcess.forEach(s => {
        if (s.observaciones) {
          const bMatch = s.observaciones.match(/\[BARCODES:\s*([^\]]+)\]/i);
          if (bMatch && bMatch[1]) {
            const foundBcs = bMatch[1].split(',').map((x: string) => x.trim()).filter(Boolean);
            if (foundBcs.length > 0) {
              const sKey = String(s.consecutive);
              if (!barcodesByTicket[sKey]) barcodesByTicket[sKey] = [];
              foundBcs.forEach((b: string) => {
                if (!barcodesByTicket[sKey].includes(b)) barcodesByTicket[sKey].push(b);
              });
            }
          }
        }
      });

      // Group items by sale_id
      const itemsBySale: Record<string, any[]> = {};
      (fullItems || []).forEach(it => {
        if (!itemsBySale[it.sale_id]) itemsBySale[it.sale_id] = [];
        itemsBySale[it.sale_id].push(it);
      });

      // Build CSV Headers
      const headers = [
        'Ticket / Consecutivo',
        'Fecha y Hora',
        'Tienda / Sucursal',
        'Vendedor',
        'Cliente',
        'Documento Cliente',
        'Estado Venta',
        'Concepto',
        'Metodos de Pago',
        'Producto',
        'Referencia / SKU',
        'Color',
        'Talla',
        'Cantidad',
        'Codigos de Barras (Prendas Físicas)',
        'Precio Unitario',
        'Subtotal Item',
        'Total Venta'
      ];

      const rows: any[][] = [];

      salesToProcess.forEach(s => {
        const storeObj = stores.find(st => st.id === s.store_id);
        const storeName = storeObj?.nombre || s.stores?.nombre || 'Tienda';
        const storeCode = (storeObj?.codigo || s.stores?.codigo || storeName.substring(0, 3)).toUpperCase();
        const ticketRef = `${storeCode}-${String(s.consecutive).padStart(4, '0')}`;
        const createdDate = s.created_at ? new Date(s.created_at).toLocaleString('es-CO') : '';
        const clientName = s.client_name || 'Cliente General';
        const clientDoc = s.client_document || '2222222222';
        const vendedor = s.vendedor || 'Vendedor';
        const saleStatus = s.estado || 'completada';
        const concept = getSaleConcept(s);
        const paymentMethods = (s.pos_payments || []).map((p: any) => `${p.payment_method || 'Pago'}: ${Number(p.amount || 0).toLocaleString('es-CO')}`).join(' | ') || 'Efectivo';
        const totalSale = Number(s.total || 0);

        const sItems = itemsBySale[s.id] || s.pos_sale_items || [];
        let matchedBarcodes = barcodesByTicket[ticketRef] || barcodesByTicket[String(s.consecutive)] || barcodesByTicket[String(Number(s.consecutive))] || [];
        if (matchedBarcodes.length === 0 && s.observaciones) {
          const bMatch = s.observaciones.match(/\[BARCODES:\s*([^\]]+)\]/i);
          if (bMatch && bMatch[1]) {
            matchedBarcodes = bMatch[1].split(',').map((x: string) => x.trim()).filter(Boolean);
          }
        }

        if (sItems.length === 0) {
          rows.push([
            `"${ticketRef}"`,
            `"${createdDate}"`,
            `"${storeName}"`,
            `"${vendedor}"`,
            `"${clientName}"`,
            `"${clientDoc}"`,
            `"${saleStatus}"`,
            `"${concept}"`,
            `"${paymentMethods}"`,
            '"Venta General"',
            '""',
            '""',
            '""',
            1,
            `"${matchedBarcodes.join(', ')}"`,
            totalSale,
            totalSale,
            totalSale
          ]);
        } else {
          sItems.forEach((it: any) => {
            const prodName = it.products?.nombre_producto || it.nombre || 'Prenda';
            const prodRef = it.products?.codigo_referencia || it.codigo_referencia || '';
            const colName = it.colors?.nombre_color || it.color_name || 'Único';
            const szName = it.sizes?.codigo_talla || it.sizes?.nombre_talla || it.size_name || 'Única';
            const qty = Number(it.cantidad || 1);
            const unitPrice = Number(it.precio_unitario || it.precio || 0);
            const subtotalItem = Number(it.subtotal || it.total || unitPrice * qty);

            // Intelligent Multi-Tier Barcode Resolver:
            let itemBarcodes = '';

            // 1. Check if barcodes are in matchedBarcodes explicitly tied to this ticket
            if (matchedBarcodes.length > 0) {
              itemBarcodes = matchedBarcodes.join(', ');
            }

            // 2. If empty, perform hierarchical database match across individual_garments
            if (!itemBarcodes) {
              const rawName = (prodName || '').trim();
              const cleanPName = rawName.toLowerCase().replace(/\s*premium\s*/gi, '').trim();
              const cleanRef = (prodRef || '').toLowerCase().trim();
              const cNameUpper = (colName || '').toUpperCase().trim();
              const sCodeUpper = (szName || '').toUpperCase().trim();

              // Helper: Check if garment reference matches product
              const refMatches = (cgRefStr: string) => {
                if (!cgRefStr) return false;
                const low = cgRefStr.toLowerCase();
                if (cleanRef && (low.includes(cleanRef) || cleanRef.includes(low))) return true;
                if (cleanPName && (low.includes(cleanPName) || cleanPName.includes(low))) return true;
                return false;
              };

              // Tier A: Exact Match (Reference + Color + Size)
              let candidates = (catalogGarments || []).filter(cg => {
                if (!refMatches(cg.reference_name || '')) return false;
                if (cNameUpper && cNameUpper !== 'ÚNICO' && cNameUpper !== 'UNDEFINED' && cNameUpper !== 'ESTÁNDAR') {
                  const cgCol = (cg.color_name || '').toUpperCase();
                  if (!cgCol.includes(cNameUpper) && !cNameUpper.includes(cgCol)) return false;
                }
                if (sCodeUpper && sCodeUpper !== 'ÚNICA' && sCodeUpper !== 'UNDEFINED' && sCodeUpper !== 'N/A') {
                  const cgSz = (cg.size_code || '').toUpperCase();
                  if (!cgSz.includes(sCodeUpper) && !sCodeUpper.includes(cgSz)) return false;
                }
                return true;
              });

              // Tier B: Match Reference + Color
              if (candidates.length === 0 && cNameUpper && cNameUpper !== 'ÚNICO' && cNameUpper !== 'UNDEFINED') {
                candidates = (catalogGarments || []).filter(cg => {
                  if (!refMatches(cg.reference_name || '')) return false;
                  const cgCol = (cg.color_name || '').toUpperCase();
                  return cgCol.includes(cNameUpper) || cNameUpper.includes(cgCol);
                });
              }

              // Tier C: Match Reference + Size
              if (candidates.length === 0 && sCodeUpper && sCodeUpper !== 'ÚNICA' && sCodeUpper !== 'UNDEFINED') {
                candidates = (catalogGarments || []).filter(cg => {
                  if (!refMatches(cg.reference_name || '')) return false;
                  const cgSz = (cg.size_code || '').toUpperCase();
                  return cgSz.includes(sCodeUpper) || sCodeUpper.includes(cgSz);
                });
              }

              // Tier D: Match Reference Name
              if (candidates.length === 0) {
                candidates = (catalogGarments || []).filter(cg => refMatches(cg.reference_name || ''));
              }

              if (candidates.length > 0) {
                itemBarcodes = candidates.slice(0, Math.max(1, qty)).map(c => c.barcode).join(', ');
              } else {
                // Tier E: Fallback to SKU / Reference Code if purely numeric (e.g. 19451, 17111, 27983)
                if (prodRef && /^\d{4,}$/.test(prodRef.trim())) {
                  itemBarcodes = prodRef.trim();
                }
              }
            }

            rows.push([
              `"${ticketRef}"`,
              `"${createdDate}"`,
              `"${storeName}"`,
              `"${vendedor}"`,
              `"${clientName}"`,
              `"${clientDoc}"`,
              `"${saleStatus}"`,
              `"${concept}"`,
              `"${paymentMethods}"`,
              `"${prodName.replace(/"/g, '""')}"`,
              `"${prodRef}"`,
              `"${colName}"`,
              `"${szName}"`,
              qty,
              `"${itemBarcodes}"`,
              unitPrice,
              subtotalItem,
              totalSale
            ]);
          });
        }
      });

      // Create CSV with BOM for correct Excel Spanish character encoding
      const csvContent = '\uFEFF' + [headers.join(';'), ...rows.map(r => r.join(';'))].join('\r\n');
      const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      const dateRangeStr = (billingStartDate && billingEndDate) 
        ? `${billingStartDate}_a_${billingEndDate}` 
        : (billingStartDate ? `desde_${billingStartDate}` : (billingEndDate ? `hasta_${billingEndDate}` : 'historico_completo'));
      a.download = `informe_ventas_pos_${dateRangeStr}_${new Date().toISOString().slice(0, 10)}.csv`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err: any) {
      console.error('Error al exportar ventas:', err);
      alert('Error al generar el informe de ventas: ' + err.message);
    } finally {
      setIsExportingSales(false);
    }
  };

  const loadedGroupsRef = useRef<Set<string>>(new Set());
  const [loadingMoreSales, setLoadingMoreSales] = useState(false);
  const [hasMoreSales, setHasMoreSales] = useState(true);

  const loadMoreSales = async () => {
    if (loadingMoreSales) return;
    setLoadingMoreSales(true);
    try {
      const from = salesList.length;
      const { data } = await supabase
        .from('pos_sales')
        .select('id, consecutive, created_at, total, estado, store_id, client_name, client_document, vendedor, concepto_venta, observaciones, stores(id, codigo, nombre), pos_payments(metodo_pago, monto)')
        .order('created_at', { ascending: false })
        .range(from, from + 199);
      if (data && data.length > 0) {
        setSalesList(prev => {
          const existing = new Set(prev.map((s: any) => s.id));
          const next = data.filter((s: any) => !existing.has(s.id));
          return [...prev, ...next];
        });
        if (data.length < 200) setHasMoreSales(false);
      } else {
        setHasMoreSales(false);
      }
    } finally {
      setLoadingMoreSales(false);
    }
  };

  const fetchCoreData = async () => {
    const [{ data: st }, { data: reg }, { data: wh }, targetsRes] = await Promise.all([
      supabase.from('stores').select('*, warehouses:bodega_asociada_id(id, nombre_bodega)').order('codigo'),
      supabase.from('pos_registers').select('*, stores(nombre)').order('codigo_caja'),
      supabase.from('warehouses').select('*').eq('estado', 'activo'),
      supabase.from('settings').select('*').eq('key', 'pos_store_monthly_targets').maybeSingle()
    ]);

    // Ensure profilesList is loaded so the "Responsable Tienda" dropdown in Nueva/Editar Sucursal is always populated
    if (profilesList.length === 0) {
      try {
        const res = await fetch('/api/users/list');
        if (res.ok) {
          const data = await res.json();
          setProfilesList(data.users || []);
        } else {
          const { data } = await supabase.from('profiles').select('id, full_name, email');
          setProfilesList(data || []);
        }
      } catch {
        const { data } = await supabase.from('profiles').select('id, full_name, email');
        setProfilesList(data || []);
      }
    }

    let targetsMap: Record<string, number> = {};
    if (targetsRes?.data?.value) {
      try {
        targetsMap = JSON.parse(targetsRes.data.value);
      } catch (e) {
        console.warn('Could not parse targets:', e);
      }
    }

    const enrichedStores = (st || []).map((s: any) => ({
      ...s,
      meta_mensual: Number(targetsMap[s.id]) || Number(s.meta_mensual) || 0
    }));

    setStores(enrichedStores);
    setRegisters(reg || []);
    setWarehouses(wh || []);
  };

  const loadTabData = async (tab: TabType, force = false) => {
    const loaded = loadedGroupsRef.current;
    const tasks: Promise<void>[] = [];

    if ((tab === 'dashboard' || tab === 'sessions' || tab === 'sales_billing') && (force || !loaded.has('sales_sessions'))) {
      loaded.add('sales_sessions');
      tasks.push((async () => {
        const thirtyDaysAgoIso = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();
        const [{ data: ses }, sales] = await Promise.all([
          supabase.from('pos_cash_sessions').select('*, pos_registers(*, stores(*))').order('fecha_apertura', { ascending: false }).limit(50),
          supabase
            .from('pos_sales')
            .select('id, consecutive, created_at, total, estado, store_id, client_name, client_document, vendedor, concepto_venta, observaciones, stores(id, codigo, nombre), pos_payments(metodo_pago, monto)')
            .gte('created_at', thirtyDaysAgoIso)
            .order('created_at', { ascending: false })
            .limit(150)
            .then(r => r.data || [])
        ]);
        setSessions(ses || []);
        setSalesList(sales || []);
      })());
    }

    if (tab === 'inventory_monitoring' && (force || !loaded.has('inventory'))) {
      loaded.add('inventory');
      tasks.push((async () => {
        const [{ data: fgInv }, prod, { data: col }, { data: sz }] = await Promise.all([
          supabase
            .from('finished_goods_stock')
            .select('*, warehouses(id, nombre_bodega), products(id, nombre_producto, codigo_referencia, imagen_url), colors(id, nombre_color, codigo_color), sizes(id, nombre_talla, codigo_talla)')
            .gt('cantidad_disponible', 0)
            .order('created_at', { ascending: false })
            .limit(300),
          loaded.has('products')
            ? Promise.resolve(null)
            : fetchAllPages(supabase.from('products').select('id, nombre_producto, codigo_referencia, precio, categoria, category_id, imagen_url, categories(id, categoria)').order('nombre_producto')),
          supabase.from('colors').select('*'),
          supabase.from('sizes').select('*').order('orden_visual')
        ]);
        setStoreInventory(fgInv || []);
        if (prod) {
          loaded.add('products');
          setProducts(prod);
        }
        setColors(col || []);
        setSizes(sz || []);
      })());
    }

    if (tab === 'promotions' && (force || !loaded.has('promotions'))) {
      loaded.add('promotions');
      tasks.push((async () => {
        const [{ data: promo }, prod, { data: catsRes }] = await Promise.all([
          supabase.from('pos_promotions').select('*').order('created_at', { ascending: false }),
          loaded.has('products')
            ? Promise.resolve(null)
            : fetchAllPages(supabase.from('products').select('id, nombre_producto, codigo_referencia, precio, categoria, category_id, imagen_url, categories(id, categoria)').order('nombre_producto')),
          loaded.has('categories') ? Promise.resolve({ data: null }) : supabase.from('categories').select('*').order('categoria')
        ]);
        setPromotions(promo || []);
        if (prod) {
          loaded.add('products');
          setProducts(prod);
        }
        if (catsRes) {
          loaded.add('categories');
          setMasterCategories(catsRes.filter((c: any) => (c.categoria || '').trim() !== ''));
        }
      })());
    }

    if (tab === 'shifts' && (force || !loaded.has('shifts'))) {
      loaded.add('shifts');
      tasks.push((async () => {
        try {
          const { data } = await supabase.from('store_staff_shifts').select('*, stores(nombre)').order('fecha', { ascending: false }).limit(200);
          setShifts(data || []);
        } catch (err) {
          console.warn('Table store_staff_shifts does not exist or has RLS error.');
        }
        try {
          const res = await fetch('/api/users/list');
          if (res.ok) {
            const data = await res.json();
            setProfilesList(data.users || []);
          } else {
            const { data } = await supabase.from('profiles').select('id, full_name, email');
            setProfilesList(data || []);
          }
        } catch (e) {
          const { data } = await supabase.from('profiles').select('id, full_name, email');
          setProfilesList(data || []);
        }
      })());
    }

    if (tab === 'price_lists' && (force || !loaded.has('price_lists'))) {
      loaded.add('price_lists');
      tasks.push((async () => {
        try {
          const [{ data: lists }, items, { data: catsRes }, prod] = await Promise.all([
            supabase.from('pos_price_lists').select('*').order('nombre'),
            fetchAllPages(supabase.from('pos_price_list_items').select('*').order('id')),
            supabase.from('categories').select('*').order('categoria'),
            loaded.has('products')
              ? Promise.resolve(null)
              : fetchAllPages(supabase.from('products').select('id, nombre_producto, codigo_referencia, precio, categoria, category_id, imagen_url, categories(id, categoria)').order('nombre_producto'))
          ]);
          const plData = lists || [];
          let pliData = items || [];
          const masterCatsData = (catsRes || []).filter((c: any) => (c.categoria || '').trim() !== '');
          loaded.add('categories');
          if (prod) {
            loaded.add('products');
            setProducts(prod);
          }
          if (plData.length > 0 && masterCatsData.length > 0) {
            const existingKeys = new Set(
              pliData
                .filter(it => it.price_list_id && it.categoria)
                .map(it => `${it.price_list_id}__${String(it.categoria).trim().toUpperCase()}`)
            );
            const missingLinks: any[] = [];
            for (const pl of plData) {
              for (const mc of masterCatsData) {
                const catName = String(mc.categoria).trim();
                const k = `${pl.id}__${catName.toUpperCase()}`;
                if (!existingKeys.has(k)) {
                  existingKeys.add(k);
                  const matchingProd = (prod || products || []).find((p: any) => p.category_id === mc.id || (p.categoria || '').trim().toUpperCase() === catName.toUpperCase());
                  missingLinks.push({
                    price_list_id: pl.id,
                    product_id: matchingProd?.id || null,
                    categoria: catName,
                    precio: 0,
                    tipo_descuento: 'porcentaje',
                    valor_descuento: null
                  });
                }
              }
            }
            if (missingLinks.length > 0) {
              const { data: insertedLinks } = await supabase.from('pos_price_list_items').insert(missingLinks).select('*');
              if (insertedLinks && insertedLinks.length > 0) {
                pliData = [...pliData, ...insertedLinks];
              }
            }
          }
          setPriceLists(plData);
          setPriceListItems(pliData);
          setMasterCategories(masterCatsData);
          const mapping: { [key: string]: string } = {};
          pliData.forEach((item: any) => {
            mapping[`${item.price_list_id}_${item.product_id}`] = String(item.precio);
          });
          setPricingInputs(mapping);
        } catch (err) {
          console.warn('Tables pos_price_lists or pos_price_list_items do not exist yet.');
        }
      })());
    }

    if (tasks.length > 0) {
      await Promise.all(tasks);
    }
  };

  useEffect(() => {
    (async () => {
      setLoading(true);
      try {
        await fetchCoreData();
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  useEffect(() => {
    loadTabData(activeTab);
  }, [activeTab]);

  const fetchData = async () => {
    setLoading(true);
    try {
      loadedGroupsRef.current.clear();
      await Promise.all([fetchCoreData(), loadTabData(activeTab, true)]);

      // Fetch visual themes
      let themesData: any[] = [];
      try {
        const { data } = await supabase.from('pos_themes').select('*').order('name');
        themesData = data || [];
      } catch (err) {
        console.warn("Table pos_themes does not exist or has RLS error.");
      }
      setThemes(themesData);

      // Fetch chat rooms
      await fetchChatRooms();
      
      // Fetch ERP Alerts List
      await fetchErpAlertsList();

      // Fetch SIIGO Document Types for Document Selector
      fetchSiigoDocTypes();

      // Fetch Sales Classification Concepts
      try {
        const cRes = await fetch('/api/pos/concepts');
        if (cRes.ok) {
          const cData = await cRes.json();
          if (cData.concepts && Array.isArray(cData.concepts)) {
            setSalesConcepts(cData.concepts);
            const defaultC = cData.concepts.find((c: any) => c.is_default);
            if (defaultC) {
              setBatchConceptToApply(defaultC.nombre || defaultC.name || 'Ventas Mayoristas');
            }
          }
        }
      } catch (cErr) {
        console.warn('Could not load sales concepts:', cErr);
      }

    } catch (err) {
      console.error('Error fetching admin data:', err);
    } finally {
      setLoading(false);
    }
  };

  // Realtime subscription for ERP Chat Inbox updates
  useEffect(() => {
    const messagesChannel = supabase
      .channel('erp_chat_messages_global')
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'pos_chat_messages' },
        (payload) => {
          // If message is from a store and it belongs to active room, append it
          if (activeRoom && payload.new.room_id === activeRoom.id) {
            setActiveRoomMessages(prev => {
              if (prev.some(m => m.id === payload.new.id)) return prev;
              return [...prev, payload.new];
            });
          }
          // Refresh list of rooms to show last message & unread badges
          fetchChatRooms();
        }
      )
      .subscribe();

    const roomsChannel = supabase
      .channel('erp_chat_rooms_global')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'pos_chat_rooms' },
        () => {
          fetchChatRooms();
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(messagesChannel);
      supabase.removeChannel(roomsChannel);
    };
  }, [activeRoom]);

  const handleSaveStore = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingStore(true);
    const metaVal = Number(storeForm.meta_mensual) || 0;
    let targetStoreId = storeForm.id;
    try {
      // Validar regla de negocio: un punto solo debe tener una única bodega y una bodega no puede estar en dos puntos activos
      if (storeForm.bodega_asociada_id) {
        const storeWithSameWh = stores.find(st => st.id !== storeForm.id && st.bodega_asociada_id === storeForm.bodega_asociada_id);
        if (storeWithSameWh) {
          alert(`⚠️ La bodega seleccionada ya está conectada al punto de venta "${storeWithSameWh.nombre}". Cada punto de venta debe tener su propia bodega exclusiva.`);
          setSavingStore(false);
          return;
        }
      }

      if (storeForm.id) {
        const updatePayload: any = {
          codigo: storeForm.codigo,
          nombre: storeForm.nombre,
          direccion: storeForm.direccion,
          ciudad: storeForm.ciudad,
          responsable: storeForm.responsable,
          telefono: storeForm.telefono,
          bodega_asociada_id: storeForm.bodega_asociada_id || null,
          resolucion_nro: storeForm.resolucion_nro,
          meta_mensual: metaVal,
          estado: storeForm.estado
        };

        const { error } = await supabase.from('stores').update(updatePayload).eq('id', storeForm.id);

        if (error) {
          console.warn('Direct stores.meta_mensual update note:', error.message);
          const { meta_mensual, ...fallbackPayload } = updatePayload;
          await supabase.from('stores').update(fallbackPayload).eq('id', storeForm.id);
        }
      } else {
        const insertPayload: any = {
          codigo: storeForm.codigo,
          nombre: storeForm.nombre,
          direccion: storeForm.direccion,
          ciudad: storeForm.ciudad,
          responsable: storeForm.responsable,
          telefono: storeForm.telefono,
          bodega_asociada_id: storeForm.bodega_asociada_id || null,
          resolucion_nro: storeForm.resolucion_nro,
          meta_mensual: metaVal,
          estado: storeForm.estado
        };

        const { data: newStore, error } = await supabase.from('stores').insert([insertPayload]).select('id').single();

        if (error) {
          console.warn('Direct stores.meta_mensual insert note:', error.message);
          const { meta_mensual, ...fallbackPayload } = insertPayload;
          const { data: fbStore } = await supabase.from('stores').insert([fallbackPayload]).select('id').single();
          if (fbStore?.id) targetStoreId = fbStore.id;
        } else if (newStore?.id) {
          targetStoreId = newStore.id;
        }
      }

      // Persist store target 100% in database
      if (targetStoreId) {
        try {
          const { data: currentSettings } = await supabase
            .from('settings')
            .select('*')
            .eq('key', 'pos_store_monthly_targets')
            .maybeSingle();

          let targetsMap: Record<string, number> = {};
          if (currentSettings?.value) {
            try {
              targetsMap = JSON.parse(currentSettings.value);
            } catch (e) {}
          }
          targetsMap[targetStoreId] = metaVal;

          await supabase.from('settings').upsert({
            key: 'pos_store_monthly_targets',
            value: JSON.stringify(targetsMap),
            updated_at: new Date().toISOString()
          }, { onConflict: 'key' });

          // Also backup via backend API
          await fetch('/api/stores/meta', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ store_id: targetStoreId, meta_mensual: metaVal })
          });
        } catch (dbErr) {
          console.error('Error persisting monthly target to database:', dbErr);
        }
      }

      setShowStoreModal(false);
      setStoreForm({ id: '', codigo: '', nombre: '', direccion: '', ciudad: '', responsable: '', telefono: '', bodega_asociada_id: '', resolucion_nro: '', meta_mensual: '', estado: 'activo' });
      await fetchData();
    } catch (err) {
      console.error(err);
    } finally {
      setSavingStore(false);
    }
  };

  // Función para reasignar / conectar una nueva bodega a un punto de venta y opcionalmente trasladar todo su stock
  const handleExecuteConnectWarehouse = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedStoreForConnection || !newWarehouseIdForStore) {
      alert('Por favor selecciona una bodega para conectar al punto.');
      return;
    }

    const currentWhId = selectedStoreForConnection.bodega_asociada_id;
    const targetWhId = newWarehouseIdForStore;

    if (currentWhId === targetWhId) {
      alert('La bodega seleccionada ya es la bodega actualmente conectada a este punto.');
      return;
    }

    // Verificar que la bodega de destino no pertenezca ya a otro punto
    const otherStore = stores.find(s => s.id !== selectedStoreForConnection.id && s.bodega_asociada_id === targetWhId);
    if (otherStore) {
      alert(`⚠️ La bodega destino ya está asignada al punto de venta "${otherStore.nombre}". Desasígnela primero o elija otra bodega.`);
      return;
    }

    setIsConnectingWarehouse(true);
    try {
      // 1. Si se solicita migrar el inventario existente desde la bodega anterior
      if (migrateExistingStock && currentWhId) {
        // Consultar stock de la bodega origen
        const { data: sourceStockList, error: stockFetchErr } = await supabase
          .from('finished_goods_stock')
          .select('*')
          .eq('warehouse_id', currentWhId)
          .gt('cantidad_disponible', 0);

        if (stockFetchErr) throw stockFetchErr;

        if (sourceStockList && sourceStockList.length > 0) {
          // Trasladar registro a registro en finished_goods_stock y asentar kardex
          for (const sItem of sourceStockList) {
            const qtyToMove = Number(sItem.cantidad_disponible) || 0;
            if (qtyToMove <= 0) continue;

            // Restar de la bodega origen
            await supabase
              .from('finished_goods_stock')
              .update({
                cantidad_disponible: 0,
                updated_at: new Date().toISOString()
              })
              .eq('id', sItem.id);

            // Buscar si ya existe la fila en la bodega destino
            let destStockQuery = supabase
              .from('finished_goods_stock')
              .select('id, cantidad_disponible')
              .eq('warehouse_id', targetWhId)
              .eq('product_id', sItem.product_id);

            if (sItem.color_id) destStockQuery = destStockQuery.eq('color_id', sItem.color_id);
            else destStockQuery = destStockQuery.is('color_id', null);

            if (sItem.size_id) destStockQuery = destStockQuery.eq('size_id', sItem.size_id);
            else destStockQuery = destStockQuery.is('size_id', null);

            if (sItem.fabric_id) destStockQuery = destStockQuery.eq('fabric_id', sItem.fabric_id);
            else destStockQuery = destStockQuery.is('fabric_id', null);

            const { data: destExisting } = await destStockQuery.maybeSingle();

            if (destExisting) {
              await supabase
                .from('finished_goods_stock')
                .update({
                  cantidad_disponible: Number(destExisting.cantidad_disponible || 0) + qtyToMove,
                  updated_at: new Date().toISOString()
                })
                .eq('id', destExisting.id);
            } else {
              await supabase
                .from('finished_goods_stock')
                .insert([{
                  warehouse_id: targetWhId,
                  product_id: sItem.product_id,
                  color_id: sItem.color_id,
                  size_id: sItem.size_id,
                  fabric_id: sItem.fabric_id,
                  location_id: null,
                  cantidad_disponible: qtyToMove,
                  cantidad_reservada: 0,
                  cantidad_en_transito: 0,
                  stock_minimo: sItem.stock_minimo || 5,
                  stock_maximo: sItem.stock_maximo || 100
                }]);
            }

            // Registrar movimiento en el kardex
            await supabase.from('finished_goods_kardex').insert([{
              product_id: sItem.product_id,
              color_id: sItem.color_id,
              size_id: sItem.size_id,
              fabric_id: sItem.fabric_id,
              tipo_movimiento: 'TRASLADO_SALIDA',
              cantidad: qtyToMove,
              saldo_anterior: qtyToMove,
              saldo_nuevo: 0,
              warehouse_orig_id: currentWhId,
              warehouse_dest_id: targetWhId,
              documento_origen: `CONEXION_BODEGA_${selectedStoreForConnection.codigo}`,
              usuario: profile?.full_name || profile?.email || 'Sistema',
              observaciones: `Reubicación total de stock por cambio de bodega conectada al punto ${selectedStoreForConnection.nombre}`
            }]);
          }

          // Actualizar ubicación física de prendas individuales con sticker/código
          await supabase
            .from('individual_garments')
            .update({ warehouse_id: targetWhId })
            .eq('warehouse_id', currentWhId);
        }
      }

      // 2. Conectar la nueva bodega al punto de venta en la tabla stores
      const { error: storeUpdateErr } = await supabase
        .from('stores')
        .update({
          bodega_asociada_id: targetWhId,
          updated_at: new Date().toISOString()
        })
        .eq('id', selectedStoreForConnection.id);

      if (storeUpdateErr) throw storeUpdateErr;

      const targetWhName = warehouses.find(w => w.id === targetWhId)?.nombre_bodega || 'Nueva Bodega';
      alert(`✅ Conexión completada exitosamente.\nEl punto "${selectedStoreForConnection.nombre}" ahora está conectado exclusivamente a "${targetWhName}"${migrateExistingStock ? ' y se trasladó todo el inventario.' : '.'}`);

      setShowConnectWarehouseModal(false);
      setSelectedStoreForConnection(null);
      setNewWarehouseIdForStore('');
      await fetchData();
    } catch (err: any) {
      alert('Error al conectar la bodega al punto: ' + (err.message || err));
    } finally {
      setIsConnectingWarehouse(false);
    }
  };

  const handleSaveRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingRegister(true);
    try {
      if (registerForm.id) {
        await supabase.from('pos_registers').update({
          store_id: registerForm.store_id,
          codigo_caja: registerForm.codigo_caja
        }).eq('id', registerForm.id);
      } else {
        await supabase.from('pos_registers').insert([{
          store_id: registerForm.store_id,
          codigo_caja: registerForm.codigo_caja,
          estado: 'cerrada'
        }]);
      }
      setShowRegisterModal(false);
      setRegisterForm({ id: '', store_id: '', codigo_caja: '', estado: 'cerrada' });
      fetchData();
    } catch (err) {
      console.error(err);
    } finally {
      setSavingRegister(false);
    }
  };

  const handleSavePromo = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingPromo(true);
    try {
      if (promoForm.id) {
        await supabase.from('pos_promotions').update({
          nombre: promoForm.nombre,
          tipo: promoForm.tipo,
          valor: Number(promoForm.valor),
          fecha_inicio: promoForm.fecha_inicio || null,
          fecha_fin: promoForm.fecha_fin || null,
          activo: promoForm.activo
        }).eq('id', promoForm.id);
      } else {
        await supabase.from('pos_promotions').insert([{
          nombre: promoForm.nombre,
          tipo: promoForm.tipo,
          valor: Number(promoForm.valor),
          fecha_inicio: promoForm.fecha_inicio || null,
          fecha_fin: promoForm.fecha_fin || null,
          activo: promoForm.activo
        }]);
      }
      setShowPromoModal(false);
      setPromoForm({ id: '', nombre: '', tipo: 'Porcentaje', valor: 0, fecha_inicio: '', fecha_fin: '', activo: true });
      fetchData();
    } catch (err) {
      console.error(err);
    } finally {
      setSavingPromo(false);
    }
  };

  const handleSaveShift = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingShift(true);
    try {
      if (shiftForm.id) {
        await supabase.from('store_staff_shifts').update({
          store_id: shiftForm.store_id,
          user_id: shiftForm.user_id,
          fecha: shiftForm.fecha,
          hora_entrada: shiftForm.hora_entrada,
          hora_salida: shiftForm.hora_salida,
          estado: shiftForm.estado,
          observaciones: shiftForm.observaciones
        }).eq('id', shiftForm.id);
      } else {
        await supabase.from('store_staff_shifts').insert([{
          store_id: shiftForm.store_id,
          user_id: shiftForm.user_id,
          fecha: shiftForm.fecha,
          hora_entrada: shiftForm.hora_entrada,
          hora_salida: shiftForm.hora_salida,
          estado: shiftForm.estado,
          observaciones: shiftForm.observaciones,
          created_by: profile?.full_name || profile?.email || 'Admin'
        }]);
      }
      setShowShiftModal(false);
      setShiftForm({ id: '', store_id: '', user_id: '', assigned_register_id: '', fecha: '', hora_entrada: '08:00', hora_salida: '17:00', estado: 'programado', observaciones: '' });
      fetchData();
    } catch (err: any) {
      alert("Error guardando turno. " + err.message);
    } finally {
      setSavingShift(false);
    }
  };

  const handleSavePriceList = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingPriceList(true);
    try {
      const minQty = Math.max(1, Number(priceListForm.cantidad_minima) || 1);
      const rulesData = {
        cantidad_minima: minQty,
        aplica_todas_categorias: priceListForm.aplica_todas_categorias !== false,
        categorias_permitidas: priceListForm.categorias_permitidas || [],
        excepciones_productos: priceListForm.excepciones_productos || [],
        body_discount_type: priceListForm.body_discount_type || 'precio_fijo',
        body_discount_val: priceListForm.body_discount_val,
        top_discount_type: priceListForm.top_discount_type || 'precio_fijo',
        top_discount_val: priceListForm.top_discount_val,
        croptop_discount_type: priceListForm.croptop_discount_type || 'precio_fijo',
        croptop_discount_val: priceListForm.croptop_discount_val
      };

      const cleanedDesc = cleanPriceListDesc(priceListForm.descripcion || '');

      const b64Rules = typeof btoa === 'function'
        ? btoa(unescape(encodeURIComponent(JSON.stringify(rulesData))))
        : Buffer.from(JSON.stringify(rulesData)).toString('base64');

      const finalDesc = `${cleanedDesc}${cleanedDesc ? ' ' : ''}[REGLAS_B64:${b64Rules}]`;

      const payload: any = {
        nombre: priceListForm.nombre.trim(),
        descripcion: finalDesc,
        activo: priceListForm.activo,
        tipo_descuento_global: priceListForm.tipo_descuento_global,
        valor_descuento_global: priceListForm.valor_descuento_global === '' ? null : Number(priceListForm.valor_descuento_global)
      };

      const saveRes = await fetch('/api/store-admin/price-lists', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: priceListForm.id || null, payload })
      });
      const saveJson = await saveRes.json();
      if (!saveJson.ok) throw new Error(saveJson.error || 'Error al guardar lista de precios');
      const targetListId = saveJson.id || priceListForm.id;

      // Upsert/clean BODY item rule in pos_price_list_items
      if (targetListId) {
        const bodyVal = Number(priceListForm.body_discount_val);
        const existingBody = priceListItems.find(item => item.price_list_id === targetListId && item.categoria?.toUpperCase() === 'BODY');
        if (!isNaN(bodyVal) && bodyVal > 0) {
          if (existingBody) {
            await supabase.from('pos_price_list_items').update({
              tipo_descuento: priceListForm.body_discount_type || 'precio_fijo',
              valor_descuento: bodyVal
            }).eq('id', existingBody.id);
          } else {
            await supabase.from('pos_price_list_items').insert([{
              price_list_id: targetListId,
              categoria: 'BODY',
              tipo_descuento: priceListForm.body_discount_type || 'precio_fijo',
              valor_descuento: bodyVal
            }]);
          }
        } else if (existingBody) {
          await supabase.from('pos_price_list_items').delete().eq('id', existingBody.id);
        }

        // Upsert/clean TOP item rule in pos_price_list_items
        const topVal = Number(priceListForm.top_discount_val);
        const existingTop = priceListItems.find(item => item.price_list_id === targetListId && item.categoria?.toUpperCase() === 'TOP');
        if (!isNaN(topVal) && topVal > 0) {
          if (existingTop) {
            await supabase.from('pos_price_list_items').update({
              tipo_descuento: priceListForm.top_discount_type || 'precio_fijo',
              valor_descuento: topVal
            }).eq('id', existingTop.id);
          } else {
            await supabase.from('pos_price_list_items').insert([{
              price_list_id: targetListId,
              categoria: 'TOP',
              tipo_descuento: priceListForm.top_discount_type || 'precio_fijo',
              valor_descuento: topVal
            }]);
          }
        } else if (existingTop) {
          await supabase.from('pos_price_list_items').delete().eq('id', existingTop.id);
        }

        // Upsert/clean CROP TOP item rule in pos_price_list_items
        const croptopVal = Number(priceListForm.croptop_discount_val);
        const existingCropTop = priceListItems.find(item => item.price_list_id === targetListId && (item.categoria?.toUpperCase().includes('CROP') || item.categoria?.toUpperCase() === 'CROP TOP' || item.categoria?.toUpperCase() === 'CROP-TOP'));
        if (!isNaN(croptopVal) && croptopVal > 0) {
          if (existingCropTop) {
            await supabase.from('pos_price_list_items').update({
              tipo_descuento: priceListForm.croptop_discount_type || 'precio_fijo',
              valor_descuento: croptopVal
            }).eq('id', existingCropTop.id);
          } else {
            await supabase.from('pos_price_list_items').insert([{
              price_list_id: targetListId,
              categoria: 'CROP TOP',
              tipo_descuento: priceListForm.croptop_discount_type || 'precio_fijo',
              valor_descuento: croptopVal
            }]);
          }
        } else if (existingCropTop) {
          await supabase.from('pos_price_list_items').delete().eq('id', existingCropTop.id);
        }

        // Upsert/clean reglas para categorías adicionales del maestro en pos_price_list_items
        const extraRules = priceListForm.extra_category_rules || {};
        for (const [catName, rule] of Object.entries(extraRules)) {
          const catUpper = catName.trim().toUpperCase();
          if (!catUpper || catUpper === 'BODY' || catUpper === 'TOP' || catUpper === 'CROP TOP' || catUpper === 'CROP-TOP') continue;
          const numVal = Number(rule?.val);
          const existingCatItem = priceListItems.find(
            item => item.price_list_id === targetListId && (item.categoria || '').trim().toUpperCase() === catUpper
          );
          if (!isNaN(numVal) && numVal > 0) {
            const ruleType = rule.type || 'precio_fijo';
            const payload = {
              tipo_descuento: ruleType,
              valor_descuento: numVal,
              precio: ruleType === 'precio_fijo' ? numVal : 0
            };
            // Delete any duplicate/stale rows for this list + category so there is always a single source of truth
            const { error: delErr } = await supabase
              .from('pos_price_list_items')
              .delete()
              .eq('price_list_id', targetListId)
              .ilike('categoria', catName.trim())
              .is('product_id', null);
            if (delErr) throw delErr;

            const { error: insErr } = await supabase
              .from('pos_price_list_items')
              .insert([{
                price_list_id: targetListId,
                categoria: catName.trim(),
                ...payload
              }]);
            if (insErr) throw insErr;
          } else if (existingCatItem && (existingCatItem.valor_descuento !== null || Number(existingCatItem.precio) > 0)) {
            const { error: clrErr } = await supabase
              .from('pos_price_list_items')
              .delete()
              .eq('price_list_id', targetListId)
              .ilike('categoria', catName.trim())
              .is('product_id', null);
            if (clrErr) throw clrErr;
          }
        }
      }

      setShowPriceListModal(false);
      setPriceListForm({
        id: '',
        nombre: '',
        descripcion: '',
        activo: true,
        tipo_descuento_global: 'porcentaje',
        valor_descuento_global: '',
        cantidad_minima: '1',
        aplica_todas_categorias: true,
        categorias_permitidas: [],
        excepciones_productos: [],
        body_discount_type: 'precio_fijo',
        body_discount_val: '',
        top_discount_type: 'precio_fijo',
        top_discount_val: '',
        croptop_discount_type: 'precio_fijo',
        croptop_discount_val: '',
        extra_category_rules: {}
      });
      await fetchData();
      alert('✓ Lista de precios y reglas para Body y Top guardadas exitosamente.');
    } catch (err: any) {
      alert("Error guardando lista de precios: " + err.message);
    } finally {
      setSavingPriceList(false);
    }
  };

  // Concept helpers and handlers for Sales Cataloging
  const getSaleConcept = (sale: any) => {
    if (sale?.concepto_venta && typeof sale.concepto_venta === 'string' && sale.concepto_venta.trim()) {
      return sale.concepto_venta.trim();
    }
    if (sale?.observaciones && typeof sale.observaciones === 'string') {
      const match = sale.observaciones.match(/\[CONCEPTO:\s*([^\]]+)\]/i);
      if (match && match[1]) {
        return match[1].trim();
      }
    }
    const def = salesConcepts.find((c: any) => c.is_default);
    return def?.nombre || def?.name || 'Venta Detal / Minorista';
  };

  const getConceptInfo = (conceptName: string) => {
    const found = salesConcepts.find((c: any) => (c.nombre || c.name || '').toLowerCase() === (conceptName || '').toLowerCase());
    if (found) return found;
    return {
      nombre: conceptName || 'Venta Detal / Minorista',
      color: '#64748b',
      descripcion: ''
    };
  };

  const handleClassifySales = async (saleIds: string[], conceptName: string) => {
    if (!saleIds || saleIds.length === 0 || !conceptName) return;
    setIsApplyingConcept(true);
    try {
      const res = await fetch('/api/pos/sales/classify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ saleIds, conceptName })
      });
      const json = await res.json();
      if (json.success) {
        setSalesList(prev => prev.map(s => {
          if (saleIds.includes(s.id)) {
            let obs = (s.observaciones || '').replace(/\|\s*\[CONCEPTO:[^\]]+\]/gi, '').replace(/\[CONCEPTO:[^\]]+\]/gi, '').trim();
            obs = obs ? `${obs} | [CONCEPTO: ${conceptName}]` : `[CONCEPTO: ${conceptName}]`;
            return {
              ...s,
              concepto_venta: conceptName,
              observaciones: obs
            };
          }
          return s;
        }));
        alert(`✅ ${saleIds.length === 1 ? 'Venta catalogada' : `${saleIds.length} ventas catalogadas`} exitosamente como "${conceptName}"`);
      } else {
        alert(`❌ Error al catalogar: ${json.error || 'Desconocido'}`);
      }
    } catch (err: any) {
      alert(`❌ Error al catalogar: ${err.message}`);
    } finally {
      setIsApplyingConcept(false);
    }
  };

  const handleSaveConcept = async () => {
    if (!conceptForm.nombre.trim()) {
      alert('Por favor ingrese el nombre del concepto');
      return;
    }
    setSavingConcept(true);
    try {
      const payload = editingConceptId
        ? { action: 'update', concept: { id: editingConceptId, ...conceptForm } }
        : { action: 'add', concept: { ...conceptForm } };

      const res = await fetch('/api/pos/concepts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      const json = await res.json();
      if (json.success && Array.isArray(json.concepts)) {
        setSalesConcepts(json.concepts);
        setConceptForm({ nombre: '', color: '#3b82f6', descripcion: '', is_default: false });
        setEditingConceptId(null);
        alert(editingConceptId ? 'Concepto actualizado correctamente' : 'Nuevo concepto creado exitosamente en la base de datos');
      } else {
        alert(`Error al guardar concepto: ${json.error || 'Error desconocido'}`);
      }
    } catch (err: any) {
      alert(`Error: ${err.message}`);
    } finally {
      setSavingConcept(false);
    }
  };

  const handleDeleteConcept = async (conceptId: string) => {
    if (!confirm('¿Está seguro de eliminar este concepto de catalogación de la base de datos?')) return;
    try {
      const res = await fetch('/api/pos/concepts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'delete', id: conceptId })
      });
      const json = await res.json();
      if (json.success && Array.isArray(json.concepts)) {
        setSalesConcepts(json.concepts);
        alert('Concepto eliminado correctamente');
      } else {
        alert(`Error al eliminar: ${json.error}`);
      }
    } catch (err: any) {
      alert(`Error: ${err.message}`);
    }
  };

  const handleMassInvoicing = async () => {
    if (selectedSales.length === 0) return alert('Debes seleccionar al menos una venta para facturar.');
    setInvoicingMass(true);
    let successCount = 0;
    let errorCount = 0;
    const errorsList: string[] = [];

    setMassInvoicingProgress({
      current: 0,
      total: selectedSales.length,
      currentTicket: '',
      status: 'Iniciando facturación electrónica con Alegra DIAN...',
      successCount: 0,
      errorCount: 0
    });

    try {
      const salesToInvoice = salesList.filter(s => selectedSales.includes(s.id));
      let index = 0;

      for (const sale of salesToInvoice) {
        index++;
        setMassInvoicingProgress({
          current: index,
          total: salesToInvoice.length,
          currentTicket: `#${sale.consecutive}`,
          status: `Emitiendo factura electrónica Alegra para ticket #${sale.consecutive} (${sale.client_name || 'Cliente'})...`,
          successCount,
          errorCount
        });

        try {
          const clientName = (sale.client_name || 'Cliente Mostrador').trim();
          const clientDoc = (sale.client_document || '').trim() || '222222222222';
          const obsEmailMatch = String(sale.observaciones || '').match(/\[CLIENT_EMAIL:\s*([^\]]+)\]/i);
          const clientEmail = (sale.client_email || (obsEmailMatch ? obsEmailMatch[1].trim() : '')).trim() || 'facturacion@febrainershop.com';

          // Format items for Alegra
          const itemsPayload = (sale.pos_sale_items && sale.pos_sale_items.length > 0)
            ? sale.pos_sale_items.map((item: any) => ({
                id: 17, // default generic clothing item registered in Alegra
                name: item.products?.nombre_producto || 'Prenda POS',
                description: `${item.products?.nombre_producto || 'Prenda'} - Talla ${item.sizes?.codigo_talla || ''}`.trim(),
                price: Number(item.precio_unitario || item.precio || 0),
                quantity: Number(item.cantidad || 1),
                unit: 'unit',
                tax: [{ id: 4 }] // IVA 19%
              }))
            : [{
                id: 17,
                name: `Venta Ticket #${sale.consecutive}`,
                description: `Venta Ticket #${sale.consecutive}`,
                price: Number(sale.total || 0),
                quantity: 1,
                unit: 'unit',
                tax: [{ id: 4 }]
              }];

          // Para emisión electrónica oficial ante la DIAN, la fecha de la factura debe ser SIEMPRE la fecha actual
          const todayStr = new Date().toISOString().split('T')[0];
          const invoiceDate = todayStr;

          // Determinar forma y métodos de pago reales a partir de pos_payments y observaciones
          const paymentsList: any[] = sale.pos_payments && sale.pos_payments.length > 0 ? sale.pos_payments : [];
          let paymentMethodAlegra = 'CASH';
          let paymentsPayload: any[] | undefined = undefined;
          let paymentLabel = 'Efectivo';

          const obsUpper = String(sale.observaciones || '').toUpperCase();
          const hasTransferObs = obsUpper.includes('TRANSFERENCIA') || obsUpper.includes('BANCOLOMBIA') || obsUpper.includes('MERCADO PAGO') || obsUpper.includes('ADDI') || obsUpper.includes('NEQUI') || obsUpper.includes('DAVIPLATA');

          if (paymentsList.length > 1) {
            paymentMethodAlegra = 'MUTUAL_AGREEMENT';
            paymentLabel = 'Pago Mixto (Efectivo y Transferencia)';
            paymentsPayload = paymentsList.map((p: any) => {
              const pMethodUpper = String(p.metodo_pago || '').toUpperCase();
              const isTransf = pMethodUpper.includes('TRANSFER') || pMethodUpper.includes('BANCO') || pMethodUpper.includes('NEQUI') || pMethodUpper.includes('MERCADO') || pMethodUpper.includes('ADDI');
              return {
                date: invoiceDate,
                account: { id: isTransf ? 3 : 2 }, // 3: Banco 1, 2: Caja general
                amount: Number(p.monto || 0),
                paymentMethod: isTransf ? 'transfer' : 'cash'
              };
            });
          } else if (paymentsList.length === 1) {
            const singleMethod = String(paymentsList[0].metodo_pago || '').toUpperCase();
            if (singleMethod.includes('TRANSFER') || singleMethod.includes('BANCO') || singleMethod.includes('NEQUI') || singleMethod.includes('MERCADO') || singleMethod.includes('ADDI')) {
              paymentMethodAlegra = 'BANK_DEPOSIT';
              paymentLabel = 'Transferencia Bancaria';
              paymentsPayload = [{
                date: invoiceDate,
                account: { id: 3 },
                amount: Number(paymentsList[0].monto || sale.total || 0),
                paymentMethod: 'transfer'
              }];
            } else if (singleMethod.includes('MIXTO')) {
              paymentMethodAlegra = 'MUTUAL_AGREEMENT';
              paymentLabel = 'Pago Mixto';
            } else {
              paymentMethodAlegra = 'CASH';
              paymentLabel = 'Efectivo';
              paymentsPayload = [{
                date: invoiceDate,
                account: { id: 2 },
                amount: Number(paymentsList[0].monto || sale.total || 0),
                paymentMethod: 'cash'
              }];
            }
          } else if (hasTransferObs) {
            paymentMethodAlegra = 'BANK_DEPOSIT';
            paymentLabel = 'Transferencia Bancaria';
            paymentsPayload = [{
              date: invoiceDate,
              account: { id: 3 },
              amount: Number(sale.total || 0),
              paymentMethod: 'transfer'
            }];
          } else {
            paymentMethodAlegra = 'CASH';
            paymentLabel = 'Efectivo';
            paymentsPayload = [{
              date: invoiceDate,
              account: { id: 2 },
              amount: Number(sale.total || 0),
              paymentMethod: 'cash'
            }];
          }

          const invoicePayload: any = {
            date: invoiceDate,
            dueDate: invoiceDate,
            client: {
              name: clientName,
              identification: clientDoc,
              email: clientEmail
            },
            items: itemsPayload,
            paymentForm: 'CASH',
            paymentMethod: paymentMethodAlegra,
            observations: `FORMA DE PAGO: ${paymentLabel.toUpperCase()}`,
            anotation: `Factura POS Ticket #${sale.consecutive} - Tienda ${sale.stores?.nombre || ''} - Pago: ${paymentLabel}`
          };

          if (paymentsPayload && paymentsPayload.length > 0) {
            invoicePayload.payments = paymentsPayload;
          }

          // Post to Alegra Electronic Invoicing API with automatic Contact resolution & DIAN stamping
          const response = await fetch('/api/alegra/invoices', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              invoice: invoicePayload,
              autoStamp: true
            })
          });

          const resData = await response.json();

          if (response.ok && resData.success && resData.invoice?.id) {
            successCount++;
            const alegraNumber = resData.invoice?.numberTemplate?.fullNumber || `FEA${resData.invoice?.id}`;
            const cufe = resData.invoice?.stamp?.cufe || resData.stamp?.data?.[0]?.emissionStatus || 'TIMBRADA';
            const prevObs = (sale.observaciones || '').replace(/^Facturado ALEGRA DIAN:[^|]*\|?/i, '').trim();

            await supabase
              .from('pos_sales')
              .update({
                sincronizado_erp: true,
                observaciones: `Facturado ALEGRA DIAN: ${alegraNumber} (${cufe})${prevObs ? ` | ${prevObs}` : ''}`
              })
              .eq('id', sale.id);

            // Audit log
            try {
              await supabase.from('siigo_sync_logs').insert([{
                sale_id: sale.id,
                endpoint: '/alegra/invoices',
                status: 'success',
                request_body: { client: clientDoc, total: sale.total },
                response_body: resData,
                error_message: null
              }]);
            } catch (lErr) {}
          } else {
            errorCount++;
            const errMsg = resData.error || resData.details?.message || 'Error al emitir en Alegra';
            errorsList.push(`Ticket #${sale.consecutive}: ${errMsg}`);

            await supabase
              .from('pos_sales')
              .update({
                sincronizado_erp: false,
                observaciones: `Error ALEGRA: ${String(errMsg).substring(0, 200)}`
              })
              .eq('id', sale.id);
          }
        } catch (itemErr: any) {
          errorCount++;
          errorsList.push(`Ticket #${sale.consecutive}: ${itemErr.message || String(itemErr)}`);
        }

        setMassInvoicingProgress({
          current: index,
          total: salesToInvoice.length,
          currentTicket: `#${sale.consecutive}`,
          status: `Procesado ticket #${sale.consecutive}`,
          successCount,
          errorCount
        });
      }

      let summaryMsg = `⚡ Resumen de Facturación Electrónica ALEGRA:\n\n✅ Exitosas DIAN: ${successCount}\n❌ Con Error: ${errorCount}`;
      if (errorsList.length > 0) {
        summaryMsg += `\n\nDetalle de incidencias:\n` + errorsList.join('\n');
      }
      alert(summaryMsg);
      setSelectedSales([]);
      fetchData();
    } catch (err: any) {
      alert("Error al procesar facturación con Alegra: " + err.message);
    } finally {
      setInvoicingMass(false);
      setMassInvoicingProgress(null);
    }
  };

  const handleCreateCreditNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedSaleForCN) return;
    setProcessingCreditNote(true);

    try {
      // 1. Prepare Credit Note Payload for SIIGO via Proxy route
      const cnPayload = {
        document: { id: 24 }, // Default credit note doc type code in SIIGO
        date: new Date().toISOString().split('T')[0],
        invoice: selectedSaleForCN.sincronizado_erp ? selectedSaleForCN.consecutive : undefined,
        customer: {
          identification: selectedSaleForCN.client_document || '222222222222',
          name: selectedSaleForCN.client_name || 'Cliente Mostrador'
        },
        items: selectedSaleForCN.pos_sale_items?.map((item: any) => ({
          code: item.products?.codigo_referencia || 'ITEM',
          description: item.products?.nombre_producto || 'Prenda POS',
          quantity: item.cantidad || 1,
          price: item.precio_unitario || (selectedSaleForCN.total / (selectedSaleForCN.pos_sale_items?.length || 1))
        })) || [],
        reason: creditNoteReason,
        type: creditNoteType
      };

      // 2. Call live SIIGO API proxy
      const response = await fetch('/api/siigo/proxy', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          method: 'POST',
          endpoint: '/credit-notes',
          payload: cnPayload
        })
      });

      const resData = await response.json();

      // 3. Process inventory and transaction restoration via /api/pos/credit-note
      try {
        await fetch('/api/pos/credit-note', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            saleId: selectedSaleForCN.id,
            reason: `${creditNoteReason} (SIIGO: ${resData.success ? 'Exitosa' : resData.error || 'Local'})`,
            userEmail: profile?.full_name || profile?.email || 'Admin'
          })
        });
      } catch (cnApiErr) {
        console.warn('Error calling /api/pos/credit-note, falling back to direct db update:', cnApiErr);
        const { error: dbErr } = await supabase
          .from('pos_sales')
          .update({
            estado: 'anulada',
            observaciones: `Nota Crédito generada: ${creditNoteReason} (Respuesta SIIGO: ${resData.success ? 'Exitosa' : resData.error || 'Procesado local'})`
          })
          .eq('id', selectedSaleForCN.id);
        if (dbErr) throw dbErr;
      }

      // 4. Record entry in SIIGO sync log
      try {
        await supabase.from('siigo_sync_logs').insert([{
          sale_id: selectedSaleForCN.id,
          endpoint: '/v1/credit-notes',
          status: resData.success ? 'success' : 'warning',
          request_body: cnPayload,
          response_body: resData,
          error_message: resData.error || null
        }]);
      } catch (logErr) {
        console.warn("Could not log to siigo_sync_logs:", logErr);
      }

      alert(`✓ Nota Crédito procesada exitosamente para la venta #${selectedSaleForCN.consecutive}.`);
      setShowCreditNoteModal(false);
      setSelectedSaleForCN(null);
      fetchData();
    } catch (err: any) {
      alert('Error al generar la Nota Crédito: ' + (err.message || String(err)));
    } finally {
      setProcessingCreditNote(false);
    }
  };

  const handleOpenTrackingModal = async (sale: any) => {
    setSelectedSaleForTracking(sale);
    setShowTrackingModal(true);
    setLoadingTrackingLogs(true);
    try {
      const { data, error } = await supabase
        .from('siigo_sync_logs')
        .select('*')
        .eq('sale_id', sale.id)
        .order('created_at', { ascending: false });
      if (error) console.warn("Could not fetch siigo_sync_logs:", error);
      setSaleTrackingLogs(data || []);
    } catch (err) {
      console.error(err);
      setSaleTrackingLogs([]);
    } finally {
      setLoadingTrackingLogs(false);
    }
  };

  const handleTestSiigoAuth = async () => {
    setSiigoTestingAuth(true);
    setSiigoAuthStatus(null);
    try {
      const res = await fetch('/api/siigo/auth/test', { method: 'POST' });
      const data = await res.json();
      setSiigoAuthStatus(data);
    } catch (err: any) {
      setSiigoAuthStatus({ success: false, message: err.message || String(err) });
    } finally {
      setSiigoTestingAuth(false);
    }
  };

  const handleRunSiigoProxy = async () => {
    setSiigoTestLoading(true);
    setSiigoTestResponse(null);
    const start = Date.now();
    try {
      let parsedPayload = undefined;
      if (siigoTestMethod !== 'GET' && siigoTestPayload.trim()) {
        parsedPayload = JSON.parse(siigoTestPayload);
      }

      const res = await fetch('/api/siigo/proxy', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          method: siigoTestMethod,
          endpoint: siigoTestEndpoint.trim(),
          payload: parsedPayload
        })
      });

      const resData = await res.json();
      setSiigoTestResponse({
        status: res.status,
        statusText: res.statusText,
        durationMs: Date.now() - start,
        timestamp: new Date().toISOString(),
        body: resData
      });
    } catch (err: any) {
      setSiigoTestResponse({
        status: 500,
        statusText: 'Client Exception',
        durationMs: Date.now() - start,
        timestamp: new Date().toISOString(),
        body: { error: err.message || String(err) }
      });
    } finally {
      setSiigoTestLoading(false);
    }
  };

  const handleSaveStoreInventory = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingStoreInv(true);
    try {
      const { data: storeStock } = await supabase
        .from('store_inventory')
        .select('*')
        .eq('store_id', storeInvForm.store_id)
        .eq('product_id', storeInvForm.product_id)
        .eq('size_id', storeInvForm.size_id)
        .is('color_id', storeInvForm.color_id ? storeInvForm.color_id : null);

      const currentQty = storeStock?.[0] ? Number(storeStock[0].cantidad_disponible) : 0;
      let newQty = currentQty;
      const adjustQty = Number(storeInvForm.cantidad);

      if (storeInvForm.type === 'ingreso') {
        newQty += adjustQty;
      } else if (storeInvForm.type === 'salida') {
        newQty = Math.max(0, newQty - adjustQty);
      } else if (storeInvForm.type === 'fijar') {
        newQty = adjustQty;
      }

      if (storeStock?.[0]) {
        await supabase
          .from('store_inventory')
          .update({ cantidad_disponible: newQty })
          .eq('id', storeStock[0].id);
      } else {
        await supabase
          .from('store_inventory')
          .insert({
            store_id: storeInvForm.store_id,
            product_id: storeInvForm.product_id,
            color_id: storeInvForm.color_id || null,
            size_id: storeInvForm.size_id,
            cantidad_disponible: newQty
          });
      }

      // Write store Kardex log
      await supabase.from('store_kardex').insert({
        store_id: storeInvForm.store_id,
        product_id: storeInvForm.product_id,
        color_id: storeInvForm.color_id || null,
        size_id: storeInvForm.size_id,
        tipo_movimiento: storeInvForm.type === 'ingreso' ? 'Ajuste Entrada' : storeInvForm.type === 'salida' ? 'Ajuste Salida' : 'Carga Inicial',
        cantidad: storeInvForm.type === 'salida' ? -adjustQty : adjustQty,
        saldo_anterior: currentQty,
        saldo_nuevo: newQty,
        documento_ref: 'Ajuste Administrativo',
        usuario: profile?.full_name || profile?.email || 'Admin'
      });

      alert("✓ Inventario de tienda ajustado con éxito.");
      setShowStoreInvModal(false);
      setStoreInvForm({ store_id: '', product_id: '', size_id: '', color_id: '', cantidad: 1, type: 'ingreso' });
      fetchData();
    } catch (err: any) {
      alert("Error ajustando inventario: " + err.message);
    } finally {
      setSavingStoreInv(false);
    }
  };

  const handleUpdateCategoryDiscount = async (listId: string, itemKey: string, type: string, valueStr: string) => {
    const val = Number(valueStr);
    try {
      const existing = priceListItems.find(item => item.price_list_id === listId && item.categoria === itemKey);
      if (isNaN(val) || val <= 0) {
        if (existing) {
          await supabase.from('pos_price_list_items').delete().eq('id', existing.id);
        }
      } else {
        if (existing) {
          await supabase.from('pos_price_list_items').update({ tipo_descuento: type, valor_descuento: val }).eq('id', existing.id);
        } else {
          await supabase.from('pos_price_list_items').insert([{
            price_list_id: listId,
            categoria: itemKey,
            tipo_descuento: type,
            valor_descuento: val
          }]);
        }
      }
      alert("✓ Regla de precio/descuento actualizada exitosamente.");
      fetchData();
    } catch (err: any) {
      alert("Error al actualizar descuento: " + err.message);
    }
  };

  const handleBulkSaveCategoryDiscounts = async (listId: string, itemKeys: string[]) => {
    try {
      let savedCount = 0;
      for (const key of itemKeys) {
        const inputKeyType = `${listId}_${key}_type`;
        const inputKeyVal = `${listId}_${key}_val`;
        const existing = priceListItems.find(item => item.price_list_id === listId && item.categoria === key);
        const currentType = pricingInputs[inputKeyType] || (existing ? existing.tipo_descuento : 'porcentaje');
        const currentValStr = pricingInputs[inputKeyVal] !== undefined ? pricingInputs[inputKeyVal] : (existing ? String(existing.valor_descuento) : '');
        const val = Number(currentValStr);

        if (isNaN(val) || val <= 0) {
          if (existing) {
            await supabase.from('pos_price_list_items').delete().eq('id', existing.id);
            savedCount++;
          }
        } else {
          if (existing) {
            await supabase.from('pos_price_list_items').update({ tipo_descuento: currentType, valor_descuento: val }).eq('id', existing.id);
          } else {
            await supabase.from('pos_price_list_items').insert([{
              price_list_id: listId,
              categoria: key,
              tipo_descuento: currentType,
              valor_descuento: val
            }]);
          }
          savedCount++;
        }
      }
      alert(`✓ Se guardaron ${savedCount} reglas de precios para esta lista.`);
      fetchData();
    } catch (err: any) {
      alert("Error guardando reglas en bloque: " + err.message);
    }
  };

  const handleDeletePriceList = async (id: string, name: string) => {
    if (!confirm(`¿Estás seguro de que deseas eliminar la lista de precios "${name}"? Esta acción también eliminará sus reglas configuradas.`)) return;
    try {
      await supabase.from('pos_price_list_items').delete().eq('price_list_id', id);
      const { error } = await supabase.from('pos_price_lists').delete().eq('id', id);
      if (error) throw error;
      alert(`✓ Lista de precios "${name}" eliminada.`);
      if (selectedPriceListPricing?.id === id) setSelectedPriceListPricing(null);
      fetchData();
    } catch (err: any) {
      alert("Error al eliminar lista de precios: " + err.message);
    }
  };

  const handleDeleteShift = async (id: string) => {
    if (!confirm("¿Seguro que deseas eliminar este turno programado?")) return;
    try {
      await supabase.from('store_staff_shifts').delete().eq('id', id);
      fetchData();
    } catch (err) {
      console.error(err);
    }
  };

  // Dashboard Dynamic Filtered Calculations (Gestión al Día por Sucursal y Fecha)
  const todayStr = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Bogota' });
  
  // Set date ranges according to presets
  const applyDatePreset = (preset: 'today' | 'yesterday' | 'week' | 'month' | 'all') => {
    setDashDatePreset(preset);
    const now = new Date();
    if (preset === 'today') {
      setDashStartDate(todayStr);
      setDashEndDate(todayStr);
    } else if (preset === 'yesterday') {
      const y = new Date(now);
      y.setDate(y.getDate() - 1);
      const yStr = y.toLocaleDateString('en-CA', { timeZone: 'America/Bogota' });
      setDashStartDate(yStr);
      setDashEndDate(yStr);
    } else if (preset === 'week') {
      const w = new Date(now);
      w.setDate(w.getDate() - 7);
      const wStr = w.toLocaleDateString('en-CA', { timeZone: 'America/Bogota' });
      setDashStartDate(wStr);
      setDashEndDate(todayStr);
    } else if (preset === 'month') {
      const firstDay = new Date(now.getFullYear(), now.getMonth(), 1).toLocaleDateString('en-CA', { timeZone: 'America/Bogota' });
      setDashStartDate(firstDay);
      setDashEndDate(todayStr);
    } else if (preset === 'all') {
      setDashStartDate('');
      setDashEndDate('');
    }
  };

  // Filtered sales according to active dashboard filters
  const filteredDashboardSales = salesList.filter(s => {
    // 1. Store filter
    if (dashStoreFilter !== 'all' && s.store_id !== dashStoreFilter) return false;

    // 2. Date range filter
    const saleDateStr = new Date(s.created_at).toLocaleDateString('en-CA', { timeZone: 'America/Bogota' });
    if (dashStartDate && saleDateStr < dashStartDate) return false;
    if (dashEndDate && saleDateStr > dashEndDate) return false;

    // 3. Seller filter
    if (dashSellerFilter !== 'all' && s.vendedor !== dashSellerFilter) return false;

    // 4. Payment method filter
    if (dashPaymentFilter !== 'all') {
      const hasPayment = (s.pos_payments || []).some((p: any) => 
        (p.metodo_pago || '').toLowerCase().includes(dashPaymentFilter.toLowerCase())
      );
      if (!hasPayment) return false;
    }

    return true;
  });

  // Unique sellers in sales for filter select
  const uniqueSellers = Array.from(new Set(salesList.map(s => s.vendedor).filter(Boolean))).sort();

  // Dashboard calculations over filtered sales
  const totalRevenue = filteredDashboardSales.reduce((sum, s) => sum + Number(s.total || 0), 0);
  const avgTicket = filteredDashboardSales.length > 0 ? (totalRevenue / filteredDashboardSales.length) : 0;
  const totalGarmentsSold = filteredDashboardSales.reduce((sum, s) => {
    const itemsQty = (s.pos_sale_items || []).reduce((q: number, it: any) => q + (Number(it.cantidad) || 0), 0);
    return sum + itemsQty;
  }, 0);

  // Filtered sessions for cash discrepancies
  const filteredSessions = sessions.filter(sess => {
    if (dashStoreFilter !== 'all' && sess.store_id !== dashStoreFilter) return false;
    const sessDate = new Date(sess.created_at || sess.fecha_apertura).toLocaleDateString('en-CA', { timeZone: 'America/Bogota' });
    if (dashStartDate && sessDate < dashStartDate) return false;
    if (dashEndDate && sessDate > dashEndDate) return false;
    return true;
  });
  const cashDiscrepancies = filteredSessions.reduce((sum, s) => sum + Number(s.diferencia || 0), 0);

  // Sales by store (Dynamic based on filtered sales)
  const salesByStore = stores
    .filter(st => dashStoreFilter === 'all' || st.id === dashStoreFilter)
    .map(store => {
      const storeSales = filteredDashboardSales.filter(s => s.store_id === store.id);
      const storeRevenue = storeSales.reduce((sum, s) => sum + Number(s.total || 0), 0);
      const garmentsCount = storeSales.reduce((acc, s) => acc + (s.pos_sale_items || []).reduce((q: number, it: any) => q + (Number(it.cantidad) || 0), 0), 0);
      return {
        id: store.id,
        name: store.nombre,
        revenue: storeRevenue,
        salesCount: storeSales.length,
        garmentsCount,
        meta_mensual: Number(store.meta_mensual) || 0,
        avgTicket: storeSales.length > 0 ? (storeRevenue / storeSales.length) : 0
      };
    });

  // Sales by payment method (Dynamic based on filtered sales)
  const paymentMethodsTotal = filteredDashboardSales.reduce((acc: any, s) => {
    (s.pos_payments || []).forEach((p: any) => {
      const rawMethod = (p.metodo_pago || 'Efectivo').trim();
      let cleanMethod = 'Efectivo';
      if (rawMethod.toLowerCase().includes('tarjeta')) cleanMethod = 'Tarjeta';
      else if (rawMethod.toLowerCase().includes('transferencia')) cleanMethod = 'Transferencia';
      else if (rawMethod.toLowerCase().includes('mixto')) cleanMethod = 'Mixto';
      
      acc[cleanMethod] = (acc[cleanMethod] || 0) + Number(p.monto || 0);
    });
    return acc;
  }, { Efectivo: 0, Tarjeta: 0, Transferencia: 0, Mixto: 0 });

  // Agrupado por Día (Para el gran reporte de gestión al día)
  const salesByDayMap = new Map<string, { date: string; totalRevenue: number; salesCount: number; garmentsCount: number; storeBreakdown: { [storeName: string]: number } }>();
  filteredDashboardSales.forEach(s => {
    const dStr = new Date(s.created_at).toLocaleDateString('en-CA', { timeZone: 'America/Bogota' });
    const existing = salesByDayMap.get(dStr) || {
      date: dStr,
      totalRevenue: 0,
      salesCount: 0,
      garmentsCount: 0,
      storeBreakdown: {}
    };

    const sTotal = Number(s.total || 0);
    const sGarments = (s.pos_sale_items || []).reduce((acc: number, it: any) => acc + (Number(it.cantidad) || 0), 0);
    const stName = s.stores?.nombre || 'Tienda';

    existing.totalRevenue += sTotal;
    existing.salesCount += 1;
    existing.garmentsCount += sGarments;
    existing.storeBreakdown[stName] = (existing.storeBreakdown[stName] || 0) + sTotal;

    salesByDayMap.set(dStr, existing);
  });
  const salesByDayList = Array.from(salesByDayMap.values()).sort((a, b) => b.date.localeCompare(a.date));

  // Exportar Gran Reporte a Excel con desglose consolidado y detalle día a día
  const exportDashboardToExcel = async () => {
    try {
      setIsExportingExcel(true);
      const XLSX = await import('xlsx');

      // Hoja 1: Resumen Ejecutivo por Día
      const summaryRows = salesByDayList.map(d => {
        const row: any = {
          'Fecha (Día)': d.date,
          'Total Ventas ($)': d.totalRevenue,
          'N° Transacciones': d.salesCount,
          'Prendas Vendidas': d.garmentsCount,
          'Ticket Promedio ($)': d.salesCount > 0 ? Math.round(d.totalRevenue / d.salesCount) : 0
        };
        // Agregar columna por cada tienda
        stores.forEach(st => {
          row[st.nombre] = d.storeBreakdown[st.nombre] || 0;
        });
        return row;
      });

      // Hoja 2: Detalle Completo de Ventas
      const detailRows = filteredDashboardSales.map(s => {
        const saleDate = new Date(s.created_at).toLocaleString('es-CO', { timeZone: 'America/Bogota' });
        const paymentStr = (s.pos_payments || []).map((p: any) => `${p.metodo_pago}: $${Number(p.monto).toLocaleString('es-CO')}`).join(' | ');
        const itemsCount = (s.pos_sale_items || []).reduce((acc: number, it: any) => acc + (Number(it.cantidad) || 0), 0);
        return {
          'ID Venta': s.id,
          'Consecutivo': s.consecutive ? `#${s.consecutive}` : s.id.substring(0, 8),
          'Fecha y Hora': saleDate,
          'Tienda': s.stores?.nombre || '—',
          'Vendedor': s.vendedor || '—',
          'Cliente': s.client_name || 'Cliente General',
          'Documento Cliente': s.client_document || '—',
          'Total ($)': Number(s.total || 0),
          'Prendas': itemsCount,
          'Método Pago': paymentStr || 'Efectivo',
          'Observaciones': s.observaciones || ''
        };
      });

      // Hoja 3: Consolidado por Sucursal
      const storeRows = salesByStore.map(st => ({
        'Sucursal': st.name,
        'Total Ingresos ($)': st.revenue,
        'Transacciones': st.salesCount,
        'Prendas Vendidas': st.garmentsCount,
        'Ticket Promedio ($)': Math.round(st.avgTicket),
        'Meta Mensual ($)': st.meta_mensual,
        '% Cumplimiento': st.meta_mensual > 0 ? `${Math.round((st.revenue / st.meta_mensual) * 100)}%` : 'N/A'
      }));

      const wb = XLSX.utils.book_new();

      const wsSummary = XLSX.utils.json_to_sheet(summaryRows);
      const wsDetails = XLSX.utils.json_to_sheet(detailRows);
      const wsStores = XLSX.utils.json_to_sheet(storeRows);

      XLSX.utils.book_append_sheet(wb, wsSummary, 'Gestión por Día');
      XLSX.utils.book_append_sheet(wb, wsStores, 'Consolidado Sucursales');
      XLSX.utils.book_append_sheet(wb, wsDetails, 'Detalle de Ventas');

      const fileDate = dashStartDate ? `${dashStartDate}_al_${dashEndDate || todayStr}` : todayStr;
      XLSX.writeFile(wb, `Reporte_Gestion_POS_${fileDate}.xlsx`);
    } catch (e: any) {
      console.error('Error exportando Excel:', e);
      alert('Error generando Excel: ' + (e?.message || e));
    } finally {
      setIsExportingExcel(false);
    }
  };

  // UX Manager Handlers
  const handleSaveTheme = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!themeName) return alert('Por favor ingresa un nombre para el tema.');
    setSavingTheme(true);
    try {
      // If activating this theme, deactivate others in the same scope
      if (themeActive) {
        if (scopeSelection === 'store' && assignedStoreId) {
          await supabase
            .from('pos_themes')
            .update({ is_active: false })
            .eq('scope', 'store')
            .eq('store_id', assignedStoreId);
        } else if (scopeSelection === 'all') {
          await supabase
            .from('pos_themes')
            .update({ is_active: false })
            .eq('scope', 'all');
        }
      }

      const themePayload: any = {
        name: themeName,
        description: themeDescription,
        styles: editingStyles,
        scope: scopeSelection,
        store_id: scopeSelection === 'store' && assignedStoreId ? assignedStoreId : null,
        start_date: scopeSelection === 'campaign' && startDate ? startDate : null,
        end_date: scopeSelection === 'campaign' && endDate ? endDate : null,
        is_active: themeActive
      };

      if (selectedTheme?.id) {
        themePayload.id = selectedTheme.id;
      }

      const { error } = await supabase
        .from('pos_themes')
        .upsert(themePayload, { onConflict: 'name' });

      if (error) throw error;
      alert('✓ Tema visual guardado con éxito.');
      fetchData();
      setSelectedTheme(null);
    } catch (err: any) {
      alert('Error al guardar tema: ' + err.message);
    } finally {
      setSavingTheme(false);
    }
  };

  const handleToggleThemeActive = async (theme: any) => {
    try {
      if (!theme.is_active) {
        await supabase
          .from('pos_themes')
          .update({ is_active: false })
          .eq('scope', theme.scope);
      }

      const { error } = await supabase
        .from('pos_themes')
        .update({ is_active: !theme.is_active })
        .eq('id', theme.id);

      if (error) throw error;
      alert(`✓ Tema ${theme.name} ${!theme.is_active ? 'activado' : 'desactivado'} con éxito.`);
      fetchData();
    } catch (err: any) {
      alert('Error al cambiar estado del tema: ' + err.message);
    }
  };

  const handleDuplicateTheme = async (theme: any) => {
    try {
      const duplicatedPayload = {
        name: `${theme.name} (Copia - ${Math.floor(Math.random() * 900 + 100)})`,
        description: `Duplicado de: ${theme.description}`,
        styles: theme.styles,
        scope: theme.scope,
        store_id: theme.store_id,
        start_date: theme.start_date,
        end_date: theme.end_date,
        is_active: false
      };

      const { error } = await supabase
        .from('pos_themes')
        .insert([duplicatedPayload]);

      if (error) throw error;
      alert(`✓ Tema duplicado como "${theme.name} (Copia)".`);
      fetchData();
    } catch (err: any) {
      alert('Error al duplicar tema: ' + err.message);
    }
  };

  const handleDeleteTheme = async (themeId: string) => {
    if (!confirm('¿Estás seguro de que deseas eliminar este tema visual permanentemente?')) return;
    try {
      const { error } = await supabase
        .from('pos_themes')
        .delete()
        .eq('id', themeId);

      if (error) throw error;
      alert('✓ Tema eliminado con éxito.');
      fetchData();
    } catch (err: any) {
      alert('Error al eliminar tema: ' + err.message);
    }
  };

  // Platform admin restriction check
  const roleName = profile?.roles?.name?.toLowerCase() || '';
  const isPlatformAdmin = roleName === 'administrador de plataforma' || roleName.includes('admin');
  const isSuperUser = roleName.includes('super') || roleName.includes('admin master') || profile?.role_id === 'superadmin';

  useEffect(() => {
    if (profile) {
      if (!isPlatformAdmin && (activeTab === 'price_lists' || activeTab === 'promotions' || activeTab === 'sales_billing')) {
        setActiveTab('dashboard');
      }
      if (!isSuperUser && activeTab === 'ux_manager') {
        setActiveTab('dashboard');
      }
    }
  }, [activeTab, isPlatformAdmin, isSuperUser, profile]);

  return (
    <div style={{ padding: '2rem', display: 'flex', flexDirection: 'column', gap: '2rem' }}>
      
      {/* Header */}
      {breiner2 && (
        <BrainerHeroBanner
          title="Administración de Tiendas (POS)"
          subtitle="Panel centralizado para control de sucursales, turnos de personal, listas de precios, terminales y arqueos comerciales"
          icon={<Store size={28} />}
        />
      )}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        {!breiner2 && (
          <div>
            <h1 style={{ fontSize: '1.75rem', fontWeight: '900', color: 'var(--text)', margin: 0 }}>Administración de Tiendas (POS)</h1>
            <p style={{ fontSize: '0.85rem', color: 'var(--text-muted)', margin: '0.25rem 0 0 0' }}>Panel centralizado para control de sucursales, turnos de personal, listas de precios, terminales y arqueos comerciales</p>
          </div>
        )}

        {activeTab !== 'dashboard' && activeTab !== 'sessions' && activeTab !== 'sales_billing' && activeTab !== 'ux_manager' && (
          <button
            onClick={() => {
              if (activeTab === 'stores') setStoreForm({ id: '', codigo: '', nombre: '', direccion: '', ciudad: '', responsable: '', telefono: '', bodega_asociada_id: '', resolucion_nro: '', meta_mensual: '', estado: 'activo' });
              else if (activeTab === 'registers') setRegisterForm({ id: '', store_id: '', codigo_caja: '', estado: 'cerrada' });
              else if (activeTab === 'promotions') setPromoForm({ id: '', nombre: '', tipo: 'Porcentaje', valor: 0, fecha_inicio: '', fecha_fin: '', activo: true });
              else if (activeTab === 'shifts') setShiftForm({ id: '', store_id: '', user_id: '', assigned_register_id: '', fecha: new Date().toISOString().split('T')[0], hora_entrada: '08:00', hora_salida: '17:00', estado: 'programado', observaciones: '' });
              else if (activeTab === 'price_lists') setPriceListForm({ id: '', nombre: '', descripcion: '', activo: true, tipo_descuento_global: 'porcentaje', valor_descuento_global: '', cantidad_minima: '1', aplica_todas_categorias: true, categorias_permitidas: [], excepciones_productos: [], body_discount_type: 'precio_fijo', body_discount_val: '', top_discount_type: 'precio_fijo', top_discount_val: '', croptop_discount_type: 'precio_fijo', croptop_discount_val: '', extra_category_rules: {} });
              else if (activeTab === 'inventory_monitoring') setStoreInvForm({ store_id: '', product_id: '', size_id: '', color_id: '', cantidad: 1, type: 'ingreso' });
              
              if (activeTab === 'stores') setShowStoreModal(true);
              else if (activeTab === 'registers') setShowRegisterModal(true);
              else if (activeTab === 'promotions') setShowPromoModal(true);
              else if (activeTab === 'shifts') setShowShiftModal(true);
              else if (activeTab === 'price_lists') setShowPriceListModal(true);
              else if (activeTab === 'inventory_monitoring') setShowStoreInvModal(true);
            }}
            className="btn btn-primary"
            style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontWeight: '750' }}
          >
            <Plus size={16} /> {activeTab === 'inventory_monitoring' ? 'Ajustar Inventario' : 'Agregar nuevo'}
          </button>
        )}
      </div>

      {/* Tabs — Modern pill navigation */}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', padding: '0.75rem 0', borderBottom: '1px solid var(--border)' }}>
        {([
          { id: 'stores', label: 'Sucursales', icon: <Store size={14} /> },
          { id: 'price_lists', label: 'Precios', icon: <Tag size={14} />, adminOnly: true },
          { id: 'registers', label: 'Cajas', icon: <CreditCard size={14} /> },
          { id: 'sessions', label: 'Sesiones y Arqueos', icon: <Activity size={14} /> },
          { id: 'promotions', label: 'Promociones', icon: <ShoppingBag size={14} />, adminOnly: true },
          { id: 'sales_billing', label: 'Facturación', icon: <DollarSign size={14} />, adminOnly: true },
          { id: 'customers', label: 'Clientes POS', icon: <Users size={14} /> }
        ] as Array<{id: string; label: string; icon: React.ReactNode; adminOnly?: boolean; superAdminOnly?: boolean}>).filter(t => 
          (!t.adminOnly || isPlatformAdmin) && (!t.superAdminOnly || isSuperUser)
        ).map(t => {
          const isActive = activeTab === t.id;
          return (
            <button
              key={t.id}
              onClick={() => {
                setActiveTab(t.id as TabType);
                setSelectedPriceListPricing(null);
              }}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.4rem',
                padding: '0.5rem 0.9rem',
                fontWeight: isActive ? '800' : '600',
                fontSize: '0.78rem',
                border: isActive ? '1.5px solid #80082E' : '1.5px solid #e2e8f0',
                borderRadius: '20px',
                color: isActive ? '#fff' : 'var(--text-muted)',
                background: isActive ? 'linear-gradient(135deg, #80082E, #D81B60)' : '#fff',
                cursor: 'pointer',
                whiteSpace: 'nowrap',
                transition: 'all 0.2s ease',
                boxShadow: isActive ? '0 2px 8px rgba(128,8,46,0.25)' : '0 1px 2px rgba(0,0,0,0.04)'
              }}
              onMouseEnter={e => { if (!isActive) { e.currentTarget.style.borderColor = '#80082E'; e.currentTarget.style.color = '#80082E'; e.currentTarget.style.background = 'rgba(128,8,46,0.04)'; } }}
              onMouseLeave={e => { if (!isActive) { e.currentTarget.style.borderColor = '#e2e8f0'; e.currentTarget.style.color = 'var(--text-muted)'; e.currentTarget.style.background = '#fff'; } }}
            >
              {t.icon} {t.label}
            </button>
          );
        })}
      </div>

      {/* Grid or Lists */}
      {loading ? (
        <div style={{ display: 'flex', justifyContent: 'center', padding: '3rem' }}>
          <Loader2 size={36} className="animate-spin" style={{ color: 'var(--primary)' }} />
        </div>
      ) : (
        <>
          {/* DASHBOARD GERENCIAL TAB */}
          {activeTab === 'dashboard' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1.75rem' }}>
              
              {/* FILTROS Y CONTROL DE GESTIÓN AL DÍA */}
              <div className="card" style={{
                padding: '1.25rem 1.5rem',
                backgroundColor: 'white',
                border: '1px solid #cbd5e1',
                borderRadius: '16px',
                boxShadow: '0 4px 12px rgba(0,0,0,0.03)',
                display: 'flex',
                flexDirection: 'column',
                gap: '1rem'
              }}>
                {/* Header de la Barra de Filtros */}
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                    <div style={{ padding: '0.5rem', backgroundColor: '#e0e7ff', color: '#3730a3', borderRadius: '8px' }}>
                      <Filter size={18} />
                    </div>
                    <div>
                      <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: '900', color: '#0f172a' }}>
                        Centro de Control & Filtros de Gestión
                      </h3>
                      <p style={{ margin: 0, fontSize: '0.78rem', color: '#64748b' }}>
                        Filtra ventas consolidadas por tienda, fecha y día para auditoría en tiempo real
                      </p>
                    </div>
                  </div>

                  {/* Botón de Exportar Excel */}
                  <button
                    onClick={exportDashboardToExcel}
                    disabled={isExportingExcel}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '0.5rem',
                      backgroundColor: '#16a34a',
                      color: 'white',
                      border: 'none',
                      borderRadius: '10px',
                      padding: '0.65rem 1.25rem',
                      fontSize: '0.82rem',
                      fontWeight: '800',
                      cursor: isExportingExcel ? 'not-allowed' : 'pointer',
                      boxShadow: '0 2px 6px rgba(22, 163, 74, 0.25)',
                      transition: 'all 0.2s ease'
                    }}
                  >
                    {isExportingExcel ? (
                      <>
                        <Loader2 size={16} className="animate-spin" />
                        Generando Excel...
                      </>
                    ) : (
                      <>
                        <FileSpreadsheet size={16} />
                        Exportar Gran Reporte Excel (.xlsx)
                      </>
                    )}
                  </button>
                </div>

                {/* Presets de Fecha Rápidos */}
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap', paddingTop: '0.25rem', borderTop: '1px solid #f1f5f9' }}>
                  <span style={{ fontSize: '0.75rem', fontWeight: '800', color: '#64748b', textTransform: 'uppercase', marginRight: '0.25rem' }}>
                    Rango Rápido:
                  </span>
                  {[
                    { id: 'today', label: 'Hoy' },
                    { id: 'yesterday', label: 'Ayer' },
                    { id: 'week', label: 'Últimos 7 Días' },
                    { id: 'month', label: 'Este Mes' },
                    { id: 'all', label: 'Todo el Histórico' },
                  ].map(preset => (
                    <button
                      key={preset.id}
                      onClick={() => applyDatePreset(preset.id as any)}
                      style={{
                        padding: '0.35rem 0.85rem',
                        borderRadius: '20px',
                        fontSize: '0.78rem',
                        fontWeight: '750',
                        border: dashDatePreset === preset.id ? '1.5px solid #2563eb' : '1px solid #e2e8f0',
                        backgroundColor: dashDatePreset === preset.id ? '#eff6ff' : '#ffffff',
                        color: dashDatePreset === preset.id ? '#1d4ed8' : '#475569',
                        cursor: 'pointer',
                        transition: 'all 0.15s ease'
                      }}
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>

                {/* Controles de Selección: Tienda, Fechas, Vendedor, Método Pago */}
                <div style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
                  gap: '0.85rem',
                  alignItems: 'end',
                  backgroundColor: '#f8fafc',
                  padding: '0.85rem',
                  borderRadius: '12px',
                  border: '1px solid #e2e8f0'
                }}>
                  {/* Tienda */}
                  <div>
                    <label style={{ display: 'block', fontSize: '0.72rem', fontWeight: '800', color: '#475569', marginBottom: '0.3rem', textTransform: 'uppercase' }}>
                      🏪 Tienda / Sucursal
                    </label>
                    <select
                      value={dashStoreFilter}
                      onChange={(e) => setDashStoreFilter(e.target.value)}
                      style={{
                        width: '100%',
                        padding: '0.5rem 0.75rem',
                        borderRadius: '8px',
                        border: '1px solid #cbd5e1',
                        fontSize: '0.82rem',
                        fontWeight: '600',
                        backgroundColor: 'white'
                      }}
                    >
                      <option value="all">Todas las Tiendas (Consolidado)</option>
                      {stores.map(st => (
                        <option key={st.id} value={st.id}>{st.nombre} ({st.codigo})</option>
                      ))}
                    </select>
                  </div>

                  {/* Fecha Inicio */}
                  <div>
                    <label style={{ display: 'block', fontSize: '0.72rem', fontWeight: '800', color: '#475569', marginBottom: '0.3rem', textTransform: 'uppercase' }}>
                      📅 Fecha Desde
                    </label>
                    <input
                      type="date"
                      value={dashStartDate}
                      onChange={(e) => {
                        setDashStartDate(e.target.value);
                        setDashDatePreset('custom');
                      }}
                      style={{
                        width: '100%',
                        padding: '0.45rem 0.65rem',
                        borderRadius: '8px',
                        border: '1px solid #cbd5e1',
                        fontSize: '0.82rem',
                        fontWeight: '600',
                        backgroundColor: 'white'
                      }}
                    />
                  </div>

                  {/* Fecha Fin */}
                  <div>
                    <label style={{ display: 'block', fontSize: '0.72rem', fontWeight: '800', color: '#475569', marginBottom: '0.3rem', textTransform: 'uppercase' }}>
                      📅 Fecha Hasta
                    </label>
                    <input
                      type="date"
                      value={dashEndDate}
                      onChange={(e) => {
                        setDashEndDate(e.target.value);
                        setDashDatePreset('custom');
                      }}
                      style={{
                        width: '100%',
                        padding: '0.45rem 0.65rem',
                        borderRadius: '8px',
                        border: '1px solid #cbd5e1',
                        fontSize: '0.82rem',
                        fontWeight: '600',
                        backgroundColor: 'white'
                      }}
                    />
                  </div>

                  {/* Vendedor */}
                  <div>
                    <label style={{ display: 'block', fontSize: '0.72rem', fontWeight: '800', color: '#475569', marginBottom: '0.3rem', textTransform: 'uppercase' }}>
                      👤 Vendedor / Cajero
                    </label>
                    <select
                      value={dashSellerFilter}
                      onChange={(e) => setDashSellerFilter(e.target.value)}
                      style={{
                        width: '100%',
                        padding: '0.5rem 0.75rem',
                        borderRadius: '8px',
                        border: '1px solid #cbd5e1',
                        fontSize: '0.82rem',
                        fontWeight: '600',
                        backgroundColor: 'white'
                      }}
                    >
                      <option value="all">Todos los Vendedores</option>
                      {uniqueSellers.map(v => (
                        <option key={v} value={v}>{v}</option>
                      ))}
                    </select>
                  </div>

                  {/* Método Pago */}
                  <div>
                    <label style={{ display: 'block', fontSize: '0.72rem', fontWeight: '800', color: '#475569', marginBottom: '0.3rem', textTransform: 'uppercase' }}>
                      💳 Método de Pago
                    </label>
                    <select
                      value={dashPaymentFilter}
                      onChange={(e) => setDashPaymentFilter(e.target.value)}
                      style={{
                        width: '100%',
                        padding: '0.5rem 0.75rem',
                        borderRadius: '8px',
                        border: '1px solid #cbd5e1',
                        fontSize: '0.82rem',
                        fontWeight: '600',
                        backgroundColor: 'white'
                      }}
                    >
                      <option value="all">Todos los Métodos</option>
                      <option value="efectivo">Efectivo</option>
                      <option value="tarjeta">Tarjeta (Débito/Crédito)</option>
                      <option value="transferencia">Transferencia / QR</option>
                      <option value="mixto">Mixto</option>
                    </select>
                  </div>
                </div>

                {/* Resumen de filtro activo */}
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.78rem', color: '#475569', paddingTop: '0.2rem' }}>
                  <span>
                    Mostrando resultados para: <strong>{dashStoreFilter === 'all' ? 'Todas las Tiendas' : (stores.find(s => s.id === dashStoreFilter)?.nombre || dashStoreFilter)}</strong>
                    {dashStartDate ? ` | Desde: ${dashStartDate}` : ''}
                    {dashEndDate ? ` | Hasta: ${dashEndDate}` : ''}
                    {dashSellerFilter !== 'all' ? ` | Vendedor: ${dashSellerFilter}` : ''}
                    {dashPaymentFilter !== 'all' ? ` | Pago: ${dashPaymentFilter}` : ''}
                  </span>
                  <span style={{ fontWeight: '800', color: '#1e40af' }}>
                    {filteredDashboardSales.length} transacciones encontradas
                  </span>
                </div>
              </div>
              
              {/* Executive KPI Cards */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: '1.25rem' }}>
                
                {/* Total Ingresos */}
                <div className="card" style={{ padding: '1.35rem', display: 'flex', alignItems: 'center', gap: '1rem', background: 'linear-gradient(135deg, #eff6ff 0%, #dbeafe 100%)', border: '1px solid #bfdbfe', borderRadius: '14px' }}>
                  <div style={{ padding: '0.75rem', borderRadius: '12px', backgroundColor: 'white', color: '#1e40af', boxShadow: '0 2px 6px rgba(30,64,175,0.1)' }}>
                    <DollarSign size={24} />
                  </div>
                  <div>
                    <span style={{ display: 'block', fontSize: '0.72rem', fontWeight: '800', color: '#1e40af', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Ventas Totales</span>
                    <span style={{ fontSize: '1.45rem', fontWeight: '950', color: '#1e3a8a' }}>${totalRevenue.toLocaleString('es-CO')}</span>
                  </div>
                </div>

                {/* Transacciones */}
                <div className="card" style={{ padding: '1.35rem', display: 'flex', alignItems: 'center', gap: '1rem', background: 'linear-gradient(135deg, #f0fdf4 0%, #dcfce7 100%)', border: '1px solid #bbf7d0', borderRadius: '14px' }}>
                  <div style={{ padding: '0.75rem', borderRadius: '12px', backgroundColor: 'white', color: '#166534', boxShadow: '0 2px 6px rgba(22,101,52,0.1)' }}>
                    <ShoppingBag size={24} />
                  </div>
                  <div>
                    <span style={{ display: 'block', fontSize: '0.72rem', fontWeight: '800', color: '#166534', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Transacciones</span>
                    <span style={{ fontSize: '1.45rem', fontWeight: '950', color: '#14532d' }}>{filteredDashboardSales.length}</span>
                  </div>
                </div>

                {/* Prendas Vendidas */}
                <div className="card" style={{ padding: '1.35rem', display: 'flex', alignItems: 'center', gap: '1rem', background: 'linear-gradient(135deg, #fff7ed 0%, #ffedd5 100%)', border: '1px solid #fed7aa', borderRadius: '14px' }}>
                  <div style={{ padding: '0.75rem', borderRadius: '12px', backgroundColor: 'white', color: '#c2410c', boxShadow: '0 2px 6px rgba(194,65,12,0.1)' }}>
                    <Shirt size={24} />
                  </div>
                  <div>
                    <span style={{ display: 'block', fontSize: '0.72rem', fontWeight: '800', color: '#c2410c', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Prendas Vendidas</span>
                    <span style={{ fontSize: '1.45rem', fontWeight: '950', color: '#9a3412' }}>{totalGarmentsSold.toLocaleString('es-CO')} u.</span>
                  </div>
                </div>

                {/* Ticket Promedio */}
                <div className="card" style={{ padding: '1.35rem', display: 'flex', alignItems: 'center', gap: '1rem', background: 'linear-gradient(135deg, #faf5ff 0%, #f3e8ff 100%)', border: '1px solid #e9d5ff', borderRadius: '14px' }}>
                  <div style={{ padding: '0.75rem', borderRadius: '12px', backgroundColor: 'white', color: '#6b21a8', boxShadow: '0 2px 6px rgba(107,33,168,0.1)' }}>
                    <Activity size={24} />
                  </div>
                  <div>
                    <span style={{ display: 'block', fontSize: '0.72rem', fontWeight: '800', color: '#6b21a8', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Ticket Promedio</span>
                    <span style={{ fontSize: '1.45rem', fontWeight: '950', color: '#581c87' }}>${Math.round(avgTicket).toLocaleString('es-CO')}</span>
                  </div>
                </div>

                {/* Diferencia Caja */}
                <div className="card" style={{
                  padding: '1.35rem',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '1rem',
                  background: Math.abs(cashDiscrepancies) > 0 ? 'linear-gradient(135deg, #fff5f5 0%, #fee2e2 100%)' : 'linear-gradient(135deg, #f8fafc 0%, #f1f5f9 100%)',
                  border: Math.abs(cashDiscrepancies) > 0 ? '1px solid #fecaca' : '1px solid var(--border)',
                  borderRadius: '14px'
                }}>
                  <div style={{ padding: '0.75rem', borderRadius: '12px', backgroundColor: 'white', color: Math.abs(cashDiscrepancies) > 0 ? '#c53030' : '#475569', boxShadow: '0 2px 6px rgba(0,0,0,0.05)' }}>
                    <AlertTriangle size={24} />
                  </div>
                  <div>
                    <span style={{ display: 'block', fontSize: '0.72rem', fontWeight: '800', color: Math.abs(cashDiscrepancies) > 0 ? '#9b2c2c' : '#475569', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Diferencia Caja</span>
                    <span style={{ fontSize: '1.45rem', fontWeight: '950', color: Math.abs(cashDiscrepancies) > 0 ? '#742a2a' : '#1e293b' }}>
                      {cashDiscrepancies > 0 ? `+` : ''}${cashDiscrepancies.toLocaleString('es-CO')}
                    </span>
                  </div>
                </div>

              </div>

              {/* GRAN REPORTE: GESTIÓN DE VENTAS DÍA A DÍA */}
              <div className="card" style={{ padding: '1.5rem', borderRadius: '16px', backgroundColor: 'white', border: '1px solid var(--border)', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem', borderBottom: '1.5px solid #f1f5f9', paddingBottom: '0.85rem' }}>
                  <div>
                    <h3 style={{ margin: 0, fontSize: '1.1rem', fontWeight: '900', color: '#0f172a' }}>
                      📅 Gestión y Control de Ventas Día a Día
                    </h3>
                    <p style={{ margin: 0, fontSize: '0.78rem', color: '#64748b' }}>
                      Desglose consolidado por fecha con total recaudado, prendas despachadas y distribución por tienda
                    </p>
                  </div>
                  <div style={{ fontSize: '0.82rem', fontWeight: '750', color: '#475569', backgroundColor: '#f8fafc', padding: '0.4rem 0.8rem', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
                    Total Días Registrados: {salesByDayList.length}
                  </div>
                </div>

                {salesByDayList.length === 0 ? (
                  <div style={{ textAlign: 'center', padding: '2.5rem 1rem', color: '#64748b' }}>
                    <p style={{ fontSize: '0.95rem', fontWeight: '700', margin: 0 }}>No se encontraron ventas para los filtros seleccionados.</p>
                    <span style={{ fontSize: '0.8rem' }}>Intenta ajustar el rango de fechas o seleccionar "Todas las Tiendas".</span>
                  </div>
                ) : (
                  <>
                    <div style={{ overflowX: 'auto' }}>
                      <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.85rem' }}>
                        <thead>
                          <tr style={{ backgroundColor: '#f8fafc', borderBottom: '2px solid #e2e8f0', textAlign: 'left' }}>
                            <th style={{ padding: '0.85rem 1rem', fontWeight: '850', color: '#334155' }}>Fecha (Día)</th>
                            <th style={{ padding: '0.85rem 1rem', fontWeight: '850', color: '#334155' }}>Total Vendido</th>
                            <th style={{ padding: '0.85rem 1rem', fontWeight: '850', color: '#334155', textAlign: 'center' }}>Ventas</th>
                            <th style={{ padding: '0.85rem 1rem', fontWeight: '850', color: '#334155', textAlign: 'center' }}>Prendas</th>
                            <th style={{ padding: '0.85rem 1rem', fontWeight: '850', color: '#334155' }}>Ticket Promedio</th>
                            <th style={{ padding: '0.85rem 1rem', fontWeight: '850', color: '#334155' }}>Aporte por Sucursal</th>
                          </tr>
                        </thead>
                        <tbody>
                          {salesByDayList
                            .slice((dashDayViewPage - 1) * 10, dashDayViewPage * 10)
                            .map((row, idx) => {
                              const dayAvg = row.salesCount > 0 ? (row.totalRevenue / row.salesCount) : 0;
                              return (
                                <tr key={row.date} style={{ borderBottom: '1px solid #f1f5f9', backgroundColor: idx % 2 === 0 ? 'white' : '#fafafa' }} className="hover:bg-blue-50/50">
                                  <td style={{ padding: '0.85rem 1rem', fontWeight: '850', color: '#1e293b' }}>
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                                      <Calendar size={14} style={{ color: '#2563eb' }} />
                                      {row.date}
                                    </div>
                                  </td>
                                  <td style={{ padding: '0.85rem 1rem', fontWeight: '950', color: '#166534', fontSize: '0.92rem' }}>
                                    ${row.totalRevenue.toLocaleString('es-CO')}
                                  </td>
                                  <td style={{ padding: '0.85rem 1rem', textAlign: 'center', fontWeight: '800', color: '#0f172a' }}>
                                    <span style={{ backgroundColor: '#f1f5f9', padding: '0.2rem 0.55rem', borderRadius: '12px' }}>
                                      {row.salesCount} vts
                                    </span>
                                  </td>
                                  <td style={{ padding: '0.85rem 1rem', textAlign: 'center', fontWeight: '800', color: '#c2410c' }}>
                                    <span style={{ backgroundColor: '#fff7ed', padding: '0.2rem 0.55rem', borderRadius: '12px', border: '1px solid #ffedd5' }}>
                                      {row.garmentsCount} u.
                                    </span>
                                  </td>
                                  <td style={{ padding: '0.85rem 1rem', fontWeight: '750', color: '#475569' }}>
                                    ${Math.round(dayAvg).toLocaleString('es-CO')}
                                  </td>
                                  <td style={{ padding: '0.85rem 1rem' }}>
                                    <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
                                      {Object.entries(row.storeBreakdown).map(([stName, amount]) => (
                                        <span
                                          key={stName}
                                          style={{
                                            fontSize: '0.72rem',
                                            fontWeight: '750',
                                            padding: '0.2rem 0.5rem',
                                            borderRadius: '6px',
                                            backgroundColor: '#eff6ff',
                                            color: '#1d4ed8',
                                            border: '1px solid #dbeafe',
                                            whiteSpace: 'nowrap'
                                          }}
                                        >
                                          {stName}: <strong>${amount.toLocaleString('es-CO')}</strong>
                                        </span>
                                      ))}
                                    </div>
                                  </td>
                                </tr>
                              );
                            })}
                        </tbody>
                      </table>
                    </div>

                    {/* Paginación de Días */}
                    {salesByDayList.length > 10 && (
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingTop: '0.75rem', borderTop: '1px solid #f1f5f9' }}>
                        <span style={{ fontSize: '0.78rem', color: '#64748b' }}>
                          Página {dashDayViewPage} de {Math.ceil(salesByDayList.length / 10)} ({salesByDayList.length} días en total)
                        </span>
                        <div style={{ display: 'flex', gap: '0.5rem' }}>
                          <button
                            onClick={() => setDashDayViewPage(prev => Math.max(1, prev - 1))}
                            disabled={dashDayViewPage === 1}
                            style={{
                              padding: '0.35rem 0.75rem',
                              borderRadius: '6px',
                              border: '1px solid #cbd5e1',
                              backgroundColor: dashDayViewPage === 1 ? '#f1f5f9' : 'white',
                              color: dashDayViewPage === 1 ? '#94a3b8' : '#334155',
                              cursor: dashDayViewPage === 1 ? 'not-allowed' : 'pointer',
                              fontSize: '0.78rem',
                              fontWeight: '750'
                            }}
                          >
                            Anterior
                          </button>
                          <button
                            onClick={() => setDashDayViewPage(prev => Math.min(Math.ceil(salesByDayList.length / 10), prev + 1))}
                            disabled={dashDayViewPage >= Math.ceil(salesByDayList.length / 10)}
                            style={{
                              padding: '0.35rem 0.75rem',
                              borderRadius: '6px',
                              border: '1px solid #cbd5e1',
                              backgroundColor: dashDayViewPage >= Math.ceil(salesByDayList.length / 10) ? '#f1f5f9' : 'white',
                              color: dashDayViewPage >= Math.ceil(salesByDayList.length / 10) ? '#94a3b8' : '#334155',
                              cursor: dashDayViewPage >= Math.ceil(salesByDayList.length / 10) ? 'not-allowed' : 'pointer',
                              fontSize: '0.78rem',
                              fontWeight: '750'
                            }}
                          >
                            Siguiente
                          </button>
                        </div>
                      </div>
                    )}
                  </>
                )}
              </div>

              {/* Charts & Detail Widgets */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(350px, 1fr))', gap: '1.5rem' }}>
                
                {/* Sales by Store */}
                <div className="card" style={{ padding: '1.5rem', display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
                  <h3 style={{ margin: 0, fontSize: '1rem', fontWeight: '900', borderBottom: '1px solid var(--border)', paddingBottom: '0.75rem' }}>Ventas por Sucursal</h3>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                    {salesByStore.map((st, i) => (
                      <div key={i} style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.85rem' }}>
                          <span style={{ fontWeight: '800' }}>{st.name}</span>
                          <span style={{ fontWeight: '950' }}>
                            ${st.revenue.toLocaleString('es-CO')} ({st.salesCount} vts)
                            {st.meta_mensual > 0 && (
                              <span style={{ fontSize: '0.72rem', color: '#059669', fontWeight: '800', marginLeft: '0.4rem' }}>
                                / Meta: ${Number(st.meta_mensual).toLocaleString('es-CO')} ({Math.round((st.revenue / st.meta_mensual) * 100)}%)
                              </span>
                            )}
                          </span>
                        </div>
                        <div style={{ width: '100%', height: '8px', backgroundColor: '#f1f5f9', borderRadius: '4px', overflow: 'hidden' }}>
                          <div style={{
                            width: `${st.meta_mensual > 0 ? Math.min(100, (st.revenue / st.meta_mensual) * 100) : (totalRevenue > 0 ? (st.revenue / totalRevenue) * 100 : 0)}%`,
                            height: '100%',
                            backgroundColor: st.meta_mensual > 0 && st.revenue >= st.meta_mensual ? '#10b981' : 'var(--primary)',
                            borderRadius: '4px'
                          }} />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Sales by Payment Method */}
                <div className="card" style={{ padding: '1.5rem', display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
                  <h3 style={{ margin: 0, fontSize: '1rem', fontWeight: '900', borderBottom: '1px solid var(--border)', paddingBottom: '0.75rem' }}>Métodos de Pago Utilizados</h3>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
                    {Object.entries(paymentMethodsTotal).map(([method, val]: any) => (
                      <div key={method} style={{ padding: '1rem', backgroundColor: '#f8fafc', borderRadius: '10px', border: '1px solid var(--border)', display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
                        <span style={{ fontSize: '0.7rem', fontWeight: '800', color: '#64748b', textTransform: 'uppercase' }}>{method}</span>
                        <span style={{ fontSize: '1.1rem', fontWeight: '900', color: '#0f172a' }}>${val.toLocaleString('es-CO')}</span>
                      </div>
                    ))}
                  </div>
                </div>

              </div>
            </div>
          )}

          {/* STORES TAB */}
          {activeTab === 'stores' && (
            <div className="card" style={{ padding: 0, borderRadius: '16px', overflow: 'hidden', backgroundColor: 'white', border: '1px solid var(--border)' }}>
              <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.85rem' }}>
                  <thead>
                    <tr style={{ borderBottom: '2.5px solid var(--border)', textAlign: 'left', backgroundColor: '#f8fafc' }}>
                      <th style={{ padding: '1rem' }}>Código</th>
                      <th style={{ padding: '1rem' }}>Nombre Sucursal</th>
                      <th style={{ padding: '1rem' }}>Ciudad / Dirección</th>
                      <th style={{ padding: '1rem' }}>Responsable</th>
                      <th style={{ padding: '1rem' }}>🎯 Meta Mensual</th>
                      <th style={{ padding: '1rem' }}>Bodega Producto Terminado</th>
                      <th style={{ padding: '1rem' }}>Resolución DIAN</th>
                      <th style={{ padding: '1rem' }}>Estado</th>
                      <th style={{ padding: '1rem', textAlign: 'center' }}>Acciones</th>
                    </tr>
                  </thead>
                  <tbody>
                    {stores.map((s) => (
                      <tr key={s.id} style={{ borderBottom: '1px solid var(--border)' }} className="hover:bg-slate-50">
                        <td style={{ padding: '1rem', fontWeight: '800' }}>{s.codigo}</td>
                        <td style={{ padding: '1rem', fontWeight: '750' }}>{s.nombre}</td>
                        <td style={{ padding: '1rem' }}>{s.ciudad} - {s.direccion}</td>
                        <td style={{ padding: '1rem', color: 'var(--primary)', fontWeight: '700' }}>{s.responsable || 'Sin asignar'}</td>
                        <td style={{ padding: '1rem', fontWeight: '850', color: '#166534' }}>
                          ${(Number(s.meta_mensual) || 0).toLocaleString('es-CO')}
                        </td>
                        <td style={{ padding: '1rem' }}>{s.warehouses?.nombre_bodega || '—'}</td>
                        <td style={{ padding: '1rem' }}>{s.resolucion_nro || '—'}</td>
                        <td style={{ padding: '1rem' }}>
                          <span style={{
                            padding: '0.25rem 0.5rem',
                            borderRadius: '12px',
                            fontSize: '0.75rem',
                            fontWeight: '700',
                            backgroundColor: s.estado === 'activo' ? '#dcfce7' : '#fee2e2',
                            color: s.estado === 'activo' ? '#166534' : '#991b1b'
                          }}>{s.estado}</span>
                        </td>
                        <td style={{ padding: '1rem', textAlign: 'center' }}>
                          <div style={{ display: 'inline-flex', gap: '0.4rem', alignItems: 'center' }}>
                            <button
                              onClick={() => {
                                setSelectedStoreForConnection(s);
                                setNewWarehouseIdForStore(s.bodega_asociada_id || '');
                                setMigrateExistingStock(true);
                                setShowConnectWarehouseModal(true);
                              }}
                              style={{
                                padding: '0.35rem 0.65rem',
                                borderRadius: '6px',
                                border: '1px solid #cbd5e1',
                                backgroundColor: '#f8fafc',
                                color: '#1e293b',
                                fontSize: '0.75rem',
                                fontWeight: '750',
                                cursor: 'pointer',
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '0.25rem'
                              }}
                              title="Conectar Bodega exclusiva / Trasladar todo el stock"
                            >
                              🔗 Conectar Bodega
                            </button>
                            <button
                              onClick={() => {
                                setStoreForm({
                                  ...s,
                                  meta_mensual: s.meta_mensual ? String(s.meta_mensual) : ''
                                });
                                setShowStoreModal(true);
                              }}
                              style={{ border: 'none', backgroundColor: 'transparent', cursor: 'pointer', color: '#475569', padding: '0.35rem' }}
                              title="Editar Sucursal"
                            >
                              <Edit3 size={16} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* STAFF SHIFTS TAB */}
          {activeTab === 'shifts' && (
            <div className="card" style={{ padding: 0, borderRadius: '16px', overflow: 'hidden', backgroundColor: 'white', border: '1px solid var(--border)' }}>
              {shifts.length === 0 ? (
                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', padding: '3rem', color: 'var(--text-muted)' }}>
                  <Users size={48} style={{ strokeWidth: 1, marginBottom: '1rem' }} />
                  <h4 style={{ margin: 0, fontWeight: '800' }}>No hay turnos programados</h4>
                  <p style={{ fontSize: '0.8rem', marginTop: '0.25rem', textAlign: 'center' }}>Crea un turno programado para controlar la asistencia del personal de caja.</p>
                </div>
              ) : (
                <div style={{ overflowX: 'auto' }}>
                  <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.85rem' }}>
                    <thead>
                      <tr style={{ borderBottom: '2.5px solid var(--border)', textAlign: 'left', backgroundColor: '#f8fafc' }}>
                        <th style={{ padding: '1rem' }}>Fecha</th>
                        <th style={{ padding: '1rem' }}>Tienda / Sucursal</th>
                        <th style={{ padding: '1rem' }}>Empleado / Cajero</th>
                        <th style={{ padding: '1rem' }}>Horario Programado</th>
                        <th style={{ padding: '1rem' }}>Estado Asistencia</th>
                        <th style={{ padding: '1rem' }}>Observaciones</th>
                        <th style={{ padding: '1rem', textAlign: 'center' }}>Acciones</th>
                      </tr>
                    </thead>
                    <tbody>
                      {shifts.map((sh) => {
                        const profileObj = profilesList.find(u => u.full_name === sh.user_id || u.email === sh.user_id || u.id === sh.user_id);
                        return (
                          <tr key={sh.id} style={{ borderBottom: '1px solid var(--border)' }}>
                            <td style={{ padding: '1rem', fontWeight: '800' }}>{sh.fecha}</td>
                            <td style={{ padding: '1rem', fontWeight: '750' }}>{sh.stores?.nombre || '—'}</td>
                            <td style={{ padding: '1rem' }}>{profileObj ? (profileObj.full_name || profileObj.email) : sh.user_id}</td>
                            <td style={{ padding: '1rem', fontWeight: '700' }}><Clock size={12} style={{ marginRight: '0.25rem' }} /> {sh.hora_entrada.substring(0, 5)} - {sh.hora_salida.substring(0, 5)}</td>
                            <td style={{ padding: '1rem' }}>
                              <span style={{
                                padding: '0.25rem 0.5rem',
                                borderRadius: '12px',
                                fontSize: '0.75rem',
                                fontWeight: '800',
                                backgroundColor: sh.estado === 'programado' ? '#e0f2fe' : sh.estado === 'cumplido' ? '#dcfce7' : sh.estado === 'tardanza' ? '#fef3c7' : '#fee2e2',
                                color: sh.estado === 'programado' ? '#0369a1' : sh.estado === 'cumplido' ? '#166534' : sh.estado === 'tardanza' ? '#b45309' : '#991b1b'
                              }}>{sh.estado.toUpperCase()}</span>
                            </td>
                            <td style={{ padding: '1rem', fontStyle: 'italic', color: '#64748b' }}>{sh.observaciones || '—'}</td>
                            <td style={{ padding: '1rem', textAlign: 'center' }}>
                              <button
                                onClick={() => {
                                  setShiftForm(sh);
                                  setShowShiftModal(true);
                                }}
                                style={{ border: 'none', backgroundColor: 'transparent', cursor: 'pointer', marginRight: '0.5rem', color: '#475569' }}
                              >
                                <Edit3 size={16} />
                              </button>
                              <button
                                onClick={() => handleDeleteShift(sh.id)}
                                style={{ border: 'none', backgroundColor: 'transparent', cursor: 'pointer', color: '#991b1b' }}
                              >
                                <Trash2 size={16} />
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {/* PRICE LISTS TAB */}
          {activeTab === 'price_lists' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '2rem' }}>
              
              {/* Back button if in Pricing details view */}
              {selectedPriceListPricing && (
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                    <button
                      onClick={() => setSelectedPriceListPricing(null)}
                      className="btn"
                      style={{ fontWeight: '800', display: 'flex', alignItems: 'center', gap: '0.5rem', padding: '0.5rem 1rem' }}
                    >
                      ← Volver a Listas
                    </button>
                    <div>
                      <h3 style={{ margin: 0, fontSize: '1.25rem', fontWeight: '900' }}>
                        Reglas y Precios por Categoría: <span style={{ color: 'var(--primary)' }}>{selectedPriceListPricing.nombre}</span>
                      </h3>
                      {(() => {
                        const rules = parsePriceListRules(selectedPriceListPricing);
                        return (
                          <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', marginTop: '0.25rem' }}>
                            <span style={{ fontSize: '0.75rem', padding: '0.15rem 0.5rem', borderRadius: '6px', backgroundColor: '#eff6ff', color: '#1d4ed8', fontWeight: '800' }}>
                              📦 Mínimo: {rules.cantidad_minima} prendas
                            </span>
                            <span style={{ fontSize: '0.75rem', padding: '0.15rem 0.5rem', borderRadius: '6px', backgroundColor: rules.aplica_todas_categorias ? '#ecfdf5' : '#fef3c7', color: rules.aplica_todas_categorias ? '#065f46' : '#92400e', fontWeight: '800' }}>
                              {rules.aplica_todas_categorias ? '🌐 Aplica a Todo el Catálogo' : `🎯 ${rules.categorias_permitidas.length} Categorías Habilitadas`}
                            </span>
                          </div>
                        );
                      })()}
                    </div>
                  </div>

                  <button
                    onClick={() => {
                      const cats = Array.from(new Set(products.map(p => p.categoria).filter(Boolean))) as string[];
                      handleBulkSaveCategoryDiscounts(selectedPriceListPricing.id, cats);
                    }}
                    className="btn btn-primary"
                    style={{ fontWeight: '850', display: 'flex', alignItems: 'center', gap: '0.4rem' }}
                  >
                    💾 Guardar Todas las Categorías
                  </button>
                </div>
              )}

              {!selectedPriceListPricing ? (
                /* Master Price Lists Table */
                <div className="card" style={{ padding: 0, borderRadius: '16px', overflow: 'hidden', backgroundColor: 'white', border: '1px solid var(--border)', boxShadow: '0 4px 6px -1px rgba(0,0,0,0.05)' }}>
                  
                  {/* Top Search and Quick Access Toolbar */}
                  <div style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    padding: '1rem 1.25rem',
                    borderBottom: '1px solid var(--border)',
                    backgroundColor: '#fafafa',
                    flexWrap: 'wrap',
                    gap: '0.75rem'
                  }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flex: 1, minWidth: '240px', maxWidth: '420px', backgroundColor: 'white', border: '1.5px solid #e2e8f0', borderRadius: '10px', padding: '0.45rem 0.75rem' }}>
                      <Search size={16} style={{ color: '#94a3b8' }} />
                      <input
                        type="text"
                        placeholder="Buscar por nombre o descripción..."
                        value={priceListSearch}
                        onChange={(e) => setPriceListSearch(e.target.value)}
                        style={{ border: 'none', outline: 'none', fontSize: '0.82rem', width: '100%', backgroundColor: 'transparent' }}
                      />
                      {priceListSearch && (
                        <button onClick={() => setPriceListSearch('')} style={{ border: 'none', background: 'transparent', cursor: 'pointer', color: '#94a3b8', padding: 0 }}>
                          <X size={14} />
                        </button>
                      )}
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                      <span style={{ fontSize: '0.78rem', color: '#64748b', fontWeight: '750', backgroundColor: '#f1f5f9', padding: '0.3rem 0.65rem', borderRadius: '8px' }}>
                        {priceLists.filter(pl => {
                          if (!priceListSearch.trim()) return true;
                          const q = priceListSearch.toLowerCase().trim();
                          const cDesc = cleanPriceListDesc(pl.descripcion).toLowerCase();
                          return pl.nombre?.toLowerCase().includes(q) || cDesc.includes(q);
                        }).length} de {priceLists.length} listas
                      </span>
                      <button
                        onClick={() => {
                          setPriceListForm({
                            id: '',
                            nombre: '',
                            descripcion: '',
                            activo: true,
                            tipo_descuento_global: 'porcentaje',
                            valor_descuento_global: '',
                            cantidad_minima: '1',
                            aplica_todas_categorias: true,
                            categorias_permitidas: [],
                            excepciones_productos: [],
                            body_discount_type: 'precio_fijo',
                            body_discount_val: '',
                            top_discount_type: 'precio_fijo',
                            top_discount_val: '',
                            croptop_discount_type: 'precio_fijo',
                            croptop_discount_val: '',
                            extra_category_rules: {}
                          });
                          setShowPriceListModal(true);
                        }}
                        className="btn btn-primary"
                        style={{ fontSize: '0.78rem', fontWeight: '850', display: 'flex', alignItems: 'center', gap: '0.4rem', padding: '0.45rem 0.95rem', borderRadius: '8px' }}
                      >
                        <Plus size={15} />
                        Nueva Lista
                      </button>
                    </div>
                  </div>

                  {priceLists.length === 0 ? (
                    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', padding: '3.5rem 2rem', color: 'var(--text-muted)' }}>
                      <ListPlus size={52} style={{ strokeWidth: 1.2, marginBottom: '1rem', color: '#94a3b8' }} />
                      <h4 style={{ margin: 0, fontWeight: '850', color: '#1e293b' }}>No hay listas de precios especiales</h4>
                      <p style={{ fontSize: '0.82rem', marginTop: '0.35rem', textAlign: 'center', maxWidth: '420px', color: '#64748b' }}>
                        Crea listas de precios (Mayoristas, Convenios, Escuelas, etc.) para que se puedan activar automáticamente en caja.
                      </p>
                    </div>
                  ) : (
                    <div style={{ overflowX: 'auto' }}>
                      <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.84rem' }}>
                        <thead>
                          <tr style={{ borderBottom: '2px solid #e2e8f0', textAlign: 'left', backgroundColor: '#f8fafc', color: '#475569', fontSize: '0.74rem', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                            <th style={{ padding: '0.9rem 1.1rem', fontWeight: '850' }}>Lista de Precios</th>
                            <th style={{ padding: '0.9rem 1rem', fontWeight: '850' }}>Descripción / Canal</th>
                            <th style={{ padding: '0.9rem 1rem', fontWeight: '850' }}>Reglas Clave (Prendas)</th>
                            <th style={{ padding: '0.9rem 1rem', fontWeight: '850' }}>Alcance / Ítems</th>
                            <th style={{ padding: '0.9rem 1rem', fontWeight: '850' }}>Estado</th>
                            <th style={{ padding: '0.9rem 1.1rem', textAlign: 'right', fontWeight: '850' }}>Accesos y Acciones</th>
                          </tr>
                        </thead>
                        <tbody>
                          {priceLists
                            .filter(pl => {
                              if (!priceListSearch.trim()) return true;
                              const q = priceListSearch.toLowerCase().trim();
                              const cDesc = cleanPriceListDesc(pl.descripcion).toLowerCase();
                              return pl.nombre?.toLowerCase().includes(q) || cDesc.includes(q);
                            })
                            .map((pl) => {
                              const customPricesCount = priceListItems.filter(item => item.price_list_id === pl.id).length;
                              const rules = parsePriceListRules(pl);
                              const cleanDesc = cleanPriceListDesc(rules.userDesc || pl.descripcion);
                              const hasGlobalDiscount = pl.valor_descuento_global !== null && pl.valor_descuento_global !== undefined && Number(pl.valor_descuento_global) > 0;
                              
                              const existingBodyItem = priceListItems.find(item => item.price_list_id === pl.id && item.categoria?.toUpperCase() === 'BODY');
                              const existingTopItem = priceListItems.find(item => item.price_list_id === pl.id && item.categoria?.toUpperCase() === 'TOP');
                              const existingCropTopItem = priceListItems.find(item => item.price_list_id === pl.id && (item.categoria?.toUpperCase().includes('CROP') || item.categoria?.toUpperCase() === 'CROP TOP' || item.categoria?.toUpperCase() === 'CROP-TOP'));
                              const bodyVal = existingBodyItem?.valor_descuento || rules.body_discount_val;
                              const bodyType = existingBodyItem?.tipo_descuento || rules.body_discount_type || 'precio_fijo';
                              const topVal = existingTopItem?.valor_descuento || rules.top_discount_val;
                              const topType = existingTopItem?.tipo_descuento || rules.top_discount_type || 'precio_fijo';
                              const cropTopVal = existingCropTopItem?.valor_descuento || rules.croptop_discount_val;
                              const cropTopType = existingCropTopItem?.tipo_descuento || rules.croptop_discount_type || 'precio_fijo';

                              return (
                                <tr
                                  key={pl.id}
                                  style={{
                                    borderBottom: '1px solid #f1f5f9',
                                    transition: 'background-color 0.15s ease'
                                  }}
                                  onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = '#fafafa')}
                                  onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = 'transparent')}
                                >
                                  {/* Col 1: Lista de Precios */}
                                  <td style={{ padding: '0.9rem 1.1rem' }}>
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                                      <div style={{
                                        width: '36px',
                                        height: '36px',
                                        borderRadius: '10px',
                                        backgroundColor: '#fff1f2',
                                        border: '1px solid #ffe4e6',
                                        display: 'flex',
                                        alignItems: 'center',
                                        justifyContent: 'center',
                                        color: 'var(--primary)',
                                        flexShrink: 0
                                      }}>
                                        <Tag size={18} />
                                      </div>
                                      <div>
                                        <div style={{ fontWeight: '850', color: '#0f172a', fontSize: '0.88rem', lineHeight: '1.2' }}>
                                          {pl.nombre}
                                        </div>
                                        <div style={{ fontSize: '0.7rem', color: '#94a3b8', marginTop: '0.2rem', fontFamily: 'monospace' }}>
                                          ID: {pl.id ? pl.id.substring(0, 8) : '—'}
                                        </div>
                                      </div>
                                    </div>
                                  </td>

                                  {/* Col 2: Descripción limpia (Puntual y sin Base64) */}
                                  <td style={{ padding: '0.9rem 1rem', maxWidth: '240px' }}>
                                    {cleanDesc ? (
                                      <div style={{ fontSize: '0.8rem', color: '#334155', fontWeight: '600', lineHeight: '1.35', wordBreak: 'break-word' }}>
                                        {cleanDesc}
                                      </div>
                                    ) : (
                                      <span style={{ fontSize: '0.75rem', color: '#94a3b8', fontStyle: 'italic' }}>
                                        Sin notas adicionales
                                      </span>
                                    )}
                                  </td>

                                  {/* Col 3: Reglas Clave Visuales */}
                                  <td style={{ padding: '0.9rem 1rem' }}>
                                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
                                      <div style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap' }}>
                                        {/* Min Prenda Badge */}
                                        <span style={{
                                          padding: '0.2rem 0.55rem',
                                          borderRadius: '6px',
                                          fontSize: '0.72rem',
                                          fontWeight: '800',
                                          backgroundColor: '#eff6ff',
                                          color: '#1d4ed8',
                                          border: '1px solid #dbeafe',
                                          display: 'inline-flex',
                                          alignItems: 'center',
                                          gap: '0.25rem'
                                        }}>
                                          📦 Mín. {rules.cantidad_minima} {rules.cantidad_minima === 1 ? 'prenda' : 'prendas'}
                                        </span>

                                        {/* BODY Rule Badge */}
                                        {bodyVal && Number(bodyVal) > 0 ? (
                                          <span style={{
                                            padding: '0.2rem 0.55rem',
                                            borderRadius: '6px',
                                            fontSize: '0.72rem',
                                            fontWeight: '850',
                                            backgroundColor: '#fdf2f8',
                                            color: '#be185d',
                                            border: '1px solid #fce7f3',
                                            display: 'inline-flex',
                                            alignItems: 'center',
                                            gap: '0.25rem'
                                          }}>
                                            👗 BODY: {bodyType === 'precio_fijo' ? `$${Number(bodyVal).toLocaleString('es-CO')}` : bodyType === 'porcentaje' ? `${bodyVal}% OFF` : `-$${Number(bodyVal).toLocaleString('es-CO')}`}
                                          </span>
                                        ) : null}

                                        {/* TOP Rule Badge */}
                                        {topVal && Number(topVal) > 0 ? (
                                          <span style={{
                                            padding: '0.2rem 0.55rem',
                                            borderRadius: '6px',
                                            fontSize: '0.72rem',
                                            fontWeight: '850',
                                            backgroundColor: '#f0f9ff',
                                            color: '#0284c7',
                                            border: '1px solid #e0f2fe',
                                            display: 'inline-flex',
                                            alignItems: 'center',
                                            gap: '0.25rem'
                                          }}>
                                            👚 TOP: {topType === 'precio_fijo' ? `$${Number(topVal).toLocaleString('es-CO')}` : topType === 'porcentaje' ? `${topVal}% OFF` : `-$${Number(topVal).toLocaleString('es-CO')}`}
                                          </span>
                                        ) : null}

                                        {/* CROP TOP Rule Badge */}
                                        {cropTopVal && Number(cropTopVal) > 0 ? (
                                          <span style={{
                                            padding: '0.2rem 0.55rem',
                                            borderRadius: '6px',
                                            fontSize: '0.72rem',
                                            fontWeight: '850',
                                            backgroundColor: '#fffbeb',
                                            color: '#b45309',
                                            border: '1px solid #fef3c7',
                                            display: 'inline-flex',
                                            alignItems: 'center',
                                            gap: '0.25rem'
                                          }}>
                                            ✨ CROP TOP: {cropTopType === 'precio_fijo' ? `$${Number(cropTopVal).toLocaleString('es-CO')}` : cropTopType === 'porcentaje' ? `${cropTopVal}% OFF` : `-$${Number(cropTopVal).toLocaleString('es-CO')}`}
                                          </span>
                                        ) : null}
                                        
                                        {/* Base Global Discount */}
                                        {hasGlobalDiscount ? (
                                          <span style={{
                                            padding: '0.2rem 0.55rem',
                                            borderRadius: '6px',
                                            fontSize: '0.72rem',
                                            fontWeight: '800',
                                            backgroundColor: '#ecfdf5',
                                            color: '#065f46',
                                            border: '1px solid #a7f3d0'
                                          }}>
                                            🌐 Base: {pl.tipo_descuento_global === 'porcentaje' ? `${pl.valor_descuento_global}%` : `$${Number(pl.valor_descuento_global).toLocaleString('es-CO')}`}
                                          </span>
                                        ) : null}

                                        {!bodyVal && !topVal && !cropTopVal && !hasGlobalDiscount ? (
                                          <span style={{ fontSize: '0.72rem', color: '#94a3b8', fontStyle: 'italic' }}>
                                            Sin prendas parametrizadas
                                          </span>
                                        ) : null}
                                      </div>
                                    </div>
                                  </td>

                                  {/* Col 4: Alcance y Reglas de Categoría */}
                                  <td style={{ padding: '0.9rem 1rem' }}>
                                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
                                      <div style={{
                                        fontSize: '0.74rem',
                                        fontWeight: '800',
                                        color: rules.aplica_todas_categorias ? '#059669' : '#b45309',
                                        display: 'inline-flex',
                                        alignItems: 'center',
                                        gap: '0.3rem'
                                      }}>
                                        {rules.aplica_todas_categorias ? (
                                          <>
                                            <CheckCircle2 size={13} style={{ color: '#10b981' }} />
                                            <span>Todo el catálogo</span>
                                          </>
                                        ) : (
                                          <>
                                            <Layers size={13} style={{ color: '#f59e0b' }} />
                                            <span>{rules.categorias_permitidas.length} categoría(s)</span>
                                          </>
                                        )}
                                      </div>
                                      <div style={{ fontSize: '0.72rem', color: customPricesCount > 0 ? 'var(--primary)' : '#94a3b8', fontWeight: customPricesCount > 0 ? '750' : '500' }}>
                                        {customPricesCount > 0 ? `${customPricesCount} regla(s) de categoría` : 'Sin reglas extra'}
                                      </div>
                                    </div>
                                  </td>

                                  {/* Col 5: Estado */}
                                  <td style={{ padding: '0.9rem 1rem' }}>
                                    <span style={{
                                      display: 'inline-flex',
                                      alignItems: 'center',
                                      gap: '0.35rem',
                                      padding: '0.25rem 0.65rem',
                                      borderRadius: '999px',
                                      fontSize: '0.72rem',
                                      fontWeight: '850',
                                      backgroundColor: pl.activo ? '#dcfce7' : '#fee2e2',
                                      color: pl.activo ? '#15803d' : '#991b1b',
                                      border: pl.activo ? '1px solid #bbf7d0' : '1px solid #fecaca'
                                    }}>
                                      <span style={{ width: 6, height: 6, borderRadius: '50%', backgroundColor: pl.activo ? '#16a34a' : '#ef4444' }}></span>
                                      {pl.activo ? 'Activa' : 'Inactiva'}
                                    </span>
                                  </td>

                                  {/* Col 6: Accesos Simples */}
                                  <td style={{ padding: '0.9rem 1.1rem', textAlign: 'right' }}>
                                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: '0.45rem' }}>
                                      {/* Acceso 1: Precios por Categoría */}
                                      <button
                                        onClick={() => setSelectedPriceListPricing(pl)}
                                        style={{
                                          padding: '0.42rem 0.85rem',
                                          borderRadius: '8px',
                                          backgroundColor: 'var(--primary)',
                                          color: 'white',
                                          border: 'none',
                                          fontWeight: '800',
                                          fontSize: '0.75rem',
                                          cursor: 'pointer',
                                          display: 'inline-flex',
                                          alignItems: 'center',
                                          gap: '0.35rem',
                                          boxShadow: '0 1px 2px rgba(0,0,0,0.06)',
                                          transition: 'all 0.15s ease'
                                        }}
                                        title="Configurar precios y descuentos por categoría"
                                      >
                                        <Layers size={13} />
                                        <span>Precios por Categoría</span>
                                      </button>

                                      {/* Acceso 2: Editar Reglas */}
                                      <button
                                        onClick={() => {
                                          const parsedRules = parsePriceListRules(pl);
                                          const existBody = priceListItems.find(item => item.price_list_id === pl.id && item.categoria?.toUpperCase() === 'BODY');
                                          const existTop = priceListItems.find(item => item.price_list_id === pl.id && item.categoria?.toUpperCase() === 'TOP');
                                          const existCropTop = priceListItems.find(item => item.price_list_id === pl.id && (item.categoria?.toUpperCase().includes('CROP') || item.categoria?.toUpperCase() === 'CROP TOP' || item.categoria?.toUpperCase() === 'CROP-TOP'));
                                          const bType = existBody?.tipo_descuento || parsedRules.body_discount_type || 'precio_fijo';
                                          const bVal = existBody ? String(existBody.valor_descuento) : (parsedRules.body_discount_val !== '' && parsedRules.body_discount_val !== undefined ? String(parsedRules.body_discount_val) : '');
                                          const tType = existTop?.tipo_descuento || parsedRules.top_discount_type || 'precio_fijo';
                                          const tVal = existTop ? String(existTop.valor_descuento) : (parsedRules.top_discount_val !== '' && parsedRules.top_discount_val !== undefined ? String(parsedRules.top_discount_val) : '');
                                          const ctType = existCropTop?.tipo_descuento || parsedRules.croptop_discount_type || 'precio_fijo';
                                          const ctVal = existCropTop ? String(existCropTop.valor_descuento) : (parsedRules.croptop_discount_val !== '' && parsedRules.croptop_discount_val !== undefined ? String(parsedRules.croptop_discount_val) : '');

                                          const extraRulesMap: Record<string, { type: string; val: string }> = {};
                                          priceListItems
                                            .filter(item => item.price_list_id === pl.id && item.categoria)
                                            .forEach(item => {
                                              const cName = String(item.categoria).trim();
                                              const cUp = cName.toUpperCase();
                                              if (cUp === 'BODY' || cUp === 'TOP' || cUp === 'CROP TOP' || cUp === 'CROP-TOP' || cUp.includes('CROP')) return;
                                              const savedVal =
                                                item.valor_descuento !== null && item.valor_descuento !== undefined && Number(item.valor_descuento) > 0
                                                  ? item.valor_descuento
                                                  : Number(item.precio) > 0
                                                    ? item.precio
                                                    : null;
                                              if (savedVal !== null) {
                                                extraRulesMap[cName] = {
                                                  type: item.tipo_descuento || 'precio_fijo',
                                                  val: String(savedVal)
                                                };
                                              }
                                            });

                                          setPriceListForm({
                                            id: pl.id,
                                            nombre: pl.nombre,
                                            descripcion: cleanPriceListDesc(parsedRules.userDesc),
                                            activo: pl.activo !== false,
                                            tipo_descuento_global: pl.tipo_descuento_global || 'porcentaje',
                                            valor_descuento_global: pl.valor_descuento_global !== null && pl.valor_descuento_global !== undefined ? String(pl.valor_descuento_global) : '',
                                            cantidad_minima: String(parsedRules.cantidad_minima || 1),
                                            aplica_todas_categorias: parsedRules.aplica_todas_categorias !== false,
                                            categorias_permitidas: parsedRules.categorias_permitidas || [],
                                            excepciones_productos: parsedRules.excepciones_productos || [],
                                            body_discount_type: bType,
                                            body_discount_val: bVal,
                                            top_discount_type: tType,
                                            top_discount_val: tVal,
                                            croptop_discount_type: ctType,
                                            croptop_discount_val: ctVal,
                                            extra_category_rules: extraRulesMap
                                          });
                                          setShowPriceListModal(true);
                                        }}
                                        title="Editar lista y reglas clave"
                                        style={{
                                          padding: '0.42rem 0.65rem',
                                          border: '1.5px solid #cbd5e1',
                                          borderRadius: '8px',
                                          backgroundColor: '#f8fafc',
                                          cursor: 'pointer',
                                          color: '#334155',
                                          display: 'inline-flex',
                                          alignItems: 'center',
                                          gap: '0.25rem',
                                          fontSize: '0.75rem',
                                          fontWeight: '750'
                                        }}
                                      >
                                        <Edit3 size={14} />
                                        <span>Editar</span>
                                      </button>

                                      {/* Acceso 3: Eliminar */}
                                      <button
                                        onClick={() => handleDeletePriceList(pl.id, pl.nombre)}
                                        title="Eliminar lista de precios"
                                        style={{
                                          padding: '0.42rem 0.55rem',
                                          border: '1.5px solid #fee2e2',
                                          borderRadius: '8px',
                                          backgroundColor: '#fff5f5',
                                          cursor: 'pointer',
                                          color: '#dc2626',
                                          display: 'inline-flex',
                                          alignItems: 'center',
                                          justifyContent: 'center'
                                        }}
                                      >
                                        <Trash2 size={14} />
                                      </button>
                                    </div>
                                  </td>
                                </tr>
                              );
                            })}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              ) : (
                /* Edit pricing items per list view */
                <div className="card" style={{ padding: 0, borderRadius: '16px', overflow: 'hidden', backgroundColor: 'white', border: '1px solid var(--border)' }}>
                  
                  {/* Top Filter and Mode Toolbar */}
                  <div style={{ padding: '1.25rem', borderBottom: '1px solid var(--border)', backgroundColor: '#f8fafc', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem' }}>
                      <div>
                        <h4 style={{ margin: 0, fontWeight: '900', color: '#0f172a' }}>Precios y Descuentos por Referencia, Producto & Categoría</h4>
                        <p style={{ margin: '0.25rem 0 0', fontSize: '0.78rem', color: '#64748b' }}>
                          Parametriza <strong>Precios Fijos Especiales ($)</strong> o <strong>Descuentos (% o $)</strong> por prenda/referencia individual o por categoría general.
                        </p>
                      </div>

                      {/* Mode Toggle Pills */}
                      <div style={{ display: 'flex', gap: '0.4rem', backgroundColor: '#e2e8f0', padding: '0.25rem', borderRadius: '10px' }}>
                        <button
                          type="button"
                          onClick={() => setPricingViewMode('products')}
                          style={{
                            padding: '0.45rem 0.85rem',
                            borderRadius: '8px',
                            border: 'none',
                            backgroundColor: pricingViewMode === 'products' ? '#ffffff' : 'transparent',
                            color: pricingViewMode === 'products' ? 'var(--primary)' : '#64748b',
                            fontWeight: pricingViewMode === 'products' ? '900' : '700',
                            fontSize: '0.78rem',
                            cursor: 'pointer',
                            display: 'flex',
                            alignItems: 'center',
                            gap: '0.35rem',
                            boxShadow: pricingViewMode === 'products' ? '0 2px 6px rgba(0,0,0,0.08)' : 'none'
                          }}
                        >
                          📦 Por Referencia & Producto ({products.length})
                        </button>
                        <button
                          type="button"
                          onClick={() => setPricingViewMode('categories')}
                          style={{
                            padding: '0.45rem 0.85rem',
                            borderRadius: '8px',
                            border: 'none',
                            backgroundColor: pricingViewMode === 'categories' ? '#ffffff' : 'transparent',
                            color: pricingViewMode === 'categories' ? 'var(--primary)' : '#64748b',
                            fontWeight: pricingViewMode === 'categories' ? '900' : '700',
                            fontSize: '0.78rem',
                            cursor: 'pointer',
                            display: 'flex',
                            alignItems: 'center',
                            gap: '0.35rem',
                            boxShadow: pricingViewMode === 'categories' ? '0 2px 6px rgba(0,0,0,0.08)' : 'none'
                          }}
                        >
                          🏷️ Categorías (Referencias Premium) ({getAllPremiumCategories(products, masterCategories).length})
                        </button>
                      </div>
                    </div>

                    {/* Search & Category Filter bar */}
                    <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap', alignItems: 'center' }}>
                      <div style={{ position: 'relative', flex: 1, minWidth: '240px' }}>
                        <Search size={16} style={{ position: 'absolute', left: '0.75rem', top: '50%', transform: 'translateY(-50%)', color: '#94a3b8' }} />
                        <input
                          type="text"
                          placeholder="Buscar por Referencia (ej: 0132), Producto o Categoría Premium..."
                          value={pricingSearch}
                          onChange={e => setPricingSearch(e.target.value)}
                          style={{
                            width: '100%',
                            padding: '0.55rem 0.85rem 0.55rem 2.25rem',
                            borderRadius: '8px',
                            border: '1.5px solid #cbd5e1',
                            fontSize: '0.82rem',
                            outline: 'none',
                            backgroundColor: 'white'
                          }}
                        />
                      </div>

                      <select
                        value={pricingCategoryFilter}
                        onChange={e => setPricingCategoryFilter(e.target.value)}
                        style={{
                          padding: '0.55rem 0.85rem',
                          borderRadius: '8px',
                          border: '1.5px solid #cbd5e1',
                          fontSize: '0.82rem',
                          fontWeight: '700',
                          backgroundColor: 'white',
                          color: '#334155'
                        }}
                      >
                        <option value="all">Todas las Categorías Premium</option>
                        {getAllPremiumCategories(products, masterCategories).map(cat => (
                          <option key={cat} value={cat}>{cat}</option>
                        ))}
                      </select>

                      <button
                        type="button"
                        onClick={() => {
                          if (pricingViewMode === 'products') {
                            const prodKeys = products.map(p => p.id);
                            handleBulkSaveCategoryDiscounts(selectedPriceListPricing.id, prodKeys);
                          } else {
                            const catKeys = getAllPremiumCategories(products, masterCategories);
                            handleBulkSaveCategoryDiscounts(selectedPriceListPricing.id, catKeys);
                          }
                        }}
                        className="btn btn-primary"
                        style={{ padding: '0.55rem 1rem', fontSize: '0.8rem', fontWeight: '850', display: 'flex', alignItems: 'center', gap: '0.4rem' }}
                      >
                        💾 Guardar Todo
                      </button>
                    </div>
                  </div>
                  
                  {/* === VIEW 1: POR REFERENCIA & PRODUCTO === */}
                  {pricingViewMode === 'products' ? (
                    <div style={{ overflowX: 'auto' }}>
                      <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.82rem' }}>
                        <thead>
                          <tr style={{ borderBottom: '2.5px solid var(--border)', textAlign: 'left', backgroundColor: '#f8fafc' }}>
                            <th style={{ padding: '0.85rem 1rem' }}>Referencia</th>
                            <th style={{ padding: '0.85rem 1rem' }}>Producto</th>
                            <th style={{ padding: '0.85rem 1rem' }}>Categoría Premium</th>
                            <th style={{ padding: '0.85rem 1rem' }}>Precio Base</th>
                            <th style={{ padding: '0.85rem 1rem' }}>Modalidad</th>
                            <th style={{ padding: '0.85rem 1rem' }}>Valor Regla</th>
                            <th style={{ padding: '0.85rem 1rem', textAlign: 'center' }}>Precio Final</th>
                            <th style={{ padding: '0.85rem 1rem', textAlign: 'center' }}>Acciones</th>
                          </tr>
                        </thead>
                        <tbody>
                          {products.filter(p => {
                            const sq = pricingSearch.trim().toLowerCase();
                            const prodCategory = getPremiumReferenceCategory(p);
                            const matchSearch = !sq || 
                              (p.codigo_referencia || '').toLowerCase().includes(sq) ||
                              (p.nombre_producto || '').toLowerCase().includes(sq) ||
                              prodCategory.toLowerCase().includes(sq);
                            const matchCat = pricingCategoryFilter === 'all' || prodCategory === pricingCategoryFilter;
                            return matchSearch && matchCat;
                          }).map((p) => {
                            const basePrice = Number(p.precio) || 35000;
                            const prodCategory = getPremiumReferenceCategory(p);
                            const inputKeyType = `${selectedPriceListPricing.id}_${p.id}_type`;
                            const inputKeyVal = `${selectedPriceListPricing.id}_${p.id}_val`;
                            
                            // Check specific product rule or category fallback
                            const existingProdRule = priceListItems.find(item => item.price_list_id === selectedPriceListPricing.id && (item.categoria === p.id || item.categoria === p.codigo_referencia));
                            const existingCatRule = priceListItems.find(item => item.price_list_id === selectedPriceListPricing.id && (item.categoria === prodCategory || (p.nombre_producto && item.categoria && p.nombre_producto.toLowerCase().includes(item.categoria.toLowerCase()))));
                            
                            const currentType = pricingInputs[inputKeyType] || (existingProdRule ? existingProdRule.tipo_descuento : 'porcentaje');
                            const currentValStr = pricingInputs[inputKeyVal] !== undefined 
                              ? pricingInputs[inputKeyVal] 
                              : (existingProdRule ? String(existingProdRule.valor_descuento) : '');

                            // Dynamic estimated price
                            let calculatedFinalPrice = basePrice;
                            const valNum = Number(currentValStr);
                            if (!isNaN(valNum) && valNum > 0) {
                              if (currentType === 'precio_fijo') calculatedFinalPrice = valNum;
                              else if (currentType === 'porcentaje') calculatedFinalPrice = Math.max(0, basePrice - (basePrice * (valNum / 100)));
                              else calculatedFinalPrice = Math.max(0, basePrice - valNum);
                            } else if (existingCatRule && existingCatRule.valor_descuento > 0) {
                              if (existingCatRule.tipo_descuento === 'precio_fijo') calculatedFinalPrice = Number(existingCatRule.valor_descuento);
                              else if (existingCatRule.tipo_descuento === 'porcentaje') calculatedFinalPrice = Math.max(0, basePrice - (basePrice * (Number(existingCatRule.valor_descuento) / 100)));
                              else calculatedFinalPrice = Math.max(0, basePrice - Number(existingCatRule.valor_descuento));
                            } else if (selectedPriceListPricing.valor_descuento_global > 0) {
                              if (selectedPriceListPricing.tipo_descuento_global === 'porcentaje') calculatedFinalPrice = Math.max(0, basePrice - (basePrice * (Number(selectedPriceListPricing.valor_descuento_global) / 100)));
                              else calculatedFinalPrice = Math.max(0, basePrice - Number(selectedPriceListPricing.valor_descuento_global));
                            }

                            return (
                              <tr key={p.id} style={{ borderBottom: '1px solid var(--border)' }}>
                                <td style={{ padding: '0.85rem 1rem' }}>
                                  <span style={{
                                    padding: '0.25rem 0.5rem',
                                    borderRadius: '6px',
                                    backgroundColor: '#f1f5f9',
                                    border: '1px solid #cbd5e1',
                                    fontWeight: '900',
                                    color: '#0f172a',
                                    fontFamily: 'monospace',
                                    fontSize: '0.78rem'
                                  }}>
                                    {p.codigo_referencia || '—'}
                                  </span>
                                </td>
                                <td style={{ padding: '0.85rem 1rem' }}>
                                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                                    {p.imagen_url ? (
                                      <img src={p.imagen_url} alt={p.nombre_producto} style={{ width: '32px', height: '32px', borderRadius: '6px', objectFit: 'cover' }} />
                                    ) : (
                                      <div style={{ width: '32px', height: '32px', borderRadius: '6px', backgroundColor: '#f1f5f9', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                                        <Shirt size={16} style={{ color: '#94a3b8' }} />
                                      </div>
                                    )}
                                    <span style={{ fontWeight: '800', color: '#1e293b' }}>{p.nombre_producto}</span>
                                  </div>
                                </td>
                                <td style={{ padding: '0.85rem 1rem' }}>
                                  <span style={{
                                    padding: '0.2rem 0.5rem',
                                    borderRadius: '12px',
                                    fontSize: '0.72rem',
                                    fontWeight: '750',
                                    backgroundColor: '#eff6ff',
                                    color: '#1d4ed8'
                                  }}>
                                    {prodCategory}
                                  </span>
                                </td>
                                <td style={{ padding: '0.85rem 1rem', fontWeight: '800', color: '#64748b', fontFamily: 'monospace' }}>
                                  ${basePrice.toLocaleString('es-CO')}
                                </td>
                                <td style={{ padding: '0.85rem 1rem' }}>
                                  <select
                                    value={currentType}
                                    onChange={e => setPricingInputs({ ...pricingInputs, [inputKeyType]: e.target.value })}
                                    style={{
                                      padding: '0.4rem 0.6rem',
                                      borderRadius: '6px',
                                      border: '1px solid var(--border)',
                                      fontSize: '0.78rem',
                                      fontWeight: '700',
                                      width: '185px',
                                      backgroundColor: 'white'
                                    }}
                                  >
                                    <option value="porcentaje">Porcentaje de Descuento (%)</option>
                                    <option value="valor">Monto Fijo a Descontar ($)</option>
                                    <option value="precio_fijo">Precio Final Fijo Especial ($)</option>
                                  </select>
                                </td>
                                <td style={{ padding: '0.85rem 1rem' }}>
                                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                                    <input
                                      type="number"
                                      placeholder={currentType === 'porcentaje' ? 'Ej: 15' : currentType === 'precio_fijo' ? 'Ej: 28000' : 'Ej: 5000'}
                                      value={currentValStr}
                                      onChange={e => setPricingInputs({ ...pricingInputs, [inputKeyVal]: e.target.value })}
                                      style={{
                                        padding: '0.4rem 0.6rem',
                                        borderRadius: '6px',
                                        border: '1px solid var(--border)',
                                        fontSize: '0.82rem',
                                        width: '110px',
                                        fontWeight: '800'
                                      }}
                                    />
                                    <span style={{ fontSize: '0.7rem', color: '#64748b', fontWeight: '700' }}>
                                      {currentType === 'porcentaje' ? '%' : '$'}
                                    </span>
                                  </div>
                                </td>
                                <td style={{ padding: '0.85rem 1rem', textAlign: 'center' }}>
                                  <span style={{
                                    padding: '0.25rem 0.6rem',
                                    borderRadius: '6px',
                                    fontSize: '0.78rem',
                                    fontWeight: '950',
                                    fontFamily: 'monospace',
                                    backgroundColor: calculatedFinalPrice !== basePrice ? '#ecfdf5' : '#f8fafc',
                                    color: calculatedFinalPrice !== basePrice ? '#059669' : '#64748b',
                                    border: `1px solid ${calculatedFinalPrice !== basePrice ? '#a7f3d0' : '#e2e8f0'}`
                                  }}>
                                    ${calculatedFinalPrice.toLocaleString('es-CO')}
                                  </span>
                                </td>
                                <td style={{ padding: '0.85rem 1rem', textAlign: 'center' }}>
                                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.4rem' }}>
                                    <button
                                      onClick={() => handleUpdateCategoryDiscount(selectedPriceListPricing.id, p.id, currentType, currentValStr || '0')}
                                      style={{
                                        padding: '0.35rem 0.75rem',
                                        borderRadius: '6px',
                                        backgroundColor: '#10b981',
                                        color: 'white',
                                        border: 'none',
                                        fontWeight: '850',
                                        fontSize: '0.72rem',
                                        cursor: 'pointer'
                                      }}
                                    >
                                      Guardar
                                    </button>
                                    {existingProdRule && (
                                      <button
                                        onClick={() => {
                                          setPricingInputs({ ...pricingInputs, [inputKeyVal]: '' });
                                          handleUpdateCategoryDiscount(selectedPriceListPricing.id, p.id, currentType, '0');
                                        }}
                                        style={{
                                          padding: '0.35rem 0.55rem',
                                          borderRadius: '6px',
                                          backgroundColor: '#fee2e2',
                                          color: '#dc2626',
                                          border: 'none',
                                          fontWeight: '800',
                                          fontSize: '0.7rem',
                                          cursor: 'pointer'
                                        }}
                                        title="Quitar regla individual para este producto"
                                      >
                                        Quitar
                                      </button>
                                    )}
                                  </div>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  ) : (
                    /* === VIEW 2: POR CATEGORÍA GENERAL === */
                    <div style={{ overflowX: 'auto' }}>
                      <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.85rem' }}>
                        <thead>
                          <tr style={{ borderBottom: '2.5px solid var(--border)', textAlign: 'left', backgroundColor: '#f8fafc' }}>
                            <th style={{ padding: '1rem' }}>Categoría (Referencia Premium)</th>
                            <th style={{ padding: '1rem' }}>Prendas Asociadas</th>
                            <th style={{ padding: '1rem' }}>Modalidad de Precio / Descuento</th>
                            <th style={{ padding: '1rem' }}>Valor a Aplicar</th>
                            <th style={{ padding: '1rem', textAlign: 'center' }}>Acciones</th>
                          </tr>
                        </thead>
                        <tbody>
                          {getAllPremiumCategories(products, masterCategories).filter(catName => {
                            const sq = pricingSearch.trim().toLowerCase();
                            return !sq || catName.toLowerCase().includes(sq);
                          }).map((catName) => {
                            const cat = catName;
                            const inputKeyType = `${selectedPriceListPricing.id}_${cat}_type`;
                            const inputKeyVal = `${selectedPriceListPricing.id}_${cat}_val`;
                            const catProductsCount = products.filter(p => getPremiumReferenceCategory(p) === cat || (p.nombre_producto && p.nombre_producto.toLowerCase().includes(cat.toLowerCase()))).length;
                            
                            const existing = priceListItems.find(item => item.price_list_id === selectedPriceListPricing.id && item.categoria === cat);
                            const currentType = pricingInputs[inputKeyType] || (existing ? existing.tipo_descuento : 'porcentaje');
                            const currentVal = pricingInputs[inputKeyVal] !== undefined ? pricingInputs[inputKeyVal] : (existing ? existing.valor_descuento : '');
                            
                            return (
                              <tr key={cat} style={{ borderBottom: '1px solid var(--border)' }}>
                                <td style={{ padding: '1rem', fontWeight: '850', color: 'var(--primary)' }}>
                                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                                    <Shirt size={16} style={{ opacity: 0.7 }} />
                                    <span>{cat}</span>
                                  </div>
                                </td>
                                <td style={{ padding: '1rem', color: '#64748b', fontWeight: '750' }}>
                                  {catProductsCount} producto(s) en catálogo
                                </td>
                                <td style={{ padding: '1rem' }}>
                                  <select
                                    value={currentType}
                                    onChange={e => setPricingInputs({ ...pricingInputs, [inputKeyType]: e.target.value })}
                                    style={{
                                      padding: '0.45rem 0.75rem',
                                      borderRadius: '8px',
                                      border: '1.5px solid var(--border)',
                                      fontSize: '0.85rem',
                                      fontWeight: '700',
                                      width: '210px',
                                      backgroundColor: 'white'
                                    }}
                                  >
                                    <option value="porcentaje">Porcentaje de Descuento (%)</option>
                                    <option value="valor">Monto Fijo a Descontar ($)</option>
                                    <option value="precio_fijo">Precio Final Fijo Especial ($)</option>
                                  </select>
                                </td>
                                <td style={{ padding: '1rem' }}>
                                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                                    <input
                                      type="number"
                                      placeholder={currentType === 'porcentaje' ? 'Ej: 15 (para 15% off)' : currentType === 'precio_fijo' ? 'Ej: 28000 (precio fijo)' : 'Ej: 5000'}
                                      value={currentVal}
                                      onChange={e => setPricingInputs({ ...pricingInputs, [inputKeyVal]: e.target.value })}
                                      style={{
                                        padding: '0.45rem 0.75rem',
                                        borderRadius: '8px',
                                        border: '1.5px solid var(--border)',
                                        fontSize: '0.85rem',
                                        width: '160px',
                                        fontWeight: '800'
                                      }}
                                    />
                                    <span style={{ fontSize: '0.75rem', color: '#64748b', fontWeight: '750' }}>
                                      {currentType === 'porcentaje' ? '%' : 'COP'}
                                    </span>
                                  </div>
                                </td>
                                <td style={{ padding: '1rem', textAlign: 'center' }}>
                                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.5rem' }}>
                                    <button
                                      onClick={() => handleUpdateCategoryDiscount(selectedPriceListPricing.id, cat, currentType, currentVal ? currentVal.toString() : '0')}
                                      style={{
                                        padding: '0.45rem 0.95rem',
                                        borderRadius: '8px',
                                        backgroundColor: '#10b981',
                                        color: 'white',
                                        border: 'none',
                                        fontWeight: '850',
                                        fontSize: '0.78rem',
                                        cursor: 'pointer'
                                      }}
                                    >
                                      Guardar
                                    </button>
                                    {existing && (
                                      <button
                                        onClick={() => {
                                          setPricingInputs({ ...pricingInputs, [inputKeyVal]: '' });
                                          handleUpdateCategoryDiscount(selectedPriceListPricing.id, cat, currentType, '0');
                                        }}
                                        style={{
                                          padding: '0.45rem 0.65rem',
                                          borderRadius: '8px',
                                          backgroundColor: '#fee2e2',
                                          color: '#dc2626',
                                          border: 'none',
                                          fontWeight: '800',
                                          fontSize: '0.72rem',
                                          cursor: 'pointer'
                                        }}
                                        title="Quitar regla para esta categoría"
                                      >
                                        Quitar
                                      </button>
                                    )}
                                  </div>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}

                </div>
              )}

            </div>
          )}

          {/* REGISTERS TAB */}
          {activeTab === 'registers' && (
            <div className="card" style={{ padding: 0, borderRadius: '16px', overflow: 'hidden', backgroundColor: 'white', border: '1px solid var(--border)' }}>
              <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.85rem' }}>
                  <thead>
                    <tr style={{ borderBottom: '2.5px solid var(--border)', textAlign: 'left', backgroundColor: '#f8fafc' }}>
                      <th style={{ padding: '1rem' }}>Código Caja</th>
                      <th style={{ padding: '1rem' }}>Tienda / Sucursal</th>
                      <th style={{ padding: '1rem' }}>Estado Actual</th>
                      <th style={{ padding: '1rem', textAlign: 'center' }}>Acciones</th>
                    </tr>
                  </thead>
                  <tbody>
                    {registers.map((r) => (
                      <tr key={r.id} style={{ borderBottom: '1px solid var(--border)' }}>
                        <td style={{ padding: '1rem', fontWeight: '800' }}>{r.codigo_caja}</td>
                        <td style={{ padding: '1rem' }}>{r.stores?.nombre || '—'}</td>
                        <td style={{ padding: '1rem' }}>
                          <span style={{
                            padding: '0.25rem 0.5rem',
                            borderRadius: '12px',
                            fontSize: '0.75rem',
                            fontWeight: '700',
                            backgroundColor: r.estado === 'abierta' ? '#dcfce7' : '#f1f5f9',
                            color: r.estado === 'abierta' ? '#166534' : '#475569'
                          }}>{r.estado.toUpperCase()}</span>
                        </td>
                        <td style={{ padding: '1rem', textAlign: 'center' }}>
                          <button
                            onClick={() => {
                              setRegisterForm(r);
                              setShowRegisterModal(true);
                            }}
                            style={{ border: 'none', backgroundColor: 'transparent', cursor: 'pointer', color: '#475569' }}
                          >
                            <Edit3 size={16} />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* SESSIONS TAB */}
          {activeTab === 'sessions' && (
            <div className="card" style={{ padding: 0, borderRadius: '16px', overflow: 'hidden', backgroundColor: 'white', border: '1px solid var(--border)' }}>
              <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.85rem' }}>
                  <thead>
                    <tr style={{ borderBottom: '2.5px solid var(--border)', textAlign: 'left', backgroundColor: '#f8fafc' }}>
                      <th style={{ padding: '1rem' }}>Apertura</th>
                      <th style={{ padding: '1rem' }}>Sucursal / Caja</th>
                      <th style={{ padding: '1rem' }}>Cajero</th>
                      <th style={{ padding: '1rem' }}>Base Apertura</th>
                      <th style={{ padding: '1rem' }}>Cierre Esperado</th>
                      <th style={{ padding: '1rem' }}>Cierre Real</th>
                      <th style={{ padding: '1rem' }}>Diferencia / Arqueo</th>
                      <th style={{ padding: '1rem' }}>Estado</th>
                    </tr>
                  </thead>
                  <tbody>
                    {sessions.map((s) => (
                      <tr key={s.id} style={{ borderBottom: '1px solid var(--border)' }}>
                        <td style={{ padding: '1rem' }}>
                          {new Date(s.fecha_apertura).toLocaleString('es-CO')}
                        </td>
                        <td style={{ padding: '1rem', fontWeight: '750' }}>
                          {s.pos_registers?.stores?.nombre} - <span style={{ color: 'var(--primary)' }}>{s.pos_registers?.codigo_caja}</span>
                        </td>
                        <td style={{ padding: '1rem' }}>{s.usuario_apertura}</td>
                        <td style={{ padding: '1rem' }}>${s.monto_apertura.toLocaleString('es-CO')}</td>
                        <td style={{ padding: '1rem' }}>
                          {s.monto_cierre_esperado !== null ? `$${s.monto_cierre_esperado.toLocaleString('es-CO')}` : '—'}
                        </td>
                        <td style={{ padding: '1rem' }}>
                          {s.monto_cierre_real !== null ? `$${s.monto_cierre_real.toLocaleString('es-CO')}` : '—'}
                        </td>
                        <td style={{ padding: '1rem', fontWeight: '800' }}>
                          {s.diferencia !== null ? (
                            <span style={{ color: s.diferencia === 0 ? '#166534' : '#991b1b' }}>
                              {s.diferencia > 0 ? `+` : ''}${s.diferencia.toLocaleString('es-CO')}
                            </span>
                          ) : '—'}
                        </td>
                        <td style={{ padding: '1rem' }}>
                          <span style={{
                            padding: '0.25rem 0.5rem',
                            borderRadius: '12px',
                            fontSize: '0.75rem',
                            fontWeight: '700',
                            backgroundColor: s.estado === 'abierta' ? '#dcfce7' : '#f1f5f9',
                            color: s.estado === 'abierta' ? '#166534' : '#475569'
                          }}>{s.estado.toUpperCase()}</span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* PROMOTIONS TAB */}
          {activeTab === 'promotions' && (
            <div className="card" style={{ padding: 0, borderRadius: '16px', overflow: 'hidden', backgroundColor: 'white', border: '1px solid var(--border)' }}>
              <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.85rem' }}>
                  <thead>
                    <tr style={{ borderBottom: '2.5px solid var(--border)', textAlign: 'left', backgroundColor: '#f8fafc' }}>
                      <th style={{ padding: '1rem' }}>Nombre Promoción</th>
                      <th style={{ padding: '1rem' }}>Tipo</th>
                      <th style={{ padding: '1rem' }}>Valor Descuento</th>
                      <th style={{ padding: '1rem' }}>Vigencia</th>
                      <th style={{ padding: '1rem' }}>Estado</th>
                      <th style={{ padding: '1rem', textAlign: 'center' }}>Acciones</th>
                    </tr>
                  </thead>
                  <tbody>
                    {promotions.map((p) => (
                      <tr key={p.id} style={{ borderBottom: '1px solid var(--border)' }}>
                        <td style={{ padding: '1rem', fontWeight: '800' }}>{p.nombre}</td>
                        <td style={{ padding: '1rem' }}>{p.tipo}</td>
                        <td style={{ padding: '1rem', fontWeight: '750', color: 'var(--primary)' }}>
                          {p.tipo === 'Porcentaje' ? `${p.valor}%` : `$${p.valor.toLocaleString('es-CO')}`}
                        </td>
                        <td style={{ padding: '1rem', fontSize: '0.8rem' }}>
                          {p.fecha_inicio ? new Date(p.fecha_inicio).toLocaleDateString() : '—'} a {p.fecha_fin ? new Date(p.fecha_fin).toLocaleDateString() : '—'}
                        </td>
                        <td style={{ padding: '1rem' }}>
                          <span style={{
                            padding: '0.25rem 0.5rem',
                            borderRadius: '12px',
                            fontSize: '0.75rem',
                            fontWeight: '700',
                            backgroundColor: p.activo ? '#dcfce7' : '#fee2e2',
                            color: p.activo ? '#166534' : '#991b1b'
                          }}>{p.activo ? 'Activa' : 'Inactiva'}</span>
                        </td>
                        <td style={{ padding: '1rem', textAlign: 'center' }}>
                          <button
                            onClick={() => {
                              setPromoForm({
                                ...p,
                                fecha_inicio: p.fecha_inicio ? p.fecha_inicio.substring(0, 10) : '',
                                fecha_fin: p.fecha_fin ? p.fecha_fin.substring(0, 10) : ''
                              });
                              setShowPromoModal(true);
                            }}
                            style={{ border: 'none', backgroundColor: 'transparent', cursor: 'pointer', color: '#475569' }}
                          >
                            <Edit3 size={16} />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* INVENTORY MONITORING TAB */}
          {activeTab === 'inventory_monitoring' && (() => {
            const sQuery = invSearchQuery.trim().toLowerCase();
            const filteredInv = storeInventory.filter((item) => {
              // Store filter
              if (invStoreFilter !== 'all') {
                const matchedStore = stores.find(st => st.id === invStoreFilter);
                if (matchedStore) {
                  if (item.warehouse_id !== matchedStore.bodega_asociada_id) return false;
                } else if (item.warehouse_id !== invStoreFilter) {
                  return false;
                }
              }

              // Search query filter
              if (sQuery) {
                const pName = (item.products?.nombre_producto || '').toLowerCase();
                const pRef = (item.products?.codigo_referencia || '').toLowerCase();
                const cName = (item.colors?.nombre_color || '').toLowerCase();
                const cCode = (item.colors?.codigo_color || '').toLowerCase();
                const sCode = (item.sizes?.codigo_talla || '').toLowerCase();
                const sName = (item.sizes?.nombre_talla || '').toLowerCase();
                const whName = (item.warehouses?.nombre_bodega || '').toLowerCase();
                const matches = pName.includes(sQuery) || pRef.includes(sQuery) || cName.includes(sQuery) || cCode.includes(sQuery) || sCode.includes(sQuery) || sName.includes(sQuery) || whName.includes(sQuery);
                if (!matches) return false;
              }

              return true;
            });

            const totalUnits = filteredInv.reduce((sum, item) => sum + (Number(item.cantidad_disponible) || 0), 0);
            const distinctProducts = new Set(filteredInv.map(item => item.product_id)).size;
            const lowStockCount = filteredInv.filter(item => Number(item.cantidad_disponible) <= 5).length;
            const pageSize = 20;
            const totalPages = Math.ceil(filteredInv.length / pageSize);
            const paginatedInv = filteredInv.slice(invPage * pageSize, (invPage + 1) * pageSize);

            return (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
                
                {/* KPI Summary Cards */}
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '1rem' }}>
                  <div className="card" style={{ padding: '1.25rem', backgroundColor: '#f0fdf4', border: '1px solid #bbf7d0', borderRadius: '14px' }}>
                    <span style={{ fontSize: '0.72rem', fontWeight: '800', color: '#166534', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Unidades Disponibles</span>
                    <span style={{ display: 'block', fontSize: '1.6rem', fontWeight: '950', color: '#14532d', marginTop: '0.25rem' }}>
                      {totalUnits.toLocaleString('es-CO')} <span style={{ fontSize: '0.9rem', fontWeight: '700' }}>uds</span>
                    </span>
                  </div>

                  <div className="card" style={{ padding: '1.25rem', backgroundColor: '#f0f9ff', border: '1px solid #bae6fd', borderRadius: '14px' }}>
                    <span style={{ fontSize: '0.72rem', fontWeight: '800', color: '#0369a1', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Referencias con Stock</span>
                    <span style={{ display: 'block', fontSize: '1.6rem', fontWeight: '950', color: '#0c4a6e', marginTop: '0.25rem' }}>
                      {distinctProducts} <span style={{ fontSize: '0.9rem', fontWeight: '700' }}>productos</span>
                    </span>
                  </div>

                  <div className="card" style={{ padding: '1.25rem', backgroundColor: '#fff7ed', border: '1px solid #fed7aa', borderRadius: '14px' }}>
                    <span style={{ fontSize: '0.72rem', fontWeight: '800', color: '#c2410c', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Variantes con Bajo Stock (≤ 5)</span>
                    <span style={{ display: 'block', fontSize: '1.6rem', fontWeight: '950', color: '#9a3412', marginTop: '0.25rem' }}>
                      {lowStockCount} <span style={{ fontSize: '0.9rem', fontWeight: '700' }}>variantes</span>
                    </span>
                  </div>

                  <div className="card" style={{ padding: '1.25rem', backgroundColor: '#faf5ff', border: '1px solid #e9d5ff', borderRadius: '14px' }}>
                    <span style={{ fontSize: '0.72rem', fontWeight: '800', color: '#7e22ce', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Total Registros SKU</span>
                    <span style={{ display: 'block', fontSize: '1.6rem', fontWeight: '950', color: '#581c87', marginTop: '0.25rem' }}>
                      {filteredInv.length} <span style={{ fontSize: '0.9rem', fontWeight: '700' }}>ítems</span>
                    </span>
                  </div>
                </div>

                {/* Filter and Search Controls */}
                <div className="card" style={{ padding: '1.25rem', display: 'flex', flexWrap: 'wrap', gap: '1rem', alignItems: 'center', justifyContent: 'space-between', borderRadius: '14px', border: '1px solid var(--border)' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', flex: 1, minWidth: '280px' }}>
                    <div style={{ position: 'relative', flex: 1 }}>
                      <Search size={16} style={{ position: 'absolute', left: '0.85rem', top: '50%', transform: 'translateY(-50%)', color: '#94a3b8' }} />
                      <input
                        type="text"
                        placeholder="Buscar por referencia, nombre, color o talla..."
                        value={invSearchQuery}
                        onChange={(e) => { setInvSearchQuery(e.target.value); setInvPage(0); }}
                        style={{
                          width: '100%',
                          padding: '0.65rem 1rem 0.65rem 2.4rem',
                          borderRadius: '10px',
                          border: '1.5px solid var(--border)',
                          fontSize: '0.85rem',
                          outline: 'none'
                        }}
                      />
                    </div>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                    <label style={{ fontSize: '0.8rem', fontWeight: '800', color: '#64748b' }}>Tienda / Bodega:</label>
                    <select
                      value={invStoreFilter}
                      onChange={(e) => { setInvStoreFilter(e.target.value); setInvPage(0); }}
                      style={{
                        padding: '0.65rem 1rem',
                        borderRadius: '10px',
                        border: '1.5px solid var(--border)',
                        fontSize: '0.85rem',
                        fontWeight: '700',
                        backgroundColor: '#ffffff',
                        outline: 'none',
                        cursor: 'pointer'
                      }}
                    >
                      <option value="all">Todas las tiendas ({stores.length})</option>
                      {stores.map(st => (
                        <option key={st.id} value={st.id}>
                          {st.nombre} {st.warehouses?.nombre_bodega ? `(${st.warehouses.nombre_bodega})` : ''}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Stock Table */}
                <div className="card" style={{ padding: 0, borderRadius: '16px', overflow: 'hidden', backgroundColor: 'white', border: '1px solid var(--border)' }}>
                  <div style={{ overflowX: 'auto' }}>
                    <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.85rem' }}>
                      <thead>
                        <tr style={{ borderBottom: '2.5px solid var(--border)', textAlign: 'left', backgroundColor: '#f8fafc' }}>
                          <th style={{ padding: '1rem' }}>Sucursal / Bodega</th>
                          <th style={{ padding: '1rem' }}>Producto</th>
                          <th style={{ padding: '1rem' }}>Referencia</th>
                          <th style={{ padding: '1rem' }}>Color</th>
                          <th style={{ padding: '1rem' }}>Talla</th>
                          <th style={{ padding: '1rem', textAlign: 'right' }}>Stock Disponible</th>
                        </tr>
                      </thead>
                      <tbody>
                        {paginatedInv.map((item) => {
                          const matchedStore = stores.find(st => st.bodega_asociada_id === item.warehouse_id);
                          const storeLabel = matchedStore?.nombre || item.warehouses?.nombre_bodega || 'Bodega';
                          const isLow = Number(item.cantidad_disponible) <= 5;

                          return (
                            <tr key={item.id} style={{ borderBottom: '1px solid var(--border)', transition: 'background 0.15s' }}>
                              <td style={{ padding: '1rem' }}>
                                <div style={{ display: 'flex', flexDirection: 'column' }}>
                                  <span style={{ fontWeight: '850', color: '#0f172a' }}>{storeLabel}</span>
                                  <span style={{ fontSize: '0.72rem', color: '#64748b' }}>{item.warehouses?.nombre_bodega || 'Bodega'}</span>
                                </div>
                              </td>
                              <td style={{ padding: '1rem' }}>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                                  {item.products?.imagen_url ? (
                                    <img src={item.products.imagen_url} alt="" style={{ width: '36px', height: '36px', borderRadius: '8px', objectFit: 'cover', border: '1px solid #e2e8f0' }} />
                                  ) : (
                                    <div style={{ width: '36px', height: '36px', borderRadius: '8px', backgroundColor: '#f1f5f9', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#94a3b8' }}>
                                      <Shirt size={18} />
                                    </div>
                                  )}
                                  <span style={{ fontWeight: '800', color: '#0f172a' }}>{item.products?.nombre_producto || 'Sin nombre'}</span>
                                </div>
                              </td>
                              <td style={{ padding: '1rem', fontWeight: '900', color: 'var(--primary)' }}>
                                {item.products?.codigo_referencia || '—'}
                              </td>
                              <td style={{ padding: '1rem' }}>
                                <span style={{
                                  backgroundColor: '#f1f5f9',
                                  color: '#334155',
                                  padding: '0.2rem 0.6rem',
                                  borderRadius: '6px',
                                  fontWeight: '750',
                                  fontSize: '0.78rem'
                                }}>
                                  {item.colors?.nombre_color || '—'}
                                </span>
                              </td>
                              <td style={{ padding: '1rem' }}>
                                <span style={{
                                  backgroundColor: '#f8fafc',
                                  border: '1px solid #e2e8f0',
                                  color: '#0f172a',
                                  padding: '0.2rem 0.5rem',
                                  borderRadius: '6px',
                                  fontWeight: '800',
                                  fontSize: '0.8rem'
                                }}>
                                  {item.sizes?.codigo_talla || item.sizes?.nombre_talla || '—'}
                                </span>
                              </td>
                              <td style={{ padding: '1rem', textAlign: 'right' }}>
                                <span style={{
                                  backgroundColor: isLow ? '#fef2f2' : '#ecfdf5',
                                  color: isLow ? '#dc2626' : '#059669',
                                  border: `1px solid ${isLow ? '#fecaca' : '#a7f3d0'}`,
                                  padding: '0.35rem 0.75rem',
                                  borderRadius: '8px',
                                  fontWeight: '900',
                                  fontSize: '0.88rem'
                                }}>
                                  {item.cantidad_disponible} uds
                                </span>
                              </td>
                            </tr>
                          );
                        })}
                        {paginatedInv.length === 0 && (
                          <tr>
                            <td colSpan={6} style={{ padding: '3rem', textAlign: 'center', color: '#94a3b8' }}>
                              <Package size={36} style={{ margin: '0 auto 0.5rem', opacity: 0.5 }} />
                              <p style={{ margin: 0, fontWeight: '700' }}>No se encontraron prendas en el inventario con los filtros seleccionados.</p>
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>

                  {/* Pagination Controls */}
                  {totalPages > 1 && (
                    <div style={{ padding: '1rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderTop: '1px solid var(--border)', backgroundColor: '#f8fafc' }}>
                      <span style={{ fontSize: '0.8rem', color: '#64748b', fontWeight: '700' }}>
                        Mostrando {invPage * pageSize + 1} - {Math.min((invPage + 1) * pageSize, filteredInv.length)} de {filteredInv.length} registros
                      </span>
                      <div style={{ display: 'flex', gap: '0.5rem' }}>
                        <button
                          onClick={() => setInvPage(p => Math.max(0, p - 1))}
                          disabled={invPage === 0}
                          className="btn"
                          style={{ padding: '0.4rem 0.8rem', fontSize: '0.8rem', fontWeight: '750', backgroundColor: invPage === 0 ? '#e2e8f0' : '#ffffff', cursor: invPage === 0 ? 'not-allowed' : 'pointer' }}
                        >
                          Anterior
                        </button>
                        <span style={{ display: 'flex', alignItems: 'center', padding: '0 0.5rem', fontSize: '0.8rem', fontWeight: '800', color: '#334155' }}>
                          Página {invPage + 1} de {totalPages}
                        </span>
                        <button
                          onClick={() => setInvPage(p => p + 1)}
                          disabled={invPage + 1 >= totalPages}
                          className="btn"
                          style={{ padding: '0.4rem 0.8rem', fontSize: '0.8rem', fontWeight: '750', backgroundColor: invPage + 1 >= totalPages ? '#e2e8f0' : '#ffffff', cursor: invPage + 1 >= totalPages ? 'not-allowed' : 'pointer' }}
                        >
                          Siguiente
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            );
          })()}

          {/* SALES BILLING AND MASSIVE ERP INVOICING TAB */}
          {activeTab === 'customers' && (
            <PosCustomersModule supabase={supabase} />
          )}

          {activeTab === 'sales_billing' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '2rem' }}>
              {/* Selector de Modo: Reporte Detallado de Ventas POS vs Facturación Electrónica Masiva SIIGO */}
              <div style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                flexWrap: 'wrap',
                gap: '1rem',
                backgroundColor: '#ffffff',
                padding: '0.85rem 1.25rem',
                borderRadius: '16px',
                border: '1px solid #e2e8f0',
                boxShadow: '0 2px 8px rgba(0,0,0,0.02)'
              }}>
                <div style={{ display: 'flex', gap: '0.5rem' }}>
                  <button
                    type="button"
                    onClick={() => setBillingSubTab('reportes')}
                    style={{
                      padding: '0.6rem 1.15rem',
                      borderRadius: '10px',
                      border: 'none',
                      fontWeight: '950',
                      fontSize: '0.82rem',
                      backgroundColor: billingSubTab === 'reportes' ? '#80082E' : '#f1f5f9',
                      color: billingSubTab === 'reportes' ? '#ffffff' : '#475569',
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '0.5rem',
                      boxShadow: billingSubTab === 'reportes' ? '0 2px 8px rgba(128,8,46,0.25)' : 'none',
                      transition: 'all 0.2s'
                    }}
                  >
                    <span>📊 Reporte y Control de Ventas POS</span>
                    <span style={{ fontSize: '0.7rem', padding: '0.15rem 0.45rem', borderRadius: '6px', backgroundColor: billingSubTab === 'reportes' ? 'rgba(255,255,255,0.25)' : '#e2e8f0' }}>
                      Excel + PDF
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setBillingSubTab('siigo_masiva')}
                    style={{
                      padding: '0.6rem 1.15rem',
                      borderRadius: '10px',
                      border: 'none',
                      fontWeight: '950',
                      fontSize: '0.82rem',
                      backgroundColor: billingSubTab === 'siigo_masiva' ? '#1e3a8a' : '#f1f5f9',
                      color: billingSubTab === 'siigo_masiva' ? '#ffffff' : '#475569',
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '0.5rem',
                      boxShadow: billingSubTab === 'siigo_masiva' ? '0 2px 8px rgba(30,58,138,0.25)' : 'none',
                      transition: 'all 0.2s'
                    }}
                  >
                    <span>⚡ Facturación Electrónica Masiva ALEGRA</span>
                    <span style={{ fontSize: '0.7rem', padding: '0.15rem 0.45rem', borderRadius: '6px', backgroundColor: billingSubTab === 'siigo_masiva' ? 'rgba(255,255,255,0.25)' : '#e2e8f0' }}>
                      DIAN ERP
                    </span>
                  </button>
                </div>

                <div style={{ fontSize: '0.75rem', color: '#64748b', fontWeight: '750' }}>
                  Sucursales registradas: <strong>{stores.length}</strong>
                </div>
              </div>

              {/* VISTA 1: REPORTE OFICIAL POS (IDÉNTICO AL POS CON SELECCIÓN DE TIENDA, CSV Y PDF MASTER) */}
              {billingSubTab === 'reportes' && (
                <div style={{ backgroundColor: '#ffffff', borderRadius: '16px', border: '1px solid #e2e8f0', padding: '1.25rem', boxShadow: '0 4px 12px rgba(0,0,0,0.02)' }}>
                  <POSReportsManager
                    salesLogs={salesList}
                    stores={stores}
                    managerShifts={shifts}
                    shiftsPage={0}
                    setShiftsPage={() => {}}
                    onRefreshSales={fetchData}
                    supabase={supabase}
                    title="Control y Discriminación de Ventas por Sucursal"
                    isStoreAdminView={true}
                  />
                </div>
              )}

              {/* VISTA 2: FACTURACIÓN ELECTRÓNICA MASIVA ALEGRA */}
              {billingSubTab === 'siigo_masiva' && (
                <AlegraStoreBillingModule
                  salesList={salesList}
                  stores={stores}
                  supabase={supabase}
                  onRefreshSales={fetchData}
                  onLoadMoreSales={loadMoreSales}
                  loadingMoreSales={loadingMoreSales}
                  hasMoreSales={hasMoreSales}
                  getSaleConcept={getSaleConcept}
                  getConceptInfo={getConceptInfo}
                  salesConcepts={salesConcepts}
                />
              )}
            </div>
          )}

          {activeTab === 'ux_manager' && (
            <div style={{ display: 'grid', gridTemplateColumns: '350px 1fr', gap: '2rem', alignItems: 'start' }}>
              {/* Left Column: List of Themes & Visual Builder Controls */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
                
                {/* Visual Themes Selector */}
                <div className="card" style={{ padding: '1.5rem', borderRadius: '16px' }}>
                  <h3 style={{ fontSize: '1rem', fontWeight: '900', color: '#0f172a', marginBottom: '1rem' }}>Temas Visuales</h3>
                  
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem', maxHeight: '200px', overflowY: 'auto', paddingRight: '0.5rem', marginBottom: '1rem' }}>
                    {themes.map(t => (
                      <div 
                        key={t.id} 
                        onClick={() => {
                          setSelectedTheme(t);
                          setThemeName(t.name);
                          setThemeDescription(t.description || '');
                          updateEditingStyles(t.styles || {});
                          setScopeSelection(t.scope);
                          setAssignedStoreId(t.store_id || '');
                          setStartDate(t.start_date ? t.start_date.split('T')[0] : '');
                          setEndDate(t.end_date ? t.end_date.split('T')[0] : '');
                          setThemeActive(t.is_active || false);
                        }}
                        style={{ 
                          padding: '0.75rem', 
                          borderRadius: '10px', 
                          border: selectedTheme?.id === t.id ? '2px solid var(--primary)' : '1px solid #e2e8f0',
                          backgroundColor: selectedTheme?.id === t.id ? '#fffaf8' : 'white',
                          cursor: 'pointer',
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          transition: 'all 0.2s ease'
                        }}
                      >
                        <div>
                          <div style={{ fontWeight: '800', fontSize: '0.85rem', color: '#0f172a' }}>{t.name}</div>
                          <div style={{ fontSize: '0.7rem', color: '#64748b' }}>{t.scope === 'all' ? 'Todas las tiendas' : t.scope === 'store' ? 'Tienda específica' : 'Campaña especial'}</div>
                        </div>

                        <div style={{ display: 'flex', gap: '0.25rem', alignItems: 'center' }} onClick={e => e.stopPropagation()}>
                          <button 
                            onClick={() => handleToggleThemeActive(t)}
                            title={t.is_active ? "Desactivar tema" : "Activar tema"}
                            style={{ padding: '0.2rem', backgroundColor: t.is_active ? '#dcfce7' : '#f1f5f9', borderRadius: '4px', border: 'none' }}
                          >
                            <span style={{ display: 'inline-block', width: '8px', height: '8px', borderRadius: '50%', backgroundColor: t.is_active ? '#16a34a' : '#94a3b8' }} />
                          </button>
                          <button 
                            onClick={() => handleDuplicateTheme(t)}
                            title="Duplicar tema"
                            style={{ padding: '0.25rem', color: '#64748b' }}
                          >
                            <FolderOpen size={14} />
                          </button>
                          <button 
                            onClick={() => handleDeleteTheme(t.id)}
                            title="Eliminar tema"
                            style={{ padding: '0.25rem', color: '#ef4444' }}
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>

                  <button 
                    onClick={() => {
                      setSelectedTheme(null);
                      setThemeName('');
                      setThemeDescription('');
                      setThemeActive(false);
                      setEditingStyles({
                        colors: {
                          primary: '#f97316', secondary: '#475569', background: '#f8fafc', cards: '#ffffff',
                          buttons: '#f97316', menus: '#1e293b', tables: '#ffffff', titles: '#0f172a',
                          text: '#334155', icons: '#f97316', alerts: '#ef4444', success: '#10b981',
                          error: '#dc2626', warning: '#f59e0b'
                        },
                        typography: { fontFamily: 'Inter', fontSize: '14px', fontWeight: '500', letterSpacing: '0px' },
                        buttons: { borderRadius: '8px', boxShadow: '0 2px 4px rgba(0,0,0,0.05)', hoverScale: '1.02' },
                        cards: { borderRadius: '16px', boxShadow: '0 4px 6px -1px rgba(0,0,0,0.05)' },
                        sidebar: { width: '260px', color: '#1e293b' }
                      });
                      setScopeSelection('all');
                    }}
                    className="btn btn-secondary" 
                    style={{ width: '100%', justifyContent: 'center', fontSize: '0.78rem', fontWeight: '800' }}
                  >
                    + Crear Nuevo Tema
                  </button>
                </div>

                {/* Import / Export Controls */}
                <div className="card" style={{ padding: '1rem 1.5rem', borderRadius: '16px', display: 'flex', gap: '0.5rem' }}>
                  <button 
                    onClick={() => {
                      const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(editingStyles, null, 2));
                      const downloadAnchor = document.createElement('a');
                      downloadAnchor.setAttribute("href",     dataStr);
                      downloadAnchor.setAttribute("download", `${themeName || 'theme'}_config.json`);
                      document.body.appendChild(downloadAnchor);
                      downloadAnchor.click();
                      downloadAnchor.remove();
                    }}
                    className="btn" 
                    style={{ flex: 1, padding: '0.5rem', fontSize: '0.72rem', backgroundColor: '#f1f5f9', fontWeight: '800', justifyContent: 'center' }}
                  >
                    📥 Exportar JSON
                  </button>
                  <button 
                    onClick={() => {
                      const fileInput = document.createElement('input');
                      fileInput.type = 'file';
                      fileInput.accept = '.json';
                      fileInput.onchange = e => {
                        const file = (e.target as any).files[0];
                        if (!file) return;
                        const reader = new FileReader();
                        reader.onload = evt => {
                          try {
                            const parsed = JSON.parse(evt.target?.result as string);
                            setEditingStyles(parsed);
                            alert("✓ Tema importado exitosamente a la vista previa.");
                          } catch (err) {
                            alert("Error al parsear el archivo JSON.");
                          }
                        };
                        reader.readAsText(file);
                      };
                      fileInput.click();
                    }}
                    className="btn" 
                    style={{ flex: 1, padding: '0.5rem', fontSize: '0.72rem', backgroundColor: '#f1f5f9', fontWeight: '800', justifyContent: 'center' }}
                  >
                    📤 Importar JSON
                  </button>
                </div>

                {/* Theme Constructor Settings Form */}
                <div className="card" style={{ 
                  padding: '1.5rem', 
                  borderRadius: '16px', 
                  display: 'flex', 
                  flexDirection: 'column', 
                  gap: '1.25rem',
                  maxHeight: 'calc(100vh - 280px)',
                  overflowY: 'auto',
                  border: '1.5px solid #cbd5e1'
                }}>
                  <h3 style={{ fontSize: '1rem', fontWeight: '900', color: '#0f172a', borderBottom: '2px solid #e2e8f0', paddingBottom: '0.75rem', margin: 0 }}>
                    {selectedTheme ? '🏷️ Editar Tema' : '🛠️ Constructor Visual'}
                  </h3>

                  <div>
                    <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: '800', color: '#475569', marginBottom: '0.25rem' }}>Nombre del Tema</label>
                    <input 
                      type="text" 
                      required
                      placeholder="Ej: Brainer Classic"
                      value={themeName}
                      onChange={e => setThemeName(e.target.value)}
                      style={{ width: '100%', padding: '0.5rem', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.85rem' }}
                    />
                  </div>

                  <div>
                    <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: '800', color: '#475569', marginBottom: '0.25rem' }}>Descripción</label>
                    <textarea 
                      placeholder="Breve descripción de la apariencia..."
                      value={themeDescription}
                      onChange={e => setThemeDescription(e.target.value)}
                      style={{ width: '100%', padding: '0.5rem', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.825rem', minHeight: '50px' }}
                    />
                  </div>

                  {/* Accordion Controls for Colors & Typography */}
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                    <div style={{ border: '1px solid #e2e8f0', borderRadius: '10px', padding: '0.75rem', backgroundColor: '#f8fafc' }}>
                      <span style={{ fontWeight: '850', fontSize: '0.78rem', color: '#0f172a', display: 'block', marginBottom: '0.5rem' }}>🎨 Configurar Colores</span>
                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.5rem' }}>
                        {[
                          { label: 'Color Principal', key: 'primary' },
                          { label: 'Color Secundario', key: 'secondary' },
                          { label: 'Fondo General', key: 'background' },
                          { label: 'Fondo Tarjetas', key: 'cards' },
                          { label: 'Color Botones', key: 'buttons' },
                          { label: 'Color Textos', key: 'text' },
                          { label: 'Color Títulos', key: 'titles' },
                          { label: 'Color Bordes', key: 'border' },
                          { label: 'Color Transacción / Total Venta', key: 'transaction' }
                        ].map(c => (
                          <div key={c.key}>
                            <label style={{ display: 'block', fontSize: '0.65rem', color: '#64748b', fontWeight: '750', marginBottom: '0.15rem' }}>{c.label}</label>
                            <div style={{ display: 'flex', gap: '0.25rem' }}>
                              <input 
                                type="color" 
                                value={editingStyles.colors?.[c.key] || '#ffffff'}
                                onChange={e => {
                                  setEditingStyles({
                                    ...editingStyles,
                                    colors: { ...editingStyles.colors, [c.key]: e.target.value }
                                  });
                                }}
                                style={{ width: '24px', height: '24px', padding: 0, border: 'none', cursor: 'pointer', backgroundColor: 'transparent' }}
                              />
                              <input 
                                type="text"
                                value={editingStyles.colors?.[c.key] || ''}
                                onChange={e => {
                                  setEditingStyles({
                                    ...editingStyles,
                                    colors: { ...editingStyles.colors, [c.key]: e.target.value }
                                  });
                                }}
                                style={{ width: '100%', fontSize: '0.7rem', padding: '2px', border: '1px solid #cbd5e1', borderRadius: '4px' }}
                              />
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>

                    <div style={{ border: '1px solid #e2e8f0', borderRadius: '10px', padding: '0.75rem', backgroundColor: '#f8fafc' }}>
                      <span style={{ fontWeight: '850', fontSize: '0.78rem', color: '#0f172a', display: 'block', marginBottom: '0.5rem' }}>📐 Bordes y Componentes</span>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                        <div>
                          <label style={{ display: 'block', fontSize: '0.68rem', color: '#64748b', fontWeight: '750' }}>Radio de Bordes (Cards)</label>
                          <select 
                            value={editingStyles.cards?.borderRadius || '16px'} 
                            onChange={e => setEditingStyles({ ...editingStyles, cards: { ...editingStyles.cards, borderRadius: e.target.value } })}
                            style={{ width: '100%', padding: '0.25rem', fontSize: '0.75rem', border: '1px solid #cbd5e1', borderRadius: '6px' }}
                          >
                            <option value="0px">Sin redondeo (Recto)</option>
                            <option value="6px">Suave (6px)</option>
                            <option value="12px">Redondo (12px)</option>
                            <option value="16px">Boutique (16px)</option>
                            <option value="24px">Muy redondo (24px)</option>
                          </select>
                        </div>
                        <div>
                          <label style={{ display: 'block', fontSize: '0.68rem', color: '#64748b', fontWeight: '750' }}>Tipografía POS</label>
                          <select 
                            value={editingStyles.typography?.fontFamily || 'Inter'} 
                            onChange={e => setEditingStyles({ ...editingStyles, typography: { ...editingStyles.typography, fontFamily: e.target.value } })}
                            style={{ width: '100%', padding: '0.25rem', fontSize: '0.75rem', border: '1px solid #cbd5e1', borderRadius: '6px' }}
                          >
                            <option value="Inter">Inter (Clásica)</option>
                            <option value="Outfit">Outfit (Moderna)</option>
                            <option value="Roboto">Roboto (Limpia)</option>
                            <option value="monospace">Retro Terminal (Monospaced)</option>
                          </select>
                        </div>
                        <div>
                          <label style={{ display: 'block', fontSize: '0.68rem', color: '#64748b', fontWeight: '750' }}>Tamaño de Letra</label>
                          <select 
                            value={editingStyles.typography?.fontSize || '14px'} 
                            onChange={e => setEditingStyles({ ...editingStyles, typography: { ...editingStyles.typography, fontSize: e.target.value } })}
                            style={{ width: '100%', padding: '0.25rem', fontSize: '0.75rem', border: '1px solid #cbd5e1', borderRadius: '6px' }}
                          >
                            <option value="12px">Pequeño (12px)</option>
                            <option value="13px">Mediano-Pequeño (13px)</option>
                            <option value="14px">Estándar (14px)</option>
                            <option value="15px">Mediano (15px)</option>
                            <option value="16px">Grande (16px)</option>
                          </select>
                        </div>
                        <div>
                          <label style={{ display: 'block', fontSize: '0.68rem', color: '#64748b', fontWeight: '750' }}>Peso de Letra (Grosor)</label>
                          <select 
                            value={editingStyles.typography?.fontWeight || '500'} 
                            onChange={e => setEditingStyles({ ...editingStyles, typography: { ...editingStyles.typography, fontWeight: e.target.value } })}
                            style={{ width: '100%', padding: '0.25rem', fontSize: '0.75rem', border: '1px solid #cbd5e1', borderRadius: '6px' }}
                          >
                            <option value="300">Ligero (300)</option>
                            <option value="400">Regular (400)</option>
                            <option value="500">Medio (500)</option>
                            <option value="600">Seminegrita (600)</option>
                            <option value="700">Negrita (700)</option>
                          </select>
                        </div>
                        <div>
                          <label style={{ display: 'block', fontSize: '0.68rem', color: '#64748b', fontWeight: '750' }}>Espaciado de Letra</label>
                          <select 
                            value={editingStyles.typography?.letterSpacing || '0px'} 
                            onChange={e => setEditingStyles({ ...editingStyles, typography: { ...editingStyles.typography, letterSpacing: e.target.value } })}
                            style={{ width: '100%', padding: '0.25rem', fontSize: '0.75rem', border: '1px solid #cbd5e1', borderRadius: '6px' }}
                          >
                            <option value="-0.5px">Condensado (-0.5px)</option>
                            <option value="0px">Normal (0px)</option>
                            <option value="0.5px">Espaciado (0.5px)</option>
                            <option value="1px">Amplio (1px)</option>
                          </select>
                        </div>
                      </div>
                    </div>

                    {/* 🖼️ Logos y Branding POS */}
                    <div style={{ border: '1px solid #e2e8f0', borderRadius: '10px', padding: '0.75rem', backgroundColor: '#f8fafc' }}>
                      <span style={{ fontWeight: '850', fontSize: '0.78rem', color: '#0f172a', display: 'block', marginBottom: '0.5rem' }}>🖼️ Logos y Branding POS</span>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                        <div>
                          <label style={{ display: 'block', fontSize: '0.68rem', color: '#64748b', fontWeight: '750' }}>Logo de la Tienda (URL)</label>
                          <input 
                            type="text" 
                            placeholder="https://example.com/logo-tienda.png"
                            value={editingStyles.logo?.store_logo_url || ''} 
                            onChange={e => setEditingStyles({ ...editingStyles, logo: { ...editingStyles.logo, store_logo_url: e.target.value } })}
                            style={{ width: '100%', padding: '0.35rem 0.5rem', fontSize: '0.75rem', border: '1px solid #cbd5e1', borderRadius: '6px', backgroundColor: '#ffffff' }}
                          />
                        </div>
                        <div>
                          <label style={{ display: 'block', fontSize: '0.68rem', color: '#64748b', fontWeight: '750' }}>Logo de la Plataforma (URL)</label>
                          <input 
                            type="text" 
                            placeholder="https://example.com/logo-plataforma.png"
                            value={editingStyles.logo?.platform_logo_url || ''} 
                            onChange={e => setEditingStyles({ ...editingStyles, logo: { ...editingStyles.logo, platform_logo_url: e.target.value } })}
                            style={{ width: '100%', padding: '0.35rem 0.5rem', fontSize: '0.75rem', border: '1px solid #cbd5e1', borderRadius: '6px', backgroundColor: '#ffffff' }}
                          />
                        </div>
                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.5rem', marginTop: '0.25rem' }}>
                          <div>
                            <label style={{ display: 'block', fontSize: '0.68rem', color: '#64748b', fontWeight: '750' }}>Texto de Cabecera</label>
                            <input 
                              type="text" 
                              placeholder="Breiner"
                              value={editingStyles.logo?.headerText ?? 'Breiner'} 
                              onChange={e => setEditingStyles({ ...editingStyles, logo: { ...editingStyles.logo, headerText: e.target.value } })}
                              style={{ width: '100%', padding: '0.35rem 0.5rem', fontSize: '0.75rem', border: '1px solid #cbd5e1', borderRadius: '6px', backgroundColor: '#ffffff' }}
                            />
                          </div>
                          <div>
                            <label style={{ display: 'block', fontSize: '0.68rem', color: '#64748b', fontWeight: '750' }}>Color del Texto</label>
                            <div style={{ display: 'flex', gap: '0.25rem', alignItems: 'center' }}>
                              <input 
                                type="color" 
                                value={editingStyles.logo?.headerTextColor || '#80082E'} 
                                onChange={e => setEditingStyles({ ...editingStyles, logo: { ...editingStyles.logo, headerTextColor: e.target.value } })}
                                style={{ width: '28px', height: '24px', padding: 0, border: 'none', cursor: 'pointer', backgroundColor: 'transparent' }}
                              />
                              <input 
                                type="text"
                                value={editingStyles.logo?.headerTextColor || '#80082E'} 
                                onChange={e => setEditingStyles({ ...editingStyles, logo: { ...editingStyles.logo, headerTextColor: e.target.value } })}
                                style={{ flex: 1, padding: '0.25rem 0.4rem', fontSize: '0.7rem', border: '1px solid #cbd5e1', borderRadius: '4px' }}
                              />
                            </div>
                          </div>
                        </div>

                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.5rem' }}>
                          <div>
                            <label style={{ display: 'block', fontSize: '0.68rem', color: '#64748b', fontWeight: '750' }}>Tamaño de Texto</label>
                            <select 
                              value={editingStyles.logo?.headerTextSize || '20px'} 
                              onChange={e => setEditingStyles({ ...editingStyles, logo: { ...editingStyles.logo, headerTextSize: e.target.value } })}
                              style={{ width: '100%', padding: '0.25rem', fontSize: '0.75rem', border: '1px solid #cbd5e1', borderRadius: '6px', backgroundColor: '#ffffff' }}
                            >
                              <option value="14px">Pequeño (14px)</option>
                              <option value="16px">Medio (16px)</option>
                              <option value="18px">Normal (18px)</option>
                              <option value="20px">Grande (20px)</option>
                              <option value="24px">Muy Grande (24px)</option>
                            </select>
                          </div>
                          <div>
                            <label style={{ display: 'block', fontSize: '0.68rem', color: '#64748b', fontWeight: '750' }}>Ubicación Texto</label>
                            <select 
                              value={editingStyles.logo?.headerTextPlacement || 'right'} 
                              onChange={e => setEditingStyles({ ...editingStyles, logo: { ...editingStyles.logo, headerTextPlacement: e.target.value } })}
                              style={{ width: '100%', padding: '0.25rem', fontSize: '0.75rem', border: '1px solid #cbd5e1', borderRadius: '6px', backgroundColor: '#ffffff' }}
                            >
                              <option value="right">Derecha del Logo</option>
                              <option value="left">Izquierda del Logo</option>
                            </select>
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* 🗂️ Íconos de Barra Lateral POS */}
                    <div style={{ border: '1px solid #e2e8f0', borderRadius: '10px', padding: '0.75rem', backgroundColor: '#f8fafc' }}>
                      <span style={{ fontWeight: '850', fontSize: '0.78rem', color: '#0f172a', display: 'block', marginBottom: '0.5rem' }}>🗂️ Íconos de Barra Lateral POS</span>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                        <div>
                          <label style={{ display: 'block', fontSize: '0.68rem', color: '#64748b', fontWeight: '750' }}>Ícono Ventas</label>
                          <select 
                            value={editingStyles.sidebar?.icon_ventas || 'ShoppingCart'} 
                            onChange={e => setEditingStyles({ ...editingStyles, sidebar: { ...editingStyles.sidebar, icon_ventas: e.target.value } })}
                            style={{ width: '100%', padding: '0.25rem', fontSize: '0.75rem', border: '1px solid #cbd5e1', borderRadius: '6px', backgroundColor: '#ffffff' }}
                          >
                            <option value="ShoppingCart">Carrito (ShoppingCart)</option>
                            <option value="ShoppingBag">Bolsa (ShoppingBag)</option>
                            <option value="Tag">Etiqueta (Tag)</option>
                            <option value="CreditCard">Tarjeta (CreditCard)</option>
                          </select>
                        </div>
                        <div>
                          <label style={{ display: 'block', fontSize: '0.68rem', color: '#64748b', fontWeight: '750' }}>Ícono Turnos</label>
                          <select 
                            value={editingStyles.sidebar?.icon_turnos || 'Clock'} 
                            onChange={e => setEditingStyles({ ...editingStyles, sidebar: { ...editingStyles.sidebar, icon_turnos: e.target.value } })}
                            style={{ width: '100%', padding: '0.25rem', fontSize: '0.75rem', border: '1px solid #cbd5e1', borderRadius: '6px', backgroundColor: '#ffffff' }}
                          >
                            <option value="Clock">Reloj (Clock)</option>
                            <option value="Lock">Cerrar (Lock)</option>
                            <option value="Unlock">Abrir (Unlock)</option>
                          </select>
                        </div>
                        <div>
                          <label style={{ display: 'block', fontSize: '0.68rem', color: '#64748b', fontWeight: '750' }}>Ícono Reportes</label>
                          <select 
                            value={editingStyles.sidebar?.icon_reportes || 'FileText'} 
                            onChange={e => setEditingStyles({ ...editingStyles, sidebar: { ...editingStyles.sidebar, icon_reportes: e.target.value } })}
                            style={{ width: '100%', padding: '0.25rem', fontSize: '0.75rem', border: '1px solid #cbd5e1', borderRadius: '6px', backgroundColor: '#ffffff' }}
                          >
                            <option value="FileText">Reportes Texto (FileText)</option>
                            <option value="BarChart">Gráfico Barras (BarChart)</option>
                            <option value="TrendingUp">Tendencia (TrendingUp)</option>
                          </select>
                        </div>
                        <div>
                          <label style={{ display: 'block', fontSize: '0.68rem', color: '#64748b', fontWeight: '750' }}>Ícono Más</label>
                          <select 
                            value={editingStyles.sidebar?.icon_mas || 'MoreHorizontal'} 
                            onChange={e => setEditingStyles({ ...editingStyles, sidebar: { ...editingStyles.sidebar, icon_mas: e.target.value } })}
                            style={{ width: '100%', padding: '0.25rem', fontSize: '0.75rem', border: '1px solid #cbd5e1', borderRadius: '6px', backgroundColor: '#ffffff' }}
                          >
                            <option value="MoreHorizontal">Puntos (MoreHorizontal)</option>
                            <option value="Settings">Ajustes (Settings)</option>
                            <option value="HelpCircle">Ayuda (HelpCircle)</option>
                          </select>
                        </div>
                        <div>
                          <label style={{ display: 'block', fontSize: '0.68rem', color: '#64748b', fontWeight: '750' }}>Tamaño de Íconos (px)</label>
                          <select 
                            value={editingStyles.sidebar?.iconSize || '20'} 
                            onChange={e => setEditingStyles({ ...editingStyles, sidebar: { ...editingStyles.sidebar, iconSize: e.target.value } })}
                            style={{ width: '100%', padding: '0.25rem', fontSize: '0.75rem', border: '1px solid #cbd5e1', borderRadius: '6px', backgroundColor: '#ffffff' }}
                          >
                            <option value="20">Normal (20px)</option>
                            <option value="24">Grande (24px)</option>
                            <option value="28">Muy Grande (28px)</option>
                            <option value="32">Extra Grande (32px)</option>
                          </select>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Scope & Scheduling */}
                  <div>
                    <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: '800', color: '#475569', marginBottom: '0.35rem' }}>Asignación de Tienda</label>
                    <select 
                      value={scopeSelection}
                      onChange={e => setScopeSelection(e.target.value as any)}
                      style={{ width: '100%', padding: '0.5rem', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.85rem', marginBottom: '0.5rem' }}
                    >
                      <option value="all">Todas las tiendas (Global)</option>
                      <option value="store">Tienda específica</option>
                      <option value="campaign">Campaña Temporal (Fecha)</option>
                    </select>

                    {scopeSelection === 'store' && (
                      <select
                        value={assignedStoreId}
                        onChange={e => setAssignedStoreId(e.target.value)}
                        style={{ width: '100%', padding: '0.5rem', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.85rem' }}
                      >
                        <option value="">Selecciona una tienda...</option>
                        {stores.map(st => <option key={st.id} value={st.id}>{st.nombre}</option>)}
                      </select>
                    )}

                    {scopeSelection === 'campaign' && (
                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.5rem' }}>
                        <div>
                          <label style={{ display: 'block', fontSize: '0.65rem', color: '#64748b' }}>Inicio</label>
                          <input 
                            type="date" 
                            value={startDate}
                            onChange={e => setStartDate(e.target.value)}
                            style={{ width: '100%', padding: '0.35rem', fontSize: '0.75rem', border: '1px solid #cbd5e1', borderRadius: '6px' }}
                          />
                        </div>
                        <div>
                          <label style={{ display: 'block', fontSize: '0.65rem', color: '#64748b' }}>Fin</label>
                          <input 
                            type="date" 
                            value={endDate}
                            onChange={e => setEndDate(e.target.value)}
                            style={{ width: '100%', padding: '0.35rem', fontSize: '0.75rem', border: '1px solid #cbd5e1', borderRadius: '6px' }}
                          />
                        </div>
                      </div>
                    )}
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', margin: '0.75rem 0' }}>
                    <input 
                      type="checkbox" 
                      id="themeActiveCheckbox"
                      checked={themeActive} 
                      onChange={e => setThemeActive(e.target.checked)} 
                      style={{ cursor: 'pointer', width: '16px', height: '16px' }}
                    />
                    <label htmlFor="themeActiveCheckbox" style={{ fontSize: '0.78rem', fontWeight: '850', color: '#1e293b', cursor: 'pointer' }}>
                      Activar este tema inmediatamente
                    </label>
                  </div>

                  <button 
                    onClick={handleSaveTheme}
                    disabled={savingTheme}
                    className="btn btn-primary" 
                    style={{ width: '100%', justifyContent: 'center', fontWeight: '800', marginTop: '0.5rem' }}
                  >
                    {savingTheme ? 'Guardando...' : (selectedTheme ? 'Actualizar Tema' : 'Publicar Tema')}
                  </button>
                </div>
              </div>

              {/* Right Column: Live Simulator Viewport */}
              <div className="card" style={{ padding: '2rem', borderRadius: '20px', backgroundColor: '#f1f5f9', display: 'flex', flexDirection: 'column', gap: '1.5rem', minHeight: '650px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '2px solid #cbd5e1', paddingBottom: '1rem' }}>
                  <div>
                    <h3 style={{ fontSize: '1.1rem', fontWeight: '950', color: '#0f172a', margin: 0 }}>Simulador en Tiempo Real</h3>
                    <p style={{ fontSize: '0.75rem', color: '#64748b', margin: '0.15rem 0 0 0' }}>Elige una pantalla y observa cómo cambian la tipografía y los colores de manera interactiva</p>
                  </div>

                  {/* Simulator Screen Selectors */}
                  <div style={{ display: 'flex', backgroundColor: '#e2e8f0', padding: '0.2rem', borderRadius: '8px' }}>
                    {[
                      { id: 'dashboard', label: '📊 Dashboard' },
                      { id: 'pos', label: '🛒 POS (Ventas)' },
                      { id: 'login', label: '🔑 Login' },
                      { id: 'inventario', label: '📦 Inventario' }
                    ].map(tab => (
                      <button
                        key={tab.id}
                        onClick={() => setPreviewTab(tab.id as any)}
                        style={{
                          padding: '0.35rem 0.75rem',
                          borderRadius: '6px',
                          fontSize: '0.72rem',
                          fontWeight: '800',
                          border: 'none',
                          backgroundColor: previewTab === tab.id ? 'white' : 'transparent',
                          color: previewTab === tab.id ? '#0f172a' : '#64748b',
                          cursor: 'pointer',
                          boxShadow: previewTab === tab.id ? '0 1px 3px rgba(0,0,0,0.1)' : 'none'
                        }}
                      >
                        {tab.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Interactive Mockup Container */}
                <div 
                  style={{ 
                    flex: 1, 
                    borderRadius: editingStyles.cards?.borderRadius || '16px', 
                    backgroundColor: editingStyles.colors?.background || '#f8fafc', 
                    border: `1.5px solid ${editingStyles.colors?.border || '#cbd5e1'}`, 
                    boxShadow: editingStyles.cards?.boxShadow || '0 4px 6px rgba(0,0,0,0.05)',
                    fontFamily: editingStyles.typography?.fontFamily || 'Inter',
                    fontSize: editingStyles.typography?.fontSize || '14px',
                    color: editingStyles.colors?.text || '#334155',
                    padding: '1.5rem',
                    overflowY: 'auto',
                    position: 'relative'
                  }}
                >
                  {/* SIMULATOR SCREEN: DASHBOARD */}
                  {previewTab === 'dashboard' && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <h4 style={{ color: editingStyles.colors?.titles || '#0f172a', fontWeight: '850', fontSize: '1.1rem', margin: 0 }}>Resumen de Producción</h4>
                        <span style={{ fontSize: '0.75rem', color: editingStyles.colors?.secondary || '#64748b' }}>Sucursal Principal</span>
                      </div>

                      {/* Mini KPIs Widgets */}
                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '0.75rem' }}>
                        {[
                          { label: 'Ventas de Hoy', value: '$2,450,000', color: editingStyles.colors?.success || '#10b981' },
                          { label: 'Ordenes Activas', value: '14 Lotes', color: editingStyles.colors?.primary || '#f97316' },
                          { label: 'Errores / Rechazos', value: '2 uds', color: editingStyles.colors?.error || '#dc2626' }
                        ].map((w, idx) => (
                          <div 
                            key={idx} 
                            style={{ 
                              backgroundColor: editingStyles.colors?.cards || '#ffffff', 
                              padding: '0.75rem', 
                              borderRadius: editingStyles.cards?.borderRadius || '10px',
                              border: `1px solid ${editingStyles.colors?.border || '#cbd5e1'}`
                            }}
                          >
                            <div style={{ fontSize: '0.625rem', color: '#64748b', textTransform: 'uppercase', fontWeight: '800' }}>{w.label}</div>
                            <div style={{ fontSize: '1.1rem', fontWeight: '950', marginTop: '0.2rem', color: w.color }}>{w.value}</div>
                          </div>
                        ))}
                      </div>

                      {/* Simulated Chart & Metrics List */}
                      <div 
                        style={{ 
                          backgroundColor: editingStyles.colors?.cards || '#ffffff', 
                          padding: '1rem', 
                          borderRadius: editingStyles.cards?.borderRadius || '12px',
                          border: `1px solid ${editingStyles.colors?.border || '#cbd5e1'}`
                        }}
                      >
                        <span style={{ fontSize: '0.75rem', fontWeight: '800', color: editingStyles.colors?.titles || '#0f172a', display: 'block', marginBottom: '0.5rem' }}>Rendimiento Mensual</span>
                        <div style={{ height: '80px', display: 'flex', alignItems: 'flex-end', gap: '0.5rem', padding: '0.5rem 0', borderBottom: '1px solid #cbd5e1' }}>
                          <div style={{ flex: 1, height: '40%', backgroundColor: editingStyles.colors?.primary || '#f97316', borderRadius: '4px' }} />
                          <div style={{ flex: 1, height: '75%', backgroundColor: editingStyles.colors?.primary || '#f97316', borderRadius: '4px' }} />
                          <div style={{ flex: 1, height: '90%', backgroundColor: editingStyles.colors?.primary || '#f97316', borderRadius: '4px' }} />
                          <div style={{ flex: 1, height: '60%', backgroundColor: editingStyles.colors?.primary || '#f97316', borderRadius: '4px' }} />
                        </div>
                      </div>
                    </div>
                  )}

                  {/* SIMULATOR SCREEN: POS SALES */}
                  {previewTab === 'pos' && (
                    <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: '1rem' }}>
                      
                      {/* Products Grid Column */}
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                        <div style={{ display: 'flex', gap: '0.5rem' }}>
                          <input 
                            type="text" 
                            disabled
                            placeholder="Buscar producto por referencia..." 
                            style={{ flex: 1, padding: '0.4rem 0.6rem', border: `1px solid ${editingStyles.colors?.border || '#cbd5e1'}`, borderRadius: '6px', fontSize: '0.75rem' }}
                          />
                          <button style={{ backgroundColor: editingStyles.colors?.buttons || '#f97316', color: 'white', padding: '0.4rem 0.8rem', borderRadius: '6px', fontSize: '0.75rem', border: 'none', fontWeight: '850' }}>Filtrar</button>
                        </div>

                        {/* Sample Products Grid */}
                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.5rem' }}>
                          {[
                            { name: 'Jean Skinny Fit Blue', price: '$85.000', ref: 'JSFB-01' },
                            { name: 'Camisa Lino Blanca', price: '$72.000', ref: 'CLB-02' }
                          ].map((p, idx) => (
                            <div 
                              key={idx}
                              style={{ 
                                backgroundColor: editingStyles.colors?.cards || '#ffffff', 
                                padding: '0.6rem', 
                                borderRadius: editingStyles.cards?.borderRadius || '8px',
                                border: `1px solid ${editingStyles.colors?.border || '#cbd5e1'}`,
                                cursor: 'pointer'
                              }}
                            >
                              <div style={{ fontWeight: '850', fontSize: '0.75rem', color: editingStyles.colors?.titles || '#0f172a' }}>{p.name}</div>
                              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '0.4rem' }}>
                                <span style={{ fontSize: '0.7rem', color: '#64748b' }}>{p.ref}</span>
                                <span style={{ fontSize: '0.78rem', fontWeight: '950', color: editingStyles.colors?.primary || '#f97316' }}>{p.price}</span>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>

                      {/* Shopping Cart Summary Column */}
                      <div 
                        style={{ 
                          backgroundColor: editingStyles.colors?.cards || '#ffffff', 
                          border: `1.5px solid ${editingStyles.colors?.border || '#cbd5e1'}`,
                          borderRadius: editingStyles.cards?.borderRadius || '12px',
                          padding: '0.75rem',
                          display: 'flex',
                          flexDirection: 'column',
                          gap: '0.5rem'
                        }}
                      >
                        <span style={{ fontWeight: '950', fontSize: '0.8rem', color: editingStyles.colors?.titles || '#0f172a' }}>Detalle de Venta</span>
                        <div style={{ flex: 1, borderBottom: `1px solid ${editingStyles.colors?.border || '#cbd5e1'}`, paddingBottom: '0.5rem', display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.7rem' }}>
                            <span>1x Jean Skinny Fit Blue</span>
                            <span style={{ fontWeight: '750' }}>$85.000</span>
                          </div>
                        </div>

                        {/* Order Action Buttons */}
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.75rem', fontWeight: '900' }}>
                            <span>Total</span>
                            <span style={{ color: editingStyles.colors?.primary || '#f97316' }}>$85.000</span>
                          </div>
                          <button style={{ width: '100%', padding: '0.4rem', border: 'none', backgroundColor: editingStyles.colors?.buttons || '#f97316', color: 'white', fontWeight: '850', borderRadius: '6px', fontSize: '0.72rem', cursor: 'pointer' }}>Cobrar Factura</button>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* SIMULATOR SCREEN: LOGIN */}
                  {previewTab === 'login' && (
                    <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: '220px' }}>
                      <div 
                        style={{ 
                          width: '100%', 
                          maxWidth: '280px', 
                          backgroundColor: editingStyles.colors?.cards || '#ffffff', 
                          padding: '1.25rem', 
                          borderRadius: editingStyles.cards?.borderRadius || '16px',
                          border: `1px solid ${editingStyles.colors?.border || '#cbd5e1'}`,
                          boxShadow: '0 4px 12px rgba(0,0,0,0.05)',
                          display: 'flex',
                          flexDirection: 'column',
                          gap: '0.75rem'
                        }}
                      >
                        <div style={{ textAlign: 'center', marginBottom: '0.25rem' }}>
                          <span style={{ fontSize: '1rem', fontWeight: '950', color: editingStyles.colors?.primary || '#f97316' }}>BREINER</span>
                          <span style={{ display: 'block', fontSize: '0.625rem', color: '#64748b', fontWeight: '600' }}>Ingreso al Punto de Venta</span>
                        </div>

                        <div>
                          <input 
                            type="text" 
                            disabled 
                            placeholder="Usuario o Email" 
                            style={{ width: '100%', padding: '0.4rem', border: `1px solid ${editingStyles.colors?.border || '#cbd5e1'}`, borderRadius: '6px', fontSize: '0.72rem' }}
                          />
                        </div>
                        <div>
                          <input 
                            type="password" 
                            disabled 
                            placeholder="Contraseña" 
                            style={{ width: '100%', padding: '0.4rem', border: `1px solid ${editingStyles.colors?.border || '#cbd5e1'}`, borderRadius: '6px', fontSize: '0.72rem' }}
                          />
                        </div>

                        <button style={{ width: '100%', padding: '0.45rem', border: 'none', backgroundColor: editingStyles.colors?.buttons || '#f97316', color: 'white', fontWeight: '850', borderRadius: '6px', fontSize: '0.75rem', cursor: 'pointer' }}>Iniciar Sesión</button>
                      </div>
                    </div>
                  )}

                  {/* SIMULATOR SCREEN: INVENTORY */}
                  {previewTab === 'inventario' && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <span style={{ fontSize: '0.85rem', fontWeight: '900', color: editingStyles.colors?.titles || '#0f172a' }}>Inventario de Tienda</span>
                        <span style={{ fontSize: '0.68rem', padding: '2px 8px', backgroundColor: '#e0f2fe', color: '#0369a1', borderRadius: '999px', fontWeight: '800' }}>42 uds en Stock</span>
                      </div>

                      {/* Mock Table */}
                      <div style={{ border: `1px solid ${editingStyles.colors?.border || '#cbd5e1'}`, borderRadius: '8px', overflow: 'hidden' }}>
                        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.7rem' }}>
                          <thead>
                            <tr style={{ backgroundColor: '#f1f5f9', borderBottom: `1.5px solid ${editingStyles.colors?.border || '#cbd5e1'}`, textAlign: 'left' }}>
                              <th style={{ padding: '0.4rem 0.6rem' }}>Producto</th>
                              <th style={{ padding: '0.4rem 0.6rem', textAlign: 'center' }}>Talla / Color</th>
                              <th style={{ padding: '0.4rem 0.6rem', textAlign: 'right' }}>Stock Físico</th>
                            </tr>
                          </thead>
                          <tbody>
                            {[
                              { name: 'Jean Skinny Fit Blue', spec: 'Talla 30 / Azul', stock: '24' },
                              { name: 'Camisa Lino Blanca', spec: 'Talla M / Blanco', stock: '18' }
                            ].map((row, idx) => (
                              <tr key={idx} style={{ borderBottom: `1px solid ${editingStyles.colors?.border || '#cbd5e1'}`, backgroundColor: editingStyles.colors?.cards || '#ffffff' }}>
                                <td style={{ padding: '0.4rem 0.6rem', fontWeight: '750' }}>{row.name}</td>
                                <td style={{ padding: '0.4rem 0.6rem', textAlign: 'center', color: '#64748b' }}>{row.spec}</td>
                                <td style={{ padding: '0.4rem 0.6rem', textAlign: 'right', fontWeight: '800', color: editingStyles.colors?.success || '#10b981' }}>{row.stock} uds</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}

                  {/* Dynamic Preview Indicator Label at bottom */}
                  <div style={{ position: 'absolute', bottom: '0.5rem', right: '0.5rem', fontSize: '0.625rem', fontWeight: '800', opacity: '0.4', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                    Breiner POS Simulator v3
                  </div>
                </div>
              </div>
            </div>
          )}
        </>
      )}

      {/* PRICE LIST CREATION MODAL */}
      {showPriceListModal && (
        <div style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 100, backdropFilter: 'blur(4px)' }}>
          <div className="card" style={{ width: '92%', maxWidth: '520px', padding: '2rem', borderRadius: '20px', backgroundColor: 'white', maxHeight: '90vh', overflowY: 'auto' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '1.25rem', alignItems: 'center', borderBottom: '1px solid #f1f5f9', paddingBottom: '0.75rem' }}>
              <div>
                <h3 style={{ margin: 0, fontWeight: '900', fontSize: '1.2rem', color: '#0f172a' }}>{priceListForm.id ? 'Editar Lista de Precios y Reglas' : 'Nueva Lista de Precios y Reglas'}</h3>
                <p style={{ margin: '0.2rem 0 0', fontSize: '0.75rem', color: '#64748b' }}>Parametriza reglas de volumen, descuentos y categorías para ventas en el POS.</p>
              </div>
              <button onClick={() => setShowPriceListModal(false)} style={{ border: 'none', backgroundColor: 'transparent', cursor: 'pointer', color: '#64748b' }}><X size={20} /></button>
            </div>
            
            <form onSubmit={handleSavePriceList} style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
              <div>
                <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: '800', marginBottom: '0.4rem', color: '#334155' }}>Nombre de la Lista *</label>
                <input
                  type="text"
                  required
                  placeholder="Ej: Mayoristas x3, Clientes VIP, Distribuidores"
                  value={priceListForm.nombre}
                  onChange={e => setPriceListForm({ ...priceListForm, nombre: e.target.value })}
                  style={{ width: '100%', padding: '0.65rem 0.85rem', borderRadius: '8px', border: '1.5px solid var(--border)', fontSize: '0.875rem', outline: 'none' }}
                />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: '800', marginBottom: '0.4rem', color: '#334155' }}>Descripción / Canal Comercial</label>
                <textarea
                  placeholder="Ej: Aplica para compras de 3 o más prendas al por mayor..."
                  value={priceListForm.descripcion}
                  onChange={e => setPriceListForm({ ...priceListForm, descripcion: e.target.value })}
                  style={{ width: '100%', padding: '0.65rem 0.85rem', borderRadius: '8px', border: '1.5px solid var(--border)', fontSize: '0.85rem', minHeight: '55px', fontFamily: 'inherit', outline: 'none' }}
                />
              </div>

              {/* REGLA 1: CANTIDAD MÍNIMA DE PRENDAS */}
              <div style={{ backgroundColor: '#f0fdf4', padding: '1rem', borderRadius: '12px', border: '1.5px solid #bbf7d0', display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <label style={{ fontSize: '0.8rem', fontWeight: '850', color: '#166534', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                    📦 Regla de Volumen / Cantidad Mínima de Prendas
                  </label>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                  <input
                    type="number"
                    min="1"
                    required
                    value={priceListForm.cantidad_minima}
                    onChange={e => setPriceListForm({ ...priceListForm, cantidad_minima: e.target.value })}
                    style={{ width: '100px', padding: '0.55rem 0.75rem', borderRadius: '8px', border: '1.5px solid #86efac', fontSize: '0.95rem', fontWeight: '900', textAlign: 'center', backgroundColor: 'white' }}
                  />
                  <span style={{ fontSize: '0.78rem', color: '#15803d', fontWeight: '700' }}>
                    prendas mínimas en el carrito de compra para activar los descuentos
                  </span>
                </div>
                <p style={{ fontSize: '0.7rem', color: '#166534', margin: '0.2rem 0 0', opacity: 0.9 }}>
                  Si el carrito tiene menos de esta cantidad, el POS cobrará a precio normal y mostrará el aviso del faltante.
                </p>
              </div>

              {/* REGLA PRINCIPAL: PRECIOS Y DESCUENTOS PARA BODY, TOP Y CROP TOP */}
              <div style={{ backgroundColor: '#fdf2f8', padding: '1rem', borderRadius: '12px', border: '1.5px solid #fbcfe8', display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
                <div>
                  <label style={{ fontSize: '0.82rem', fontWeight: '900', color: '#9d174d', display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                    👗 Parametrización Clave: BODY, TOP y CROP TOP
                  </label>
                  <p style={{ fontSize: '0.72rem', color: '#831843', margin: '0.2rem 0 0', opacity: 0.9 }}>
                    Estipula el precio fijo o descuento automático según si la prenda es un <strong>Body</strong>, un <strong>Top</strong> o un <strong>Crop Top</strong>.
                  </p>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '0.75rem' }}>
                  {/* Card BODY */}
                  <div style={{ backgroundColor: 'white', padding: '0.85rem', borderRadius: '10px', border: '1.5px solid #f472b6', display: 'flex', flexDirection: 'column', gap: '0.5rem', boxShadow: '0 1px 3px rgba(0,0,0,0.05)' }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                      <span style={{ fontSize: '0.8rem', fontWeight: '950', color: '#be185d' }}>👗 BODY</span>
                      <span style={{ fontSize: '0.65rem', backgroundColor: '#fce7f3', color: '#9d174d', padding: '2px 6px', borderRadius: '4px', fontWeight: '800' }}>Todos los Bodys</span>
                    </div>

                    <div>
                      <label style={{ display: 'block', fontSize: '0.68rem', fontWeight: '750', color: '#64748b', marginBottom: '0.15rem' }}>Modalidad</label>
                      <select
                        value={priceListForm.body_discount_type}
                        onChange={e => setPriceListForm({ ...priceListForm, body_discount_type: e.target.value })}
                        style={{ width: '100%', padding: '0.45rem 0.5rem', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '0.78rem', fontWeight: '750', backgroundColor: '#fff' }}
                      >
                        <option value="precio_fijo">Precio Fijo Especial ($)</option>
                        <option value="porcentaje">Porcentaje Descuento (%)</option>
                        <option value="valor">Monto Fijo a Descontar ($)</option>
                      </select>
                    </div>

                    <div>
                      <label style={{ display: 'block', fontSize: '0.68rem', fontWeight: '750', color: '#64748b', marginBottom: '0.15rem' }}>Valor a Aplicar</label>
                      <input
                        type="number"
                        placeholder={priceListForm.body_discount_type === 'precio_fijo' ? 'Ej: 25000' : priceListForm.body_discount_type === 'porcentaje' ? 'Ej: 15' : 'Ej: 5000'}
                        value={priceListForm.body_discount_val}
                        onChange={e => setPriceListForm({ ...priceListForm, body_discount_val: e.target.value })}
                        style={{ width: '100%', padding: '0.45rem 0.5rem', borderRadius: '6px', border: '1.5px solid #fbcfe8', fontSize: '0.85rem', fontWeight: '900', color: '#be185d' }}
                      />
                    </div>
                  </div>

                  {/* Card TOP */}
                  <div style={{ backgroundColor: 'white', padding: '0.85rem', borderRadius: '10px', border: '1.5px solid #38bdf8', display: 'flex', flexDirection: 'column', gap: '0.5rem', boxShadow: '0 1px 3px rgba(0,0,0,0.05)' }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                      <span style={{ fontSize: '0.8rem', fontWeight: '950', color: '#0369a1' }}>👚 TOP</span>
                      <span style={{ fontSize: '0.65rem', backgroundColor: '#e0f2fe', color: '#0284c7', padding: '2px 6px', borderRadius: '4px', fontWeight: '800' }}>Todos los Tops</span>
                    </div>

                    <div>
                      <label style={{ display: 'block', fontSize: '0.68rem', fontWeight: '750', color: '#64748b', marginBottom: '0.15rem' }}>Modalidad</label>
                      <select
                        value={priceListForm.top_discount_type}
                        onChange={e => setPriceListForm({ ...priceListForm, top_discount_type: e.target.value })}
                        style={{ width: '100%', padding: '0.45rem 0.5rem', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '0.78rem', fontWeight: '750', backgroundColor: '#fff' }}
                      >
                        <option value="precio_fijo">Precio Fijo Especial ($)</option>
                        <option value="porcentaje">Porcentaje Descuento (%)</option>
                        <option value="valor">Monto Fijo a Descontar ($)</option>
                      </select>
                    </div>

                    <div>
                      <label style={{ display: 'block', fontSize: '0.68rem', fontWeight: '750', color: '#64748b', marginBottom: '0.15rem' }}>Valor a Aplicar</label>
                      <input
                        type="number"
                        placeholder={priceListForm.top_discount_type === 'precio_fijo' ? 'Ej: 20000' : priceListForm.top_discount_type === 'porcentaje' ? 'Ej: 15' : 'Ej: 5000'}
                        value={priceListForm.top_discount_val}
                        onChange={e => setPriceListForm({ ...priceListForm, top_discount_val: e.target.value })}
                        style={{ width: '100%', padding: '0.45rem 0.5rem', borderRadius: '6px', border: '1.5px solid #bae6fd', fontSize: '0.85rem', fontWeight: '900', color: '#0369a1' }}
                      />
                    </div>
                  </div>

                  {/* Card CROP TOP */}
                  <div style={{ backgroundColor: 'white', padding: '0.85rem', borderRadius: '10px', border: '1.5px solid #f59e0b', display: 'flex', flexDirection: 'column', gap: '0.5rem', boxShadow: '0 1px 3px rgba(0,0,0,0.05)' }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                      <span style={{ fontSize: '0.8rem', fontWeight: '950', color: '#b45309' }}>✨ CROP TOP</span>
                      <span style={{ fontSize: '0.65rem', backgroundColor: '#fef3c7', color: '#b45309', padding: '2px 6px', borderRadius: '4px', fontWeight: '800' }}>Todos los Crop Tops</span>
                    </div>

                    <div>
                      <label style={{ display: 'block', fontSize: '0.68rem', fontWeight: '750', color: '#64748b', marginBottom: '0.15rem' }}>Modalidad</label>
                      <select
                        value={priceListForm.croptop_discount_type}
                        onChange={e => setPriceListForm({ ...priceListForm, croptop_discount_type: e.target.value })}
                        style={{ width: '100%', padding: '0.45rem 0.5rem', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '0.78rem', fontWeight: '750', backgroundColor: '#fff' }}
                      >
                        <option value="precio_fijo">Precio Fijo Especial ($)</option>
                        <option value="porcentaje">Porcentaje Descuento (%)</option>
                        <option value="valor">Monto Fijo a Descontar ($)</option>
                      </select>
                    </div>

                    <div>
                      <label style={{ display: 'block', fontSize: '0.68rem', fontWeight: '750', color: '#64748b', marginBottom: '0.15rem' }}>Valor a Aplicar</label>
                      <input
                        type="number"
                        placeholder={priceListForm.croptop_discount_type === 'precio_fijo' ? 'Ej: 22000' : priceListForm.croptop_discount_type === 'porcentaje' ? 'Ej: 15' : 'Ej: 5000'}
                        value={priceListForm.croptop_discount_val}
                        onChange={e => setPriceListForm({ ...priceListForm, croptop_discount_val: e.target.value })}
                        style={{ width: '100%', padding: '0.45rem 0.5rem', borderRadius: '6px', border: '1.5px solid #fde68a', fontSize: '0.85rem', fontWeight: '900', color: '#b45309' }}
                      />
                    </div>
                  </div>
                </div>

                {/* Categorías del Maestro (todas las categorías adicionales) */}
                {(() => {
                  const q = modalExtraCatSearch.trim().toLowerCase();
                  const extraCats = (masterCategories || [])
                    .map(c => (c.categoria || '').trim())
                    .filter(name => {
                      if (!name) return false;
                      const up = name.toUpperCase();
                      if (up.startsWith('NO USAR')) return false;
                      if (up === 'BODY' || up === 'TOP' || up === 'CROP TOP' || up === 'CROP-TOP') return false;
                      if (q) return name.toLowerCase().includes(q);
                      // Si no hay búsqueda, mostrar primero las categorías distintas a Body/Top/Crop o que ya tengan regla configurada
                      const hasRule = Boolean(priceListForm.extra_category_rules?.[name]?.val);
                      return hasRule || (!up.startsWith('BODY ') && !up.startsWith('TOP ') && !up.startsWith('CROP '));
                    });

                  return (
                    <div style={{ borderTop: '1px dashed #f472b6', paddingTop: '0.75rem', display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem' }}>
                        <span style={{ fontSize: '0.76rem', fontWeight: '850', color: '#9d174d' }}>
                          ✨ Otras Categorías del Maestro ({extraCats.length})
                        </span>
                        <input
                          type="text"
                          placeholder="Buscar categoría (ej: Paquete, Chaqueta, Body...)"
                          value={modalExtraCatSearch}
                          onChange={e => setModalExtraCatSearch(e.target.value)}
                          style={{ padding: '0.35rem 0.65rem', borderRadius: '6px', border: '1px solid #f472b6', fontSize: '0.74rem', minWidth: '220px', backgroundColor: 'white' }}
                        />
                      </div>

                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '0.65rem', maxHeight: '240px', overflowY: 'auto', paddingRight: '0.2rem' }}>
                        {extraCats.map(catName => {
                          const rule = priceListForm.extra_category_rules?.[catName] || { type: 'precio_fijo', val: '' };
                          return (
                            <div key={catName} style={{ backgroundColor: 'white', padding: '0.75rem', borderRadius: '10px', border: '1.5px solid #e2e8f0', display: 'flex', flexDirection: 'column', gap: '0.45rem' }}>
                              <span style={{ fontSize: '0.76rem', fontWeight: '900', color: '#0f172a' }}>{catName}</span>
                              <select
                                value={rule.type}
                                onChange={e => setPriceListForm({
                                  ...priceListForm,
                                  extra_category_rules: {
                                    ...(priceListForm.extra_category_rules || {}),
                                    [catName]: { type: e.target.value, val: rule.val }
                                  }
                                })}
                                style={{ width: '100%', padding: '0.35rem', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '0.72rem', fontWeight: '700', backgroundColor: '#fff' }}
                              >
                                <option value="precio_fijo">Precio Fijo Especial ($)</option>
                                <option value="porcentaje">Porcentaje Descuento (%)</option>
                                <option value="valor">Monto Fijo a Descontar ($)</option>
                              </select>
                              <input
                                type="number"
                                placeholder="Valor (ej: 25000)"
                                value={rule.val}
                                onChange={e => setPriceListForm({
                                  ...priceListForm,
                                  extra_category_rules: {
                                    ...(priceListForm.extra_category_rules || {}),
                                    [catName]: { type: rule.type, val: e.target.value }
                                  }
                                })}
                                style={{ width: '100%', padding: '0.35rem 0.5rem', borderRadius: '6px', border: '1.5px solid #cbd5e1', fontSize: '0.8rem', fontWeight: '850', color: '#0f172a' }}
                              />
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })()}
              </div>

              {/* REGLA 3: DESCUENTO GLOBAL BASE */}
              <div style={{ backgroundColor: '#f8fafc', padding: '1rem', borderRadius: '12px', border: '1.5px solid #e2e8f0', display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                <label style={{ fontSize: '0.8rem', fontWeight: '850', color: '#334155', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                  🏷️ Descuento Base / Global para el Cliente
                </label>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
                  <div>
                    <span style={{ display: 'block', fontSize: '0.72rem', fontWeight: '750', color: '#64748b', marginBottom: '0.25rem' }}>Tipo de Descuento</span>
                    <select
                      value={priceListForm.tipo_descuento_global}
                      onChange={e => setPriceListForm({ ...priceListForm, tipo_descuento_global: e.target.value })}
                      style={{ width: '100%', padding: '0.55rem 0.65rem', borderRadius: '8px', border: '1px solid var(--border)', fontSize: '0.85rem', backgroundColor: 'white', fontWeight: '700' }}
                    >
                      <option value="porcentaje">Porcentaje (%)</option>
                      <option value="valor">Monto Fijo ($)</option>
                    </select>
                  </div>
                  <div>
                    <span style={{ display: 'block', fontSize: '0.72rem', fontWeight: '750', color: '#64748b', marginBottom: '0.25rem' }}>Valor a Descontar</span>
                    <input
                      type="number"
                      placeholder={priceListForm.tipo_descuento_global === 'porcentaje' ? 'Ej: 15' : 'Ej: 5000'}
                      value={priceListForm.valor_descuento_global}
                      onChange={e => setPriceListForm({ ...priceListForm, valor_descuento_global: e.target.value })}
                      style={{ width: '100%', padding: '0.55rem 0.65rem', borderRadius: '8px', border: '1px solid var(--border)', fontSize: '0.85rem', fontWeight: '800' }}
                    />
                  </div>
                </div>
                <p style={{ fontSize: '0.68rem', color: '#64748b', margin: 0 }}>
                  Aplica a todos los productos del cliente salvo que tengan un precio específico en la tabla de categorías.
                </p>
              </div>

              {/* REGLA 3: SELECCIÓN DE CATEGORÍAS */}
              <div style={{ backgroundColor: '#fffbeb', padding: '1rem', borderRadius: '12px', border: '1.5px solid #fef3c7', display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                <label style={{ fontSize: '0.8rem', fontWeight: '850', color: '#92400e', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                  🎯 Alcance por Categorías de Productos
                </label>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                  <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.8rem', fontWeight: '750', color: '#78350f', cursor: 'pointer' }}>
                    <input
                      type="radio"
                      name="cat_scope"
                      checked={priceListForm.aplica_todas_categorias !== false}
                      onChange={() => setPriceListForm({ ...priceListForm, aplica_todas_categorias: true })}
                      style={{ accentColor: '#d97706' }}
                    />
                    Aplica a <strong>Todas las categorías</strong> del catálogo
                  </label>

                  <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.8rem', fontWeight: '750', color: '#78350f', cursor: 'pointer' }}>
                    <input
                      type="radio"
                      name="cat_scope"
                      checked={priceListForm.aplica_todas_categorias === false}
                      onChange={() => setPriceListForm({ ...priceListForm, aplica_todas_categorias: false })}
                      style={{ accentColor: '#d97706' }}
                    />
                    Aplica únicamente a <strong>Categorías específicas</strong>
                  </label>
                </div>

                {priceListForm.aplica_todas_categorias === false && (
                  <div style={{ marginTop: '0.5rem', backgroundColor: 'white', padding: '0.85rem', borderRadius: '10px', border: '1.5px solid #fde68a', display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
                    {/* Sub-tabs for scope selector */}
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid #f1f5f9', paddingBottom: '0.4rem' }}>
                      <div style={{ display: 'flex', gap: '0.35rem' }}>
                        <button
                          type="button"
                          onClick={() => setModalScopeTab('categories')}
                          style={{
                            padding: '0.3rem 0.6rem',
                            borderRadius: '6px',
                            border: 'none',
                            backgroundColor: modalScopeTab === 'categories' ? '#d97706' : '#f1f5f9',
                            color: modalScopeTab === 'categories' ? 'white' : '#64748b',
                            fontSize: '0.72rem',
                            fontWeight: '800',
                            cursor: 'pointer'
                          }}
                        >
                          🏷️ Categorías ({getAllPremiumCategories(products, masterCategories).length})
                        </button>
                        <button
                          type="button"
                          onClick={() => setModalScopeTab('products')}
                          style={{
                            padding: '0.3rem 0.6rem',
                            borderRadius: '6px',
                            border: 'none',
                            backgroundColor: modalScopeTab === 'products' ? '#d97706' : '#f1f5f9',
                            color: modalScopeTab === 'products' ? 'white' : '#64748b',
                            fontSize: '0.72rem',
                            fontWeight: '800',
                            cursor: 'pointer'
                          }}
                        >
                          📦 Referencia & Producto ({products.length})
                        </button>
                      </div>

                      <div style={{ display: 'flex', gap: '0.35rem' }}>
                        <button
                          type="button"
                          onClick={() => {
                            if (modalScopeTab === 'categories') {
                              const allCats = getAllPremiumCategories(products, masterCategories);
                              setPriceListForm({ ...priceListForm, categorias_permitidas: Array.from(new Set([...(priceListForm.categorias_permitidas || []), ...allCats])) });
                            } else {
                              const allProdIds = products.map(p => p.id);
                              setPriceListForm({ ...priceListForm, categorias_permitidas: Array.from(new Set([...(priceListForm.categorias_permitidas || []), ...allProdIds])) });
                            }
                          }}
                          style={{ fontSize: '0.65rem', padding: '0.2rem 0.5rem', borderRadius: '4px', border: '1px solid #cbd5e1', background: '#f8fafc', cursor: 'pointer', fontWeight: '800' }}
                        >
                          Marcar Todas
                        </button>
                        <button
                          type="button"
                          onClick={() => setPriceListForm({ ...priceListForm, categorias_permitidas: [] })}
                          style={{ fontSize: '0.65rem', padding: '0.2rem 0.5rem', borderRadius: '4px', border: '1px solid #fee2e2', color: '#dc2626', background: '#fff5f5', cursor: 'pointer', fontWeight: '800' }}
                        >
                          Limpiar
                        </button>
                      </div>
                    </div>

                    {/* Quick Search for Products tab */}
                    {modalScopeTab === 'products' && (
                      <input
                        type="text"
                        placeholder="Buscar por Referencia o Producto..."
                        value={modalScopeSearch}
                        onChange={e => setModalScopeSearch(e.target.value)}
                        style={{ padding: '0.4rem 0.65rem', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '0.75rem', outline: 'none' }}
                      />
                    )}

                    {/* Scope Items List */}
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem', maxHeight: '160px', overflowY: 'auto', paddingRight: '0.2rem' }}>
                      {modalScopeTab === 'categories' ? (
                        getAllPremiumCategories(products, masterCategories).map((catName) => {
                          const cat = catName;
                          const isChecked = (priceListForm.categorias_permitidas || []).includes(cat);
                          return (
                            <label
                              key={cat}
                              style={{
                                padding: '0.35rem 0.65rem',
                                borderRadius: '20px',
                                border: isChecked ? '1.5px solid #d97706' : '1px solid #e2e8f0',
                                backgroundColor: isChecked ? '#fef3c7' : '#f8fafc',
                                color: isChecked ? '#92400e' : '#64748b',
                                fontSize: '0.75rem',
                                fontWeight: isChecked ? '850' : '600',
                                cursor: 'pointer',
                                display: 'flex',
                                alignItems: 'center',
                                gap: '0.35rem'
                              }}
                            >
                              <input
                                type="checkbox"
                                checked={isChecked}
                                onChange={e => {
                                  const current = priceListForm.categorias_permitidas || [];
                                  const updated = e.target.checked
                                    ? [...current, cat]
                                    : current.filter(c => c !== cat);
                                  setPriceListForm({ ...priceListForm, categorias_permitidas: updated });
                                }}
                                style={{ display: 'none' }}
                              />
                              {isChecked ? '✓ ' : ''}{cat}
                            </label>
                          );
                        })
                      ) : (
                        products.filter(p => {
                          const sq = modalScopeSearch.trim().toLowerCase();
                          const prodCat = getPremiumReferenceCategory(p);
                          return !sq || 
                            (p.codigo_referencia || '').toLowerCase().includes(sq) ||
                            (p.nombre_producto || '').toLowerCase().includes(sq) ||
                            prodCat.toLowerCase().includes(sq);
                        }).map((p) => {
                          const isChecked = (priceListForm.categorias_permitidas || []).includes(p.id) || (priceListForm.categorias_permitidas || []).includes(p.codigo_referencia);
                          const prodCat = getPremiumReferenceCategory(p);
                          return (
                            <label
                              key={p.id}
                              style={{
                                padding: '0.35rem 0.65rem',
                                borderRadius: '8px',
                                border: isChecked ? '1.5px solid #d97706' : '1px solid #e2e8f0',
                                backgroundColor: isChecked ? '#fef3c7' : '#f8fafc',
                                color: isChecked ? '#92400e' : '#475569',
                                fontSize: '0.72rem',
                                fontWeight: isChecked ? '850' : '600',
                                cursor: 'pointer',
                                display: 'flex',
                                alignItems: 'center',
                                gap: '0.35rem'
                              }}
                            >
                              <input
                                type="checkbox"
                                checked={isChecked}
                                onChange={e => {
                                  const current = priceListForm.categorias_permitidas || [];
                                  const updated = e.target.checked
                                    ? [...current, p.id]
                                    : current.filter(c => c !== p.id && c !== p.codigo_referencia);
                                  setPriceListForm({ ...priceListForm, categorias_permitidas: updated });
                                }}
                                style={{ display: 'none' }}
                              />
                              <span style={{ fontFamily: 'monospace', fontWeight: '900', color: isChecked ? '#b45309' : '#0f172a' }}>
                                [{p.codigo_referencia || 'REF'}]
                              </span>
                              <span>{p.nombre_producto}</span>
                              <span style={{ fontSize: '0.65rem', color: '#94a3b8' }}>({prodCat})</span>
                            </label>
                          );
                        })
                      )}
                    </div>
                  </div>
                )}
              </div>

              {/* REGLA 4: PRENDAS EXCLUIDAS / EXCEPCIONES (SIN DESCUENTO) */}
              <div style={{ backgroundColor: '#fef2f2', padding: '1rem', borderRadius: '12px', border: '1.5px solid #fecaca', display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <label style={{ fontSize: '0.8rem', fontWeight: '850', color: '#991b1b', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                    🚫 Prendas Excluidas / Excepciones (Sin Descuento)
                  </label>
                  <span style={{ fontSize: '0.68rem', fontWeight: '800', backgroundColor: '#fee2e2', color: '#b91c1c', padding: '0.15rem 0.5rem', borderRadius: '6px' }}>
                    {(priceListForm.excepciones_productos || []).length} seleccionadas
                  </span>
                </div>
                <p style={{ fontSize: '0.7rem', color: '#7f1d1d', margin: 0 }}>
                  A las prendas seleccionadas aquí <strong>NUNCA se les aplicará ningún descuento</strong> (mantendrán siempre su precio base estándar en el POS aunque pertenezcan a la lista o categoría).
                </p>

                <input
                  type="text"
                  placeholder="Buscar prendas para agregar como excepción..."
                  value={pricingExceptionSearch}
                  onChange={e => setPricingExceptionSearch(e.target.value)}
                  style={{ padding: '0.45rem 0.65rem', borderRadius: '6px', border: '1px solid #fca5a5', fontSize: '0.78rem', backgroundColor: 'white', outline: 'none' }}
                />

                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem', maxHeight: '150px', overflowY: 'auto', paddingRight: '0.2rem', backgroundColor: 'white', padding: '0.6rem', borderRadius: '8px', border: '1px solid #fecaca' }}>
                  {products.filter(p => {
                    const sq = pricingExceptionSearch.trim().toLowerCase();
                    const prodCat = getPremiumReferenceCategory(p);
                    return !sq || 
                      (p.codigo_referencia || '').toLowerCase().includes(sq) ||
                      (p.nombre_producto || '').toLowerCase().includes(sq) ||
                      prodCat.toLowerCase().includes(sq);
                  }).map(p => {
                    const isExempt = (priceListForm.excepciones_productos || []).includes(p.id) || (priceListForm.excepciones_productos || []).includes(p.codigo_referencia);
                    return (
                      <label
                        key={p.id}
                        style={{
                          padding: '0.35rem 0.65rem',
                          borderRadius: '6px',
                          border: isExempt ? '1.5px solid #dc2626' : '1px solid #e2e8f0',
                          backgroundColor: isExempt ? '#fee2e2' : '#f8fafc',
                          color: isExempt ? '#991b1b' : '#475569',
                          fontSize: '0.72rem',
                          fontWeight: isExempt ? '850' : '600',
                          cursor: 'pointer',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '0.35rem'
                        }}
                      >
                        <input
                          type="checkbox"
                          checked={isExempt}
                          onChange={e => {
                            const current = priceListForm.excepciones_productos || [];
                            const updated = e.target.checked
                              ? [...current, p.id]
                              : current.filter(c => c !== p.id && c !== p.codigo_referencia);
                            setPriceListForm({ ...priceListForm, excepciones_productos: updated });
                          }}
                          style={{ display: 'none' }}
                        />
                        <span style={{ fontFamily: 'monospace', fontWeight: '900', color: isExempt ? '#b91c1c' : '#0f172a' }}>
                          [{p.codigo_referencia || 'REF'}]
                        </span>
                        <span>{p.nombre_producto}</span>
                        {isExempt && <span style={{ color: '#dc2626', fontWeight: '900' }}>✕ Sin Descuento</span>}
                      </label>
                    );
                  })}
                </div>
              </div>

              <div>
                <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', cursor: 'pointer', fontSize: '0.85rem', fontWeight: '750' }}>
                  <input
                    type="checkbox"
                    checked={priceListForm.activo}
                    onChange={e => setPriceListForm({ ...priceListForm, activo: e.target.checked })}
                    style={{ width: '16px', height: '16px', accentColor: 'var(--primary)' }}
                  />
                  Lista de Precios Habilitada y Activa para el POS
                </label>
              </div>

              <div style={{ display: 'flex', gap: '1rem', marginTop: '0.5rem' }}>
                <button type="button" onClick={() => setShowPriceListModal(false)} className="btn" style={{ flex: 1, padding: '0.75rem' }}>Cancelar</button>
                <button type="submit" disabled={savingPriceList} className="btn btn-primary" style={{ flex: 1, padding: '0.75rem', fontWeight: '850' }}>
                  {savingPriceList ? 'Guardando...' : 'Guardar Lista y Reglas'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* SHIFT SCHEDULE / ASSIGN MODAL */}
      {showShiftModal && (
        <div style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.4)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 100, backdropFilter: 'blur(4px)' }}>
          <div className="card" style={{ width: '90%', maxWidth: '450px', padding: '2rem', borderRadius: '16px', backgroundColor: 'white' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '1.5rem', alignItems: 'center' }}>
              <h3 style={{ margin: 0, fontWeight: '900' }}>{shiftForm.id ? 'Editar Turno' : 'Programar Turno'}</h3>
              <button onClick={() => setShowShiftModal(false)} style={{ border: 'none', backgroundColor: 'transparent', cursor: 'pointer' }}><X size={20} /></button>
            </div>
            
            <form onSubmit={handleSaveShift} style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
              <div>
                <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: '700', marginBottom: '0.4rem' }}>Sucursal / Tienda</label>
                <select
                  required
                  value={shiftForm.store_id}
                  onChange={e => setShiftForm({ ...shiftForm, store_id: e.target.value })}
                  style={{ width: '100%', padding: '0.625rem', borderRadius: '8px', border: '1px solid var(--border)', fontSize: '0.875rem' }}
                >
                  <option value="">Seleccionar tienda...</option>
                  {stores.map(s => <option key={s.id} value={s.id}>{s.nombre}</option>)}
                </select>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: '700', marginBottom: '0.4rem' }}>Empleado / Cajero</label>
                <select
                  required
                  value={shiftForm.user_id}
                  onChange={e => setShiftForm({ ...shiftForm, user_id: e.target.value })}
                  style={{ width: '100%', padding: '0.625rem', borderRadius: '8px', border: '1px solid var(--border)', fontSize: '0.875rem' }}
                >
                  <option value="">Seleccionar empleado...</option>
                  {profilesList.map(u => (
                    <option key={u.id} value={u.id}>{u.full_name || u.email}</option>
                  ))}
                </select>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: '700', marginBottom: '0.4rem' }}>Fecha</label>
                <input
                  type="date"
                  required
                  value={shiftForm.fecha}
                  onChange={e => setShiftForm({ ...shiftForm, fecha: e.target.value })}
                  style={{ width: '100%', padding: '0.625rem', borderRadius: '8px', border: '1px solid var(--border)', fontSize: '0.875rem' }}
                />
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: '700', marginBottom: '0.4rem' }}>Hora Entrada</label>
                  <input
                    type="time"
                    required
                    value={shiftForm.hora_entrada}
                    onChange={e => setShiftForm({ ...shiftForm, hora_entrada: e.target.value })}
                    style={{ width: '100%', padding: '0.625rem', borderRadius: '8px', border: '1px solid var(--border)', fontSize: '0.875rem' }}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: '700', marginBottom: '0.4rem' }}>Hora Salida</label>
                  <input
                    type="time"
                    required
                    value={shiftForm.hora_salida}
                    onChange={e => setShiftForm({ ...shiftForm, hora_salida: e.target.value })}
                    style={{ width: '100%', padding: '0.625rem', borderRadius: '8px', border: '1px solid var(--border)', fontSize: '0.875rem' }}
                  />
                </div>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: '700', marginBottom: '0.4rem' }}>Estado Asistencia</label>
                <select
                  value={shiftForm.estado}
                  onChange={e => setShiftForm({ ...shiftForm, estado: e.target.value })}
                  style={{ width: '100%', padding: '0.625rem', borderRadius: '8px', border: '1px solid var(--border)', fontSize: '0.875rem' }}
                >
                  <option value="programado">Programado</option>
                  <option value="cumplido">Cumplido / Asistido</option>
                  <option value="tardanza">Retraso / Tardanza</option>
                  <option value="ausente">Ausente / Falta</option>
                </select>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: '700', marginBottom: '0.4rem' }}>Observaciones</label>
                <textarea
                  placeholder="Comentarios adicionales"
                  value={shiftForm.observaciones}
                  onChange={e => setShiftForm({ ...shiftForm, observaciones: e.target.value })}
                  style={{ width: '100%', padding: '0.625rem', borderRadius: '8px', border: '1px solid var(--border)', fontSize: '0.875rem', minHeight: '60px', fontFamily: 'inherit' }}
                />
              </div>

              <div style={{ display: 'flex', gap: '1rem', marginTop: '1rem' }}>
                <button type="button" onClick={() => setShowShiftModal(false)} className="btn" style={{ flex: 1 }}>Cancelar</button>
                <button type="submit" disabled={savingShift} className="btn btn-primary" style={{ flex: 1 }}>
                  {savingShift ? 'Guardando...' : 'Guardar Turno'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* STORE CREATE/EDIT MODAL */}
      {showStoreModal && (
        <div style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.4)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 100, backdropFilter: 'blur(4px)' }}>
          <div className="card" style={{ width: '90%', maxWidth: '500px', padding: '2rem', borderRadius: '16px', backgroundColor: 'white' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '1.5rem', alignItems: 'center' }}>
              <h3 style={{ margin: 0, fontWeight: '900' }}>{storeForm.id ? 'Editar Sucursal' : 'Nueva Sucursal'}</h3>
              <button onClick={() => setShowStoreModal(false)} style={{ border: 'none', backgroundColor: 'transparent', cursor: 'pointer' }}><X size={20} /></button>
            </div>
            
            <form onSubmit={handleSaveStore} style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
              <div>
                <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: '700', marginBottom: '0.4rem' }}>Código sucursal</label>
                <input
                  type="text"
                  required
                  placeholder="Ej: TN-01"
                  value={storeForm.codigo}
                  onChange={e => setStoreForm({ ...storeForm, codigo: e.target.value })}
                  style={{ width: '100%', padding: '0.625rem', borderRadius: '8px', border: '1px solid var(--border)', fontSize: '0.875rem' }}
                />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: '700', marginBottom: '0.4rem' }}>Nombre sucursal</label>
                <input
                  type="text"
                  required
                  placeholder="Ej: Outlet Breiner"
                  value={storeForm.nombre}
                  onChange={e => setStoreForm({ ...storeForm, nombre: e.target.value })}
                  style={{ width: '100%', padding: '0.625rem', borderRadius: '8px', border: '1px solid var(--border)', fontSize: '0.875rem' }}
                />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: '700', marginBottom: '0.4rem' }}>Ciudad</label>
                <input
                  type="text"
                  required
                  placeholder="Ej: Medellín"
                  value={storeForm.ciudad}
                  onChange={e => setStoreForm({ ...storeForm, ciudad: e.target.value })}
                  style={{ width: '100%', padding: '0.625rem', borderRadius: '8px', border: '1px solid var(--border)', fontSize: '0.875rem' }}
                />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: '700', marginBottom: '0.4rem' }}>Dirección física</label>
                <input
                  type="text"
                  placeholder="Ej: Calle 10 # 43"
                  value={storeForm.direccion}
                  onChange={e => setStoreForm({ ...storeForm, direccion: e.target.value })}
                  style={{ width: '100%', padding: '0.625rem', borderRadius: '8px', border: '1px solid var(--border)', fontSize: '0.875rem' }}
                />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: '700', marginBottom: '0.4rem' }}>Responsable Tienda</label>
                <select
                  required
                  value={storeForm.responsable}
                  onChange={e => setStoreForm({ ...storeForm, responsable: e.target.value })}
                  style={{ width: '100%', padding: '0.625rem', borderRadius: '8px', border: '1px solid var(--border)', fontSize: '0.875rem' }}
                >
                  <option value="">Seleccionar responsable...</option>
                  {profilesList.map(u => (
                    <option key={u.id} value={u.full_name || u.email}>{u.full_name || u.email}</option>
                  ))}
                </select>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: '700', marginBottom: '0.4rem' }}>Teléfono contacto</label>
                <input
                  type="text"
                  placeholder="Número telefónico"
                  value={storeForm.telefono}
                  onChange={e => setStoreForm({ ...storeForm, telefono: e.target.value })}
                  style={{ width: '100%', padding: '0.625rem', borderRadius: '8px', border: '1px solid var(--border)', fontSize: '0.875rem' }}
                />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: '700', marginBottom: '0.4rem' }}>
                  Bodega de Producto Terminado (Exclusiva)
                </label>
                <select
                  value={storeForm.bodega_asociada_id}
                  onChange={e => setStoreForm({ ...storeForm, bodega_asociada_id: e.target.value })}
                  style={{ width: '100%', padding: '0.625rem', borderRadius: '8px', border: '1px solid var(--border)', fontSize: '0.875rem' }}
                >
                  <option value="">Ninguna...</option>
                  {warehouses.map(w => {
                    const occupiedByOther = stores.find(st => st.id !== storeForm.id && st.bodega_asociada_id === w.id);
                    return (
                      <option key={w.id} value={w.id} disabled={!!occupiedByOther}>
                        {w.nombre_bodega} {occupiedByOther ? `(Ya conectada a ${occupiedByOther.nombre})` : ''}
                      </option>
                    );
                  })}
                </select>
                <span style={{ fontSize: '0.68rem', color: '#64748b', marginTop: '0.2rem', display: 'block' }}>
                  * Cada punto de venta debe tener una única bodega exclusiva.
                </span>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: '700', marginBottom: '0.4rem' }}>Resolución DIAN</label>
                <input
                  type="text"
                  placeholder="Nro Facturación DIAN"
                  value={storeForm.resolucion_nro}
                  onChange={e => setStoreForm({ ...storeForm, resolucion_nro: e.target.value })}
                  style={{ width: '100%', padding: '0.625rem', borderRadius: '8px', border: '1px solid var(--border)', fontSize: '0.875rem' }}
                />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: '800', color: '#166534', marginBottom: '0.4rem' }}>
                  🎯 Meta de Venta Mensual ($ COP)
                </label>
                <input
                  type="number"
                  placeholder="Ej: 50000000"
                  value={storeForm.meta_mensual}
                  onChange={e => setStoreForm({ ...storeForm, meta_mensual: e.target.value })}
                  style={{ width: '100%', padding: '0.625rem', borderRadius: '8px', border: '1.5px solid #86efac', fontSize: '0.875rem', fontWeight: '800', backgroundColor: '#f0fdf4' }}
                />
              </div>

              <div style={{ gridColumn: 'span 2' }}>
                <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: '700', marginBottom: '0.4rem' }}>Estado</label>
                <select
                  value={storeForm.estado}
                  onChange={e => setStoreForm({ ...storeForm, estado: e.target.value })}
                  style={{ width: '100%', padding: '0.625rem', borderRadius: '8px', border: '1px solid var(--border)', fontSize: '0.875rem' }}
                >
                  <option value="activo">Activo</option>
                  <option value="inactivo">Inactivo</option>
                </select>
              </div>

              <div style={{ gridColumn: 'span 2', display: 'flex', gap: '1rem', marginTop: '1rem' }}>
                <button type="button" onClick={() => setShowStoreModal(false)} className="btn" style={{ flex: 1 }}>Cancelar</button>
                <button type="submit" disabled={savingStore} className="btn btn-primary" style={{ flex: 1 }}>
                  {savingStore ? 'Guardando...' : 'Guardar Sucursal'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: CONECTAR BODEGA EXCLUSIVA A UN PUNTO DE VENTA Y TRASLADAR STOCK */}
      {showConnectWarehouseModal && selectedStoreForConnection && (
        <div style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 110, backdropFilter: 'blur(4px)' }}>
          <div className="card" style={{ width: '90%', maxWidth: '540px', padding: '2rem', borderRadius: '16px', backgroundColor: 'white', boxShadow: '0 25px 50px -12px rgba(0,0,0,0.25)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '1.25rem', alignItems: 'flex-start' }}>
              <div>
                <h3 style={{ margin: 0, fontWeight: '950', fontSize: '1.2rem', color: '#0f172a' }}>
                  🔗 Conectar Bodega a Punto de Venta
                </h3>
                <p style={{ margin: '0.2rem 0 0', fontSize: '0.8rem', color: '#64748b' }}>
                  Sucursal: <strong>{selectedStoreForConnection.nombre} ({selectedStoreForConnection.codigo})</strong>
                </p>
              </div>
              <button onClick={() => setShowConnectWarehouseModal(false)} style={{ border: 'none', backgroundColor: 'transparent', cursor: 'pointer', color: '#64748b' }}>
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleExecuteConnectWarehouse} style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
              <div style={{ backgroundColor: '#f8fafc', padding: '1rem', borderRadius: '10px', border: '1px solid #e2e8f0', fontSize: '0.82rem', color: '#334155' }}>
                <div style={{ marginBottom: '0.4rem' }}>
                  <span style={{ color: '#64748b' }}>Bodega Actual: </span>
                  <strong style={{ color: '#0f172a' }}>{selectedStoreForConnection.warehouses?.nombre_bodega || 'Sin Bodega Conectada'}</strong>
                </div>
                <div>
                  <span style={{ color: '#64748b' }}>Regla de Negocio: </span>
                  <strong style={{ color: '#80082E' }}>Un punto de venta solo puede tener 1 única bodega exclusiva.</strong>
                </div>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: '800', color: '#0f172a', marginBottom: '0.5rem' }}>
                  Seleccionar Bodega de Destino para este Punto:
                </label>
                <select
                  required
                  value={newWarehouseIdForStore}
                  onChange={e => setNewWarehouseIdForStore(e.target.value)}
                  style={{ width: '100%', padding: '0.75rem', borderRadius: '8px', border: '1.5px solid #cbd5e1', fontSize: '0.9rem', fontWeight: '600' }}
                >
                  <option value="">Selecciona una bodega...</option>
                  {warehouses.map(w => {
                    const occupiedByOther = stores.find(st => st.id !== selectedStoreForConnection.id && st.bodega_asociada_id === w.id);
                    return (
                      <option key={w.id} value={w.id} disabled={!!occupiedByOther}>
                        {w.nombre_bodega} ({w.tipo}) {occupiedByOther ? `— [En uso por: ${occupiedByOther.nombre}]` : ''}
                      </option>
                    );
                  })}
                </select>
              </div>

              {selectedStoreForConnection.bodega_asociada_id && (
                <div style={{ backgroundColor: '#f0fdf4', padding: '1rem', borderRadius: '10px', border: '1.5px solid #86efac' }}>
                  <label style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', cursor: 'pointer', margin: 0 }}>
                    <input
                      type="checkbox"
                      checked={migrateExistingStock}
                      onChange={e => setMigrateExistingStock(e.target.checked)}
                      style={{ width: '18px', height: '18px', accentColor: '#16a34a' }}
                    />
                    <div style={{ display: 'flex', flexDirection: 'column' }}>
                      <span style={{ fontSize: '0.85rem', fontWeight: '800', color: '#166534' }}>
                        📦 Trasladar automáticamente todo el inventario existente
                      </span>
                      <span style={{ fontSize: '0.74rem', color: '#15803d' }}>
                        Mueve todo el stock disponible y las prendas unitarias de la bodega anterior a la nueva bodega elegida, registrando kardex y dejando la bodega anterior en 0.
                      </span>
                    </div>
                  </label>
                </div>
              )}

              <div style={{ display: 'flex', gap: '1rem', marginTop: '0.5rem' }}>
                <button
                  type="button"
                  onClick={() => setShowConnectWarehouseModal(false)}
                  className="btn"
                  style={{ flex: 1, padding: '0.75rem', borderRadius: '8px' }}
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={isConnectingWarehouse || !newWarehouseIdForStore}
                  className="btn btn-primary"
                  style={{ flex: 1.5, padding: '0.75rem', borderRadius: '8px', fontWeight: '900', backgroundColor: '#80082E', border: 'none', color: 'white', cursor: isConnectingWarehouse ? 'not-allowed' : 'pointer' }}
                >
                  {isConnectingWarehouse ? 'Procesando conexión y traslado...' : 'Confirmar Conexión'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* REGISTER CREATE/EDIT MODAL */}
      {showRegisterModal && (
        <div style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.4)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 100, backdropFilter: 'blur(4px)' }}>
          <div className="card" style={{ width: '90%', maxWidth: '400px', padding: '2rem', borderRadius: '16px', backgroundColor: 'white' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '1.5rem', alignItems: 'center' }}>
              <h3 style={{ margin: 0, fontWeight: '900' }}>{registerForm.id ? 'Editar Caja' : 'Nueva Caja POS'}</h3>
              <button onClick={() => setShowRegisterModal(false)} style={{ border: 'none', backgroundColor: 'transparent', cursor: 'pointer' }}><X size={20} /></button>
            </div>
            
            <form onSubmit={handleSaveRegister} style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
              <div>
                <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: '700', marginBottom: '0.4rem' }}>Código caja</label>
                <input
                  type="text"
                  required
                  placeholder="Ej: CAJA-01"
                  value={registerForm.codigo_caja}
                  onChange={e => setRegisterForm({ ...registerForm, codigo_caja: e.target.value })}
                  style={{ width: '100%', padding: '0.625rem', borderRadius: '8px', border: '1px solid var(--border)', fontSize: '0.875rem' }}
                />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: '700', marginBottom: '0.4rem' }}>Sucursal asignada</label>
                <select
                  required
                  value={registerForm.store_id}
                  onChange={e => setRegisterForm({ ...registerForm, store_id: e.target.value })}
                  style={{ width: '100%', padding: '0.625rem', borderRadius: '8px', border: '1px solid var(--border)', fontSize: '0.875rem' }}
                >
                  <option value="">Seleccionar Sucursal...</option>
                  {stores.map(s => (
                    <option key={s.id} value={s.id}>{s.nombre}</option>
                  ))}
                </select>
              </div>

              <div style={{ display: 'flex', gap: '1rem', marginTop: '1rem' }}>
                <button type="button" onClick={() => setShowRegisterModal(false)} className="btn" style={{ flex: 1 }}>Cancelar</button>
                <button type="submit" disabled={savingRegister} className="btn btn-primary" style={{ flex: 1 }}>
                  {savingRegister ? 'Guardando...' : 'Guardar Caja'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* PROMO CREATE/EDIT MODAL */}
      {showPromoModal && (
        <div style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.4)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 100, backdropFilter: 'blur(4px)' }}>
          <div className="card" style={{ width: '90%', maxWidth: '400px', padding: '2rem', borderRadius: '16px', backgroundColor: 'white' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '1.5rem', alignItems: 'center' }}>
              <h3 style={{ margin: 0, fontWeight: '900' }}>{promoForm.id ? 'Editar Promoción' : 'Nueva Promoción'}</h3>
              <button onClick={() => setShowPromoModal(false)} style={{ border: 'none', backgroundColor: 'transparent', cursor: 'pointer' }}><X size={20} /></button>
            </div>
            
            <form onSubmit={handleSavePromo} style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
              <div>
                <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: '700', marginBottom: '0.4rem' }}>Nombre Promoción</label>
                <input
                  type="text"
                  required
                  placeholder="Ej: Black Friday 15%"
                  value={promoForm.nombre}
                  onChange={e => setPromoForm({ ...promoForm, nombre: e.target.value })}
                  style={{ width: '100%', padding: '0.625rem', borderRadius: '8px', border: '1px solid var(--border)', fontSize: '0.875rem' }}
                />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: '700', marginBottom: '0.4rem' }}>Tipo descuento</label>
                <select
                  value={promoForm.tipo}
                  onChange={e => setPromoForm({ ...promoForm, tipo: e.target.value })}
                  style={{ width: '100%', padding: '0.625rem', borderRadius: '8px', border: '1px solid var(--border)', fontSize: '0.875rem' }}
                >
                  <option value="Porcentaje">Porcentaje (%)</option>
                  <option value="Valor Fijo">Monto Fijo ($)</option>
                </select>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: '700', marginBottom: '0.4rem' }}>Valor descuento</label>
                <input
                  type="number"
                  required
                  min="0"
                  value={promoForm.valor}
                  onChange={e => setPromoForm({ ...promoForm, valor: Number(e.target.value) })}
                  style={{ width: '100%', padding: '0.625rem', borderRadius: '8px', border: '1px solid var(--border)', fontSize: '0.875rem' }}
                />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: '700', marginBottom: '0.4rem' }}>Fecha Inicio</label>
                <input
                  type="date"
                  value={promoForm.fecha_inicio}
                  onChange={e => setPromoForm({ ...promoForm, fecha_inicio: e.target.value })}
                  style={{ width: '100%', padding: '0.625rem', borderRadius: '8px', border: '1px solid var(--border)', fontSize: '0.875rem' }}
                />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: '700', marginBottom: '0.4rem' }}>Fecha Fin</label>
                <input
                  type="date"
                  value={promoForm.fecha_fin}
                  onChange={e => setPromoForm({ ...promoForm, fecha_fin: e.target.value })}
                  style={{ width: '100%', padding: '0.625rem', borderRadius: '8px', border: '1px solid var(--border)', fontSize: '0.875rem' }}
                />
              </div>

              <div>
                <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', cursor: 'pointer', fontSize: '0.85rem' }}>
                  <input
                    type="checkbox"
                    checked={promoForm.activo}
                    onChange={e => setPromoForm({ ...promoForm, activo: e.target.checked })}
                  />
                  Habilitar promoción
                </label>
              </div>

              <div style={{ display: 'flex', gap: '1rem', marginTop: '1rem' }}>
                <button type="button" onClick={() => setShowPromoModal(false)} className="btn" style={{ flex: 1 }}>Cancelar</button>
                <button type="submit" disabled={savingPromo} className="btn btn-primary" style={{ flex: 1 }}>
                  {savingPromo ? 'Guardando...' : 'Guardar Promoción'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* CREDIT NOTE MODAL */}
      {showCreditNoteModal && selectedSaleForCN && (
        <div style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 100, backdropFilter: 'blur(4px)' }}>
          <div className="card" style={{ width: '90%', maxWidth: '500px', padding: '2rem', borderRadius: '16px', backgroundColor: 'white', boxShadow: '0 20px 25px -5px rgba(0,0,0,0.1)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '1.25rem', alignItems: 'center', borderBottom: '1px solid #e2e8f0', paddingBottom: '0.75rem' }}>
              <div>
                <h3 style={{ margin: 0, fontWeight: '900', fontSize: '1.1rem', color: '#991b1b', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  <RefreshCw size={18} />
                  Generar Nota Crédito SIIGO
                </h3>
                <span style={{ fontSize: '0.75rem', color: '#64748b' }}>Venta Ticket #{selectedSaleForCN.consecutive} • ${selectedSaleForCN.total?.toLocaleString('es-CO')}</span>
              </div>
              <button onClick={() => setShowCreditNoteModal(false)} style={{ border: 'none', backgroundColor: 'transparent', cursor: 'pointer', color: '#64748b' }}><X size={20} /></button>
            </div>

            <form onSubmit={handleCreateCreditNote} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              <div>
                <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: '800', color: '#475569', textTransform: 'uppercase', marginBottom: '0.35rem' }}>Cliente Titular</label>
                <input
                  type="text"
                  readOnly
                  value={`${selectedSaleForCN.client_name || 'Cliente Mostrador'} (C.C. ${selectedSaleForCN.client_document || 'N/A'})`}
                  style={{ width: '100%', padding: '0.625rem', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.85rem', backgroundColor: '#f8fafc', color: '#334155' }}
                />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: '800', color: '#475569', textTransform: 'uppercase', marginBottom: '0.35rem' }}>Tipo de Nota Crédito</label>
                <select
                  value={creditNoteType}
                  onChange={(e) => setCreditNoteType(e.target.value)}
                  style={{ width: '100%', padding: '0.625rem', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.85rem' }}
                >
                  <option value="01">01 - Devolución parcial o total de los bienes</option>
                  <option value="02">02 - Anulación de factura electrónica</option>
                  <option value="03">03 - Rebaja o descuento parcial o total</option>
                  <option value="04">04 - Ajuste de precio</option>
                </select>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: '800', color: '#475569', textTransform: 'uppercase', marginBottom: '0.35rem' }}>Motivo / Justificación</label>
                <textarea
                  rows={3}
                  required
                  placeholder="Explica la razón del reembolso o nota crédito..."
                  value={creditNoteReason}
                  onChange={(e) => setCreditNoteReason(e.target.value)}
                  style={{ width: '100%', padding: '0.625rem', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.85rem', resize: 'vertical' }}
                />
              </div>

              <div style={{ display: 'flex', gap: '0.75rem', marginTop: '0.75rem' }}>
                <button type="button" onClick={() => setShowCreditNoteModal(false)} className="btn" style={{ flex: 1 }}>Cancelar</button>
                <button
                  type="submit"
                  disabled={processingCreditNote}
                  className="btn"
                  style={{
                    flex: 1,
                    backgroundColor: '#dc2626',
                    color: 'white',
                    fontWeight: '850',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '0.5rem'
                  }}
                >
                  {processingCreditNote ? <Loader2 size={16} className="animate-spin" /> : <CheckCircle2 size={16} />}
                  Emitir Nota Crédito
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* INVOICE TRACKING & AUDIT LOG MODAL */}
      {showTrackingModal && selectedSaleForTracking && (
        <div style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 100, backdropFilter: 'blur(4px)' }}>
          <div className="card" style={{ width: '90%', maxWidth: '700px', padding: '2rem', borderRadius: '16px', backgroundColor: 'white', boxShadow: '0 20px 25px -5px rgba(0,0,0,0.1)', maxHeight: '85vh', overflowY: 'auto' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '1.25rem', alignItems: 'center', borderBottom: '1px solid #e2e8f0', paddingBottom: '0.75rem' }}>
              <div>
                <h3 style={{ margin: 0, fontWeight: '900', fontSize: '1.1rem', color: '#0f172a', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  <Activity size={18} color="var(--primary)" />
                  Trazabilidad y Auditoría SIIGO — Ticket #{selectedSaleForTracking.consecutive}
                </h3>
                <span style={{ fontSize: '0.75rem', color: '#64748b' }}>
                  Cliente: {selectedSaleForTracking.client_name || 'Cliente Mostrador'} • Total: ${selectedSaleForTracking.total?.toLocaleString('es-CO')}
                </span>
              </div>
              <button onClick={() => setShowTrackingModal(false)} style={{ border: 'none', backgroundColor: 'transparent', cursor: 'pointer', color: '#64748b' }}><X size={20} /></button>
            </div>

            {/* Sale Status Info Card */}
            <div style={{ backgroundColor: '#f8fafc', padding: '1rem', borderRadius: '12px', border: '1px solid #e2e8f0', marginBottom: '1.25rem', display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontSize: '0.8rem', fontWeight: '800', color: '#475569' }}>Estado Actual en Sistema:</span>
                <span style={{
                  padding: '0.25rem 0.6rem',
                  borderRadius: '12px',
                  fontSize: '0.75rem',
                  fontWeight: '850',
                  backgroundColor: selectedSaleForTracking.estado === 'anulada' ? '#fee2e2' : (selectedSaleForTracking.sincronizado_erp ? '#dcfce7' : '#fef3c7'),
                  color: selectedSaleForTracking.estado === 'anulada' ? '#991b1b' : (selectedSaleForTracking.sincronizado_erp ? '#166534' : '#92400e')
                }}>
                  {selectedSaleForTracking.estado === 'anulada' ? 'Anulada / Nota Crédito' : (selectedSaleForTracking.sincronizado_erp ? '✓ Facturado Exitosamente en SIIGO' : '⚠️ Pendiente / Rechazado')}
                </span>
              </div>

              {selectedSaleForTracking.observaciones && (
                <div style={{ fontSize: '0.78rem', color: '#334155', borderTop: '1px solid #e2e8f0', paddingTop: '0.5rem', marginTop: '0.25rem' }}>
                  <strong>Detalle de Observaciones / Error:</strong> {selectedSaleForTracking.observaciones}
                </div>
              )}
            </div>

            {/* Audit Logs Timeline */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
              <h4 style={{ margin: 0, fontSize: '0.85rem', fontWeight: '900', color: '#0f172a' }}>📋 Historial de Peticiones y Logs SIIGO</h4>

              {loadingTrackingLogs ? (
                <div style={{ padding: '2rem', textAlign: 'center', color: '#64748b' }}>
                  <Loader2 size={24} className="animate-spin" style={{ margin: '0 auto 0.5rem' }} />
                  <p style={{ margin: 0, fontSize: '0.8rem' }}>Cargando registros de auditoría...</p>
                </div>
              ) : saleTrackingLogs.length === 0 ? (
                <div style={{ padding: '1.5rem', backgroundColor: '#f8fafc', borderRadius: '10px', textAlign: 'center', color: '#64748b', fontSize: '0.8rem', border: '1px solid #e2e8f0' }}>
                  No se encontraron logs de sincronización grabados para esta venta. Intenta facturarla masivamente para generar registros.
                </div>
              ) : (
                saleTrackingLogs.map((log) => (
                  <div key={log.id} style={{
                    padding: '1rem',
                    borderRadius: '10px',
                    backgroundColor: log.status === 'success' ? '#f0fdf4' : (log.status === 'warning' ? '#fffbeb' : '#fef2f2'),
                    border: `1px solid ${log.status === 'success' ? '#bbf7d0' : (log.status === 'warning' ? '#fde68a' : '#fecaca')}`,
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '0.5rem'
                  }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <span style={{ fontSize: '0.78rem', fontWeight: '850', color: log.status === 'success' ? '#166534' : '#991b1b' }}>
                        {log.status === 'success' ? '✓ Petición Exitosa' : '✕ Fallo en SIIGO'} ({log.endpoint})
                      </span>
                      <span style={{ fontSize: '0.7rem', color: '#64748b', fontFamily: 'monospace' }}>
                        {new Date(log.created_at).toLocaleString('es-CO')}
                      </span>
                    </div>

                    {log.error_message && (
                      <div style={{ fontSize: '0.75rem', color: '#dc2626', fontWeight: '750' }}>
                        Error: {log.error_message}
                      </div>
                    )}

                    <details open style={{ fontSize: '0.72rem', backgroundColor: 'rgba(0,0,0,0.04)', padding: '0.65rem', borderRadius: '8px', border: '1px solid #cbd5e1' }}>
                      <summary style={{ cursor: 'pointer', fontWeight: '850', color: '#0f172a' }}>🔍 Inspeccionar Payload Enviado & Respuesta SIIGO (JSON)</summary>
                      <pre style={{ margin: '0.5rem 0 0 0', whiteSpace: 'pre-wrap', wordBreak: 'break-all', fontFamily: 'monospace', fontSize: '0.7rem', maxHeight: '180px', overflowY: 'auto', color: log.status === 'success' ? '#166534' : '#b91c1c' }}>
                        {JSON.stringify({ request: log.request_body, response: log.response_body }, null, 2)}
                      </pre>
                    </details>
                  </div>
                ))
              )}
            </div>

            <div style={{ marginTop: '1.5rem', display: 'flex', justifyContent: 'flex-end' }}>
              <button onClick={() => setShowTrackingModal(false)} className="btn btn-primary" style={{ padding: '0.5rem 1.5rem', fontSize: '0.825rem' }}>
                Cerrar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* SUPERADMIN DEBUG JSON MODAL */}
      {showDebugPayloadModal && debugPayloadSale && (
        <div style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.6)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 110, backdropFilter: 'blur(5px)' }}>
          <div className="card" style={{ width: '90%', maxWidth: '850px', padding: '1.75rem', borderRadius: '16px', backgroundColor: '#0f172a', color: '#f8fafc', boxShadow: '0 25px 50px -12px rgba(0,0,0,0.5)', maxHeight: '90vh', overflowY: 'auto', border: '1px solid #334155' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '1rem', alignItems: 'center', borderBottom: '1px solid #1e293b', paddingBottom: '0.75rem' }}>
              <div>
                <h3 style={{ margin: 0, fontWeight: '900', fontSize: '1.1rem', color: '#38bdf8', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  <Activity size={20} />
                  [SuperAdmin Debug] Payload & Respuesta SIIGO — Ticket #{debugPayloadSale.consecutive}
                </h3>
                <span style={{ fontSize: '0.75rem', color: '#94a3b8' }}>
                  Sucursal: {debugPayloadSale.stores?.nombre || 'General'} • Total: ${debugPayloadSale.total?.toLocaleString('es-CO')}
                </span>
              </div>
              <button onClick={() => setShowDebugPayloadModal(false)} style={{ border: 'none', backgroundColor: 'transparent', cursor: 'pointer', color: '#94a3b8' }}><X size={22} /></button>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem', marginBottom: '1rem' }}>
              {/* Left Column: Request Payload */}
              <div style={{ backgroundColor: '#1e293b', padding: '1rem', borderRadius: '12px', border: '1px solid #334155', display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                <span style={{ fontWeight: '850', fontSize: '0.8rem', color: '#fbbf24', display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                  📤 Payload HTTP POST (/v1/invoices)
                </span>
                <pre style={{ margin: 0, fontSize: '0.72rem', fontFamily: 'monospace', whiteSpace: 'pre-wrap', wordBreak: 'break-all', color: '#86efac', maxHeight: '380px', overflowY: 'auto' }}>
                  {JSON.stringify(debugPayloadContent?.request || {
                    document: { id: "FV-10 (Auto/Selected)" },
                    date: new Date().toISOString().split('T')[0],
                    customer: {
                      person_type: 'Person',
                      id_type: '13',
                      identification: debugPayloadSale.client_document || '222222222222',
                      name: [(debugPayloadSale.client_name || 'Cliente Mostrador').split(' ')[0], (debugPayloadSale.client_name || 'Cliente Mostrador').split(' ').slice(1).join(' ') || 'Mostrador']
                    },
                    items: debugPayloadSale.pos_sale_items?.map((item: any) => ({
                      code: item.products?.codigo_referencia || 'PROD',
                      description: item.products?.nombre_producto || 'Prenda POS',
                      quantity: Number(item.cantidad) || 1,
                      price: Number(item.precio_unitario) || 0
                    })),
                    seller: 1,
                    payments: [{ id: 2430, value: debugPayloadSale.total, due_date: new Date().toISOString().split('T')[0] }]
                  }, null, 2)}
                </pre>
              </div>

              {/* Right Column: Server Response */}
              <div style={{ backgroundColor: '#1e293b', padding: '1rem', borderRadius: '12px', border: '1px solid #334155', display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                <span style={{ fontWeight: '850', fontSize: '0.8rem', color: '#38bdf8', display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                  📥 Respuesta del Servidor SIIGO API
                </span>
                <pre style={{ margin: 0, fontSize: '0.72rem', fontFamily: 'monospace', whiteSpace: 'pre-wrap', wordBreak: 'break-all', color: debugPayloadContent?.response?.status >= 400 || debugPayloadSale.sincronizado_erp === false ? '#fca5a5' : '#6ee7b7', maxHeight: '380px', overflowY: 'auto' }}>
                  {JSON.stringify(debugPayloadContent?.response || {
                    sincronizado_erp: debugPayloadSale.sincronizado_erp,
                    observaciones: debugPayloadSale.observaciones || 'Sin registros de respuesta previa'
                  }, null, 2)}
                </pre>
              </div>
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
              <button onClick={() => setShowDebugPayloadModal(false)} className="btn btn-primary" style={{ padding: '0.5rem 1.5rem', fontSize: '0.825rem' }}>
                Cerrar Visor Debug
              </button>
            </div>
          </div>
        </div>
      )}

      {/* SUPERADMIN DOCUMENT TYPES LIBRARY MODAL */}
      {showDocTypesLibraryModal && (
        <div style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.6)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 110, backdropFilter: 'blur(5px)' }}>
          <div className="card" style={{ width: '90%', maxWidth: '900px', padding: '1.75rem', borderRadius: '16px', backgroundColor: 'white', color: '#0f172a', boxShadow: '0 25px 50px -12px rgba(0,0,0,0.25)', maxHeight: '85vh', overflowY: 'auto', border: '1px solid #cbd5e1' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '1rem', alignItems: 'center', borderBottom: '1px solid #e2e8f0', paddingBottom: '0.75rem' }}>
              <div>
                <h3 style={{ margin: 0, fontWeight: '900', fontSize: '1.1rem', color: '#0f172a', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  <FolderOpen size={20} color="var(--primary)" />
                  Biblioteca de Tipos de Comprobante SIIGO (Documentación de la Cuenta)
                </h3>
                <span style={{ fontSize: '0.75rem', color: '#64748b' }}>
                  Catálogo oficial devuelto por GET /v1/document-types para la parametrización de comprobantes de ingreso y facturación
                </span>
              </div>
              <button onClick={() => setShowDocTypesLibraryModal(false)} style={{ border: 'none', backgroundColor: 'transparent', cursor: 'pointer', color: '#64748b' }}><X size={22} /></button>
            </div>

            {docTypesLibraryLoading ? (
              <div style={{ padding: '3rem', textAlign: 'center', color: '#64748b' }}>
                <Loader2 size={28} className="animate-spin" style={{ margin: '0 auto 0.75rem' }} />
                <p style={{ margin: 0, fontSize: '0.85rem' }}>Consultando comprobantes habilitados en la cuenta de SIIGO API...</p>
              </div>
            ) : docTypesLibraryList.length === 0 ? (
              <div style={{ padding: '2rem', textAlign: 'center', color: '#64748b', fontSize: '0.85rem' }}>
                No se pudieron obtener los tipos de comprobante de la cuenta. Verifica las credenciales de API.
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                <div style={{ fontSize: '0.8rem', color: '#475569', backgroundColor: '#f8fafc', padding: '0.75rem 1rem', borderRadius: '10px', border: '1px solid #e2e8f0' }}>
                  <strong>Resumen de Comprobantes Registrados ({docTypesLibraryList.length}):</strong>
                </div>

                <div style={{ overflowX: 'auto', border: '1px solid #e2e8f0', borderRadius: '12px' }}>
                  <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.8rem' }}>
                    <thead>
                      <tr style={{ backgroundColor: '#f1f5f9', borderBottom: '2px solid #cbd5e1', textAlign: 'left' }}>
                        <th style={{ padding: '0.65rem 0.85rem' }}>ID</th>
                        <th style={{ padding: '0.65rem 0.85rem' }}>Código</th>
                        <th style={{ padding: '0.65rem 0.85rem' }}>Nombre / Descripción</th>
                        <th style={{ padding: '0.65rem 0.85rem' }}>Tipo (`type`)</th>
                        <th style={{ padding: '0.65rem 0.85rem' }}>Consecutivo</th>
                        <th style={{ padding: '0.65rem 0.85rem', textAlign: 'center' }}>Num. Auto</th>
                        <th style={{ padding: '0.65rem 0.85rem', textAlign: 'center' }}>Centro Costo</th>
                        <th style={{ padding: '0.65rem 0.85rem', textAlign: 'center' }}>Estado</th>
                      </tr>
                    </thead>
                    <tbody>
                      {docTypesLibraryList.map((dt: any) => (
                        <tr key={dt.id} style={{ borderBottom: '1px solid #e2e8f0', backgroundColor: dt.code === 'FV-10' || dt.type === 'FV' ? '#f0fdf4' : 'transparent' }}>
                          <td style={{ padding: '0.65rem 0.85rem', fontWeight: '850', fontFamily: 'monospace' }}>{dt.id}</td>
                          <td style={{ padding: '0.65rem 0.85rem', fontWeight: '850', color: dt.code === 'FV-10' ? '#166534' : '#0f172a' }}>
                            {dt.code} {dt.code === 'FV-10' && '⭐'}
                          </td>
                          <td style={{ padding: '0.65rem 0.85rem' }}>
                            <span style={{ display: 'block', fontWeight: '750' }}>{dt.name}</span>
                            {dt.description && <span style={{ display: 'block', fontSize: '0.72rem', color: '#64748b' }}>{dt.description}</span>}
                          </td>
                          <td style={{ padding: '0.65rem 0.85rem' }}>
                            <span style={{ padding: '0.2rem 0.5rem', borderRadius: '6px', fontSize: '0.72rem', fontWeight: '800', backgroundColor: dt.type === 'FV' ? '#dcfce7' : (dt.type === 'RC' ? '#fef3c7' : '#f1f5f9'), color: dt.type === 'FV' ? '#166534' : (dt.type === 'RC' ? '#92400e' : '#475569') }}>
                              {dt.type} ({dt.type === 'FV' ? 'Factura Venta' : (dt.type === 'RC' ? 'Recibo / Ingreso' : dt.type)})
                            </span>
                          </td>
                          <td style={{ padding: '0.65rem 0.85rem', fontFamily: 'monospace', fontWeight: '750' }}>{dt.consecutive || '—'}</td>
                          <td style={{ padding: '0.65rem 0.85rem', textAlign: 'center' }}>{dt.automatic_number ? 'SI' : 'NO'}</td>
                          <td style={{ padding: '0.65rem 0.85rem', textAlign: 'center' }}>{dt.cost_center ? 'SI' : 'NO'}</td>
                          <td style={{ padding: '0.65rem 0.85rem', textAlign: 'center' }}>
                            <span style={{ padding: '0.15rem 0.45rem', borderRadius: '8px', fontSize: '0.7rem', fontWeight: '800', backgroundColor: dt.active !== false ? '#dcfce7' : '#fee2e2', color: dt.active !== false ? '#15803d' : '#b91c1c' }}>
                              {dt.active !== false ? 'Activo' : 'Inactivo'}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            <div style={{ marginTop: '1.25rem', display: 'flex', justifyContent: 'flex-end' }}>
              <button onClick={() => setShowDocTypesLibraryModal(false)} className="btn btn-primary" style={{ padding: '0.5rem 1.5rem', fontSize: '0.825rem' }}>
                Cerrar Biblioteca
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL DE AJUSTES DE CONCEPTOS DE CATALOGACIÓN POS */}
      {showConceptSettingsModal && (
        <div style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.6)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 120, backdropFilter: 'blur(5px)' }}>
          <div className="card" style={{ width: '92%', maxWidth: '850px', padding: '1.75rem', borderRadius: '16px', backgroundColor: 'white', color: '#0f172a', boxShadow: '0 25px 50px -12px rgba(0,0,0,0.25)', maxHeight: '88vh', overflowY: 'auto', border: '1px solid #cbd5e1' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '1.25rem', alignItems: 'center', borderBottom: '1px solid #e2e8f0', paddingBottom: '0.85rem' }}>
              <div>
                <h3 style={{ margin: 0, fontWeight: '900', fontSize: '1.2rem', color: '#0f172a', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  <Tag size={22} color="var(--primary)" />
                  Ajustes de Conceptos de Catalogación (POS)
                </h3>
                <span style={{ fontSize: '0.78rem', color: '#64748b' }}>
                  Administra los estados y conceptos para clasificar ventas (ej. Mayoristas, Detal, Dotación). Se guardan permanentemente en la base de datos.
                </span>
              </div>
              <button onClick={() => { setShowConceptSettingsModal(false); setEditingConceptId(null); }} style={{ border: 'none', backgroundColor: 'transparent', cursor: 'pointer', color: '#64748b' }}>
                <X size={22} />
              </button>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'minmax(300px, 1.2fr) minmax(280px, 1fr)', gap: '1.5rem' }}>
              
              {/* LISTADO DE CONCEPTOS EXISTENTES */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ fontWeight: '850', fontSize: '0.85rem', color: '#334155', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                    Conceptos Configurados ({salesConcepts.length})
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setEditingConceptId(null);
                      setConceptForm({ nombre: '', color: '#3b82f6', descripcion: '', is_default: false });
                    }}
                    style={{
                      padding: '0.3rem 0.6rem',
                      fontSize: '0.75rem',
                      fontWeight: '800',
                      borderRadius: '6px',
                      border: '1px solid #cbd5e1',
                      backgroundColor: '#f8fafc',
                      color: '#1e293b',
                      cursor: 'pointer',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '0.3rem'
                    }}
                  >
                    <Plus size={14} /> Nuevo Concepto
                  </button>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', maxHeight: '420px', overflowY: 'auto', paddingRight: '0.25rem' }}>
                  {salesConcepts.map((concept) => {
                    const cName = concept.nombre || concept.name || '';
                    const cColor = concept.color || '#3b82f6';
                    const cDesc = concept.descripcion || concept.description || '';
                    const isSelected = editingConceptId === concept.id;
                    const salesCount = salesList.filter(s => getSaleConcept(s).toLowerCase() === cName.toLowerCase()).length;

                    return (
                      <div
                        key={concept.id}
                        style={{
                          padding: '0.75rem 1rem',
                          borderRadius: '10px',
                          border: isSelected ? `2px solid ${cColor}` : '1px solid #e2e8f0',
                          backgroundColor: isSelected ? `${cColor}0d` : '#ffffff',
                          display: 'flex',
                          flexDirection: 'column',
                          gap: '0.35rem',
                          transition: 'all 0.15s ease'
                        }}
                      >
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                            <span style={{
                              width: '12px',
                              height: '12px',
                              borderRadius: '50%',
                              backgroundColor: cColor,
                              boxShadow: `0 0 6px ${cColor}80`
                            }} />
                            <span style={{ fontWeight: '850', fontSize: '0.875rem', color: '#0f172a' }}>
                              {cName}
                            </span>
                            {concept.is_default && (
                              <span style={{
                                fontSize: '0.65rem',
                                fontWeight: '800',
                                padding: '0.15rem 0.4rem',
                                borderRadius: '4px',
                                backgroundColor: '#dcfce7',
                                color: '#166534'
                              }}>
                                Por Defecto
                              </span>
                            )}
                          </div>

                          <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                            <button
                              type="button"
                              onClick={() => {
                                setEditingConceptId(concept.id);
                                setConceptForm({
                                  nombre: cName,
                                  color: cColor,
                                  descripcion: cDesc,
                                  is_default: Boolean(concept.is_default)
                                });
                              }}
                              title="Editar este concepto"
                              style={{
                                border: 'none',
                                backgroundColor: '#f1f5f9',
                                padding: '0.35rem',
                                borderRadius: '6px',
                                cursor: 'pointer',
                                color: '#475569'
                              }}
                            >
                              <Edit3 size={14} />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteConcept(concept.id)}
                              title="Eliminar concepto de la base de datos"
                              style={{
                                border: 'none',
                                backgroundColor: '#fee2e2',
                                padding: '0.35rem',
                                borderRadius: '6px',
                                cursor: 'pointer',
                                color: '#dc2626'
                              }}
                            >
                              <Trash2 size={14} />
                            </button>
                          </div>
                        </div>

                        {cDesc && (
                          <span style={{ fontSize: '0.75rem', color: '#64748b', lineHeight: 1.3 }}>
                            {cDesc}
                          </span>
                        )}

                        <div style={{ display: 'flex', justifyContent: 'flex-start', alignItems: 'center', gap: '0.5rem', marginTop: '0.2rem' }}>
                          <span style={{ fontSize: '0.7rem', color: '#94a3b8', fontWeight: '700' }}>
                            {salesCount} {salesCount === 1 ? 'venta asociada' : 'ventas asociadas'} en lista actual
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* FORMULARIO AGREGAR / EDITAR CONCEPTO */}
              <div style={{
                padding: '1.25rem',
                borderRadius: '12px',
                backgroundColor: '#f8fafc',
                border: '1.5px solid #e2e8f0',
                display: 'flex',
                flexDirection: 'column',
                gap: '1rem'
              }}>
                <div>
                  <h4 style={{ margin: 0, fontWeight: '850', fontSize: '0.95rem', color: '#1e293b' }}>
                    {editingConceptId ? '✏️ Editar Concepto' : '✨ Nuevo Concepto de Venta'}
                  </h4>
                  <span style={{ fontSize: '0.72rem', color: '#64748b' }}>
                    {editingConceptId ? 'Modifica los atributos del concepto seleccionado' : 'Crea una nueva clasificación para tus ventas'}
                  </span>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
                  <label style={{ fontSize: '0.75rem', fontWeight: '800', color: '#475569', textTransform: 'uppercase' }}>
                    Nombre del Concepto *
                  </label>
                  <input
                    type="text"
                    placeholder="Ej. Ventas Mayoristas, Dotación, etc."
                    value={conceptForm.nombre}
                    onChange={(e) => setConceptForm(prev => ({ ...prev, nombre: e.target.value }))}
                    style={{
                      padding: '0.6rem 0.8rem',
                      borderRadius: '8px',
                      border: '1.5px solid #cbd5e1',
                      fontSize: '0.85rem',
                      outline: 'none',
                      backgroundColor: 'white'
                    }}
                  />
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
                  <label style={{ fontSize: '0.75rem', fontWeight: '800', color: '#475569', textTransform: 'uppercase' }}>
                    Color de Identificación
                  </label>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    <input
                      type="color"
                      value={conceptForm.color}
                      onChange={(e) => setConceptForm(prev => ({ ...prev, color: e.target.value }))}
                      style={{
                        width: '42px',
                        height: '38px',
                        padding: 0,
                        border: '1.5px solid #cbd5e1',
                        borderRadius: '6px',
                        cursor: 'pointer'
                      }}
                    />
                    <input
                      type="text"
                      value={conceptForm.color}
                      onChange={(e) => setConceptForm(prev => ({ ...prev, color: e.target.value }))}
                      placeholder="#3b82f6"
                      style={{
                        flex: 1,
                        padding: '0.55rem 0.75rem',
                        borderRadius: '8px',
                        border: '1.5px solid #cbd5e1',
                        fontSize: '0.8rem',
                        fontFamily: 'monospace',
                        outline: 'none',
                        backgroundColor: 'white'
                      }}
                    />
                  </div>

                  {/* Colores predefinidos */}
                  <div style={{ display: 'flex', gap: '0.4rem', marginTop: '0.25rem', flexWrap: 'wrap' }}>
                    {['#10b981', '#3b82f6', '#8b5cf6', '#ec4899', '#f59e0b', '#06b6d4', '#64748b', '#ef4444'].map(c => (
                      <button
                        key={c}
                        type="button"
                        onClick={() => setConceptForm(prev => ({ ...prev, color: c }))}
                        style={{
                          width: '24px',
                          height: '24px',
                          borderRadius: '50%',
                          backgroundColor: c,
                          border: conceptForm.color === c ? '2.5px solid #0f172a' : '1px solid rgba(0,0,0,0.15)',
                          cursor: 'pointer'
                        }}
                      />
                    ))}
                  </div>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
                  <label style={{ fontSize: '0.75rem', fontWeight: '800', color: '#475569', textTransform: 'uppercase' }}>
                    Descripción o Propósito
                  </label>
                  <textarea
                    rows={2}
                    placeholder="Para qué se usa esta clasificación..."
                    value={conceptForm.descripcion}
                    onChange={(e) => setConceptForm(prev => ({ ...prev, descripcion: e.target.value }))}
                    style={{
                      padding: '0.55rem 0.75rem',
                      borderRadius: '8px',
                      border: '1.5px solid #cbd5e1',
                      fontSize: '0.8rem',
                      outline: 'none',
                      resize: 'none',
                      backgroundColor: 'white'
                    }}
                  />
                </div>

                <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', cursor: 'pointer', fontSize: '0.8rem', fontWeight: '700', color: '#334155' }}>
                  <input
                    type="checkbox"
                    checked={conceptForm.is_default}
                    onChange={(e) => setConceptForm(prev => ({ ...prev, is_default: e.target.checked }))}
                  />
                  <span>Concepto por defecto (Ventas regulares)</span>
                </label>

                {/* BOTONES ACCION FORM */}
                <div style={{ display: 'flex', gap: '0.5rem', marginTop: '0.5rem' }}>
                  <button
                    type="button"
                    onClick={handleSaveConcept}
                    disabled={savingConcept || !conceptForm.nombre.trim()}
                    style={{
                      flex: 1,
                      padding: '0.65rem',
                      borderRadius: '8px',
                      border: 'none',
                      backgroundColor: 'var(--primary)',
                      color: 'white',
                      fontWeight: '850',
                      fontSize: '0.825rem',
                      cursor: 'pointer',
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '0.4rem',
                      boxShadow: '0 4px 10px rgba(249,115,22,0.25)'
                    }}
                  >
                    {savingConcept ? <Loader2 size={16} className="animate-spin" /> : <Save size={16} />}
                    {editingConceptId ? 'Actualizar en BD' : 'Crear en BD'}
                  </button>

                  {editingConceptId && (
                    <button
                      type="button"
                      onClick={() => {
                        setEditingConceptId(null);
                        setConceptForm({ nombre: '', color: '#3b82f6', descripcion: '', is_default: false });
                      }}
                      style={{
                        padding: '0.65rem 0.85rem',
                        borderRadius: '8px',
                        border: '1px solid #cbd5e1',
                        backgroundColor: '#ffffff',
                        color: '#475569',
                        fontWeight: '750',
                        fontSize: '0.8rem',
                        cursor: 'pointer'
                      }}
                    >
                      Cancelar
                    </button>
                  )}
                </div>
              </div>

            </div>

            <div style={{ marginTop: '1.5rem', display: 'flex', justifyContent: 'flex-end', borderTop: '1px solid #e2e8f0', paddingTop: '1rem' }}>
              <button
                type="button"
                onClick={() => { setShowConceptSettingsModal(false); setEditingConceptId(null); }}
                className="btn btn-primary"
                style={{ padding: '0.55rem 1.5rem', fontSize: '0.85rem', fontWeight: '850' }}
              >
                Cerrar Ajustes
              </button>
            </div>
          </div>
        </div>
      )}

      {/* CHAT CON PUNTOS DE VENTA (ESTILO WHATSAPP WEB) */}
      {activeTab === 'chat_erp' && (
        <div style={{
          display: 'grid',
          gridTemplateColumns: '340px 1fr',
          backgroundColor: 'white',
          border: '1px solid var(--border)',
          borderRadius: '16px',
          height: 'calc(100vh - 220px)',
          overflow: 'hidden',
          boxShadow: '0 4px 20px rgba(0,0,0,0.05)',
          marginTop: '1.5rem'
        }}>
          {/* Left Column: Chats & Announcements Menu */}
          <div style={{
            borderRight: '1px solid var(--border)',
            display: 'flex',
            flexDirection: 'column',
            backgroundColor: '#f8fafc'
          }}>
            {/* Header */}
            <div style={{
              padding: '1rem 1.25rem',
              borderBottom: '1px solid var(--border)',
              backgroundColor: 'white'
            }}>
              <h3 style={{ margin: '0 0 0.75rem 0', fontSize: '0.95rem', fontWeight: '900', color: '#0f172a' }}>Mensajería y Comunicados</h3>
              
              {/* Tabs selector */}
              <div style={{ display: 'flex', backgroundColor: '#f1f5f9', borderRadius: '8px', padding: '0.2rem', gap: '0.2rem' }}>
                <button
                  onClick={() => setChatSubTab('rooms')}
                  style={{
                    flex: 1,
                    padding: '0.4rem',
                    border: 'none',
                    borderRadius: '6px',
                    fontSize: '0.75rem',
                    fontWeight: '800',
                    cursor: 'pointer',
                    backgroundColor: chatSubTab === 'rooms' ? 'white' : 'transparent',
                    color: chatSubTab === 'rooms' ? '#0f172a' : '#64748b',
                    boxShadow: chatSubTab === 'rooms' ? '0 1px 3px rgba(0,0,0,0.05)' : 'none'
                  }}
                >
                  💬 Sucursales
                </button>
                <button
                  onClick={() => {
                    setChatSubTab('alerts');
                    fetchErpAlertsList();
                  }}
                  style={{
                    flex: 1,
                    padding: '0.4rem',
                    border: 'none',
                    borderRadius: '6px',
                    fontSize: '0.75rem',
                    fontWeight: '800',
                    cursor: 'pointer',
                    backgroundColor: chatSubTab === 'alerts' ? 'white' : 'transparent',
                    color: chatSubTab === 'alerts' ? '#0f172a' : '#64748b',
                    boxShadow: chatSubTab === 'alerts' ? '0 1px 3px rgba(0,0,0,0.05)' : 'none'
                  }}
                >
                  📢 Alertas Oficiales
                </button>
              </div>
            </div>

            {/* List Content */}
            <div style={{ flex: 1, overflowY: 'auto', padding: '0.5rem' }}>
              {chatSubTab === 'rooms' ? (
                chatRooms.length === 0 ? (
                  <div style={{ padding: '2rem', textAlign: 'center', color: 'var(--text-muted)', fontSize: '0.8rem' }}>
                    No se han registrado salas de chat de sucursales aún.
                  </div>
                ) : (
                  chatRooms.map(room => (
                    <div
                      key={room.id}
                      onClick={() => selectChatRoom(room)}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '0.75rem',
                        padding: '0.85rem',
                        borderRadius: '12px',
                        cursor: 'pointer',
                        backgroundColor: activeRoom?.id === room.id ? '#f1f5f9' : 'transparent',
                        transition: 'background-color 0.2s',
                        marginBottom: '0.25rem'
                      }}
                    >
                      <div style={{
                        width: '44px',
                        height: '44px',
                        borderRadius: '50%',
                        backgroundColor: 'var(--primary-light, #fee2e2)',
                        color: 'var(--primary, #80082E)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        fontWeight: '900',
                        fontSize: '1rem',
                        flexShrink: 0
                      }}>
                        🏪
                      </div>

                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.2rem' }}>
                          <span style={{ fontSize: '0.825rem', fontWeight: '850', color: '#0f172a', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                            {room.name}
                          </span>
                          <span style={{ fontSize: '0.62rem', color: 'var(--text-muted)', fontFamily: 'monospace' }}>
                            {room.last_message_time ? new Date(room.last_message_time).toLocaleTimeString('es-CO', { hour: '2-digit', minute: '2-digit', hour12: true }) : ''}
                          </span>
                        </div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                          <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: '180px' }}>
                            {room.last_message || 'Inicia una conversación...'}
                          </span>
                          {room.unread_count_erp > 0 && (
                            <span style={{
                              backgroundColor: '#22c55e',
                              color: 'white',
                              fontSize: '0.6rem',
                              fontWeight: '900',
                              borderRadius: '50%',
                              width: '16px',
                              height: '16px',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              flexShrink: 0
                            }}>{room.unread_count_erp}</span>
                          )}
                        </div>
                      </div>
                    </div>
                  ))
                )
              ) : (
                /* Alerts column list view */
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                  <div style={{ fontSize: '0.7rem', fontWeight: '800', color: '#64748b', padding: '0.25rem 0.5rem', textTransform: 'uppercase' }}>
                    Alertas Publicadas
                  </div>
                  {erpAlertsList.length === 0 ? (
                    <div style={{ padding: '2rem', textAlign: 'center', color: 'var(--text-muted)', fontSize: '0.75rem' }}>
                      Sin anuncios publicados.
                    </div>
                  ) : (
                    erpAlertsList.map(item => (
                      <div
                        key={item.id}
                        style={{
                          padding: '0.75rem',
                          borderRadius: '8px',
                          backgroundColor: 'white',
                          border: '1px solid var(--border)',
                          display: 'flex',
                          flexDirection: 'column',
                          gap: '0.25rem',
                          position: 'relative'
                        }}
                      >
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                          <span style={{
                            fontSize: '0.55rem',
                            fontWeight: '900',
                            padding: '0.15rem 0.4rem',
                            borderRadius: '4px',
                            color: 'white',
                            backgroundColor: item.criticidad === 'Alta' ? '#ef4444' : item.criticidad === 'Media' ? '#f59e0b' : '#3b82f6'
                          }}>{item.criticidad}</span>
                          <button
                            onClick={() => handleDeleteAlert(item.id)}
                            style={{ border: 'none', backgroundColor: 'transparent', color: '#ef4444', cursor: 'pointer', padding: '0.1rem' }}
                            title="Eliminar comunicado"
                          >
                            <Trash2 size={12} />
                          </button>
                        </div>
                        <span style={{ fontSize: '0.78rem', fontWeight: '850', color: '#0f172a' }}>{item.cod_novedad}</span>
                        <p style={{ fontSize: '0.7rem', color: '#64748b', margin: 0, whiteSpace: 'pre-wrap', lineHeight: '1.3' }}>{item.nombre}</p>
                        <span style={{ fontSize: '0.55rem', color: '#94a3b8', marginTop: '0.25rem', fontFamily: 'monospace' }}>
                          {new Date(item.created_at).toLocaleDateString()}
                        </span>
                      </div>
                    ))
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Right Column: Messages View or Publish Alerts Form */}
          <div style={{
            display: 'flex',
            flexDirection: 'column',
            background: '#efeae2 url("https://user-images.githubusercontent.com/15075759/28719144-86dc0f70-73b1-11e7-911d-60d70fcded21.png") repeat'
          }}>
            {chatSubTab === 'alerts' ? (
              /* Alerts creation form view */
              <div style={{
                flex: 1,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: 'rgba(255,255,255,0.7)',
                backdropFilter: 'blur(5px)',
                padding: '2rem'
              }}>
                <div style={{
                  width: '100%',
                  maxWidth: '450px',
                  backgroundColor: 'white',
                  padding: '2rem',
                  borderRadius: '16px',
                  boxShadow: '0 10px 25px rgba(0,0,0,0.05)',
                  border: '1px solid var(--border)'
                }}>
                  <h3 style={{ margin: '0 0 1.25rem 0', fontWeight: '900', fontSize: '1.1rem', color: '#0f172a', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    📢 Crear Alerta / Comunicado Oficial
                  </h3>
                  
                  <form onSubmit={handleCreateAlert} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                    <div>
                      <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: '800', color: '#475569', textTransform: 'uppercase', marginBottom: '0.35rem' }}>Título del Comunicado</label>
                      <input
                        type="text"
                        required
                        placeholder="Ej: Mantenimiento del Servidor POS"
                        value={newAlertTitle}
                        onChange={e => setNewAlertTitle(e.target.value)}
                        style={{ width: '100%', padding: '0.65rem', borderRadius: '8px', border: '1px solid var(--border)', fontSize: '0.85rem', outline: 'none' }}
                      />
                    </div>

                    <div>
                      <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: '800', color: '#475569', textTransform: 'uppercase', marginBottom: '0.35rem' }}>Criticidad / Nivel</label>
                      <select
                        value={newAlertCriticidad}
                        onChange={e => setNewAlertCriticidad(e.target.value)}
                        style={{ width: '100%', padding: '0.65rem', borderRadius: '8px', border: '1px solid var(--border)', fontSize: '0.85rem', outline: 'none' }}
                      >
                        <option value="Alta">Alta (Roja - Emergencia)</option>
                        <option value="Media">Media (Amarilla - Advertencia)</option>
                        <option value="Baja">Baja (Azul - Informativa)</option>
                      </select>
                    </div>

                    <div>
                      <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: '800', color: '#475569', textTransform: 'uppercase', marginBottom: '0.35rem' }}>Mensaje del Anuncio</label>
                      <textarea
                        required
                        rows={4}
                        placeholder="Escribe el comunicado oficial para que aparezca en la campana de todos los puntos de venta..."
                        value={newAlertMessage}
                        onChange={e => setNewAlertMessage(e.target.value)}
                        style={{ width: '100%', padding: '0.65rem', borderRadius: '8px', border: '1px solid var(--border)', fontSize: '0.85rem', outline: 'none', resize: 'none', fontFamily: 'inherit' }}
                      />
                    </div>

                    <button
                      type="submit"
                      disabled={savingAlert}
                      style={{
                        padding: '0.75rem',
                        backgroundColor: 'var(--primary, #80082E)',
                        color: 'white',
                        border: 'none',
                        borderRadius: '8px',
                        fontWeight: '850',
                        fontSize: '0.825rem',
                        cursor: 'pointer',
                        transition: 'opacity 0.2s'
                      }}
                    >
                      {savingAlert ? 'Publicando...' : '📢 Emitir Alerta General'}
                    </button>
                  </form>
                </div>
              </div>
            ) : (
              /* Regular Chat room selector view */
              !activeRoom ? (
              <div style={{
                flex: 1,
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                color: '#64748b',
                gap: '0.5rem',
                backgroundColor: 'rgba(255,255,255,0.7)',
                backdropFilter: 'blur(5px)'
              }}>
                <div style={{ fontSize: '3rem' }}>💬</div>
                <h4 style={{ margin: 0, fontWeight: '850', fontSize: '1rem', color: '#0f172a' }}>Módulo de Chat con Puntos</h4>
                <p style={{ margin: 0, fontSize: '0.8rem', opacity: 0.8 }}>Selecciona una sucursal de la lista para ver el chat en vivo.</p>
              </div>
            ) : (
              <div style={{ flex: 1, display: 'flex', flexDirection: 'column', height: '100%' }}>
                {/* Active Header */}
                <div style={{
                  padding: '0.85rem 1.25rem',
                  backgroundColor: 'white',
                  borderBottom: '1px solid var(--border)',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.75rem',
                  boxShadow: '0 1px 3px rgba(0,0,0,0.02)'
                }}>
                  <div style={{ width: '40px', height: '40px', borderRadius: '50%', backgroundColor: '#fee2e2', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '1.1rem' }}>
                    🏪
                  </div>
                  <div>
                    <h4 style={{ margin: 0, fontSize: '0.88rem', fontWeight: '900', color: '#0f172a' }}>{activeRoom.name}</h4>
                    <span style={{ fontSize: '0.65rem', color: '#16a34a', fontWeight: '750' }}>Canal de venta abierto</span>
                  </div>
                </div>

                {/* Messages Body */}
                <div style={{
                  flex: 1,
                  padding: '1.5rem',
                  overflowY: 'auto',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '0.85rem'
                }}>
                  {activeRoomMessages.length === 0 ? (
                    <div style={{ alignSelf: 'center', backgroundColor: '#e1f5fe', padding: '0.5rem 1rem', borderRadius: '10px', fontSize: '0.75rem', color: '#0288d1', fontWeight: '700', textAlign: 'center' }}>
                      Comienza a escribir. Tu mensaje aparecerá inmediatamente en el Punto de Venta.
                    </div>
                  ) : (
                    activeRoomMessages.map((msg, i) => {
                      const isMe = msg.sender_role === 'admin';
                      return (
                        <div key={i} style={{
                          alignSelf: isMe ? 'flex-end' : 'flex-start',
                          maxWidth: '75%',
                          backgroundColor: isMe ? '#d9fdd3' : '#ffffff',
                          color: '#0f172a',
                          padding: '0.5rem 0.85rem',
                          borderRadius: isMe ? '10px 0px 10px 10px' : '0px 10px 10px 10px',
                          boxShadow: '0 1px 2px rgba(0,0,0,0.08)',
                          display: 'flex',
                          flexDirection: 'column',
                          gap: '0.15rem'
                        }}>
                          <span style={{ fontSize: '0.625rem', fontWeight: '900', color: isMe ? '#16a34a' : 'var(--primary, #80082E)' }}>{msg.sender_name}</span>
                          <span style={{ fontSize: '0.825rem', whiteSpace: 'pre-wrap', lineHeight: '1.3' }}>{msg.message}</span>
                          <span style={{ fontSize: '0.55rem', color: '#94a3b8', alignSelf: 'flex-end', fontFamily: 'monospace', marginTop: '0.15rem' }}>
                            {new Date(msg.created_at).toLocaleTimeString('es-CO', { hour: '2-digit', minute: '2-digit', hour12: true })}
                          </span>
                        </div>
                      );
                    })
                  )}
                </div>

                {/* Input Area */}
                <div style={{
                  padding: '0.85rem 1.25rem',
                  backgroundColor: '#f0f2f5',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.75rem',
                  borderTop: '1px solid #cbd5e1'
                }}>
                  <input
                    type="text"
                    placeholder="Escribe un mensaje para la sucursal..."
                    value={adminChatInput}
                    onChange={e => setAdminChatInput(e.target.value)}
                    onKeyDown={e => { if (e.key === 'Enter') handleSendAdminMessage(); }}
                    style={{
                      flex: 1,
                      padding: '0.65rem 1rem',
                      borderRadius: '20px',
                      border: 'none',
                      backgroundColor: 'white',
                      color: '#0f172a',
                      fontSize: '0.85rem',
                      outline: 'none'
                    }}
                  />
                  <button
                    onClick={handleSendAdminMessage}
                    disabled={sendingAdminMsg || !adminChatInput.trim()}
                    style={{
                      width: '40px',
                      height: '40px',
                      borderRadius: '50%',
                      backgroundColor: sendingAdminMsg || !adminChatInput.trim() ? '#cbd5e1' : 'var(--primary, #80082E)',
                      color: 'white',
                      border: 'none',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      cursor: 'pointer',
                      boxShadow: '0 2px 6px rgba(0,0,0,0.1)'
                    }}
                  >
                    {sendingAdminMsg ? (
                      <Loader2 size={16} className="animate-spin" />
                    ) : (
                      <svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor">
                        <path d="M1.101 21.757L23.8 12.028 1.101 2.3l.011 7.912 13.623 1.816-13.623 1.817-.011 7.912z" />
                      </svg>
                    )}
                  </button>
                </div>
              </div>
            )
            )}
          </div>
        </div>
      )}
    </div>
  );
}

