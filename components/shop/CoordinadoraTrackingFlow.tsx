'use client';

import {
  Package,
  Truck,
  Building2,
  Navigation,
  Warehouse,
  MapPin,
  CheckCircle2,
  Clock,
  AlertTriangle,
  ExternalLink,
  Printer,
} from 'lucide-react';
import { openCoordinadoraLabel10x10Pdf } from '@/lib/coordinadora-label-10x10';

const STANDARD_STAGES = [
  { id: 15, label: 'Con Remitente', Icon: Package },
  { id: 1, label: 'Recogida', Icon: Truck },
  { id: 2, label: 'Terminal Origen', Icon: Building2 },
  { id: 3, label: 'En Transporte', Icon: Navigation },
  { id: 5, label: 'Terminal Destino', Icon: Warehouse },
  { id: 6, label: 'En Distribución', Icon: MapPin },
  { id: 8, label: 'Entregada', Icon: CheckCircle2 },
];

export function CoordinadoraTrackingFlow({ guide }: { guide: any }) {
  if (!guide) return null;

  const events: any[] = Array.isArray(guide.estado) ? guide.estado : [];
  const byStageId = new Map<number, any>();
  for (const ev of events) {
    if (typeof ev.id_estado === 'number' && !byStageId.has(ev.id_estado)) {
      byStageId.set(ev.id_estado, ev);
    }
  }

  const currentStageId = Number(guide.id_estado_actual);
  const currentStageIdx = STANDARD_STAGES.findIndex((s) => s.id === currentStageId);
  const isDelivered = currentStageId === 8 || String(guide.estado_actual || '').toLowerCase().includes('entregada');
  const hasNovedad = Array.isArray(guide.novedad) && guide.novedad.length > 0;

  return (
    <div
      style={{
        borderRadius: '12px',
        border: `1.5px solid ${isDelivered ? '#A7F3D0' : '#BFDBFE'}`,
        backgroundColor: '#FFFFFF',
        overflow: 'hidden',
        boxShadow: '0 2px 8px rgba(15, 23, 42, 0.05)',
      }}
    >
      {/* Header del flujo */}
      <div
        style={{
          padding: '0.85rem 1rem',
          background: isDelivered
            ? 'linear-gradient(135deg, #065F46 0%, #059669 100%)'
            : 'linear-gradient(135deg, #14264A 0%, #1E40AF 100%)',
          color: '#FFFFFF',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '0.6rem',
        }}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.2rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
            <span
              style={{
                fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
                fontSize: '1rem',
                fontWeight: 900,
                letterSpacing: '0.04em',
              }}
            >
              Guía {guide.guia}
            </span>
            <span
              style={{
                padding: '0.15rem 0.55rem',
                borderRadius: '999px',
                backgroundColor: 'rgba(255,255,255,0.2)',
                fontSize: '0.72rem',
                fontWeight: 800,
              }}
            >
              {guide.estado_actual}
            </span>
            {guide.referencia && (
              <span
                style={{
                  padding: '0.15rem 0.5rem',
                  borderRadius: '6px',
                  backgroundColor: 'rgba(255,255,255,0.14)',
                  fontSize: '0.7rem',
                  fontWeight: 700,
                }}
              >
                Ref: {guide.referencia}
              </span>
            )}
          </div>
          <div style={{ fontSize: '0.75rem', opacity: 0.92 }}>
            <strong>{guide.origen || 'Origen'}</strong> ➔ <strong>{guide.destino || 'Destino'}</strong>
            {guide.dias_promesa_servicio ? ` · Promesa: ${guide.dias_promesa_servicio} día(s)` : ''}
          </div>
          {(guide.destinatario || guide.celular) && (
            <div style={{ fontSize: '0.76rem', opacity: 0.96, display: 'flex', flexWrap: 'wrap', gap: '0.5rem', alignItems: 'center' }}>
              {guide.destinatario && <span>👤 <strong>{guide.destinatario}</strong></span>}
              {guide.celular && <span>📱 <strong>{guide.celular}</strong></span>}
            </div>
          )}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', flexWrap: 'wrap' }}>
          <button
            type="button"
            onClick={() =>
              openCoordinadoraLabel10x10Pdf({
                guia: String(guide.guia),
                destNombre: guide.destinatario || 'Destinatario',
                destDireccion: guide.direccion || '',
                destTel: guide.celular || '',
                destCiudad: guide.destino || 'BOGOTA (CUN)',
                referencia: guide.referencia || '',
                fecha: guide.estado?.[guide.estado.length - 1]?.fecha_estado || undefined,
              })
            }
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.35rem',
              padding: '0.42rem 0.8rem',
              borderRadius: '8px',
              border: '1px solid rgba(255,255,255,0.45)',
              backgroundColor: 'rgba(255,255,255,0.16)',
              color: '#FFFFFF',
              fontSize: '0.74rem',
              fontWeight: 800,
              cursor: 'pointer',
            }}
          >
            <Printer size={13} /> Rótulo 10x10 PDF
          </button>

          {guide.guia_digital && (
            <a
              href={guide.guia_digital}
              target="_blank"
              rel="noreferrer"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.35rem',
                padding: '0.42rem 0.8rem',
                borderRadius: '8px',
                backgroundColor: '#FFFFFF',
                color: isDelivered ? '#065F46' : '#14264A',
                fontSize: '0.74rem',
                fontWeight: 800,
                textDecoration: 'none',
              }}
            >
              <ExternalLink size={13} /> Abrir Guía Digital
            </a>
          )}
        </div>
      </div>

      {/* Stepper gráfico horizontal */}
      <div style={{ padding: '1rem 0.9rem', overflowX: 'auto', backgroundColor: '#F8FAFC', borderBottom: '1px solid #E2E8F0' }}>
        <div style={{ display: 'flex', alignItems: 'flex-start', minWidth: '640px' }}>
          {STANDARD_STAGES.map((stage, idx) => {
            const ev = byStageId.get(stage.id);
            const reached = Boolean(ev) || (currentStageIdx >= 0 && idx <= currentStageIdx);
            const isCurrent = stage.id === currentStageId;
            const Icon = stage.Icon;

            const circleBg = reached
              ? isDelivered || !isCurrent
                ? '#059669'
                : '#1D4ED8'
              : '#E2E8F0';
            const circleColor = reached ? '#FFFFFF' : '#94A3B8';

            return (
              <div
                key={stage.id}
                style={{
                  flex: 1,
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  position: 'relative',
                  textAlign: 'center',
                  padding: '0 0.25rem',
                }}
              >
                {/* Línea conectora hacia la derecha */}
                {idx < STANDARD_STAGES.length - 1 && (
                  <div
                    style={{
                      position: 'absolute',
                      top: '17px',
                      left: '50%',
                      width: '100%',
                      height: '3px',
                      backgroundColor:
                        currentStageIdx > idx || (reached && byStageId.has(STANDARD_STAGES[idx + 1].id))
                          ? '#059669'
                          : '#CBD5E1',
                      zIndex: 0,
                    }}
                  />
                )}

                {/* Nodo circular */}
                <div
                  style={{
                    width: '36px',
                    height: '36px',
                    borderRadius: '999px',
                    backgroundColor: circleBg,
                    color: circleColor,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    position: 'relative',
                    zIndex: 1,
                    border: isCurrent ? '3px solid #DBEAFE' : '2px solid #FFFFFF',
                    boxShadow: isCurrent ? '0 0 0 2px #1D4ED8' : '0 1px 3px rgba(0,0,0,0.1)',
                  }}
                >
                  <Icon size={16} />
                </div>

                {/* Etiqueta + fecha */}
                <div
                  style={{
                    marginTop: '0.45rem',
                    fontSize: '0.7rem',
                    fontWeight: reached ? 800 : 600,
                    color: reached ? '#0F172A' : '#94A3B8',
                    lineHeight: 1.2,
                  }}
                >
                  {stage.label}
                </div>
                <div style={{ fontSize: '0.64rem', color: reached ? '#475569' : '#CBD5E1', marginTop: '0.15rem' }}>
                  {ev ? `${ev.fecha_estado.slice(0, 5)} · ${ev.hora_estado}` : '—'}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Novedades (si existen) */}
      {hasNovedad && (
        <div
          style={{
            margin: '0.75rem 1rem 0',
            padding: '0.65rem 0.8rem',
            borderRadius: '8px',
            backgroundColor: '#FFFBEB',
            border: '1px solid #FDE68A',
            color: '#92400E',
            fontSize: '0.75rem',
            display: 'flex',
            alignItems: 'flex-start',
            gap: '0.45rem',
          }}
        >
          <AlertTriangle size={15} style={{ flexShrink: 0, marginTop: '2px' }} />
          <div>
            <strong>Novedades registradas:</strong>{' '}
            {guide.novedad.map((n: any) => n.nombre_novedad || n.descripcion || JSON.stringify(n)).join(' | ')}
          </div>
        </div>
      )}

      {/* Historial detallado vertical */}
      {events.length > 0 && (
        <div style={{ padding: '0.85rem 1rem' }}>
          <div style={{ fontSize: '0.72rem', fontWeight: 800, color: '#64748B', marginBottom: '0.5rem', textTransform: 'uppercase', letterSpacing: '0.03em' }}>
            Historial de movimientos ({events.length})
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
            {events.map((st: any, idx: number) => (
              <div
                key={`${st.id_estado}-${idx}`}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  padding: '0.42rem 0.65rem',
                  borderRadius: '7px',
                  backgroundColor: idx === 0 ? '#ECFDF5' : '#F8FAFC',
                  border: `1px solid ${idx === 0 ? '#A7F3D0' : '#E2E8F0'}`,
                  fontSize: '0.74rem',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                  <span
                    style={{
                      width: '8px',
                      height: '8px',
                      borderRadius: '999px',
                      backgroundColor: idx === 0 ? '#059669' : '#94A3B8',
                    }}
                  />
                  <strong style={{ color: '#0F172A' }}>{st.nombre_estado}</strong>
                </div>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.25rem', color: '#475569', fontSize: '0.71rem', fontWeight: 600 }}>
                  <Clock size={11} /> {st.fecha_estado} · {st.hora_estado}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
