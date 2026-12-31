'use client';

import { useEffect, useState } from 'react';
import {
  Truck,
  CheckCircle2,
  AlertCircle,
  FileDown,
  Search,
  ShieldCheck,
  PlusCircle,
  XCircle,
  RefreshCw,
} from 'lucide-react';
import { CoordinadoraTrackingFlow } from '@/components/shop/CoordinadoraTrackingFlow';
import { useAuth } from '@/hooks/useAuth';
import { openCoordinadoraLabel10x10Pdf } from '@/lib/coordinadora-label-10x10';

export default function ShopCarriersPage() {
  const { profile } = useAuth();
  const roleNameLower = (profile?.roles?.name || '').toLowerCase();
  const isSuperAdmin = roleNameLower.includes('super') || roleNameLower.includes('admin master');
  const [env, setEnv] = useState<'test' | 'prod'>('test');
  const [testing, setTesting] = useState(false);
  const [connResult, setConnResult] = useState<any>(null);
  const [connError, setConnError] = useState<string | null>(null);

  // Parámetros comunes Coordinadora
  const [idProceso, setIdProceso] = useState('40973');
  const [usuarioCoord, setUsuarioCoord] = useState('despachos@brainer.com');

  // Pedidos y guías en BD
  const [orders, setOrders] = useState<any[]>([]);
  const [recentGuides, setRecentGuides] = useState<any[]>([]);
  const [daysFilter, setDaysFilter] = useState('1');
  const [selectedOrderId, setSelectedOrderId] = useState('');

  // Crear guía
  const [creatingGuide, setCreatingGuide] = useState(false);
  const [guideResult, setGuideResult] = useState<any>(null);
  const [guideError, setGuideError] = useState<string | null>(null);
  const [nivelServicio, setNivelServicio] = useState('1');
  const [destNombre, setDestNombre] = useState('Cliente Prueba');
  const [destDireccion, setDestDireccion] = useState('CL 1 B NO 38 48');
  const [destCiudad, setDestCiudad] = useState('11001000');
  const [destTelefono, setDestTelefono] = useState('3123529735');
  const [destDocumento, setDestDocumento] = useState('1000000000');
  const [pesoKg, setPesoKg] = useState('1');
  const [valorDeclarado, setValorDeclarado] = useState('100000');
  const [contenido, setContenido] = useState('Prendas de vestir');

  // Consulta rastreo / guía digital / evidencia
  const [codigoGuia, setCodigoGuia] = useState('');
  const [lookupMode, setLookupMode] = useState<'tracking' | 'digital' | 'evidence'>('tracking');
  const [lookupTipo, setLookupTipo] = useState<'pdf' | 'jpg'>('pdf');
  const [lookingUp, setLookingUp] = useState(false);
  const [lookupResult, setLookupResult] = useState<any>(null);
  const [lookupError, setLookupError] = useState<string | null>(null);
  const [showRawJson, setShowRawJson] = useState(false);

  // Importación de guías (solo SuperAdmin)
  const [showImportBox, setShowImportBox] = useState(false);
  const [importList, setImportList] = useState('');
  const [importFrom, setImportFrom] = useState('');
  const [importTo, setImportTo] = useState('');
  const [importing, setImporting] = useState(false);
  const [importMsg, setImportMsg] = useState<{ ok: boolean; text: string } | null>(null);

  // Anulación de guías
  const [cancelGuiasInput, setCancelGuiasInput] = useState('');
  const [cancelling, setCancelling] = useState(false);
  const [cancelResult, setCancelResult] = useState<any>(null);
  const [cancelError, setCancelError] = useState<string | null>(null);

  const loadLocal = async (days = daysFilter) => {
    const query =
      days === '1'
        ? '/api/shop/carriers/coordinadora/guides?today=true&limit=100'
        : `/api/shop/carriers/coordinadora/guides?limit=10&days=${days}`;
    const [ordsRes, guidesRes] = await Promise.all([
      fetch('/api/shop/orders?limit=50').then((r) => r.json()).catch(() => ({ ok: false })),
      fetch(query).then((r) => r.json()).catch(() => ({ ok: false })),
    ]);
    if (ordsRes?.ok && Array.isArray(ordsRes.orders)) {
      setOrders(ordsRes.orders);
    }
    if (guidesRes?.ok && Array.isArray(guidesRes.guides)) {
      setRecentGuides(guidesRes.guides);
    }
  };

  useEffect(() => {
    loadLocal(daysFilter);
  }, [daysFilter]);

  const handleSelectOrder = (orderId: string) => {
    setSelectedOrderId(orderId);
    const ord = orders.find((o) => o.id === orderId);
    if (!ord) return;
    const fn = ord.customer_snapshot?.firstName || '';
    const ln = ord.customer_snapshot?.lastName || '';
    const fullName = `${fn} ${ln}`.trim();
    if (fullName) setDestNombre(fullName);
    if (ord.shipping_address_snapshot?.address1) {
      setDestDireccion(String(ord.shipping_address_snapshot.address1));
    }
    if (ord.shipping_address_snapshot?.phone) {
      setDestTelefono(String(ord.shipping_address_snapshot.phone));
    }
    if (ord.total_amount) setValorDeclarado(String(Math.round(Number(ord.total_amount))));
  };

  const handleTestConnection = async () => {
    setTesting(true);
    setConnError(null);
    setConnResult(null);
    try {
      const res = await fetch('/api/shop/carriers/coordinadora/test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ env }),
      });
      const data = await res.json();
      if (!data.ok) throw new Error(data.error || 'Error probando conexión');
      setConnResult(data);
    } catch (err: any) {
      setConnError(err.message);
    } finally {
      setTesting(false);
    }
  };

  const handleCreateGuide = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreatingGuide(true);
    setGuideError(null);
    setGuideResult(null);
    try {
      const guidePayload = {
        idProceso: Number(idProceso),
        identificacion: '901636406',
        usuario: usuarioCoord.trim() || 'despachos@brainer.com',
        fuente: 'integracion',
        tipoGuia: 1,
        codigoPais: 170,
        nivelServicio: Number(nivelServicio),
        valoracion: String(Number(valorDeclarado) || 100000),
        contenido,
        datosRemitente: {
          codigoCiudadRemitente: '11001000',
          nombreRemitente: 'BRAINER / CORTESBREINER',
          direccionRemitente: 'CL 1 B NO 38 48',
          celularRemitente: '3123529735',
        },
        datosDestinatario: {
          codigoCiudadDestinatario: destCiudad,
          nombreDestinatario: destNombre,
          direccionDestinatario: destDireccion,
          celularDestinatario: destTelefono,
        },
        detalle: [
          {
            ubl: 0,
            alto: 10,
            ancho: 25,
            largo: 30,
            unidades: 1,
            referencia: selectedOrderId
              ? orders.find((o) => o.id === selectedOrderId)?.order_number || 'PEDIDO'
              : 'PRUEBA-SANDBOX',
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
        }),
      });
      const data = await res.json();
      if (!data.ok) {
        const detail = data.details?.cause ? ` (${data.details.cause})` : '';
        throw new Error(`${data.error || 'Error generando guía'}${detail}`);
      }
      setGuideResult(data);
      if (data.trackingNumber) {
        setCodigoGuia(String(data.trackingNumber));
      }
      await loadLocal();
    } catch (err: any) {
      setGuideError(err.message);
    } finally {
      setCreatingGuide(false);
    }
  };

  const handleLookupGuide = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!codigoGuia.trim()) return;
    setLookingUp(true);
    setLookupError(null);
    setLookupResult(null);
    try {
      let data: any;
      if (lookupMode === 'tracking') {
        const res = await fetch('/api/shop/carriers/coordinadora/tracking', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ env, guia: codigoGuia.trim() }),
        });
        data = await res.json();
      } else {
        const qs = new URLSearchParams({ env, mode: lookupMode, tipo: lookupTipo });
        const res = await fetch(
          `/api/shop/carriers/coordinadora/guides/${encodeURIComponent(codigoGuia.trim())}/digital?${qs}`
        );
        data = await res.json();
      }
      if (!data.ok) throw new Error(data.error || 'No se pudo consultar la guía');
      setLookupResult(data);
    } catch (err: any) {
      setLookupError(err.message);
    } finally {
      setLookingUp(false);
    }
  };

  const handleQuickTrack = async (trackingNumber: string, guideEnv?: string) => {
    const clean = String(trackingNumber).split('.')[0].trim();
    const targetEnv = guideEnv === 'prod' ? 'prod' : guideEnv === 'test' ? 'test' : env;
    setEnv(targetEnv);
    setCodigoGuia(clean);
    setLookupMode('tracking');
    setLookingUp(true);
    setLookupError(null);
    setLookupResult(null);
    try {
      const res = await fetch('/api/shop/carriers/coordinadora/tracking', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ env: targetEnv, guia: clean }),
      });
      const data = await res.json();
      if (!data.ok) throw new Error(data.error || 'No se pudo rastrear la guía');
      setLookupResult(data);
    } catch (err: any) {
      setLookupError(err.message);
    } finally {
      setLookingUp(false);
    }
  };

  const handleImportGuides = async (e: React.FormEvent) => {
    e.preventDefault();
    setImporting(true);
    setImportMsg(null);
    try {
      const guias = importList
        .split(/[\s,;]+/)
        .map((s) => s.trim())
        .filter(Boolean);
      const res = await fetch('/api/shop/carriers/coordinadora/import', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          env: 'prod',
          guias: guias.length > 0 ? guias : undefined,
          from: guias.length === 0 ? importFrom.trim() : undefined,
          to: guias.length === 0 ? importTo.trim() : undefined,
          actor: profile?.full_name || 'SuperAdmin',
        }),
      });
      const data = await res.json();
      if (!data.ok) throw new Error(data.error || 'Error importando guías');
      setImportMsg({ ok: true, text: data.message });
      await loadLocal(daysFilter);
    } catch (err: any) {
      setImportMsg({ ok: false, text: err.message });
    } finally {
      setImporting(false);
    }
  };

  const handleCancelGuides = async (e: React.FormEvent) => {
    e.preventDefault();
    const guias = cancelGuiasInput
      .split(/[\s,;]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    if (guias.length === 0) return;

    setCancelling(true);
    setCancelError(null);
    setCancelResult(null);
    try {
      const res = await fetch('/api/shop/carriers/coordinadora/cancel', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          env,
          idProceso: Number(idProceso),
          usuario: usuarioCoord.trim() || 'API_BRAINER',
          guias,
        }),
      });
      const data = await res.json();
      if (!data.ok) {
        const detail = data.details?.cause ? ` (${data.details.cause})` : '';
        throw new Error(`${data.error || 'Error anulando guías'}${detail}`);
      }
      setCancelResult(data);
      await loadLocal();
    } catch (err: any) {
      setCancelError(err.message);
    } finally {
      setCancelling(false);
    }
  };

  const trackedGuide = lookupMode === 'tracking' ? lookupResult?.data?.data?.guias_consultadas?.[0] : null;
  const trackedIncorrect = lookupMode === 'tracking' ? lookupResult?.data?.data?.guias_incorrectas?.[0] : null;
  const base64Payload =
    lookupResult?.data?.data?.archivo ||
    lookupResult?.data?.archivo ||
    lookupResult?.data?.pdf ||
    lookupResult?.data?.base64 ||
    null;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
      {/* 1. Conexión OAuth y Ambiente */}
      <div style={{ backgroundColor: 'white', borderRadius: '12px', padding: '1.25rem', border: '1px solid #e2e8f0' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem', marginBottom: '0.9rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
            <Truck size={20} color="#80082E" />
            <div>
              <h2 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 900, color: '#0f172a' }}>
                Transportadoras y Guías · Coordinadora v3.2.0
              </h2>
              <p style={{ margin: 0, fontSize: '0.75rem', color: '#64748b' }}>
                Consola de pruebas Sandbox / Producción: OAuth 2.0, emisión de guías, evidencia y anulación.
              </p>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
            <label style={{ fontSize: '0.74rem', fontWeight: 700, color: '#475569' }}>
              Proceso (NIT 901636406):
              <select
                value={idProceso}
                onChange={(e) => setIdProceso(e.target.value)}
                style={{ marginLeft: '0.35rem', padding: '0.38rem 0.55rem', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '0.78rem', fontWeight: 700, backgroundColor: '#f8fafc' }}
              >
                <option value="40973">40973 · Div 00</option>
                <option value="40972">40972 · Div 01</option>
              </select>
            </label>
            <select
              value={env}
              onChange={(e) => setEnv(e.target.value as 'test' | 'prod')}
              style={{ padding: '0.45rem 0.7rem', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.78rem', fontWeight: 700, backgroundColor: '#f8fafc' }}
            >
              <option value="test">TEST (Sandbox)</option>
              <option value="prod">PROD (Producción)</option>
            </select>
            <button
              type="button"
              disabled={testing}
              onClick={handleTestConnection}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.4rem',
                padding: '0.48rem 0.9rem',
                borderRadius: '8px',
                border: 'none',
                backgroundColor: '#14264A',
                color: 'white',
                fontSize: '0.78rem',
                fontWeight: 800,
                cursor: testing ? 'not-allowed' : 'pointer',
                opacity: testing ? 0.65 : 1,
              }}
            >
              <ShieldCheck size={15} />
              {testing ? 'Probando OAuth...' : `Probar Conexión (${env.toUpperCase()})`}
            </button>
          </div>
        </div>

        {connResult && (
          <div style={{ padding: '0.7rem 0.9rem', borderRadius: '8px', backgroundColor: '#ECFDF5', border: '1px solid #A7F3D0', color: '#065F46', fontSize: '0.78rem', display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
            <CheckCircle2 size={16} />
            <span>
              <strong>Conectado ({connResult.env.toUpperCase()})</strong> · <code>{connResult.baseUrl}</code> · Token {connResult.tokenType} ({connResult.expiresInSec}s)
            </span>
          </div>
        )}
        {connError && (
          <div style={{ padding: '0.7rem 0.9rem', borderRadius: '8px', backgroundColor: '#FEF2F2', border: '1px solid #FECACA', color: '#991B1B', fontSize: '0.78rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <AlertCircle size={16} />
            <span>{connError}</span>
          </div>
        )}
      </div>

      {/* 2. Generar Guía en Sandbox / Producción */}
      <div style={{ backgroundColor: 'white', borderRadius: '12px', padding: '1.25rem', border: '1px solid #e2e8f0' }}>
        <h3 style={{ margin: '0 0 0.75rem', fontSize: '0.92rem', fontWeight: 800, color: '#0f172a', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
          <PlusCircle size={16} color="#80082E" /> Emitir Guía (POST /guias)
        </h3>
        <form onSubmit={handleCreateGuide} style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: '0.6rem' }}>
          <label style={{ fontSize: '0.73rem', fontWeight: 700, color: '#475569' }}>
            Vincular Pedido Online (opcional)
            <select
              value={selectedOrderId}
              onChange={(e) => handleSelectOrder(e.target.value)}
              style={{ width: '100%', marginTop: '0.25rem', padding: '0.45rem', borderRadius: '7px', border: '1px solid #cbd5e1', fontSize: '0.78rem' }}
            >
              <option value="">-- Solo prueba directa --</option>
              {orders.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.order_number} · {o.shipping_address_snapshot?.city || 'Sin ciudad'}
                </option>
              ))}
            </select>
          </label>
          <label style={{ fontSize: '0.73rem', fontWeight: 700, color: '#475569' }}>
            Servicio
            <select
              value={nivelServicio}
              onChange={(e) => setNivelServicio(e.target.value)}
              style={{ width: '100%', marginTop: '0.25rem', padding: '0.45rem', borderRadius: '7px', border: '1px solid #cbd5e1', fontSize: '0.78rem' }}
            >
              <option value="1">1 - Estándar</option>
              <option value="22">22 - Recaudo Contra Entrega</option>
            </select>
          </label>
          <label style={{ fontSize: '0.73rem', fontWeight: 700, color: '#475569' }}>
            Destinatario
            <input value={destNombre} onChange={(e) => setDestNombre(e.target.value)} style={{ width: '100%', marginTop: '0.25rem', padding: '0.45rem', borderRadius: '7px', border: '1px solid #cbd5e1', fontSize: '0.78rem' }} />
          </label>
          <label style={{ fontSize: '0.73rem', fontWeight: 700, color: '#475569' }}>
            Documento
            <input value={destDocumento} onChange={(e) => setDestDocumento(e.target.value)} style={{ width: '100%', marginTop: '0.25rem', padding: '0.45rem', borderRadius: '7px', border: '1px solid #cbd5e1', fontSize: '0.78rem' }} />
          </label>
          <label style={{ fontSize: '0.73rem', fontWeight: 700, color: '#475569' }}>
            Dirección
            <input value={destDireccion} onChange={(e) => setDestDireccion(e.target.value)} style={{ width: '100%', marginTop: '0.25rem', padding: '0.45rem', borderRadius: '7px', border: '1px solid #cbd5e1', fontSize: '0.78rem' }} />
          </label>
          <label style={{ fontSize: '0.73rem', fontWeight: 700, color: '#475569' }}>
            Código Ciudad DANE
            <input value={destCiudad} onChange={(e) => setDestCiudad(e.target.value)} style={{ width: '100%', marginTop: '0.25rem', padding: '0.45rem', borderRadius: '7px', border: '1px solid #cbd5e1', fontSize: '0.78rem' }} />
          </label>
          <label style={{ fontSize: '0.73rem', fontWeight: 700, color: '#475569' }}>
            Teléfono
            <input value={destTelefono} onChange={(e) => setDestTelefono(e.target.value)} style={{ width: '100%', marginTop: '0.25rem', padding: '0.45rem', borderRadius: '7px', border: '1px solid #cbd5e1', fontSize: '0.78rem' }} />
          </label>
          <label style={{ fontSize: '0.73rem', fontWeight: 700, color: '#475569' }}>
            Peso (kg) / Valor Declarado
            <div style={{ display: 'flex', gap: '0.35rem', marginTop: '0.25rem' }}>
              <input type="number" value={pesoKg} onChange={(e) => setPesoKg(e.target.value)} style={{ width: '65px', padding: '0.45rem', borderRadius: '7px', border: '1px solid #cbd5e1', fontSize: '0.78rem' }} />
              <input type="number" value={valorDeclarado} onChange={(e) => setValorDeclarado(e.target.value)} style={{ flex: 1, padding: '0.45rem', borderRadius: '7px', border: '1px solid #cbd5e1', fontSize: '0.78rem' }} />
            </div>
          </label>
          <label style={{ fontSize: '0.73rem', fontWeight: 700, color: '#475569' }}>
            Contenido
            <input value={contenido} onChange={(e) => setContenido(e.target.value)} style={{ width: '100%', marginTop: '0.25rem', padding: '0.45rem', borderRadius: '7px', border: '1px solid #cbd5e1', fontSize: '0.78rem' }} />
          </label>
          <div style={{ display: 'flex', alignItems: 'flex-end' }}>
            <button
              type="submit"
              disabled={creatingGuide}
              style={{
                width: '100%',
                padding: '0.52rem 0.9rem',
                borderRadius: '8px',
                border: 'none',
                backgroundColor: '#059669',
                color: 'white',
                fontSize: '0.78rem',
                fontWeight: 800,
                cursor: creatingGuide ? 'not-allowed' : 'pointer',
                opacity: creatingGuide ? 0.65 : 1,
              }}
            >
              {creatingGuide ? 'Generando Guía...' : `Generar Guía (${env.toUpperCase()})`}
            </button>
          </div>
        </form>

        {guideError && (
          <div style={{ marginTop: '0.75rem', padding: '0.7rem 0.85rem', borderRadius: '8px', backgroundColor: '#FEF2F2', border: '1px solid #FECACA', color: '#991B1B', fontSize: '0.78rem' }}>
            {guideError}
          </div>
        )}
        {guideResult && (
          <div style={{ marginTop: '0.75rem', padding: '0.75rem 0.9rem', borderRadius: '8px', backgroundColor: '#ECFDF5', border: '1px solid #A7F3D0', color: '#065F46', fontSize: '0.8rem', display: 'flex', flexDirection: 'column', gap: '0.45rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.5rem' }}>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.45rem', fontWeight: 800 }}>
                <CheckCircle2 size={16} />
                Guía generada exitosamente:
                <code style={{ padding: '0.15rem 0.45rem', borderRadius: '5px', backgroundColor: '#14264A', color: '#FFFFFF', fontSize: '0.85rem' }}>
                  {guideResult.trackingNumber || guideResult?.data?.data?.codigo_remision || 'OK'}
                </code>
              </span>
              {isSuperAdmin && (
                <label style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', fontSize: '0.72rem', fontWeight: 700, color: '#065F46', cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={showRawJson}
                    onChange={(e) => setShowRawJson(e.target.checked)}
                  />
                  Ver JSON técnico (SuperAdmin)
                </label>
              )}
            </div>
            {isSuperAdmin && showRawJson && (
              <pre style={{ margin: 0, padding: '0.6rem', borderRadius: '6px', backgroundColor: '#FFFFFF', border: '1px solid #A7F3D0', fontSize: '0.72rem', overflow: 'auto', maxHeight: '220px', color: '#0f172a' }}>
                {JSON.stringify(guideResult, null, 2)}
              </pre>
            )}
          </div>
        )}
      </div>

      {/* 3. Consultar Guía Digital / Evidencia + Anulación Masiva */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))', gap: '1rem' }}>
        <div style={{ backgroundColor: 'white', borderRadius: '12px', padding: '1.25rem', border: '1px solid #e2e8f0' }}>
          <h3 style={{ margin: '0 0 0.75rem', fontSize: '0.92rem', fontWeight: 800, color: '#0f172a' }}>
            Rastreo de Guía, Guía Digital o Evidencia
          </h3>
          <form onSubmit={handleLookupGuide} style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', alignItems: 'center' }}>
            <input
              type="text"
              value={codigoGuia}
              onChange={(e) => setCodigoGuia(e.target.value)}
              placeholder="Código de remisión (11 dígitos)..."
              style={{ flex: 1, minWidth: '170px', padding: '0.48rem 0.7rem', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.8rem' }}
            />
            <select
              value={lookupMode}
              onChange={(e) => setLookupMode(e.target.value as 'tracking' | 'digital' | 'evidence')}
              style={{ padding: '0.48rem 0.65rem', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.78rem', fontWeight: 700 }}
            >
              <option value="tracking">Rastreo / Estado en Vivo</option>
              <option value="evidence">Evidencia (/guias/evidencia)</option>
              <option value="digital">Guía Digital (/guias/digitales)</option>
            </select>
            {lookupMode === 'digital' && (
              <select
                value={lookupTipo}
                onChange={(e) => setLookupTipo(e.target.value as 'pdf' | 'jpg')}
                style={{ padding: '0.48rem 0.65rem', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.78rem', fontWeight: 700 }}
              >
                <option value="pdf">PDF</option>
                <option value="jpg">JPG</option>
              </select>
            )}
            <button
              type="submit"
              disabled={lookingUp || !codigoGuia.trim()}
              style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', padding: '0.5rem 0.85rem', borderRadius: '8px', border: 'none', backgroundColor: '#80082E', color: 'white', fontSize: '0.78rem', fontWeight: 800, cursor: 'pointer' }}
            >
              <Search size={14} /> {lookingUp ? 'Consultando...' : 'Consultar'}
            </button>
          </form>

          {lookupError && (
            <div style={{ marginTop: '0.65rem', padding: '0.65rem', borderRadius: '8px', backgroundColor: '#FEF2F2', border: '1px solid #FECACA', color: '#991B1B', fontSize: '0.76rem' }}>
              {lookupError}
            </div>
          )}
          {lookupResult && (
            <div style={{ marginTop: '0.75rem', display: 'flex', flexDirection: 'column', gap: '0.6rem', fontSize: '0.74rem' }}>
              {trackedGuide && <CoordinadoraTrackingFlow guide={trackedGuide} />}
              {trackedIncorrect && !trackedGuide && (
                <div style={{ marginBottom: '0.65rem', padding: '0.65rem', borderRadius: '8px', backgroundColor: '#FFFBEB', border: '1px solid #FDE68A', color: '#92400E', fontWeight: 700 }}>
                  Guía {trackedIncorrect.guia}: {trackedIncorrect.razon || 'No encontrada en este ambiente'}.
                  {env === 'test' && ' Si es una guía real, cambia el selector superior de TEST a PROD (Producción) y vuelve a consultar.'}
                </div>
              )}
              {base64Payload && (
                <a
                  href={`data:${lookupTipo === 'pdf' ? 'application/pdf' : 'image/jpeg'};base64,${base64Payload}`}
                  download={`guia-${codigoGuia.trim()}.${lookupTipo}`}
                  style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', marginBottom: '0.5rem', padding: '0.38rem 0.7rem', borderRadius: '6px', backgroundColor: '#059669', color: 'white', fontWeight: 800, textDecoration: 'none' }}
                >
                  <FileDown size={14} /> Descargar {lookupTipo.toUpperCase()}
                </a>
              )}
              {isSuperAdmin && (
                <div style={{ marginTop: '0.35rem' }}>
                  <label style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.72rem', fontWeight: 700, color: '#475569', cursor: 'pointer' }}>
                    <input
                      type="checkbox"
                      checked={showRawJson}
                      onChange={(e) => setShowRawJson(e.target.checked)}
                    />
                    Ver JSON técnico (SuperAdmin)
                  </label>
                </div>
              )}
              {isSuperAdmin && showRawJson && (
                <pre style={{ margin: '0.45rem 0 0', maxHeight: '180px', overflow: 'auto' }}>{JSON.stringify(lookupResult.data, null, 2)}</pre>
              )}
            </div>
          )}
        </div>

        <div style={{ backgroundColor: 'white', borderRadius: '12px', padding: '1.25rem', border: '1px solid #e2e8f0' }}>
          <h3 style={{ margin: '0 0 0.75rem', fontSize: '0.92rem', fontWeight: 800, color: '#0f172a', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
            <XCircle size={16} color="#B91C1C" /> Anulación Masiva (PUT /guias/anulacion-masiva)
          </h3>
          <form onSubmit={handleCancelGuides} style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
            <div style={{ display: 'flex', gap: '0.5rem' }}>
              <input
                type="text"
                value={usuarioCoord}
                onChange={(e) => setUsuarioCoord(e.target.value)}
                placeholder="Usuario Coordinadora"
                style={{ width: '170px', padding: '0.48rem 0.7rem', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.78rem' }}
              />
              <input
                type="text"
                value={cancelGuiasInput}
                onChange={(e) => setCancelGuiasInput(e.target.value)}
                placeholder="Guías separadas por coma..."
                style={{ flex: 1, padding: '0.48rem 0.7rem', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.78rem' }}
              />
              <button
                type="submit"
                disabled={cancelling || !cancelGuiasInput.trim()}
                style={{ padding: '0.48rem 0.85rem', borderRadius: '8px', border: 'none', backgroundColor: '#B91C1C', color: 'white', fontSize: '0.78rem', fontWeight: 800, cursor: 'pointer' }}
              >
                {cancelling ? 'Anulando...' : 'Anular'}
              </button>
            </div>
          </form>
          {cancelError && (
            <div style={{ marginTop: '0.65rem', padding: '0.65rem', borderRadius: '8px', backgroundColor: '#FEF2F2', border: '1px solid #FECACA', color: '#991B1B', fontSize: '0.76rem' }}>
              {cancelError}
            </div>
          )}
          {cancelResult && (
            <div style={{ marginTop: '0.65rem', padding: '0.7rem', borderRadius: '8px', backgroundColor: '#ECFDF5', border: '1px solid #A7F3D0', color: '#065F46', fontSize: '0.76rem', display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.4rem' }}>
                <strong>✓ Solicitud de anulación procesada correctamente.</strong>
                {isSuperAdmin && (
                  <label style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', fontSize: '0.72rem', fontWeight: 700, cursor: 'pointer' }}>
                    <input
                      type="checkbox"
                      checked={showRawJson}
                      onChange={(e) => setShowRawJson(e.target.checked)}
                    />
                    Ver JSON técnico (SuperAdmin)
                  </label>
                )}
              </div>
              {isSuperAdmin && showRawJson && (
                <pre style={{ margin: 0, padding: '0.55rem', borderRadius: '6px', backgroundColor: '#FFFFFF', border: '1px solid #A7F3D0', fontSize: '0.72rem', maxHeight: '180px', overflow: 'auto', color: '#0f172a' }}>
                  {JSON.stringify(cancelResult, null, 2)}
                </pre>
              )}
            </div>
          )}
        </div>
      </div>

      {/* 4. Últimas 10 guías creadas en Base de Datos */}
      <div style={{ backgroundColor: 'white', borderRadius: '12px', padding: '1.25rem', border: '1px solid #e2e8f0' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem', flexWrap: 'wrap', gap: '0.5rem' }}>
          <h3 style={{ margin: 0, fontSize: '0.92rem', fontWeight: 800, color: '#0f172a' }}>
            {daysFilter === '1'
              ? `Guías Generadas Hoy (${recentGuides.length})`
              : `Últimas 10 Guías Creadas en BD (${recentGuides.length})`}
          </h3>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
            {isSuperAdmin && (
              <button
                type="button"
                onClick={() => setShowImportBox((v) => !v)}
                style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', padding: '0.35rem 0.7rem', borderRadius: '7px', border: '1px solid #14264A', backgroundColor: showImportBox ? '#14264A' : '#EEF2FF', color: showImportBox ? '#FFFFFF' : '#14264A', fontSize: '0.74rem', fontWeight: 800, cursor: 'pointer' }}
              >
                Importar Guías PROD (SuperAdmin)
              </button>
            )}
            <select
              value={daysFilter}
              onChange={(e) => setDaysFilter(e.target.value)}
              style={{ padding: '0.35rem 0.6rem', borderRadius: '7px', border: '1px solid #cbd5e1', fontSize: '0.74rem', fontWeight: 700, backgroundColor: '#f8fafc' }}
            >
              <option value="1">Hoy</option>
              <option value="3">Últimos 3 días</option>
              <option value="7">Últimos 7 días</option>
              <option value="30">Últimos 30 días</option>
            </select>
            <button
              type="button"
              onClick={() => loadLocal(daysFilter)}
              style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', padding: '0.35rem 0.7rem', borderRadius: '7px', border: '1px solid #cbd5e1', backgroundColor: 'white', fontSize: '0.74rem', fontWeight: 700, cursor: 'pointer' }}
            >
              <RefreshCw size={13} /> Actualizar
            </button>
          </div>
        </div>

        {isSuperAdmin && showImportBox && (
          <form onSubmit={handleImportGuides} style={{ marginBottom: '0.9rem', padding: '0.85rem', borderRadius: '10px', backgroundColor: '#F8FAFC', border: '1px solid #CBD5E1', display: 'flex', flexDirection: 'column', gap: '0.55rem' }}>
            <div style={{ fontSize: '0.76rem', fontWeight: 800, color: '#0F172A' }}>
              Importar guías creadas en Portal Coordinadora (PROD) a Base de Datos
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', alignItems: 'center' }}>
              <input
                type="text"
                value={importList}
                onChange={(e) => setImportList(e.target.value)}
                placeholder="Lista de guías separadas por coma (o usa rango Desde/Hasta)..."
                style={{ flex: 2, minWidth: '240px', padding: '0.45rem 0.65rem', borderRadius: '7px', border: '1px solid #cbd5e1', fontSize: '0.78rem' }}
              />
              <input
                type="text"
                value={importFrom}
                onChange={(e) => setImportFrom(e.target.value)}
                placeholder="Desde (ej. 44747506135)"
                style={{ width: '155px', padding: '0.45rem 0.65rem', borderRadius: '7px', border: '1px solid #cbd5e1', fontSize: '0.78rem' }}
              />
              <input
                type="text"
                value={importTo}
                onChange={(e) => setImportTo(e.target.value)}
                placeholder="Hasta (ej. 44747506145)"
                style={{ width: '155px', padding: '0.45rem 0.65rem', borderRadius: '7px', border: '1px solid #cbd5e1', fontSize: '0.78rem' }}
              />
              <button
                type="submit"
                disabled={importing || (!importList.trim() && (!importFrom.trim() || !importTo.trim()))}
                style={{ padding: '0.48rem 0.85rem', borderRadius: '7px', border: 'none', backgroundColor: '#14264A', color: 'white', fontSize: '0.76rem', fontWeight: 800, cursor: 'pointer' }}
              >
                {importing ? 'Importando...' : 'Importar desde Coordinadora'}
              </button>
            </div>
            {importMsg && (
              <div style={{ fontSize: '0.74rem', fontWeight: 700, color: importMsg.ok ? '#065F46' : '#991B1B' }}>
                {importMsg.text}
              </div>
            )}
          </form>
        )}

        {recentGuides.length === 0 ? (
          <p style={{ margin: 0, fontSize: '0.78rem', color: '#64748b' }}>No hay guías registradas en los últimos {daysFilter} día(s).</p>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.55rem' }}>
            {recentGuides.map((g) => {
              const isCancelled = g.status === 'cancelled';
              const isProd = String(g.env || 'test').toLowerCase() === 'prod';
              return (
                <div
                  key={g.trackingNumber}
                  style={{
                    padding: '0.75rem 0.9rem',
                    borderRadius: '10px',
                    border: `1px solid ${isCancelled ? '#FECACA' : '#CBD5E1'}`,
                    backgroundColor: isCancelled ? '#FEF2F2' : '#FFFFFF',
                    boxShadow: '0 1px 2px rgba(15, 23, 42, 0.04)',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    flexWrap: 'wrap',
                    gap: '0.75rem',
                  }}
                >
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', flexWrap: 'wrap' }}>
                      <span
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          padding: '0.22rem 0.65rem',
                          borderRadius: '7px',
                          backgroundColor: isCancelled ? '#991B1B' : '#14264A',
                          color: '#FFFFFF',
                          fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
                          fontSize: '0.92rem',
                          fontWeight: 900,
                          letterSpacing: '0.04em',
                        }}
                      >
                        {g.trackingNumber}
                      </span>

                      {g.orderNumber && (
                        <span style={{ padding: '0.18rem 0.55rem', borderRadius: '999px', backgroundColor: '#EEF2FF', color: '#3730A3', fontSize: '0.72rem', fontWeight: 800 }}>
                          Pedido {g.orderNumber}
                        </span>
                      )}

                      <span
                        style={{
                          padding: '0.18rem 0.55rem',
                          borderRadius: '999px',
                          backgroundColor: isProd ? '#ECFDF5' : '#FEF3C7',
                          color: isProd ? '#065F46' : '#92400E',
                          fontSize: '0.7rem',
                          fontWeight: 800,
                        }}
                      >
                        {isProd ? 'PROD' : 'TEST'}
                      </span>

                      <span
                        style={{
                          padding: '0.18rem 0.55rem',
                          borderRadius: '999px',
                          backgroundColor: isCancelled ? '#FEE2E2' : '#E0F2FE',
                          color: isCancelled ? '#991B1B' : '#0369A1',
                          fontSize: '0.7rem',
                          fontWeight: 800,
                        }}
                      >
                        {isCancelled ? 'Anulada' : g.status === 'label_created' ? 'Guía Creada' : g.status}
                      </span>
                    </div>

                    <div style={{ fontSize: '0.75rem', color: '#475569', display: 'flex', flexWrap: 'wrap', gap: '0.45rem', alignItems: 'center' }}>
                      {g.destinatario && <strong style={{ color: '#0f172a' }}>{g.destinatario}</strong>}
                      {g.celular && <span style={{ color: '#0f172a', fontWeight: 600 }}>· 📱 {g.celular}</span>}
                      {g.direccion && <span>· 📍 {g.direccion}</span>}
                      {g.ciudad && <span>· {g.ciudad}</span>}
                      {g.idProceso && <span>· Proceso {g.idProceso}</span>}
                      <span style={{ color: '#64748B' }}>· {new Date(g.createdAt).toLocaleString('es-CO')}</span>
                    </div>
                  </div>

                  <div style={{ display: 'flex', gap: '0.45rem', flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      onClick={() =>
                        openCoordinadoraLabel10x10Pdf({
                          guia: String(g.trackingNumber),
                          destNombre: g.destinatario || 'Destinatario',
                          destDireccion: g.direccion || '',
                          destCiudad: g.ciudad || 'BOGOTA (CUN)',
                          destTel: g.celular || '',
                          referencia: g.orderNumber || '',
                          fecha: g.createdAt ? String(g.createdAt).slice(0, 10) : undefined,
                        })
                      }
                      style={{ padding: '0.42rem 0.75rem', borderRadius: '7px', border: '1px solid #059669', backgroundColor: '#ECFDF5', color: '#065F46', fontSize: '0.74rem', fontWeight: 800, cursor: 'pointer' }}
                    >
                      🖨️ PDF 10x10
                    </button>
                    <button
                      type="button"
                      onClick={() => handleQuickTrack(String(g.trackingNumber), g.env)}
                      style={{ padding: '0.42rem 0.8rem', borderRadius: '7px', border: 'none', backgroundColor: '#14264A', color: 'white', fontSize: '0.74rem', fontWeight: 800, cursor: 'pointer' }}
                    >
                      Rastrear en vivo
                    </button>
                    <button
                      type="button"
                      onClick={() => setCodigoGuia(String(g.trackingNumber))}
                      style={{ padding: '0.42rem 0.8rem', borderRadius: '7px', border: '1px solid #cbd5e1', backgroundColor: '#F8FAFC', color: '#0f172a', fontSize: '0.74rem', fontWeight: 700, cursor: 'pointer' }}
                    >
                      Cargar en consulta
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
