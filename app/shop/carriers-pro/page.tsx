'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import * as XLSX from 'xlsx';
import {
  Truck,
  ShieldCheck,
  Radio,
  Search,
  PlusCircle,
  XCircle,
  FileSpreadsheet,
  Printer,
  Eye,
  ChevronLeft,
  ChevronRight,
  Package,
  Building2,
  Navigation,
  Warehouse,
  MapPin,
  CheckCircle2,
  AlertTriangle,
  X,
  UploadCloud,
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/hooks/useAuth';
import { openCoordinadoraLabel10x10Pdf } from '@/lib/coordinadora-label-10x10';
import type { MapShipmentItem } from '@/components/shop/LiveShipmentMap';
import {
  CarriersProThemeConfig,
  DEFAULT_CARRIERS_PRO_THEME,
} from '@/lib/carriers-pro-theme';

const DynamicLiveShipmentMap = dynamic(
  () => import('@/components/shop/LiveShipmentMap').then((m) => m.LiveShipmentMap),
  {
    ssr: false,
    loading: () => (
      <div
        style={{
          minHeight: '340px',
          height: '100%',
          borderRadius: '14px',
          background: 'linear-gradient(135deg, #140E11 0%, #24131B 100%)',
          border: '1px solid rgba(255,90,110,0.2)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          color: '#FDA4AF',
          fontSize: '0.8rem',
          fontWeight: 700,
        }}
      >
        Inicializando telemetría de mapa...
      </div>
    ),
  }
);

const TIMELINE_STAGES = [
  { id: 15, label: 'Generada', Icon: Package },
  { id: 1, label: 'Recogida', Icon: Truck },
  { id: 2, label: 'Orig. Term', Icon: Building2 },
  { id: 3, label: 'En Ruta', Icon: Navigation },
  { id: 5, label: 'Dest. Term', Icon: Warehouse },
  { id: 6, label: 'Reparto', Icon: MapPin },
  { id: 8, label: 'Entregada', Icon: CheckCircle2 },
];

function AnimatedCounter({ value }: { value: number }) {
  const [display, setDisplay] = useState(0);
  useEffect(() => {
    let raf = 0;
    const start = performance.now();
    const duration = 550;
    const from = display;
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      setDisplay(Math.round(from + (value - from) * eased));
      if (t < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);
  return <span style={{ fontVariantNumeric: 'tabular-nums' }}>{display}</span>;
}

function Sparkline({ color, points }: { color: string; points: number[] }) {
  const max = Math.max(1, ...points);
  const w = 88;
  const h = 26;
  const d = points
    .map((p, i) => {
      const x = (i / Math.max(1, points.length - 1)) * w;
      const y = h - (p / max) * (h - 4) - 2;
      return `${i === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');
  return (
    <svg width={w} height={h} style={{ overflow: 'visible' }}>
      <path
        d={d}
        fill="none"
        stroke={color}
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export default function ShopCarriersProPage() {
  const { profile } = useAuth();
  const roleNameLower = (profile?.roles?.name || '').toLowerCase();
  const isSuperAdmin = roleNameLower.includes('super') || roleNameLower.includes('admin master');

  // Entorno, tema parametrizable y conexión
  const [themeCfg, setThemeCfg] = useState<CarriersProThemeConfig>(DEFAULT_CARRIERS_PRO_THEME);
  const [theme, setTheme] = useState<'dark' | 'light'>(DEFAULT_CARRIERS_PRO_THEME.defaultMode);
  const [env, setEnv] = useState<'prod' | 'test'>('prod');
  const [idProceso, setIdProceso] = useState('40973');
  const [connStatus, setConnStatus] = useState<'idle' | 'testing' | 'ok' | 'err'>('idle');
  const [connMsg, setConnMsg] = useState('');
  const [liveFeed, setLiveFeed] = useState(true);
  const [flashedTns, setFlashedTns] = useState<Record<string, boolean>>({});

  // Overview + paginación + filtros
  const [days, setDays] = useState('1');
  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [corridor, setCorridor] = useState('all');
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [kpis, setKpis] = useState({ totalToday: 0, inTransit: 0, delivered: 0, cancelled: 0, totalPeriod: 0 });
  const [guides, setGuides] = useState<any[]>([]);
  const [mapGuides, setMapGuides] = useState<MapShipmentItem[]>([]);
  const [pagination, setPagination] = useState({ page: 1, pageSize: 10, total: 0, totalPages: 1 });

  // Rastreo activo + timeline
  const [selectedGuide, setSelectedGuide] = useState<any>(null);
  const [trackedDetail, setTrackedDetail] = useState<any>(null);
  const [trackingBusy, setTrackingBusy] = useState(false);

  // Tabs operativos
  const [activeTab, setActiveTab] = useState<'emit' | 'cancel' | 'lookup'>('emit');

  // Emitir Guía
  const [orders, setOrders] = useState<any[]>([]);
  const [selectedOrderId, setSelectedOrderId] = useState('');
  const [nivelServicio, setNivelServicio] = useState('1');
  const [destNombre, setDestNombre] = useState('');
  const [destDireccion, setDestDireccion] = useState('');
  const [destCiudad, setDestCiudad] = useState('11001000');
  const [destTelefono, setDestTelefono] = useState('');
  const [pesoKg, setPesoKg] = useState('1');
  const [valorDeclarado, setValorDeclarado] = useState('100000');
  const [contenido, setContenido] = useState('Prendas de vestir');
  const [emitting, setEmitting] = useState(false);
  const [emitMsg, setEmitMsg] = useState<{ ok: boolean; text: string; tracking?: string } | null>(null);

  // Anulación Masiva
  const [cancelInput, setCancelInput] = useState('');
  const [cancelReason, setCancelReason] = useState('Error en datos de despacho');
  const [showCancelModal, setShowCancelModal] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [cancelMsg, setCancelMsg] = useState<{ ok: boolean; text: string } | null>(null);

  // Buscador / Evidencia Lightbox
  const [lookupInput, setLookupInput] = useState('');
  const [lightbox, setLightbox] = useState<{ title: string; base64?: string; tipo?: string; payload?: any } | null>(null);
  const [lookupBusy, setLookupBusy] = useState(false);

  // Importar PROD (SuperAdmin)
  const [showImport, setShowImport] = useState(false);
  const [importFrom, setImportFrom] = useState('');
  const [importTo, setImportTo] = useState('');
  const [importing, setImporting] = useState(false);
  const [importMsg, setImportMsg] = useState<string | null>(null);

  const searchTimerRef = useRef<any>(null);

  useEffect(() => {
    clearTimeout(searchTimerRef.current);
    searchTimerRef.current = setTimeout(() => {
      setDebouncedSearch(searchInput);
      setPage(1);
    }, 300);
    return () => clearTimeout(searchTimerRef.current);
  }, [searchInput]);

  const loadOverview = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({
        days,
        page: String(page),
        pageSize: '10',
        search: debouncedSearch,
        status: statusFilter,
        corridor,
      });
      const res = await fetch(`/api/shop/carriers-pro/overview?${qs}`);
      const data = await res.json();
      if (data?.ok) {
        setKpis(data.kpis);
        setGuides(data.guides || []);
        setMapGuides(data.mapGuides || []);
        setPagination(data.pagination || { page: 1, pageSize: 10, total: 0, totalPages: 1 });
        if (!selectedGuide && data.guides?.length > 0) {
          setSelectedGuide(data.guides[0]);
        }
      }
    } finally {
      setLoading(false);
    }
  }, [days, page, debouncedSearch, statusFilter, corridor, selectedGuide]);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  useEffect(() => {
    fetch('/api/shop/preferences')
      .then((r) => r.json())
      .then((d) => {
        if (d?.ok && d.preferences?.carriers_pro_theme) {
          const merged = { ...DEFAULT_CARRIERS_PRO_THEME, ...d.preferences.carriers_pro_theme };
          setThemeCfg(merged);
          setTheme(merged.defaultMode);
        }
      })
      .catch(() => {});

    const onThemeUpdate = (ev: any) => {
      if (ev?.detail) {
        const merged = { ...DEFAULT_CARRIERS_PRO_THEME, ...ev.detail };
        setThemeCfg(merged);
        setTheme(merged.defaultMode);
      }
    };
    window.addEventListener('brainer-carriers-theme-updated', onThemeUpdate);
    return () => window.removeEventListener('brainer-carriers-theme-updated', onThemeUpdate);
  }, []);

  useEffect(() => {
    fetch('/api/shop/orders?limit=50')
      .then((r) => r.json())
      .then((d) => {
        if (d?.ok && Array.isArray(d.orders)) setOrders(d.orders);
      })
      .catch(() => {});
  }, []);

  // Supabase Realtime Live Feed
  useEffect(() => {
    if (!liveFeed) return;
    const ch = supabase
      .channel('carriers-pro-realtime')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'shop_audit' },
        (payload: any) => {
          const tn = payload?.new?.correlation_id;
          if (tn) {
            setFlashedTns((prev) => ({ ...prev, [tn]: true }));
            setTimeout(() => {
              setFlashedTns((prev) => {
                const copy = { ...prev };
                delete copy[tn];
                return copy;
              });
            }, 2500);
          }
          loadOverview();
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'shop_shipments' },
        () => loadOverview()
      )
      .subscribe();

    return () => {
      supabase.removeChannel(ch);
    };
  }, [liveFeed, loadOverview]);

  const handleTestConnection = async () => {
    setConnStatus('testing');
    try {
      const res = await fetch('/api/shop/carriers/coordinadora/test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ env }),
      });
      const d = await res.json();
      if (!d.ok) throw new Error(d.error);
      setConnStatus('ok');
      setConnMsg(`Token ${d.tokenType} activo (${d.env.toUpperCase()})`);
    } catch (e: any) {
      setConnStatus('err');
      setConnMsg(e.message || 'Error de conexión');
    }
  };

  const handleTrackLive = useCallback(async (tn: string, rowGuide?: any) => {
    if (rowGuide) setSelectedGuide(rowGuide);
    setTrackingBusy(true);
    try {
      const res = await fetch('/api/shop/carriers/coordinadora/tracking', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ guia: tn, env }),
      });
      const d = await res.json();
      const info = d?.data?.data?.guias_consultadas?.[0];
      if (info) setTrackedDetail(info);
    } finally {
      setTrackingBusy(false);
    }
  }, [env]);

  const handleInspectEvidence = async (tn: string, mode: 'evidence' | 'digital' = 'digital') => {
    setLookupBusy(true);
    try {
      const res = await fetch(
        `/api/shop/carriers/coordinadora/guides/${encodeURIComponent(tn)}/digital?env=${env}&mode=${mode}&tipo=pdf`
      );
      const d = await res.json();
      const b64 = d?.data?.data?.archivo || d?.data?.archivo || d?.data?.pdf || d?.data?.base64 || undefined;
      setLightbox({
        title: `${mode === 'evidence' ? 'Evidencia de Entrega' : 'Guía Digital'} · ${tn}`,
        base64: b64,
        tipo: 'pdf',
        payload: d,
      });
    } finally {
      setLookupBusy(false);
    }
  };

  const handleSelectOrder = (oid: string) => {
    setSelectedOrderId(oid);
    const ord = orders.find((o) => o.id === oid);
    if (!ord) return;
    const fn = `${ord.customer_snapshot?.firstName || ''} ${ord.customer_snapshot?.lastName || ''}`.trim();
    if (fn) setDestNombre(fn);
    if (ord.shipping_address_snapshot?.address1) setDestDireccion(ord.shipping_address_snapshot.address1);
    if (ord.shipping_address_snapshot?.phone) setDestTelefono(ord.shipping_address_snapshot.phone);
    if (ord.total_amount) setValorDeclarado(String(Math.round(Number(ord.total_amount))));
  };

  const handleEmitGuide = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!/^\d{5,8}$/.test(destCiudad.trim())) {
      setEmitMsg({ ok: false, text: 'Código DANE inválido (debe tener 5 a 8 dígitos, ej. 11001000).' });
      return;
    }
    setEmitting(true);
    setEmitMsg(null);
    try {
      const guidePayload = {
        idProceso: Number(idProceso),
        identificacion: '901636406',
        usuario: profile?.email || 'despachos@brainer.com',
        fuente: 'integracion',
        tipoGuia: 1,
        codigoPais: 170,
        nivelServicio: Number(nivelServicio),
        valoracion: String(Number(valorDeclarado) || 100000),
        contenido,
        datosRemitente: {
          codigoCiudadRemitente: '11001000',
          nombreRemitente: 'BRAINER SHOP S.A.S',
          direccionRemitente: 'CL 1 B NO 38 48',
          celularRemitente: '3213767611',
        },
        datosDestinatario: {
          codigoCiudadDestinatario: destCiudad.trim(),
          nombreDestinatario: destNombre.trim(),
          direccionDestinatario: destDireccion.trim(),
          celularDestinatario: destTelefono.trim(),
        },
        detalle: [
          {
            ubl: 0,
            alto: 10,
            ancho: 25,
            largo: 30,
            unidades: 1,
            referencia: orders.find((o) => o.id === selectedOrderId)?.order_number || 'ERP-PRO',
            valorDeclarado: Number(valorDeclarado) || 100000,
            pesoReal: Number(pesoKg) || 1,
          },
        ],
      };

      const res = await fetch('/api/shop/carriers/coordinadora/guides', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          env,
          shopOrderId: selectedOrderId || undefined,
          guidePayload,
          actor: profile?.full_name || 'Command Center',
        }),
      });
      const d = await res.json();
      if (!d.ok) throw new Error(d.details?.cause || d.error || 'Error emitiendo guía');
      setEmitMsg({ ok: true, text: `Guía ${d.trackingNumber} emitida en ${env.toUpperCase()}`, tracking: d.trackingNumber });
      await loadOverview();
    } catch (err: any) {
      setEmitMsg({ ok: false, text: err.message });
    } finally {
      setEmitting(false);
    }
  };

  const parsedCancelList = useMemo(
    () =>
      cancelInput
        .split(/[\s,;]+/)
        .map((s) => s.split('.')[0].trim())
        .filter((s) => /^\d{8,15}$/.test(s)),
    [cancelInput]
  );

  const handleConfirmCancel = async () => {
    if (parsedCancelList.length === 0) return;
    setShowCancelModal(false);
    setCancelling(true);
    setCancelMsg(null);

    const snapshot = guides;
    // Actualización optimista
    setGuides((prev) =>
      prev.map((g) => (parsedCancelList.includes(g.trackingNumber) ? { ...g, status: 'cancelled' } : g))
    );

    try {
      const res = await fetch('/api/shop/carriers/coordinadora/cancel', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          env,
          idProceso: Number(idProceso),
          usuario: profile?.email || 'despachos@brainer.com',
          guias: parsedCancelList,
        }),
      });
      const d = await res.json();
      if (!d.ok) throw new Error(d.details?.cause || d.error || 'Error anulando guías');
      setCancelMsg({ ok: true, text: `✓ ${parsedCancelList.length} guía(s) anulada(s). Motivo: ${cancelReason}` });
      setCancelInput('');
      await loadOverview();
    } catch (err: any) {
      // Rollback optimista
      setGuides(snapshot);
      setCancelMsg({ ok: false, text: `Rollback aplicado: ${err.message}` });
    } finally {
      setCancelling(false);
    }
  };

  const handleExportExcel = () => {
    const rows = guides.map((g) => ({
      Guia: g.trackingNumber,
      Pedido: g.orderNumber || '',
      Destinatario: g.destinatario || '',
      Celular: g.celular || '',
      Direccion: g.direccion || '',
      Ciudad: g.ciudad || '',
      Ambiente: String(g.env || 'test').toUpperCase(),
      Estado: g.estadoActual || g.status,
      Fecha: new Date(g.createdAt).toLocaleString('es-CO'),
    }));
    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Guias_Coordinadora');
    XLSX.writeFile(wb, `guias_coordinadora_${new Date().toISOString().slice(0, 10)}.xlsx`);
  };

  const handleImportProd = async (e: React.FormEvent) => {
    e.preventDefault();
    setImporting(true);
    setImportMsg(null);
    try {
      const res = await fetch('/api/shop/carriers/coordinadora/import', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          env: 'prod',
          from: importFrom.trim(),
          to: importTo.trim(),
          actor: profile?.full_name || 'SuperAdmin',
        }),
      });
      const d = await res.json();
      if (!d.ok) throw new Error(d.error);
      setImportMsg(d.message);
      await loadOverview();
    } catch (err: any) {
      setImportMsg(err.message);
    } finally {
      setImporting(false);
    }
  };

  const currentStageId = Number(
    trackedDetail?.id_estado_actual ||
      (selectedGuide?.status === 'delivered' ? 8 : selectedGuide?.status === 'dispatched' ? 3 : 15)
  );
  const currentStageIdx = Math.max(0, TIMELINE_STAGES.findIndex((s) => s.id === currentStageId));
  const progressPct = Math.round(((currentStageIdx + 1) / TIMELINE_STAGES.length) * 100);

  const isDark = theme === 'dark';
  const C = {
    text: isDark ? themeCfg.darkText : themeCfg.lightText,
    sub: isDark ? themeCfg.darkSubText : themeCfg.lightSubText,
    muted: isDark ? themeCfg.darkSubText : themeCfg.lightSubText,
    accentText: isDark ? themeCfg.accentColor : '#80082E',
    pillBg: isDark ? themeCfg.darkButtonBg : '#FCE7F3',
    pillText: isDark ? themeCfg.darkButtonText : '#80082E',
    inputBg: isDark ? '#1C1318' : '#FFFFFF',
    inputBorder: isDark ? themeCfg.darkLineColor : themeCfg.lightLineColor,
    subtleBg: isDark ? themeCfg.darkButtonBg : '#F1F5F9',
    subtleText: isDark ? themeCfg.darkButtonText : '#0F172A',
    subtleBorder: isDark ? themeCfg.darkLineColor : themeCfg.lightLineColor,
  };
  const glassCard: React.CSSProperties = isDark
    ? {
        backgroundColor: 'rgba(26, 17, 22, 0.94)',
        backdropFilter: 'blur(12px)',
        border: `1.5px solid ${themeCfg.darkLineColor}`,
        borderRadius: '14px',
        color: themeCfg.darkText,
      }
    : {
        backgroundColor: '#FFFFFF',
        border: `1px solid ${themeCfg.lightLineColor}`,
        borderRadius: '14px',
        color: themeCfg.lightText,
        boxShadow: '0 2px 8px rgba(15, 23, 42, 0.05)',
      };

  return (
    <div
      className={isDark ? 'cc-dark' : 'cc-light'}
      style={{
        background: isDark
          ? 'radial-gradient(circle at 12% 8%, #260A15 0%, #0E0A0C 52%, #140E11 100%)'
          : '#F1F5F9',
        minHeight: 'calc(100vh - 90px)',
        borderRadius: '16px',
        padding: '1.25rem',
        color: isDark ? '#FFFFFF' : '#0F172A',
        display: 'flex',
        flexDirection: 'column',
        gap: '1rem',
      }}
    >
      <style>{`
        @keyframes brainerFadeUp {
          from { opacity: 0; transform: translateY(8px); }
          to { opacity: 1; transform: translateY(0); }
        }
        @keyframes brainerRowFlash {
          0% { background-color: rgba(255, 90, 110, 0.28); }
          100% { background-color: transparent; }
        }
        .cc-stagger { animation: brainerFadeUp 0.35s ease both; }
        .cc-flash { animation: brainerRowFlash 2.2s ease-out; }
        .cc-light * { color: inherit; }
        .cc-light input, .cc-light select, .cc-light textarea {
          background-color: #FFFFFF !important;
          color: #0F172A !important;
          border-color: #CBD5E1 !important;
        }
        .cc-light table, .cc-light th, .cc-light td {
          color: #0F172A !important;
          border-color: #E2E8F0 !important;
        }
      `}</style>

      {/* 1. CABECERA COMMAND CENTER */}
      <div
        className="cc-stagger"
        style={{
          ...glassCard,
          padding: '1rem 1.25rem',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '0.85rem',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
          <div
            style={{
              width: '40px',
              height: '40px',
              borderRadius: '11px',
              background: 'linear-gradient(135deg, #80082E 0%, #FF5A6E 100%)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              boxShadow: '0 0 18px rgba(255, 90, 110, 0.35)',
            }}
          >
            <Truck size={20} color="#FFF" />
          </div>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <h1 style={{ margin: 0, fontSize: '1.28rem', fontWeight: 900, letterSpacing: '-0.02em', color: C.text }}>
                Transportadoras & Guías · Coordinadora v3.2.0
              </h1>
              <span
                style={{
                  fontSize: '0.72rem',
                  fontWeight: 800,
                  padding: '3px 9px',
                  borderRadius: '999px',
                  backgroundColor: C.pillBg,
                  color: C.pillText,
                  border: '1px solid rgba(255,90,110,0.45)',
                }}
              >
                COMMAND CENTER
              </span>
            </div>
            <p style={{ margin: '2px 0 0', fontSize: '0.84rem', color: C.sub }}>
              NIT 901636406 · Telemetría en vivo, emisión de guías, rótulo 10×10 PDF y rastreo Coordinadora.
            </p>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
          {/* Switch PROD / QA */}
          <div
            style={{
              display: 'inline-flex',
              padding: '3px',
              borderRadius: '9px',
              backgroundColor: 'rgba(255,255,255,0.06)',
              border: '1px solid rgba(255,255,255,0.1)',
            }}
          >
            {(['prod', 'test'] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setEnv(m)}
                style={{
                  padding: '0.32rem 0.7rem',
                  borderRadius: '7px',
                  border: 'none',
                  fontSize: '0.72rem',
                  fontWeight: 800,
                  cursor: 'pointer',
                  backgroundColor: env === m ? (m === 'prod' ? '#059669' : '#D97706') : 'transparent',
                  color: env === m ? '#FFFFFF' : '#94A3B8',
                }}
              >
                {m === 'prod' ? 'PROD' : 'QA'}
              </button>
            ))}
          </div>

          <select
            value={idProceso}
            onChange={(e) => setIdProceso(e.target.value)}
            style={{
              padding: '0.38rem 0.6rem',
              borderRadius: '8px',
              border: '1px solid rgba(255,255,255,0.14)',
              backgroundColor: '#1C1318',
              color: '#F8FAFC',
              fontSize: '0.74rem',
              fontWeight: 700,
            }}
          >
            <option value="40973">Proceso 40973 · Div 00</option>
            <option value="40972">Proceso 40972 · Div 01</option>
          </select>

          <button
            type="button"
            onClick={handleTestConnection}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.38rem',
              padding: '0.4rem 0.85rem',
              borderRadius: '8px',
              border: '1px solid #FFFFFF',
              backgroundColor: isDark ? '#FFFFFF' : '#80082E',
              color: isDark ? '#0F172A' : '#FFFFFF',
              fontSize: '0.76rem',
              fontWeight: 800,
              cursor: 'pointer',
            }}
          >
            <ShieldCheck size={14} />
            {connStatus === 'testing' ? 'Validando...' : `Probar Conexión (${env.toUpperCase()})`}
          </button>

          <button
            type="button"
            onClick={() => setLiveFeed((v) => !v)}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.35rem',
              padding: '0.4rem 0.75rem',
              borderRadius: '8px',
              border: `1px solid ${liveFeed ? '#10B981' : isDark ? '#FFFFFF' : '#CBD5E1'}`,
              backgroundColor: isDark ? '#FFFFFF' : liveFeed ? '#ECFDF5' : '#F1F5F9',
              color: liveFeed ? '#065F46' : '#0F172A',
              fontSize: '0.74rem',
              fontWeight: 800,
              cursor: 'pointer',
            }}
          >
            <Radio size={13} />
            Live Feed {liveFeed ? 'ON' : 'OFF'}
          </button>

          <button
            type="button"
            onClick={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.35rem',
              padding: '0.4rem 0.8rem',
              borderRadius: '8px',
              border: `1px solid ${isDark ? 'rgba(255,255,255,0.25)' : '#CBD5E1'}`,
              backgroundColor: isDark ? '#FFFFFF' : '#140E11',
              color: isDark ? '#0F172A' : '#FFFFFF',
              fontSize: '0.74rem',
              fontWeight: 800,
              cursor: 'pointer',
            }}
          >
            {isDark ? '☀️ Ver en Blanco' : '🌙 Modo Oscuro'}
          </button>
        </div>
      </div>

      {connMsg && (
        <div
          style={{
            padding: '0.55rem 0.9rem',
            borderRadius: '9px',
            backgroundColor: connStatus === 'ok' ? 'rgba(16,185,129,0.15)' : 'rgba(239,68,68,0.18)',
            border: `1px solid ${connStatus === 'ok' ? 'rgba(16,185,129,0.4)' : 'rgba(239,68,68,0.45)'}`,
            color: connStatus === 'ok' ? '#A7F3D0' : '#FECACA',
            fontSize: '0.75rem',
            fontWeight: 700,
          }}
        >
          {connMsg}
        </div>
      )}

      {/* 2. KPIs ANIMADOS */}
      <div
        className="cc-stagger"
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))',
          gap: '0.85rem',
        }}
      >
        {[
          { label: 'Guías Generadas Hoy', value: kpis.totalToday, color: '#FF5A6E', pts: [2, 4, 3, 6, 8, Math.max(1, kpis.totalToday)] },
          { label: 'En Tránsito', value: kpis.inTransit, color: '#38BDF8', pts: [1, 3, 5, 4, 6, Math.max(1, kpis.inTransit)] },
          { label: 'Entregadas', value: kpis.delivered, color: '#10B981', pts: [1, 2, 2, 4, 5, Math.max(1, kpis.delivered)] },
          { label: 'Anuladas / Incidencias', value: kpis.cancelled, color: '#F59E0B', pts: [0, 1, 0, 1, 0, kpis.cancelled] },
        ].map((k) => (
          <div
            key={k.label}
            style={{
              ...glassCard,
              padding: '0.9rem 1.05rem',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
            }}
          >
            <div>
              <div style={{ fontSize: '0.84rem', color: C.sub, fontWeight: 700 }}>{k.label}</div>
              <div style={{ fontSize: '1.95rem', fontWeight: 900, color: C.text, marginTop: '0.15rem' }}>
                <AnimatedCounter value={k.value} />
              </div>
            </div>
            <Sparkline color={k.color} points={k.pts} />
          </div>
        ))}
      </div>

      {/* 3. TIMELINE INTERACTIVO + MAPA EN VIVO */}
      <div
        className="cc-stagger"
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(360px, 1fr))',
          gap: '1rem',
        }}
      >
        <div style={{ ...glassCard, padding: '1rem 1.15rem', display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem' }}>
            <div>
              <div style={{ fontSize: '0.76rem', color: C.accentText, fontWeight: 800, textTransform: 'uppercase' }}>
                Trazabilidad en Tiempo Real
              </div>
              <div style={{ fontSize: '1.08rem', fontWeight: 900, fontVariantNumeric: 'tabular-nums', color: C.text }}>
                {selectedGuide ? `Guía ${selectedGuide.trackingNumber}` : 'Selecciona una guía'}
                {selectedGuide?.orderNumber ? ` · ${selectedGuide.orderNumber}` : ''}
              </div>
              {selectedGuide && (
                <div style={{ fontSize: '0.82rem', color: C.sub, marginTop: '2px' }}>
                  {selectedGuide.destinatario || 'Destinatario'}
                  {selectedGuide.celular ? ` · 📱 ${selectedGuide.celular}` : ''}
                  {selectedGuide.ciudad ? ` · ${selectedGuide.ciudad}` : ''}
                </div>
              )}
            </div>
            {selectedGuide && (
              <div style={{ display: 'flex', gap: '0.4rem' }}>
                <button
                  type="button"
                  onClick={() => handleTrackLive(selectedGuide.trackingNumber, selectedGuide)}
                  style={{
                    padding: '0.38rem 0.75rem',
                    borderRadius: '7px',
                    border: '1px solid #FFFFFF',
                    backgroundColor: isDark ? '#FFFFFF' : '#80082E',
                    color: isDark ? '#0F172A' : '#FFFFFF',
                    fontSize: '0.74rem',
                    fontWeight: 800,
                    cursor: 'pointer',
                  }}
                >
                  {trackingBusy ? 'Sincronizando...' : 'Actualizar Vivo'}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    openCoordinadoraLabel10x10Pdf({
                      guia: selectedGuide.trackingNumber,
                      destNombre: selectedGuide.destinatario || 'Destinatario',
                      destDireccion: selectedGuide.direccion || '',
                      destCiudad: selectedGuide.ciudad || '',
                      destTel: selectedGuide.celular || '',
                      referencia: selectedGuide.orderNumber || '',
                    })
                  }
                  style={{
                    padding: '0.38rem 0.75rem',
                    borderRadius: '7px',
                    border: '1px solid #10B981',
                    backgroundColor: isDark ? '#FFFFFF' : '#ECFDF5',
                    color: '#065F46',
                    fontSize: '0.74rem',
                    fontWeight: 800,
                    cursor: 'pointer',
                  }}
                >
                  🖨️ PDF 10x10
                </button>
              </div>
            )}
          </div>

          {/* Barra progreso animada + Hitos */}
          <div style={{ position: 'relative', padding: '0.75rem 0.25rem' }}>
            <div style={{ height: '4px', borderRadius: '999px', backgroundColor: 'rgba(255,255,255,0.1)', overflow: 'hidden', marginBottom: '0.85rem' }}>
              <div
                style={{
                  width: `${progressPct}%`,
                  height: '100%',
                  background: 'linear-gradient(90deg, #80082E 0%, #FF5A6E 100%)',
                  transition: 'width 0.55s cubic-bezier(0.22, 1, 0.36, 1)',
                }}
              />
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: '0.25rem', textAlign: 'center' }}>
              {TIMELINE_STAGES.map((st, idx) => {
                const reached = idx <= currentStageIdx;
                const isCurrent = idx === currentStageIdx;
                const Icon = st.Icon;
                return (
                  <div key={st.id} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.3rem' }}>
                    <div
                      style={{
                        width: '30px',
                        height: '30px',
                        borderRadius: '999px',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        backgroundColor: reached ? (isCurrent ? '#FF5A6E' : '#80082E') : 'rgba(255,255,255,0.06)',
                        color: reached ? '#FFFFFF' : '#64748B',
                        boxShadow: isCurrent ? '0 0 14px rgba(255,90,110,0.75)' : 'none',
                        transition: 'all 0.3s ease',
                      }}
                    >
                      <Icon size={14} />
                    </div>
                    <span style={{ fontSize: '0.74rem', fontWeight: reached ? 800 : 600, color: reached ? C.text : C.muted }}>
                      {st.label}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Eventos recientes */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem', maxHeight: '130px', overflowY: 'auto' }}>
            {(trackedDetail?.estado || []).slice(0, 5).map((ev: any, i: number) => (
              <div
                key={i}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  padding: '0.38rem 0.6rem',
                  borderRadius: '7px',
                  backgroundColor: i === 0 ? 'rgba(255,90,110,0.12)' : 'rgba(255,255,255,0.03)',
                  border: '1px solid rgba(255,255,255,0.07)',
                  fontSize: '0.72rem',
                }}
              >
                <span style={{ fontWeight: 700 }}>{ev.nombre_estado}</span>
                <span style={{ color: '#94A3B8', fontVariantNumeric: 'tabular-nums' }}>
                  {ev.fecha_estado} · {ev.hora_estado}
                </span>
              </div>
            ))}
          </div>
        </div>

        <DynamicLiveShipmentMap
          guides={mapGuides}
          selectedGuide={selectedGuide}
          corridor={corridor}
          theme={theme}
          onCorridorChange={setCorridor}
          onSelectGuide={(g) => handleTrackLive(g.trackingNumber, g)}
          onInspectEvidence={(tn) => handleInspectEvidence(tn, 'evidence')}
        />
      </div>

      {/* 4. PANEL OPERATIVO CON TABS */}
      <div className="cc-stagger" style={{ ...glassCard, padding: '1rem 1.2rem' }}>
        <div style={{ display: 'flex', gap: '0.5rem', borderBottom: '1px solid rgba(255,255,255,0.1)', paddingBottom: '0.65rem', marginBottom: '0.9rem', flexWrap: 'wrap' }}>
          {[
            { id: 'emit', label: 'Emitir Guía (POST /guias)', Icon: PlusCircle },
            { id: 'cancel', label: 'Anulación Masiva', Icon: XCircle },
            { id: 'lookup', label: 'Rastreo / Digital / Evidencia', Icon: Search },
          ].map((t) => {
            const Icon = t.Icon;
            const active = activeTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveTab(t.id as any)}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.4rem',
                  padding: '0.45rem 0.9rem',
                  borderRadius: '8px',
                  border: `1px solid ${isDark ? '#FFFFFF' : '#CBD5E1'}`,
                  fontSize: '0.78rem',
                  fontWeight: 800,
                  cursor: 'pointer',
                  backgroundColor: active ? (isDark ? '#FFFFFF' : '#80082E') : (isDark ? 'transparent' : '#F1F5F9'),
                  color: active ? (isDark ? '#0F172A' : '#FFFFFF') : C.text,
                }}
              >
                <Icon size={14} /> {t.label}
              </button>
            );
          })}
        </div>

        {activeTab === 'emit' && (
          <form onSubmit={handleEmitGuide} style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '0.6rem' }}>
            <label style={{ fontSize: '0.78rem', color: C.sub, fontWeight: 700 }}>
              Pedido Shopify / ERP
              <select
                value={selectedOrderId}
                onChange={(e) => handleSelectOrder(e.target.value)}
                style={{ width: '100%', marginTop: '0.25rem', padding: '0.45rem', borderRadius: '7px', border: `1px solid ${C.inputBorder}`, backgroundColor: C.inputBg, color: C.text, fontSize: '0.8rem' }}
              >
                <option value="">-- Directa --</option>
                {orders.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.order_number} · {o.shipping_address_snapshot?.city || 'Sin ciudad'}
                  </option>
                ))}
              </select>
            </label>
            <label style={{ fontSize: '0.78rem', color: C.sub, fontWeight: 700 }}>
              Servicio
              <select
                value={nivelServicio}
                onChange={(e) => setNivelServicio(e.target.value)}
                style={{ width: '100%', marginTop: '0.25rem', padding: '0.45rem', borderRadius: '7px', border: `1px solid ${C.inputBorder}`, backgroundColor: C.inputBg, color: C.text, fontSize: '0.8rem' }}
              >
                <option value="1">1 · Estándar</option>
                <option value="22">22 · Recaudo Contra Entrega</option>
              </select>
            </label>
            <label style={{ fontSize: '0.78rem', color: C.sub, fontWeight: 700 }}>
              Destinatario
              <input required value={destNombre} onChange={(e) => setDestNombre(e.target.value)} placeholder="Nombre completo" style={{ width: '100%', marginTop: '0.25rem', padding: '0.45rem', borderRadius: '7px', border: `1px solid ${C.inputBorder}`, backgroundColor: C.inputBg, color: C.text, fontSize: '0.8rem' }} />
            </label>
            <label style={{ fontSize: '0.78rem', color: C.sub, fontWeight: 700 }}>
              Dirección
              <input required value={destDireccion} onChange={(e) => setDestDireccion(e.target.value)} placeholder="CL / KR ..." style={{ width: '100%', marginTop: '0.25rem', padding: '0.45rem', borderRadius: '7px', border: `1px solid ${C.inputBorder}`, backgroundColor: C.inputBg, color: C.text, fontSize: '0.8rem' }} />
            </label>
            <label style={{ fontSize: '0.78rem', color: C.sub, fontWeight: 700 }}>
              DANE Destino
              <input required value={destCiudad} onChange={(e) => setDestCiudad(e.target.value)} placeholder="11001000" style={{ width: '100%', marginTop: '0.25rem', padding: '0.45rem', borderRadius: '7px', border: `1px solid ${C.inputBorder}`, backgroundColor: C.inputBg, color: C.text, fontSize: '0.8rem' }} />
            </label>
            <label style={{ fontSize: '0.78rem', color: C.sub, fontWeight: 700 }}>
              Celular
              <input required value={destTelefono} onChange={(e) => setDestTelefono(e.target.value)} placeholder="300..." style={{ width: '100%', marginTop: '0.25rem', padding: '0.45rem', borderRadius: '7px', border: `1px solid ${C.inputBorder}`, backgroundColor: C.inputBg, color: C.text, fontSize: '0.8rem' }} />
            </label>
            <label style={{ fontSize: '0.78rem', color: C.sub, fontWeight: 700 }}>
              Peso (kg) / Valor
              <div style={{ display: 'flex', gap: '0.35rem', marginTop: '0.25rem' }}>
                <input type="number" value={pesoKg} onChange={(e) => setPesoKg(e.target.value)} style={{ width: '60px', padding: '0.45rem', borderRadius: '7px', border: `1px solid ${C.inputBorder}`, backgroundColor: C.inputBg, color: C.text, fontSize: '0.8rem' }} />
                <input type="number" value={valorDeclarado} onChange={(e) => setValorDeclarado(e.target.value)} style={{ flex: 1, padding: '0.45rem', borderRadius: '7px', border: `1px solid ${C.inputBorder}`, backgroundColor: C.inputBg, color: C.text, fontSize: '0.8rem' }} />
              </div>
            </label>
            <div style={{ display: 'flex', alignItems: 'flex-end' }}>
              <button
                type="submit"
                disabled={emitting}
                style={{ width: '100%', padding: '0.52rem', borderRadius: '8px', border: 'none', backgroundColor: '#059669', color: '#FFF', fontSize: '0.78rem', fontWeight: 800, cursor: 'pointer' }}
              >
                {emitting ? 'Emitiendo...' : `Generar Guía (${env.toUpperCase()})`}
              </button>
            </div>
          </form>
        )}

        {emitMsg && activeTab === 'emit' && (
          <div style={{ marginTop: '0.7rem', padding: '0.6rem 0.85rem', borderRadius: '8px', backgroundColor: emitMsg.ok ? 'rgba(16,185,129,0.16)' : 'rgba(239,68,68,0.18)', color: emitMsg.ok ? '#A7F3D0' : '#FECACA', fontSize: '0.76rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span>{emitMsg.text}</span>
            {emitMsg.tracking && (
              <button
                type="button"
                onClick={() =>
                  openCoordinadoraLabel10x10Pdf({
                    guia: emitMsg.tracking!,
                    destNombre,
                    destDireccion,
                    destTel: destTelefono,
                  })
                }
                style={{ padding: '0.3rem 0.65rem', borderRadius: '6px', border: 'none', backgroundColor: '#10B981', color: '#FFF', fontSize: '0.72rem', fontWeight: 800, cursor: 'pointer' }}
              >
                🖨️ Imprimir Rótulo 10x10
              </button>
            )}
          </div>
        )}

        {activeTab === 'cancel' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
            <textarea
              rows={2}
              value={cancelInput}
              onChange={(e) => setCancelInput(e.target.value)}
              placeholder="Pega guías separadas por coma o salto de línea..."
              style={{ width: '100%', padding: '0.55rem', borderRadius: '8px', border: '1px solid rgba(255,255,255,0.14)', backgroundColor: '#1C1318', color: '#FFF', fontSize: '0.78rem' }}
            />
            <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', alignItems: 'center' }}>
              <input
                value={cancelReason}
                onChange={(e) => setCancelReason(e.target.value)}
                placeholder="Motivo de anulación..."
                style={{ flex: 1, minWidth: '220px', padding: '0.48rem 0.7rem', borderRadius: '8px', border: '1px solid rgba(255,255,255,0.14)', backgroundColor: '#1C1318', color: '#FFF', fontSize: '0.78rem' }}
              />
              <button
                type="button"
                disabled={cancelling || parsedCancelList.length === 0}
                onClick={() => setShowCancelModal(true)}
                style={{ padding: '0.5rem 1rem', borderRadius: '8px', border: 'none', backgroundColor: '#DC2626', color: '#FFF', fontSize: '0.78rem', fontWeight: 800, cursor: 'pointer' }}
              >
                Previsualizar Anulación ({parsedCancelList.length})
              </button>
            </div>
            {cancelMsg && (
              <div style={{ padding: '0.55rem 0.8rem', borderRadius: '8px', backgroundColor: cancelMsg.ok ? 'rgba(16,185,129,0.16)' : 'rgba(239,68,68,0.18)', color: cancelMsg.ok ? '#A7F3D0' : '#FECACA', fontSize: '0.76rem' }}>
                {cancelMsg.text}
              </div>
            )}
          </div>
        )}

        {activeTab === 'lookup' && (
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', alignItems: 'center' }}>
            <input
              value={lookupInput}
              onChange={(e) => setLookupInput(e.target.value)}
              placeholder="Ingresa número de guía (ej. 44747506094)..."
              style={{ flex: 1, minWidth: '220px', padding: '0.5rem 0.75rem', borderRadius: '8px', border: '1px solid rgba(255,255,255,0.14)', backgroundColor: '#1C1318', color: '#FFF', fontSize: '0.8rem' }}
            />
            <button
              type="button"
              disabled={!lookupInput.trim() || trackingBusy}
              onClick={() => handleTrackLive(lookupInput.split('.')[0].trim())}
              style={{ padding: '0.5rem 0.9rem', borderRadius: '8px', border: 'none', backgroundColor: '#80082E', color: '#FFF', fontSize: '0.76rem', fontWeight: 800, cursor: 'pointer' }}
            >
              Rastrear en Vivo
            </button>
            <button
              type="button"
              disabled={!lookupInput.trim() || lookupBusy}
              onClick={() => handleInspectEvidence(lookupInput.split('.')[0].trim(), 'digital')}
              style={{ padding: '0.5rem 0.9rem', borderRadius: '8px', border: '1px solid rgba(255,255,255,0.18)', backgroundColor: 'rgba(255,255,255,0.06)', color: '#FFF', fontSize: '0.76rem', fontWeight: 700, cursor: 'pointer' }}
            >
              Ver Guía Digital
            </button>
            <button
              type="button"
              disabled={!lookupInput.trim() || lookupBusy}
              onClick={() => handleInspectEvidence(lookupInput.split('.')[0].trim(), 'evidence')}
              style={{ padding: '0.5rem 0.9rem', borderRadius: '8px', border: '1px solid rgba(255,255,255,0.18)', backgroundColor: 'rgba(255,255,255,0.06)', color: '#FFF', fontSize: '0.76rem', fontWeight: 700, cursor: 'pointer' }}
            >
              Ver Evidencia
            </button>
          </div>
        )}
      </div>

      {/* 5. TABLA OPERATIVA "GUÍAS GENERADAS HOY" */}
      <div className="cc-stagger" style={{ ...glassCard, padding: '1rem 1.2rem' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.6rem', marginBottom: '0.85rem' }}>
          <h3 style={{ margin: 0, fontSize: '0.95rem', fontWeight: 900 }}>
            {days === '1' ? 'Guías Generadas Hoy' : `Guías Últimos ${days} Días`} ({pagination.total})
          </h3>

          <div style={{ display: 'flex', gap: '0.45rem', flexWrap: 'wrap', alignItems: 'center' }}>
            <div style={{ position: 'relative' }}>
              <Search size={13} style={{ position: 'absolute', left: '9px', top: '50%', transform: 'translateY(-50%)', color: '#94A3B8' }} />
              <input
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Buscar guía, pedido, cliente..."
                style={{ padding: '0.38rem 0.65rem 0.38rem 1.8rem', borderRadius: '7px', border: '1px solid rgba(255,255,255,0.14)', backgroundColor: '#1C1318', color: '#FFF', fontSize: '0.74rem' }}
              />
            </div>
            <select value={statusFilter} onChange={(e) => { setStatusFilter(e.target.value); setPage(1); }} style={{ padding: '0.38rem 0.55rem', borderRadius: '7px', border: '1px solid rgba(255,255,255,0.14)', backgroundColor: '#1C1318', color: '#FFF', fontSize: '0.74rem' }}>
              <option value="all">Todos los estados</option>
              <option value="in_transit">En tránsito / Activas</option>
              <option value="delivered">Entregadas</option>
              <option value="cancelled">Anuladas</option>
            </select>
            <select value={days} onChange={(e) => { setDays(e.target.value); setPage(1); }} style={{ padding: '0.38rem 0.55rem', borderRadius: '7px', border: '1px solid rgba(255,255,255,0.14)', backgroundColor: '#1C1318', color: '#FFF', fontSize: '0.74rem' }}>
              <option value="1">Hoy</option>
              <option value="7">7 días</option>
              <option value="30">30 días</option>
            </select>
            <button
              type="button"
              onClick={handleExportExcel}
              style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', padding: '0.38rem 0.75rem', borderRadius: '7px', border: '1px solid #10B981', backgroundColor: isDark ? '#FFFFFF' : '#ECFDF5', color: '#065F46', fontSize: '0.76rem', fontWeight: 800, cursor: 'pointer' }}
            >
              <FileSpreadsheet size={13} /> Excel
            </button>
            {isSuperAdmin && (
              <button
                type="button"
                onClick={() => setShowImport((v) => !v)}
                style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', padding: '0.38rem 0.75rem', borderRadius: '7px', border: '1px solid #FFFFFF', backgroundColor: isDark ? '#FFFFFF' : '#80082E', color: isDark ? '#0F172A' : '#FFFFFF', fontSize: '0.76rem', fontWeight: 800, cursor: 'pointer' }}
              >
                <UploadCloud size={13} /> Importar PROD
              </button>
            )}
          </div>
        </div>

        {isSuperAdmin && showImport && (
          <form onSubmit={handleImportProd} style={{ marginBottom: '0.85rem', padding: '0.75rem', borderRadius: '9px', backgroundColor: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.12)', display: 'flex', gap: '0.5rem', flexWrap: 'wrap', alignItems: 'center' }}>
            <input value={importFrom} onChange={(e) => setImportFrom(e.target.value)} placeholder="Desde guía (ej. 44747506135)" style={{ width: '190px', padding: '0.4rem 0.6rem', borderRadius: '7px', border: '1px solid rgba(255,255,255,0.15)', backgroundColor: '#1C1318', color: '#FFF', fontSize: '0.75rem' }} />
            <input value={importTo} onChange={(e) => setImportTo(e.target.value)} placeholder="Hasta guía (ej. 44747506146)" style={{ width: '190px', padding: '0.4rem 0.6rem', borderRadius: '7px', border: '1px solid rgba(255,255,255,0.15)', backgroundColor: '#1C1318', color: '#FFF', fontSize: '0.75rem' }} />
            <button type="submit" disabled={importing} style={{ padding: '0.42rem 0.85rem', borderRadius: '7px', border: 'none', backgroundColor: '#80082E', color: '#FFF', fontSize: '0.74rem', fontWeight: 800, cursor: 'pointer' }}>
              {importing ? 'Importando...' : 'Sincronizar Rango'}
            </button>
            {importMsg && <span style={{ fontSize: '0.74rem', color: '#A7F3D0' }}>{importMsg}</span>}
          </form>
        )}

        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.86rem', color: C.text }}>
            <thead>
              <tr style={{ borderBottom: `1px solid ${C.subtleBorder}`, color: C.sub, textAlign: 'left', fontSize: '0.82rem' }}>
                <th style={{ padding: '0.65rem 0.55rem' }}>Guía</th>
                <th style={{ padding: '0.65rem 0.55rem' }}>Pedido</th>
                <th style={{ padding: '0.65rem 0.55rem' }}>Destinatario / Celular</th>
                <th style={{ padding: '0.65rem 0.55rem' }}>Destino / Dirección</th>
                <th style={{ padding: '0.65rem 0.55rem' }}>Estado</th>
                <th style={{ padding: '0.65rem 0.55rem', textAlign: 'right' }}>Acciones</th>
              </tr>
            </thead>
            <tbody>
              {loading && guides.length === 0 ? (
                <tr><td colSpan={6} style={{ padding: '1.5rem', textAlign: 'center', color: C.sub }}>Cargando guías...</td></tr>
              ) : guides.length === 0 ? (
                <tr><td colSpan={6} style={{ padding: '1.5rem', textAlign: 'center', color: C.sub }}>No hay guías para los filtros actuales.</td></tr>
              ) : (
                guides.map((g) => (
                  <tr
                    key={g.trackingNumber}
                    className={flashedTns[g.trackingNumber] ? 'cc-flash' : undefined}
                    style={{ borderBottom: `1px solid ${C.subtleBorder}` }}
                  >
                    <td style={{ padding: '0.7rem 0.55rem', fontVariantNumeric: 'tabular-nums' }}>
                      <span
                        style={{
                          display: 'inline-block',
                          padding: '0.28rem 0.7rem',
                          borderRadius: '7px',
                          backgroundColor: isDark
                            ? g.status === 'cancelled'
                              ? '#FEE2E2'
                              : '#FFFFFF'
                            : g.status === 'cancelled'
                            ? '#991B1B'
                            : '#14264A',
                          color: isDark
                            ? g.status === 'cancelled'
                              ? '#991B1B'
                              : '#80082E'
                            : '#FFFFFF',
                          border: isDark ? '1.5px solid #FF5A6E' : 'none',
                          boxShadow: isDark ? '0 0 10px rgba(255, 90, 110, 0.35)' : 'none',
                          fontWeight: 900,
                          fontFamily: 'monospace',
                          fontSize: '0.96rem',
                          letterSpacing: '0.03em',
                        }}
                      >
                        {g.trackingNumber}
                      </span>
                    </td>
                    <td style={{ padding: '0.7rem 0.55rem', fontWeight: 800, color: isDark ? '#E0E7FF' : '#3730A3', fontSize: '0.86rem' }}>{g.orderNumber || '—'}</td>
                    <td style={{ padding: '0.7rem 0.55rem' }}>
                      <div style={{ fontWeight: 800, color: C.text }}>{g.destinatario || '—'}</div>
                      {g.celular && <div style={{ fontSize: '0.78rem', color: C.sub, marginTop: '2px' }}>📱 {g.celular}</div>}
                    </td>
                    <td style={{ padding: '0.7rem 0.55rem' }}>
                      <div style={{ fontWeight: 700, color: C.text }}>{g.ciudad || '—'}</div>
                      {g.direccion && <div style={{ fontSize: '0.78rem', color: C.sub, marginTop: '2px' }}>{g.direccion}</div>}
                    </td>
                    <td style={{ padding: '0.6rem 0.5rem' }}>
                      <span style={{ padding: '0.18rem 0.55rem', borderRadius: '999px', fontSize: '0.72rem', fontWeight: 800, backgroundColor: g.status === 'cancelled' ? 'rgba(239,68,68,0.16)' : isDark ? 'rgba(56,189,248,0.16)' : '#E0F2FE', color: g.status === 'cancelled' ? (isDark ? '#FCA5A5' : '#991B1B') : (isDark ? '#7DD3FC' : '#0369A1') }}>
                        {g.estadoActual || g.status}
                      </span>
                    </td>
                    <td style={{ padding: '0.6rem 0.5rem', textAlign: 'right' }}>
                      <div style={{ display: 'inline-flex', gap: '0.35rem' }}>
                        <button
                          type="button"
                          onClick={() => openCoordinadoraLabel10x10Pdf({ guia: g.trackingNumber, destNombre: g.destinatario || 'Destinatario', destDireccion: g.direccion || '', destCiudad: g.ciudad || '', destTel: g.celular || '', referencia: g.orderNumber || '' })}
                          title="Rótulo 10x10 PDF"
                          style={{ padding: '0.32rem 0.55rem', borderRadius: '6px', border: '1px solid #10B981', backgroundColor: isDark ? '#FFFFFF' : '#ECFDF5', color: '#065F46', cursor: 'pointer', fontSize: '0.74rem', fontWeight: 700 }}
                        >
                          <Printer size={13} />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleTrackLive(g.trackingNumber, g)}
                          title="Rastrear en Vivo"
                          style={{ padding: '0.32rem 0.6rem', borderRadius: '6px', border: '1px solid #FFFFFF', backgroundColor: isDark ? '#FFFFFF' : '#80082E', color: isDark ? '#0F172A' : '#FFFFFF', cursor: 'pointer', fontSize: '0.74rem', fontWeight: 800 }}
                        >
                          Rastrear
                        </button>
                        <button
                          type="button"
                          onClick={() => handleInspectEvidence(g.trackingNumber, 'evidence')}
                          title="Ver Evidencia"
                          style={{ padding: '0.32rem 0.55rem', borderRadius: '6px', border: `1px solid ${C.inputBorder}`, backgroundColor: isDark ? '#FFFFFF' : '#F1F5F9', color: '#0F172A', cursor: 'pointer' }}
                        >
                          <Eye size={13} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Paginación */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '0.85rem', fontSize: '0.78rem', color: C.sub }}>
          <span>Página {pagination.page} de {pagination.totalPages} · {pagination.total} registros</span>
          <div style={{ display: 'flex', gap: '0.4rem' }}>
            <button type="button" disabled={pagination.page <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))} style={{ padding: '0.3rem 0.6rem', borderRadius: '6px', border: `1px solid ${C.inputBorder}`, backgroundColor: C.subtleBg, color: C.text, cursor: 'pointer' }}>
              <ChevronLeft size={14} />
            </button>
            <button type="button" disabled={pagination.page >= pagination.totalPages} onClick={() => setPage((p) => p + 1)} style={{ padding: '0.3rem 0.6rem', borderRadius: '6px', border: `1px solid ${C.inputBorder}`, backgroundColor: C.subtleBg, color: C.text, cursor: 'pointer' }}>
              <ChevronRight size={14} />
            </button>
          </div>
        </div>
      </div>

      {/* Modal Confirmación Anulación Masiva */}
      {showCancelModal && (
        <div style={{ position: 'fixed', inset: 0, zIndex: 900, backgroundColor: 'rgba(0,0,0,0.72)', backdropFilter: 'blur(4px)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '1rem' }}>
          <div style={{ ...glassCard, maxWidth: '440px', width: '100%', padding: '1.25rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', color: '#FCA5A5', fontWeight: 900, marginBottom: '0.5rem' }}>
              <AlertTriangle size={18} /> Confirmar Anulación Masiva
            </div>
            <p style={{ fontSize: '0.78rem', color: '#CBD5E1', margin: '0 0 0.75rem' }}>
              Vas a anular <strong>{parsedCancelList.length}</strong> guía(s) en <strong>{env.toUpperCase()}</strong>:
            </p>
            <div style={{ maxHeight: '120px', overflowY: 'auto', padding: '0.5rem', borderRadius: '8px', backgroundColor: '#1C1318', fontSize: '0.74rem', marginBottom: '0.85rem' }}>
              {parsedCancelList.join(', ')}
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
              <button type="button" onClick={() => setShowCancelModal(false)} style={{ padding: '0.45rem 0.9rem', borderRadius: '7px', border: '1px solid rgba(255,255,255,0.2)', backgroundColor: 'transparent', color: '#FFF', fontSize: '0.76rem', cursor: 'pointer' }}>
                Cancelar
              </button>
              <button type="button" onClick={handleConfirmCancel} style={{ padding: '0.45rem 0.9rem', borderRadius: '7px', border: 'none', backgroundColor: '#DC2626', color: '#FFF', fontSize: '0.76rem', fontWeight: 800, cursor: 'pointer' }}>
                Confirmar Anulación
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Lightbox Evidencia / Guía Digital */}
      {lightbox && (
        <div style={{ position: 'fixed', inset: 0, zIndex: 900, backgroundColor: 'rgba(0,0,0,0.78)', backdropFilter: 'blur(6px)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '1rem' }}>
          <div style={{ ...glassCard, maxWidth: '640px', width: '100%', padding: '1.25rem', maxHeight: '85vh', overflowY: 'auto' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem' }}>
              <strong style={{ fontSize: '0.92rem' }}>{lightbox.title}</strong>
              <button type="button" onClick={() => setLightbox(null)} style={{ background: 'transparent', border: 'none', color: '#CBD5E1', cursor: 'pointer' }}>
                <X size={18} />
              </button>
            </div>
            {lightbox.base64 ? (
              <a
                href={`data:application/pdf;base64,${lightbox.base64}`}
                download="guia_coordinadora.pdf"
                style={{ display: 'inline-block', marginBottom: '0.75rem', padding: '0.45rem 0.85rem', borderRadius: '7px', backgroundColor: '#059669', color: '#FFF', fontWeight: 800, fontSize: '0.78rem', textDecoration: 'none' }}
              >
                Descargar Archivo PDF
              </a>
            ) : (
              <div style={{ fontSize: '0.76rem', color: '#FDE68A', marginBottom: '0.6rem' }}>
                Sin archivo Base64 disponible aún en Coordinadora para esta guía.
              </div>
            )}
            <pre style={{ margin: 0, padding: '0.7rem', borderRadius: '8px', backgroundColor: '#0E0A0C', fontSize: '0.7rem', overflow: 'auto', maxHeight: '300px', color: '#CBD5E1' }}>
              {JSON.stringify(lightbox.payload, null, 2)}
            </pre>
          </div>
        </div>
      )}
    </div>
  );
}
