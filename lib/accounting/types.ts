export type PersonType = 'juridica' | 'natural';
export type TaxRegime = 'ordinario' | 'simple' | 'especial' | 'no_contribuyente' | 'no_responsable';
export type NiifGroup = 'grupo_1' | 'grupo_2' | 'grupo_3' | 'contabilidad_simplificada';
export type AccountNature = 'D' | 'C';
export type AccountType =
  | 'activo'
  | 'pasivo'
  | 'patrimonio'
  | 'ingreso'
  | 'gasto'
  | 'costo_venta'
  | 'costo_produccion'
  | 'orden_deudora'
  | 'orden_acreedora';

export type VoucherCategory =
  | 'apertura'
  | 'ingreso'
  | 'egreso'
  | 'diario'
  | 'ajuste'
  | 'reclasificacion'
  | 'depreciacion'
  | 'amortizacion'
  | 'nomina'
  | 'costos'
  | 'cierre'
  | 'reversion'
  | 'diferencia_cambio';

export type VoucherStatus = 'draft' | 'pending_approval' | 'approved' | 'posted' | 'reversed' | 'cancelled';

export interface Company {
  id: string;
  razon_social: string;
  nombre_comercial?: string | null;
  nit: string;
  dv: string;
  tipo_persona: PersonType;
  tipo_societario?: string | null;
  fecha_constitucion?: string | null;
  direccion?: string | null;
  ciudad?: string | null;
  departamento?: string | null;
  codigo_divipola?: string | null;
  codigo_postal?: string | null;
  ciiu_principal?: string | null;
  representante_legal?: string | null;
  contador_publico?: string | null;
  revisor_fiscal?: string | null;
  matricula_mercantil?: string | null;
  email?: string | null;
  telefono?: string | null;
  moneda_funcional: string;
  moneda_presentacion: string;
  zona_horaria: string;
  is_active: boolean;
}

export interface ChartOfAccount {
  id: string;
  company_id: string;
  parent_id?: string | null;
  code: string;
  name: string;
  level: number;
  nature: AccountNature;
  account_type: AccountType;
  is_movement: boolean;
  requires_third_party: boolean;
  requires_cost_center: boolean;
  is_bank_account: boolean;
  is_cash_account: boolean;
  is_tax_account: boolean;
  is_inventory_account: boolean;
  is_cost_account: boolean;
  is_revenue_account: boolean;
  is_expense_account: boolean;
  is_equity_account: boolean;
  is_order_account: boolean;
  niif_category?: string | null;
  tax_concept_code?: string | null;
  is_active: boolean;
}

export interface JournalVoucherLineInput {
  account_id: string;
  third_party_id?: string | null;
  cost_center_id?: string | null;
  branch_id?: string | null;
  description?: string;
  debit: number;
  credit: number;
  tax_base?: number;
  dimensions?: Record<string, string>;
}

export interface CreateVoucherInput {
  company_id: string;
  branch_id?: string | null;
  document_type_id: string;
  period_id: string;
  issue_date: string;
  accounting_date: string;
  third_party_id?: string | null;
  concept: string;
  currency_code?: string;
  exchange_rate?: number;
  source_module?: string;
  source_record_id?: string;
  idempotency_key?: string;
  notes?: string;
  created_by: string;
  lines: JournalVoucherLineInput[];
  auto_post?: boolean;
}

export interface TrialBalanceRow {
  account_id: string;
  code: string;
  name: string;
  nature: AccountNature;
  account_type: AccountType;
  previous_balance: number;
  debit_movement: number;
  credit_movement: number;
  final_balance: number;
}
