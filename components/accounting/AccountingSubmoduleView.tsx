'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { RefreshCw, Plus, CheckCircle2, AlertCircle } from 'lucide-react';

interface Props {
  moduleKey: string;
  moduleLabel: string;
  companyId: string;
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
  fontSize: '13px',
  border: '1px solid #cbd5e1',
  borderRadius: '8px',
  backgroundColor: '#ffffff',
  color: '#0f172a',
};

const MODULE_DESCRIPTIONS: Record<string, string> = {
  receivables: 'Gestión de cartera por cobrar (CxC), vencimientos y recaudos.',
  payables: 'Gestión de cuentas por pagar a proveedores (CxP) y egresos.',
  treasury: 'Cuentas bancarias, cajas y conciliación de tesorería.',
  taxes: 'Tarifas tributarias Colombia (IVA, Retefuente, ReteIVA, ICA) y calendario DIAN.',
  exogenous: 'Formatos de información exógena DIAN (1001, 1003, 1005, 1006, 1007).',
  inventory_costs: 'Control de inventario permanente y costeo promedio ponderado.',
  assets: 'Registro de activos fijos, vida útil y depreciación mensual.',
  payroll: 'Causación contable de nómina, seguridad social y prestaciones.',
  budgets: 'Presupuestos anuales de ingresos y gastos por centro de costos.',
  financial_statements: 'Balance General (ESF) y Estado de Resultados Integral (ERI) NIIF.',
  closures: 'Cierres contables mensuales y cierre anual de ejercicio.',
  reports: 'Exportación de auxiliares, libros oficiales y reportes tributarios.',
};

export default function AccountingSubmoduleView({ moduleKey, moduleLabel, companyId }: Props) {
  const [records, setRecords] = useState<Record<string, unknown>[]>([]);
  const [loading, setLoading] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Quick-create form state for supported modules
  const [field1, setField1] = useState('');
  const [field2, setField2] = useState('');
  const [field3, setField3] = useState('');

  const loadData = useCallback(async () => {
    if (!companyId) return;
    setLoading(true);
    setFeedback(null);
    try {
      const res = await fetch(`/api/accounting/submodules?company_id=${companyId}&module=${moduleKey}`);
      const json = await res.json();
      if (res.ok) {
        setRecords(json.records || []);
      } else {
        setFeedback({ type: 'err', text: json.error || 'Error cargando datos del submódulo.' });
      }
    } catch {
      setFeedback({ type: 'err', text: 'Error de conexión al cargar el submódulo.' });
    } finally {
      setLoading(false);
    }
  }, [companyId, moduleKey]);

  useEffect(() => {
    setField1('');
    setField2('');
    setField3('');
    loadData();
  }, [loadData]);

  const handleQuickCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    let payload: Record<string, unknown> | null = null;

    if (moduleKey === 'budgets') {
      payload = {
        fiscal_year: Number(field1 || new Date().getFullYear()),
        name: field2 || 'Presupuesto General',
        total_budgeted_revenue: Number(field3 || 0),
        status: 'active',
      };
    } else if (moduleKey === 'taxes') {
      payload = {
        tax_type: field1 || 'IVA',
        concept_code: field2 || 'NEW',
        concept_name: field3 || 'Nueva tarifa',
        rate: 19,
        effective_from: new Date().toISOString().split('T')[0],
        is_active: true,
      };
    }

    if (!payload) return;

    try {
      const res = await fetch('/api/accounting/submodules', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ module: moduleKey, company_id: companyId, payload }),
      });
      const json = await res.json();
      if (!res.ok) {
        setFeedback({ type: 'err', text: json.error || 'No se pudo guardar el registro.' });
        return;
      }
      setFeedback({ type: 'ok', text: 'Registro creado correctamente.' });
      setField1('');
      setField2('');
      setField3('');
      loadData();
    } catch {
      setFeedback({ type: 'err', text: 'Error de red al guardar.' });
    }
  };

  const columns = records.length > 0
    ? Object.keys(records[0]).filter((k) => !['id', 'company_id', 'created_by', 'updated_by'].includes(k)).slice(0, 6)
    : [];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
      <div style={{ ...cardStyle, padding: '20px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
          <div>
            <h2 style={{ fontSize: '16px', fontWeight: 700, color: '#0f172a', margin: 0 }}>{moduleLabel}</h2>
            <p style={{ fontSize: '13px', color: '#64748b', margin: '4px 0 0' }}>
              {MODULE_DESCRIPTIONS[moduleKey] || 'Módulo contable conectado a Supabase.'}
            </p>
          </div>
          <button
            type="button"
            onClick={loadData}
            disabled={loading}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              padding: '7px 12px',
              fontSize: '12.5px',
              fontWeight: 600,
              backgroundColor: '#f1f5f9',
              border: '1px solid #cbd5e1',
              borderRadius: '8px',
              cursor: 'pointer',
              color: '#334155',
            }}
          >
            <RefreshCw size={14} />
            {loading ? 'Cargando...' : 'Actualizar'}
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
              marginTop: '14px',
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

        {(moduleKey === 'budgets' || moduleKey === 'taxes') && (
          <form
            onSubmit={handleQuickCreate}
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr)) auto',
              gap: '10px',
              marginTop: '16px',
              paddingTop: '16px',
              borderTop: '1px solid #e2e8f0',
              alignItems: 'center',
            }}
          >
            <input
              style={inputStyle}
              placeholder={moduleKey === 'budgets' ? 'Año fiscal (ej: 2026)' : 'Tipo (IVA, RETEFUENTE)'}
              value={field1}
              onChange={(e) => setField1(e.target.value)}
              required
            />
            <input
              style={inputStyle}
              placeholder={moduleKey === 'budgets' ? 'Nombre presupuesto' : 'Código concepto'}
              value={field2}
              onChange={(e) => setField2(e.target.value)}
              required
            />
            <input
              style={inputStyle}
              placeholder={moduleKey === 'budgets' ? 'Ingreso presupuestado' : 'Nombre tarifa'}
              value={field3}
              onChange={(e) => setField3(e.target.value)}
              required
            />
            <button
              type="submit"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                padding: '8px 14px',
                backgroundColor: '#1d4ed8',
                color: '#ffffff',
                fontSize: '13px',
                fontWeight: 600,
                borderRadius: '8px',
                border: 'none',
                cursor: 'pointer',
              }}
            >
              <Plus size={14} /> Agregar
            </button>
          </form>
        )}
      </div>

      <div style={{ ...cardStyle, padding: '20px' }}>
        {records.length === 0 ? (
          <p style={{ fontSize: '13px', color: '#64748b', margin: 0 }}>
            {loading
              ? 'Consultando registros en Supabase...'
              : 'Módulo activo y conectado. Aún no hay registros creados en esta sección.'}
          </p>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px' }}>
              <thead>
                <tr style={{ borderBottom: '1px solid #e2e8f0', textAlign: 'left', color: '#475569' }}>
                  {columns.map((col) => (
                    <th key={col} style={{ padding: '8px', textTransform: 'capitalize' }}>
                      {col.replace(/_/g, ' ')}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {records.map((row, idx) => (
                  <tr key={String(row.id || idx)} style={{ borderBottom: '1px solid #f1f5f9' }}>
                    {columns.map((col) => (
                      <td key={col} style={{ padding: '8px', color: '#0f172a' }}>
                        {typeof row[col] === 'boolean'
                          ? row[col] ? 'Sí' : 'No'
                          : row[col] !== null && row[col] !== undefined
                            ? String(row[col])
                            : '-'}
                      </td>
                    ))}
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
