-- ============================================================================
-- BRAINER CONTABILIDAD COLOMBIA - FASE 3: TRIBUTARIO, DIAN Y EXÓGENA
-- Migración: 20261226_03_accounting_tax_dian.sql
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.tax_rates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  tax_type TEXT NOT NULL CHECK (tax_type IN ('IVA', 'RETEFUENTE', 'RETEIVA', 'RETEICA', 'INC', 'GMF', 'TIMBRE')),
  concept_code TEXT NOT NULL,
  concept_name TEXT NOT NULL,
  rate NUMERIC(8,4) NOT NULL, -- Ej: 19.0000 para 19%, 2.5000 para 2.5%
  min_base_uvt NUMERIC(10,2) NOT NULL DEFAULT 0,
  min_base_cop NUMERIC(18,2) NOT NULL DEFAULT 0,
  municipality_divipola TEXT,
  ciiu_code TEXT,
  account_id UUID REFERENCES public.chart_of_accounts(id) ON DELETE SET NULL,
  effective_from DATE NOT NULL,
  effective_to DATE,
  legal_source TEXT,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.tax_calendar (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  tax_type TEXT NOT NULL,
  period_label TEXT NOT NULL,
  due_date DATE NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'in_progress', 'filed', 'paid', 'overdue')),
  form_number TEXT,
  declared_amount NUMERIC(18,2) DEFAULT 0,
  filed_at DATE,
  paid_at DATE,
  responsible_user_id UUID,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.electronic_documents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  branch_id UUID REFERENCES public.company_branches(id) ON DELETE SET NULL,
  third_party_id UUID NOT NULL REFERENCES public.third_parties(id) ON DELETE RESTRICT,
  voucher_id UUID REFERENCES public.journal_vouchers(id) ON DELETE SET NULL,
  document_type TEXT NOT NULL CHECK (document_type IN ('FEV', 'NC', 'ND', 'DS', 'NDS', 'NE', 'NEE', 'RECEPCION')),
  prefix TEXT NOT NULL,
  number TEXT NOT NULL,
  cufe_cude_cune TEXT,
  issue_date TIMESTAMPTZ NOT NULL,
  subtotal NUMERIC(18,2) NOT NULL DEFAULT 0,
  tax_amount NUMERIC(18,2) NOT NULL DEFAULT 0,
  withholding_amount NUMERIC(18,2) NOT NULL DEFAULT 0,
  total_amount NUMERIC(18,2) NOT NULL DEFAULT 0,
  dian_status TEXT NOT NULL DEFAULT 'draft' CHECK (dian_status IN ('draft', 'generated', 'transmitted', 'validated', 'rejected', 'cancelled', 'adjusted')),
  xml_storage_path TEXT,
  pdf_storage_path TEXT,
  dian_response JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(company_id, document_type, prefix, number)
);

CREATE TABLE IF NOT EXISTS public.exogenous_reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  fiscal_year INTEGER NOT NULL,
  format_code TEXT NOT NULL, -- Ej: '1001', '1003', '1005', '1006', '1007', '1008', '1009'
  version INTEGER NOT NULL DEFAULT 1,
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'validated', 'exported', 'submitted')),
  total_records INTEGER NOT NULL DEFAULT 0,
  total_amount NUMERIC(18,2) NOT NULL DEFAULT 0,
  inconsistencies_count INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_by UUID
);

-- RLS
ALTER TABLE public.tax_rates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tax_calendar ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.electronic_documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.exogenous_reports ENABLE ROW LEVEL SECURITY;

DO $$
DECLARE
  t TEXT;
  tables TEXT[] := ARRAY['tax_rates', 'tax_calendar', 'electronic_documents', 'exogenous_reports'];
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
