'use client';

import React, { useState } from 'react';
import { Calendar, CheckCircle2, Clock, Filter } from 'lucide-react';

interface DianObligation {
  id: string;
  taxType: 'RETEFUENTE' | 'IVA' | 'RENTA' | 'EXOGENA' | 'ICA';
  obligation: string;
  period: string;
  form: string;
  dueDate: string;
  status: 'pending' | 'filed' | 'paid';
}

const cardStyle: React.CSSProperties = {
  backgroundColor: '#ffffff',
  border: '1px solid #e2e8f0',
  borderRadius: '12px',
  boxShadow: '0 1px 3px rgba(15, 23, 42, 0.05)',
};

// Calendario Tributario DIAN Colombia 2027 (referencia último dígito NIT 6 - Brainer Shop S.A.S.)
const DIAN_2027_OBLIGATIONS: DianObligation[] = [
  { id: 'rf-01', taxType: 'RETEFUENTE', obligation: 'Retención en la Fuente', period: 'Enero 2027', form: 'Formulario 350', dueDate: '2027-02-16', status: 'pending' },
  { id: 'rf-02', taxType: 'RETEFUENTE', obligation: 'Retención en la Fuente', period: 'Febrero 2027', form: 'Formulario 350', dueDate: '2027-03-16', status: 'pending' },
  { id: 'iva-01', taxType: 'IVA', obligation: 'IVA Bimestral', period: 'Enero - Febrero 2027', form: 'Formulario 300', dueDate: '2027-03-16', status: 'pending' },
  { id: 'rf-03', taxType: 'RETEFUENTE', obligation: 'Retención en la Fuente', period: 'Marzo 2027', form: 'Formulario 350', dueDate: '2027-04-16', status: 'pending' },
  { id: 'rf-04', taxType: 'RETEFUENTE', obligation: 'Retención en la Fuente', period: 'Abril 2027', form: 'Formulario 350', dueDate: '2027-05-18', status: 'pending' },
  { id: 'iva-02', taxType: 'IVA', obligation: 'IVA Bimestral', period: 'Marzo - Abril 2027', form: 'Formulario 300', dueDate: '2027-05-18', status: 'pending' },
  { id: 'renta-1', taxType: 'RENTA', obligation: 'Renta Personas Jurídicas (1ra Cuota)', period: 'Año Gravable 2026', form: 'Formulario 110', dueDate: '2027-05-19', status: 'pending' },
  { id: 'exo-1', taxType: 'EXOGENA', obligation: 'Información Exógena DIAN', period: 'Año Gravable 2026', form: 'Formatos 1001-1007', dueDate: '2027-05-26', status: 'pending' },
  { id: 'rf-05', taxType: 'RETEFUENTE', obligation: 'Retención en la Fuente', period: 'Mayo 2027', form: 'Formulario 350', dueDate: '2027-06-16', status: 'pending' },
  { id: 'rf-06', taxType: 'RETEFUENTE', obligation: 'Retención en la Fuente', period: 'Junio 2027', form: 'Formulario 350', dueDate: '2027-07-16', status: 'pending' },
  { id: 'iva-03', taxType: 'IVA', obligation: 'IVA Bimestral', period: 'Mayo - Junio 2027', form: 'Formulario 300', dueDate: '2027-07-16', status: 'pending' },
  { id: 'renta-2', taxType: 'RENTA', obligation: 'Renta Personas Jurídicas (2da Cuota)', period: 'Año Gravable 2026', form: 'Formulario 110', dueDate: '2027-07-21', status: 'pending' },
  { id: 'rf-07', taxType: 'RETEFUENTE', obligation: 'Retención en la Fuente', period: 'Julio 2027', form: 'Formulario 350', dueDate: '2027-08-18', status: 'pending' },
  { id: 'rf-08', taxType: 'RETEFUENTE', obligation: 'Retención en la Fuente', period: 'Agosto 2027', form: 'Formulario 350', dueDate: '2027-09-16', status: 'pending' },
  { id: 'iva-04', taxType: 'IVA', obligation: 'IVA Bimestral', period: 'Julio - Agosto 2027', form: 'Formulario 300', dueDate: '2027-09-16', status: 'pending' },
  { id: 'rf-09', taxType: 'RETEFUENTE', obligation: 'Retención en la Fuente', period: 'Septiembre 2027', form: 'Formulario 350', dueDate: '2027-10-19', status: 'pending' },
  { id: 'rf-10', taxType: 'RETEFUENTE', obligation: 'Retención en la Fuente', period: 'Octubre 2027', form: 'Formulario 350', dueDate: '2027-11-17', status: 'pending' },
  { id: 'iva-05', taxType: 'IVA', obligation: 'IVA Bimestral', period: 'Septiembre - Octubre 2027', form: 'Formulario 300', dueDate: '2027-11-17', status: 'pending' },
  { id: 'rf-11', taxType: 'RETEFUENTE', obligation: 'Retención en la Fuente', period: 'Noviembre 2027', form: 'Formulario 350', dueDate: '2027-12-16', status: 'pending' },
  { id: 'rf-12', taxType: 'RETEFUENTE', obligation: 'Retención en la Fuente', period: 'Diciembre 2027', form: 'Formulario 350', dueDate: '2028-01-18', status: 'pending' },
  { id: 'iva-06', taxType: 'IVA', obligation: 'IVA Bimestral', period: 'Noviembre - Diciembre 2027', form: 'Formulario 300', dueDate: '2028-01-18', status: 'pending' },
];

export default function DianCalendar2027({ companyNit = '901636406' }: { companyNit?: string }) {
  const [filterType, setFilterType] = useState<string>('ALL');
  const [obligations, setObligations] = useState<DianObligation[]>(DIAN_2027_OBLIGATIONS);

  const lastDigit = companyNit.replace(/\D/g, '').slice(-1) || '6';
  const filtered = filterType === 'ALL'
    ? obligations
    : obligations.filter((o) => o.taxType === filterType);

  const toggleStatus = (id: string) => {
    setObligations((prev) =>
      prev.map((o) => {
        if (o.id !== id) return o;
        const next: DianObligation['status'] =
          o.status === 'pending' ? 'filed' : o.status === 'filed' ? 'paid' : 'pending';
        return { ...o, status: next };
      })
    );
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
      <div style={{ ...cardStyle, padding: '20px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <Calendar size={20} color="#1d4ed8" />
            <div>
              <h2 style={{ fontSize: '16px', fontWeight: 700, color: '#0f172a', margin: 0 }}>
                Calendario Tributario DIAN Colombia 2027
              </h2>
              <p style={{ fontSize: '12.5px', color: '#64748b', margin: '3px 0 0' }}>
                Relación de obligaciones y fechas de vencimiento para NIT terminado en <strong>{lastDigit}</strong>.
              </p>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Filter size={14} color="#64748b" />
            <select
              value={filterType}
              onChange={(e) => setFilterType(e.target.value)}
              style={{
                padding: '7px 11px',
                fontSize: '13px',
                border: '1px solid #cbd5e1',
                borderRadius: '8px',
                backgroundColor: '#ffffff',
                color: '#0f172a',
              }}
            >
              <option value="ALL">Todas las obligaciones ({obligations.length})</option>
              <option value="RETEFUENTE">Retención en la Fuente (F. 350)</option>
              <option value="IVA">IVA Bimestral (F. 300)</option>
              <option value="RENTA">Renta Personas Jurídicas (F. 110)</option>
              <option value="EXOGENA">Información Exógena</option>
            </select>
          </div>
        </div>
      </div>

      <div style={{ ...cardStyle, padding: '20px' }}>
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px' }}>
            <thead>
              <tr style={{ borderBottom: '1px solid #e2e8f0', textAlign: 'left', color: '#475569' }}>
                <th style={{ padding: '10px 8px' }}>Obligación</th>
                <th style={{ padding: '10px 8px' }}>Período</th>
                <th style={{ padding: '10px 8px' }}>Formulario</th>
                <th style={{ padding: '10px 8px' }}>Fecha Vencimiento</th>
                <th style={{ padding: '10px 8px' }}>Estado</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((item) => (
                <tr key={item.id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                  <td style={{ padding: '10px 8px', fontWeight: 600, color: '#0f172a' }}>{item.obligation}</td>
                  <td style={{ padding: '10px 8px', color: '#334155' }}>{item.period}</td>
                  <td style={{ padding: '10px 8px', color: '#475569' }}>{item.form}</td>
                  <td style={{ padding: '10px 8px', fontWeight: 600, color: '#1d4ed8' }}>{item.dueDate}</td>
                  <td style={{ padding: '10px 8px' }}>
                    <button
                      type="button"
                      onClick={() => toggleStatus(item.id)}
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '5px',
                        padding: '4px 10px',
                        fontSize: '12px',
                        fontWeight: 600,
                        borderRadius: '999px',
                        border: 'none',
                        cursor: 'pointer',
                        backgroundColor:
                          item.status === 'paid'
                            ? '#dcfce7'
                            : item.status === 'filed'
                              ? '#dbeafe'
                              : '#fef3c7',
                        color:
                          item.status === 'paid'
                            ? '#166534'
                            : item.status === 'filed'
                              ? '#1e40af'
                              : '#92400e',
                      }}
                    >
                      {item.status === 'paid' ? <CheckCircle2 size={13} /> : <Clock size={13} />}
                      {item.status === 'paid' ? 'Pagado' : item.status === 'filed' ? 'Presentado' : 'Pendiente'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
