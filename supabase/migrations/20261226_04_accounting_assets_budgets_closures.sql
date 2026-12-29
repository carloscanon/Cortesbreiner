-- ============================================================================
-- BRAINER CONTABILIDAD COLOMBIA - FASE 4: ACTIVOS, PRESUPUESTOS Y CIERRES
-- Migración: 20261226_04_accounting_assets_budgets_closures.sql
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.fixed_assets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  branch_id UUID REFERENCES public.company_branches(id) ON DELETE SET NULL,
  cost_center_id UUID REFERENCES public.cost_centers(id) ON DELETE SET NULL,
  code TEXT NOT NULL,
  description TEXT NOT NULL,
  category TEXT NOT NULL,
  acquisition_date DATE NOT NULL,
  in_service_date DATE,
  acquisition_cost NUMERIC(18,2) NOT NULL CHECK (acquisition_cost > 0),
  residual_value NUMERIC(18,2) NOT NULL DEFAULT 0,
  useful_life_months INTEGER NOT NULL CHECK (useful_life_months > 0),
  depreciation_method TEXT NOT NULL DEFAULT 'linea_recta' CHECK (depreciation_method IN ('linea_recta', 'unidades_produccion', 'saldos_decrecientes')),
  accumulated_depreciation NUMERIC(18,2) NOT NULL DEFAULT 0,
  asset_account_id UUID REFERENCES public.chart_of_accounts(id),
  depreciation_expense_account_id UUID REFERENCES public.chart_of_accounts(id),
  accumulated_depreciation_account_id UUID REFERENCES public.chart_of_accounts(id),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'fully_depreciated', 'disposed', 'sold')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(company_id, code)
);

CREATE TABLE IF NOT EXISTS public.budgets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  fiscal_year INTEGER NOT NULL,
  name TEXT NOT NULL,
  cost_center_id UUID REFERENCES public.cost_centers(id) ON DELETE SET NULL,
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'approved', 'active', 'closed')),
  total_budgeted_revenue NUMERIC(18,2) NOT NULL DEFAULT 0,
  total_budgeted_expense NUMERIC(18,2) NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_by UUID
);

CREATE TABLE IF NOT EXISTS public.accounting_period_closures (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  period_id UUID NOT NULL REFERENCES public.accounting_periods(id) ON DELETE CASCADE,
  checklist JSONB NOT NULL DEFAULT '{}'::jsonb,
  closing_voucher_id UUID REFERENCES public.journal_vouchers(id) ON DELETE SET NULL,
  status TEXT NOT NULL DEFAULT 'completed' CHECK (status IN ('completed', 'reopened')),
  closed_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  closed_by UUID NOT NULL
);

CREATE TABLE IF NOT EXISTS public.accounting_attachments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  entity_type TEXT NOT NULL,
  entity_id UUID NOT NULL,
  file_name TEXT NOT NULL,
  storage_path TEXT NOT NULL,
  mime_type TEXT,
  file_size BIGINT,
  uploaded_by UUID,
  uploaded_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- RLS
ALTER TABLE public.fixed_assets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.budgets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.accounting_period_closures ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.accounting_attachments ENABLE ROW LEVEL SECURITY;

DO $$
DECLARE
  t TEXT;
  tables TEXT[] := ARRAY['fixed_assets', 'budgets', 'accounting_period_closures', 'accounting_attachments'];
BEGIN
  FOREACH t IN ARRAY tables LOOP
    EXECUTE format('DROP POLICY IF EXISTS rls_%s_select ON public.%I', t, t);
    EXECUTE format('CREATE POLICY rls_%s_select ON public.%I FOR SELECT USING (public.user_has_company_access(company_id))', t, t);
    EXECUTE format('DROP POLICY IF EXISTS rls_%s_insert ON public.%I', t, t);
    EXECUTE format('CREATE POLICY rls_%s_insert ON public.%I FOR INSERT WITH CHECK (public.user_has_company_access(company_id))', t, t);
    EXECUTE format('DROP POLICY IF EXISTS rls_%s_update ON public.%I', t, t);
    EXECUTE format('CREATE POLICY rls_%s_update ON public.%I FOR UPDATE USING (public.user_has_company_access(company_id))', t, t);
  END LOOP;
END $$;
