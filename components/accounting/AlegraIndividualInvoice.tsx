'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { Receipt, Plus, Trash2, Send, RefreshCw, CheckCircle2, AlertCircle, UserCheck } from 'lucide-react';

interface InvoiceLine {
  name: string;
  description: string;
  quantity: number;
  price: number;
  discount: number;
  applyIva19: boolean;
}

interface AlegraInvoiceSummary {
  id: number | string;
  numberTemplate?: { fullNumber?: string; number?: string };
  date?: string;
  client?: { name?: string; identification?: string };
  total?: number;
  status?: string;
  stamp?: { legalStatus?: string; cufe?: string };
}

const cardStyle: React.CSSProperties = {
  backgroundColor: '#ffffff',
  border: '1px solid #e2e8f0',
  borderRadius: '12px',
  boxShadow: '0 1px 3px rgba(15, 23, 42, 0.05)',
};

const inputStyle: React.CSSProperties = {
  width: '100%',
  padding: '8px 11px',
  fontSize: '13.5px',
  border: '1px solid #cbd5e1',
  borderRadius: '8px',
  backgroundColor: '#ffffff',
  color: '#0f172a',
  outline: 'none',
};

const labelStyle: React.CSSProperties = {
  display: 'block',
  fontSize: '12px',
  fontWeight: 600,
  color: '#475569',
  marginBottom: '4px',
};

export default function AlegraIndividualInvoice() {
  const today = new Date().toISOString().split('T')[0];

  const [clientName, setClientName] = useState('CONSUMIDOR FINAL');
  const [clientDocType, setClientDocType] = useState<'CC' | 'NIT' | 'CE' | 'TI' | 'PP'>('CC');
  const [clientNit, setClientNit] = useState('222222222222');
  const [clientEmail, setClientEmail] = useState('');
  const [clientPhone, setClientPhone] = useState('');

  const [date, setDate] = useState(today);
  const [dueDate, setDueDate] = useState(today);
  const [paymentForm, setPaymentForm] = useState<'CASH' | 'CREDIT'>('CASH');
  const [paymentMethod, setPaymentMethod] = useState('CASH');
  const [observations, setObservations] = useState('');
  const [autoStamp, setAutoStamp] = useState(true);

  const [items, setItems] = useState<InvoiceLine[]>([
    { name: 'Prenda de vestir', description: '', quantity: 1, price: 0, discount: 0, applyIva19: true },
  ]);

  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [recentInvoices, setRecentInvoices] = useState<AlegraInvoiceSummary[]>([]);
  const [loadingList, setLoadingList] = useState(false);

  const loadRecentInvoices = useCallback(async () => {
    setLoadingList(true);
    try {
      const res = await fetch('/api/alegra/invoices?limit=8&order_direction=DESC');
      const json = await res.json();
      if (res.ok && json.success) {
        const list = Array.isArray(json.data) ? json.data : json.data?.data || [];
        setRecentInvoices(list);
      }
    } catch {
      // ignore list fetch error
    } finally {
      setLoadingList(false);
    }
  }, []);

  useEffect(() => {
    loadRecentInvoices();
  }, [loadRecentInvoices]);

  const addLine = () => {
    setItems((prev) => [
      ...prev,
      { name: '', description: '', quantity: 1, price: 0, discount: 0, applyIva19: true },
    ]);
  };

  const removeLine = (idx: number) => {
    setItems((prev) => (prev.length > 1 ? prev.filter((_, i) => i !== idx) : prev));
  };

  const updateLine = (idx: number, patch: Partial<InvoiceLine>) => {
    setItems((prev) => prev.map((item, i) => (i === idx ? { ...item, ...patch } : item)));
  };

  const totals = items.reduce(
    (acc, item) => {
      const qty = Number(item.quantity) || 0;
      const price = Number(item.price) || 0;
      const disc = Number(item.discount) || 0;
      const base = qty * price * (1 - disc / 100);
      const iva = item.applyIva19 ? base * 0.19 : 0;
      return {
        subtotal: acc.subtotal + base,
        iva: acc.iva + iva,
        total: acc.total + base + iva,
      };
    },
    { subtotal: 0, iva: 0, total: 0 }
  );

  const handleSetConsumidorFinal = () => {
    setClientName('CONSUMIDOR FINAL');
    setClientNit('222222222222');
    setClientEmail('');
    setClientPhone('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);

    const validItems = items.filter((it) => it.name.trim() && Number(it.quantity) > 0 && Number(it.price) > 0);
    if (validItems.length === 0) {
      setFeedback({ type: 'err', text: 'Agrega al menos un ítem con nombre, cantidad y precio mayor a 0.' });
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        autoStamp,
        invoice: {
          client: {
            name: clientName.trim() || 'CONSUMIDOR FINAL',
            identificationType: clientDocType,
            identification: clientNit.trim() || '222222222222',
            email: clientEmail.trim() || undefined,
            phone: clientPhone.trim() || undefined,
          },
          date,
          dueDate,
          paymentForm,
          paymentMethod,
          observations: observations.trim() || undefined,
          items: validItems.map((it) => ({
            name: it.name.trim(),
            description: it.description.trim() || undefined,
            quantity: Number(it.quantity),
            price: Number(it.price),
            discount: Number(it.discount) || 0,
            tax: it.applyIva19 ? [{ id: 4 }] : undefined,
          })),
        },
      };

      const res = await fetch('/api/alegra/invoices', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const json = await res.json();

      if (!res.ok || !json.success) {
        const errMsg = json.error || json.data?.message || 'No se pudo crear la factura en Alegra.';
        setFeedback({ type: 'err', text: errMsg });
        return;
      }

      const created = json.data;
      const num = created?.numberTemplate?.fullNumber || created?.id || '';
      setFeedback({
        type: 'ok',
        text: `Factura ${num ? `#${num} ` : ''}creada en Alegra correctamente${autoStamp ? ' (enviada a timbrado DIAN)' : ''}.`,
      });
      setItems([{ name: '', description: '', quantity: 1, price: 0, discount: 0, applyIva19: true }]);
      setObservations('');
      loadRecentInvoices();
    } catch (err: unknown) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Error de conexión al facturar en Alegra.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      <div style={{ ...cardStyle, padding: '22px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px', marginBottom: '18px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <Receipt size={20} color="#1d4ed8" />
            <div>
              <h2 style={{ fontSize: '16px', fontWeight: 700, color: '#0f172a', margin: 0 }}>
                Facturación Electrónica Individual (Alegra)
              </h2>
              <p style={{ fontSize: '12.5px', color: '#64748b', margin: 0 }}>
                Crea y timbra una factura individual directamente en Alegra / DIAN.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleSetConsumidorFinal}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              padding: '7px 12px',
              fontSize: '12.5px',
              fontWeight: 600,
              color: '#1d4ed8',
              backgroundColor: '#eff6ff',
              border: '1px solid #bfdbfe',
              borderRadius: '8px',
              cursor: 'pointer',
            }}
          >
            <UserCheck size={14} />
            Consumidor Final (222222222222)
          </button>
        </div>

        {feedback && (
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              padding: '10px 14px',
              borderRadius: '8px',
              marginBottom: '16px',
              fontSize: '13px',
              backgroundColor: feedback.type === 'ok' ? '#f0fdf4' : '#fef2f2',
              color: feedback.type === 'ok' ? '#166534' : '#991b1b',
              border: `1px solid ${feedback.type === 'ok' ? '#bbf7d0' : '#fecaca'}`,
            }}
          >
            {feedback.type === 'ok' ? <CheckCircle2 size={16} /> : <AlertCircle size={16} />}
            <span>{feedback.text}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          {/* Datos del cliente */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: '12px' }}>
            <div>
              <label style={labelStyle}>Cliente / Razón Social *</label>
              <input
                style={inputStyle}
                value={clientName}
                onChange={(e) => setClientName(e.target.value)}
                placeholder="Ej: Juan Pérez o Empresa SAS"
                required
              />
            </div>
            <div>
              <label style={labelStyle}>Tipo de Documento *</label>
              <select
                style={inputStyle}
                value={clientDocType}
                onChange={(e) => setClientDocType(e.target.value as 'CC' | 'NIT' | 'CE' | 'TI' | 'PP')}
              >
                <option value="CC">CC — Cédula de Ciudadanía</option>
                <option value="NIT">NIT — Número de Identificación Tributaria</option>
                <option value="CE">CE — Cédula de Extranjería</option>
                <option value="TI">TI — Tarjeta de Identidad</option>
                <option value="PP">PP — Pasaporte</option>
              </select>
            </div>
            <div>
              <label style={labelStyle}>NIT / Cédula *</label>
              <input
                style={inputStyle}
                value={clientNit}
                onChange={(e) => setClientNit(e.target.value)}
                placeholder="Ej: 900123456-1"
                required
              />
            </div>
            <div>
              <label style={labelStyle}>Correo electrónico</label>
              <input
                type="email"
                style={inputStyle}
                value={clientEmail}
                onChange={(e) => setClientEmail(e.target.value)}
                placeholder="cliente@correo.com"
              />
            </div>
            <div>
              <label style={labelStyle}>Teléfono</label>
              <input
                style={inputStyle}
                value={clientPhone}
                onChange={(e) => setClientPhone(e.target.value)}
                placeholder="3001234567"
              />
            </div>
          </div>

          {/* Fechas y pago */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: '12px' }}>
            <div>
              <label style={labelStyle}>Fecha emisión</label>
              <input type="date" style={inputStyle} value={date} onChange={(e) => setDate(e.target.value)} required />
            </div>
            <div>
              <label style={labelStyle}>Fecha vencimiento</label>
              <input type="date" style={inputStyle} value={dueDate} onChange={(e) => setDueDate(e.target.value)} required />
            </div>
            <div>
              <label style={labelStyle}>Forma de pago</label>
              <select
                style={inputStyle}
                value={paymentForm}
                onChange={(e) => setPaymentForm(e.target.value as 'CASH' | 'CREDIT')}
              >
                <option value="CASH">Contado</option>
                <option value="CREDIT">Crédito</option>
              </select>
            </div>
            <div>
              <label style={labelStyle}>Medio de pago</label>
              <select style={inputStyle} value={paymentMethod} onChange={(e) => setPaymentMethod(e.target.value)}>
                <option value="CASH">Efectivo</option>
                <option value="TRANSFER">Transferencia</option>
                <option value="DEBIT_CARD">Tarjeta Débito</option>
                <option value="CREDIT_CARD">Tarjeta Crédito</option>
              </select>
            </div>
          </div>

          {/* Ítems */}
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
              <span style={{ fontSize: '13px', fontWeight: 700, color: '#0f172a' }}>Ítems de la factura</span>
              <button
                type="button"
                onClick={addLine}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '5px',
                  padding: '6px 10px',
                  fontSize: '12px',
                  fontWeight: 600,
                  color: '#0f172a',
                  backgroundColor: '#f1f5f9',
                  border: '1px solid #cbd5e1',
                  borderRadius: '6px',
                  cursor: 'pointer',
                }}
              >
                <Plus size={14} /> Agregar ítem
              </button>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              {items.map((item, idx) => (
                <div
                  key={idx}
                  style={{
                    display: 'grid',
                    gridTemplateColumns: '2fr 2fr 80px 120px 80px 90px 36px',
                    gap: '8px',
                    alignItems: 'center',
                    padding: '10px',
                    backgroundColor: '#f8fafc',
                    borderRadius: '8px',
                    border: '1px solid #e2e8f0',
                  }}
                >
                  <input
                    style={inputStyle}
                    placeholder="Nombre del producto / servicio *"
                    value={item.name}
                    onChange={(e) => updateLine(idx, { name: e.target.value })}
                    required
                  />
                  <input
                    style={inputStyle}
                    placeholder="Descripción (opcional)"
                    value={item.description}
                    onChange={(e) => updateLine(idx, { description: e.target.value })}
                  />
                  <input
                    type="number"
                    min={1}
                    style={inputStyle}
                    placeholder="Cant."
                    value={item.quantity}
                    onChange={(e) => updateLine(idx, { quantity: Number(e.target.value) })}
                    required
                  />
                  <input
                    type="number"
                    min={0}
                    step="0.01"
                    style={inputStyle}
                    placeholder="Precio"
                    value={item.price}
                    onChange={(e) => updateLine(idx, { price: Number(e.target.value) })}
                    required
                  />
                  <input
                    type="number"
                    min={0}
                    max={100}
                    style={inputStyle}
                    placeholder="Desc %"
                    value={item.discount}
                    onChange={(e) => updateLine(idx, { discount: Number(e.target.value) })}
                  />
                  <label style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', fontSize: '12px', color: '#334155' }}>
                    <input
                      type="checkbox"
                      checked={item.applyIva19}
                      onChange={(e) => updateLine(idx, { applyIva19: e.target.checked })}
                    />
                    IVA 19%
                  </label>
                  <button
                    type="button"
                    onClick={() => removeLine(idx)}
                    title="Eliminar línea"
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      padding: '7px',
                      color: '#dc2626',
                      backgroundColor: 'transparent',
                      border: 'none',
                      cursor: 'pointer',
                    }}
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
              ))}
            </div>
          </div>

          {/* Observaciones y totales */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr auto', gap: '16px', alignItems: 'end' }}>
            <div>
              <label style={labelStyle}>Observaciones</label>
              <input
                style={inputStyle}
                value={observations}
                onChange={(e) => setObservations(e.target.value)}
                placeholder="Notas adicionales de la factura"
              />
              <label style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', fontSize: '13px', color: '#334155', marginTop: '10px' }}>
                <input
                  type="checkbox"
                  checked={autoStamp}
                  onChange={(e) => setAutoStamp(e.target.checked)}
                />
                Emitir y timbrar electrónicamente ante DIAN automáticamente
              </label>
            </div>

            <div style={{ minWidth: '240px', padding: '12px 16px', backgroundColor: '#f8fafc', borderRadius: '8px', border: '1px solid #e2e8f0', fontSize: '13px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '4px', color: '#475569' }}>
                <span>Subtotal:</span>
                <span>${totals.subtotal.toLocaleString('es-CO', { maximumFractionDigits: 0 })}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '6px', color: '#475569' }}>
                <span>IVA 19%:</span>
                <span>${totals.iva.toLocaleString('es-CO', { maximumFractionDigits: 0 })}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 700, fontSize: '15px', color: '#0f172a', borderTop: '1px solid #cbd5e1', paddingTop: '6px' }}>
                <span>Total:</span>
                <span>${totals.total.toLocaleString('es-CO', { maximumFractionDigits: 0 })}</span>
              </div>
            </div>
          </div>

          <div>
            <button
              type="submit"
              disabled={submitting}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '8px',
                padding: '10px 20px',
                backgroundColor: submitting ? '#93c5fd' : '#1d4ed8',
                color: '#ffffff',
                fontSize: '13.5px',
                fontWeight: 600,
                borderRadius: '8px',
                border: 'none',
                cursor: submitting ? 'not-allowed' : 'pointer',
              }}
            >
              <Send size={15} />
              {submitting ? 'Creando factura en Alegra...' : 'Crear Factura en Alegra'}
            </button>
          </div>
        </form>
      </div>

      {/* Últimas facturas en Alegra */}
      <div style={{ ...cardStyle, padding: '20px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
          <h3 style={{ fontSize: '14.5px', fontWeight: 700, color: '#0f172a', margin: 0 }}>
            Últimas facturas en Alegra
          </h3>
          <button
            type="button"
            onClick={loadRecentInvoices}
            disabled={loadingList}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '5px',
              padding: '6px 10px',
              fontSize: '12px',
              backgroundColor: '#f1f5f9',
              border: '1px solid #cbd5e1',
              borderRadius: '6px',
              cursor: 'pointer',
              color: '#334155',
            }}
          >
            <RefreshCw size={13} />
            Actualizar
          </button>
        </div>

        {recentInvoices.length === 0 ? (
          <p style={{ fontSize: '13px', color: '#64748b', margin: 0 }}>
            {loadingList ? 'Cargando facturas...' : 'No hay facturas recientes o falta configurar credenciales de Alegra.'}
          </p>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px' }}>
              <thead>
                <tr style={{ borderBottom: '1px solid #e2e8f0', textAlign: 'left', color: '#475569' }}>
                  <th style={{ padding: '8px' }}>Número</th>
                  <th style={{ padding: '8px' }}>Fecha</th>
                  <th style={{ padding: '8px' }}>Cliente</th>
                  <th style={{ padding: '8px' }}>Total</th>
                  <th style={{ padding: '8px' }}>Código DIAN</th>
                </tr>
              </thead>
              <tbody>
                {recentInvoices.map((inv) => (
                  <tr key={inv.id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                    <td style={{ padding: '8px', fontWeight: 600 }}>{inv.numberTemplate?.fullNumber || inv.id}</td>
                    <td style={{ padding: '8px' }}>{inv.date || '-'}</td>
                    <td style={{ padding: '8px' }}>{inv.client?.name || '-'}</td>
                    <td style={{ padding: '8px' }}>${Number(inv.total || 0).toLocaleString('es-CO')}</td>
                    <td style={{ padding: '8px', fontFamily: 'monospace', fontSize: '11.5px', color: '#334155', wordBreak: 'break-all' }}>
                      {inv.stamp?.cufe || inv.numberTemplate?.fullNumber || inv.stamp?.legalStatus || inv.status || '-'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
