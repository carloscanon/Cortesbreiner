-- ============================================================================
-- BRAINER CONTABILIDAD COLOMBIA - FASE 1: FUNDAMENTOS Y NÚCLEO CONTABLE
-- Migración: 20261226_01_accounting_foundation.sql
-- Descripción: Multiempresa, Configuración Colombia, PUC, Terceros, Períodos,
--              Centros de Costos, Comprobantes Atómicos, Auditoría y RLS.
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. ORGANIZACIÓN Y MULTIEMPRESA
CREATE TABLE IF NOT EXISTS public.companies (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  razon_social TEXT NOT NULL,
  nombre_comercial TEXT,
  nit TEXT NOT NULL,
  dv CHAR(1) NOT NULL,
  tipo_persona TEXT NOT NULL CHECK (tipo_persona IN ('juridica', 'natural')),
  tipo_societario TEXT DEFAULT 'SAS',
  fecha_constitucion DATE,
  direccion TEXT,
  ciudad TEXT,
  departamento TEXT,
  codigo_divipola TEXT,
  codigo_postal TEXT,
  ciiu_principal TEXT,
  ciiu_secundarios TEXT[] DEFAULT '{}',
  representante_legal TEXT,
  representante_documento TEXT,
  contador_publico TEXT,
  contador_tarjeta_profesional TEXT,
  revisor_fiscal TEXT,
  revisor_tarjeta_profesional TEXT,
  matricula_mercantil TEXT,
  email TEXT,
  telefono TEXT,
  moneda_funcional TEXT NOT NULL DEFAULT 'COP',
  moneda_presentacion TEXT NOT NULL DEFAULT 'COP',
  zona_horaria TEXT NOT NULL DEFAULT 'America/Bogota',
  fecha_inicio_operaciones DATE,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_by UUID,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_by UUID,
  UNIQUE(nit)
);

CREATE TABLE IF NOT EXISTS public.company_branches (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  store_id UUID REFERENCES public.stores(id) ON DELETE SET NULL,
  codigo TEXT NOT NULL,
  nombre TEXT NOT NULL,
  direccion TEXT,
  ciudad TEXT,
  departamento TEXT,
  codigo_divipola TEXT,
  telefono TEXT,
  es_principal BOOLEAN NOT NULL DEFAULT false,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_by UUID,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(company_id, codigo)
);

CREATE TABLE IF NOT EXISTS public.company_tax_profiles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  regimen_tributario TEXT NOT NULL DEFAULT 'ordinario' CHECK (regimen_tributario IN ('ordinario', 'simple', 'especial', 'no_contribuyente')),
  responsabilidades_rut TEXT[] NOT NULL DEFAULT '{}', -- Ej: ['O-13', 'O-15', 'O-23', 'O-47', 'O-48', 'O-52']
  responsable_iva BOOLEAN NOT NULL DEFAULT true,
  gran_contribuyente BOOLEAN NOT NULL DEFAULT false,
  agente_retenedor_renta BOOLEAN NOT NULL DEFAULT true,
  agente_retenedor_iva BOOLEAN NOT NULL DEFAULT false,
  agente_retenedor_ica BOOLEAN NOT NULL DEFAULT false,
  autorretenedor BOOLEAN NOT NULL DEFAULT false,
  autorretenedor_resolucion TEXT,
  responsable_ica BOOLEAN NOT NULL DEFAULT true,
  municipios_ica JSONB NOT NULL DEFAULT '[]'::jsonb, -- [{municipio, codigo_divipola, ciiu, tarifa_por_mil}]
  grupo_niif TEXT NOT NULL DEFAULT 'grupo_2' CHECK (grupo_niif IN ('grupo_1', 'grupo_2', 'grupo_3', 'contabilidad_simplificada')),
  aplica_revisor_fiscal BOOLEAN NOT NULL DEFAULT false,
  aplica_nomina_electronica BOOLEAN NOT NULL DEFAULT true,
  aplica_facturacion_electronica BOOLEAN NOT NULL DEFAULT true,
  aplica_exogena BOOLEAN NOT NULL DEFAULT true,
  vigencia_desde DATE NOT NULL DEFAULT CURRENT_DATE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_by UUID,
  UNIQUE(company_id)
);

CREATE TABLE IF NOT EXISTS public.company_settings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  metodo_inventario TEXT NOT NULL DEFAULT 'permanente' CHECK (metodo_inventario IN ('permanente', 'periodico')),
  metodo_costeo TEXT NOT NULL DEFAULT 'promedio_ponderado' CHECK (metodo_costeo IN ('promedio_ponderado', 'fifo', 'identificacion_especifica')),
  periodicidad_iva TEXT NOT NULL DEFAULT 'bimestral' CHECK (periodicidad_iva IN ('bimestral', 'cuatrimestral', 'anual', 'no_aplica')),
  decimales_moneda INTEGER NOT NULL DEFAULT 2,
  requiere_aprobacion_comprobantes BOOLEAN NOT NULL DEFAULT false,
  permitir_asientos_descuadrados_borrador BOOLEAN NOT NULL DEFAULT true,
  cuenta_utilidad_ejercicio_id UUID,
  cuenta_perdida_ejercicio_id UUID,
  cuenta_resultados_acumulados_id UUID,
  configuracion_extra JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_by UUID,
  UNIQUE(company_id)
);

CREATE TABLE IF NOT EXISTS public.company_users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  user_id UUID NOT NULL,
  role_code TEXT NOT NULL CHECK (role_code IN (
    'superadmin', 'company_admin', 'accountant', 'accounting_assistant',
    'treasurer', 'financial_analyst', 'tax_manager', 'auditor',
    'fiscal_reviewer', 'manager', 'viewer'
  )),
  permissions JSONB NOT NULL DEFAULT '{}'::jsonb,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_by UUID,
  UNIQUE(company_id, user_id)
);

-- 2. EJERCICIOS Y PERÍODOS CONTABLES
CREATE TABLE IF NOT EXISTS public.fiscal_years (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  year INTEGER NOT NULL,
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'closed')),
  closed_at TIMESTAMPTZ,
  closed_by UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(company_id, year)
);

CREATE TABLE IF NOT EXISTS public.accounting_periods (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  fiscal_year_id UUID NOT NULL REFERENCES public.fiscal_years(id) ON DELETE CASCADE,
  year INTEGER NOT NULL,
  month INTEGER NOT NULL CHECK (month BETWEEN 1 AND 13), -- 13 = período de cierre anual
  name TEXT NOT NULL,
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'closing', 'closed', 'reopened')),
  closed_at TIMESTAMPTZ,
  closed_by UUID,
  reopened_at TIMESTAMPTZ,
  reopened_by UUID,
  reopen_reason TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(company_id, year, month)
);

-- 3. DIMENSIONES ANALÍTICAS Y CENTROS DE COSTOS
CREATE TABLE IF NOT EXISTS public.accounting_dimensions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  code TEXT NOT NULL,
  name TEXT NOT NULL,
  dimension_type TEXT NOT NULL CHECK (dimension_type IN (
    'sucursal', 'tienda', 'departamento', 'area', 'taller',
    'proyecto', 'linea_negocio', 'producto', 'unidad_negocio', 'canal_venta'
  )),
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(company_id, code)
);

CREATE TABLE IF NOT EXISTS public.cost_centers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  branch_id UUID REFERENCES public.company_branches(id) ON DELETE SET NULL,
  dimension_id UUID REFERENCES public.accounting_dimensions(id) ON DELETE SET NULL,
  parent_id UUID REFERENCES public.cost_centers(id) ON DELETE SET NULL,
  code TEXT NOT NULL,
  name TEXT NOT NULL,
  description TEXT,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(company_id, code)
);

-- 4. TERCEROS UNIFICADOS (Clientes, Proveedores, Empleados, Socios, DIAN)
CREATE TABLE IF NOT EXISTS public.third_parties (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  supplier_id UUID REFERENCES public.suppliers(id) ON DELETE SET NULL,
  document_type TEXT NOT NULL CHECK (document_type IN ('NIT', 'CC', 'CE', 'TI', 'PA', 'PEP', 'PPT', 'NUIP', 'EXT')),
  document_number TEXT NOT NULL,
  dv CHAR(1),
  person_type TEXT NOT NULL DEFAULT 'juridica' CHECK (person_type IN ('juridica', 'natural')),
  legal_name TEXT NOT NULL,
  trade_name TEXT,
  first_name TEXT,
  last_name TEXT,
  is_customer BOOLEAN NOT NULL DEFAULT false,
  is_supplier BOOLEAN NOT NULL DEFAULT false,
  is_employee BOOLEAN NOT NULL DEFAULT false,
  is_partner BOOLEAN NOT NULL DEFAULT false,
  is_tax_authority BOOLEAN NOT NULL DEFAULT false,
  tax_regime TEXT NOT NULL DEFAULT 'ordinario' CHECK (tax_regime IN ('ordinario', 'simple', 'especial', 'no_responsable')),
  is_iva_responsible BOOLEAN NOT NULL DEFAULT false,
  is_great_contributor BOOLEAN NOT NULL DEFAULT false,
  is_self_retainer BOOLEAN NOT NULL DEFAULT false,
  rut_responsibilities TEXT[] DEFAULT '{}',
  ciiu_code TEXT,
  address TEXT,
  city TEXT,
  department TEXT,
  divipola_code TEXT,
  country_code TEXT NOT NULL DEFAULT 'CO',
  email TEXT,
  phone TEXT,
  payment_terms_days INTEGER NOT NULL DEFAULT 30,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_by UUID,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(company_id, document_type, document_number)
);

-- 5. PLAN ÚNICO DE CUENTAS (PUC) CONFIGURABLE
CREATE TABLE IF NOT EXISTS public.chart_of_accounts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  parent_id UUID REFERENCES public.chart_of_accounts(id) ON DELETE RESTRICT,
  code TEXT NOT NULL,
  name TEXT NOT NULL,
  level INTEGER NOT NULL CHECK (level BETWEEN 1 AND 6), -- 1:Clase, 2:Grupo, 3:Cuenta, 4:Subcuenta, 5:Auxiliar, 6:Detalle
  nature TEXT NOT NULL CHECK (nature IN ('D', 'C')), -- Débito / Crédito
  account_type TEXT NOT NULL CHECK (account_type IN (
    'activo', 'pasivo', 'patrimonio', 'ingreso', 'gasto',
    'costo_venta', 'costo_produccion', 'orden_deudora', 'orden_acreedora'
  )),
  is_movement BOOLEAN NOT NULL DEFAULT false,
  requires_third_party BOOLEAN NOT NULL DEFAULT false,
  requires_cost_center BOOLEAN NOT NULL DEFAULT false,
  is_bank_account BOOLEAN NOT NULL DEFAULT false,
  is_cash_account BOOLEAN NOT NULL DEFAULT false,
  is_tax_account BOOLEAN NOT NULL DEFAULT false,
  is_inventory_account BOOLEAN NOT NULL DEFAULT false,
  is_cost_account BOOLEAN NOT NULL DEFAULT false,
  is_revenue_account BOOLEAN NOT NULL DEFAULT false,
  is_expense_account BOOLEAN NOT NULL DEFAULT false,
  is_equity_account BOOLEAN NOT NULL DEFAULT false,
  is_order_account BOOLEAN NOT NULL DEFAULT false,
  niif_category TEXT, -- Mapeo a rubro NIIF (Ej: 'EFECTIVO_EQUIVALENTES', 'CXC_CORRIENTE', etc.)
  tax_concept_code TEXT, -- Mapeo a concepto tributario / exógena
  is_active BOOLEAN NOT NULL DEFAULT true,
  effective_from DATE NOT NULL DEFAULT '2020-01-01',
  effective_to DATE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_by UUID,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(company_id, code)
);

-- 6. TIPOS DE COMPROBANTE Y NUMERACIÓN
CREATE TABLE IF NOT EXISTS public.document_types (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  code TEXT NOT NULL,
  name TEXT NOT NULL,
  category TEXT NOT NULL CHECK (category IN (
    'apertura', 'ingreso', 'egreso', 'diario', 'ajuste',
    'reclasificacion', 'depreciacion', 'amortizacion', 'nomina',
    'costos', 'cierre', 'reversion', 'diferencia_cambio'
  )),
  prefix TEXT NOT NULL,
  next_number BIGINT NOT NULL DEFAULT 1,
  requires_approval BOOLEAN NOT NULL DEFAULT false,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(company_id, code)
);

-- 7. COMPROBANTES CONTABLES Y MOVIMIENTOS
CREATE TABLE IF NOT EXISTS public.journal_vouchers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  branch_id UUID REFERENCES public.company_branches(id) ON DELETE SET NULL,
  document_type_id UUID NOT NULL REFERENCES public.document_types(id) ON DELETE RESTRICT,
  period_id UUID NOT NULL REFERENCES public.accounting_periods(id) ON DELETE RESTRICT,
  voucher_number TEXT NOT NULL,
  issue_date DATE NOT NULL,
  accounting_date DATE NOT NULL,
  third_party_id UUID REFERENCES public.third_parties(id) ON DELETE RESTRICT,
  concept TEXT NOT NULL,
  currency_code TEXT NOT NULL DEFAULT 'COP',
  exchange_rate NUMERIC(18,6) NOT NULL DEFAULT 1,
  total_debit NUMERIC(18,2) NOT NULL DEFAULT 0,
  total_credit NUMERIC(18,2) NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'pending_approval', 'approved', 'posted', 'reversed', 'cancelled')),
  source_module TEXT DEFAULT 'manual',
  source_record_id TEXT,
  idempotency_key TEXT,
  reversed_voucher_id UUID REFERENCES public.journal_vouchers(id) ON DELETE RESTRICT,
  reversal_voucher_id UUID REFERENCES public.journal_vouchers(id) ON DELETE RESTRICT,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_by UUID,
  approved_at TIMESTAMPTZ,
  approved_by UUID,
  posted_at TIMESTAMPTZ,
  posted_by UUID,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_by UUID,
  UNIQUE(company_id, document_type_id, voucher_number)
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_jv_idempotency
  ON public.journal_vouchers(company_id, idempotency_key)
  WHERE idempotency_key IS NOT NULL;

CREATE TABLE IF NOT EXISTS public.journal_voucher_lines (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  voucher_id UUID NOT NULL REFERENCES public.journal_vouchers(id) ON DELETE CASCADE,
  line_number INTEGER NOT NULL,
  account_id UUID NOT NULL REFERENCES public.chart_of_accounts(id) ON DELETE RESTRICT,
  third_party_id UUID REFERENCES public.third_parties(id) ON DELETE RESTRICT,
  cost_center_id UUID REFERENCES public.cost_centers(id) ON DELETE RESTRICT,
  branch_id UUID REFERENCES public.company_branches(id) ON DELETE SET NULL,
  description TEXT,
  debit NUMERIC(18,2) NOT NULL DEFAULT 0 CHECK (debit >= 0),
  credit NUMERIC(18,2) NOT NULL DEFAULT 0 CHECK (credit >= 0),
  foreign_debit NUMERIC(18,2) NOT NULL DEFAULT 0,
  foreign_credit NUMERIC(18,2) NOT NULL DEFAULT 0,
  tax_base NUMERIC(18,2) NOT NULL DEFAULT 0,
  dimensions JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (NOT (debit > 0 AND credit > 0)),
  CHECK (debit > 0 OR credit > 0)
);

-- 8. AUDITORÍA INALTERABLE
CREATE TABLE IF NOT EXISTS public.audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID REFERENCES public.companies(id) ON DELETE CASCADE,
  table_name TEXT NOT NULL,
  record_id UUID NOT NULL,
  action TEXT NOT NULL CHECK (action IN ('INSERT', 'UPDATE', 'DELETE', 'POST', 'REVERSE', 'APPROVE', 'CLOSE_PERIOD', 'REOPEN_PERIOD')),
  old_data JSONB,
  new_data JSONB,
  reason TEXT,
  performed_by UUID,
  performed_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ÍNDICES DE RENDIMIENTO
CREATE INDEX IF NOT EXISTS idx_coa_company_code ON public.chart_of_accounts(company_id, code);
CREATE INDEX IF NOT EXISTS idx_tp_company_doc ON public.third_parties(company_id, document_number);
CREATE INDEX IF NOT EXISTS idx_jv_company_date ON public.journal_vouchers(company_id, accounting_date);
CREATE INDEX IF NOT EXISTS idx_jv_company_period ON public.journal_vouchers(company_id, period_id, status);
CREATE INDEX IF NOT EXISTS idx_jvl_voucher ON public.journal_voucher_lines(voucher_id);
CREATE INDEX IF NOT EXISTS idx_jvl_account ON public.journal_voucher_lines(company_id, account_id);
CREATE INDEX IF NOT EXISTS idx_jvl_third_party ON public.journal_voucher_lines(company_id, third_party_id);
CREATE INDEX IF NOT EXISTS idx_audit_company ON public.audit_logs(company_id, performed_at DESC);

-- 9. PROTECCIÓN DE INTEGRIDAD: NO EDITAR NI ELIMINAR COMPROBANTES CONTABILIZADOS
CREATE OR REPLACE FUNCTION public.prevent_posted_voucher_mutation()
RETURNS TRIGGER AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    IF OLD.status IN ('posted', 'reversed') THEN
      RAISE EXCEPTION 'INTEGRIDAD CONTABLE: No se permite eliminar físicamente un comprobante contabilizado o reversado (%).', OLD.voucher_number;
    END IF;
    RETURN OLD;
  END IF;

  IF TG_OP = 'UPDATE' THEN
    IF OLD.status IN ('posted', 'reversed') THEN
      -- Solo se permite cambiar status de posted -> reversed y asignar reversal_voucher_id
      IF NOT (
        OLD.status = 'posted'
        AND NEW.status = 'reversed'
        AND NEW.total_debit = OLD.total_debit
        AND NEW.total_credit = OLD.total_credit
        AND NEW.accounting_date = OLD.accounting_date
        AND NEW.period_id = OLD.period_id
      ) THEN
        RAISE EXCEPTION 'INTEGRIDAD CONTABLE: Un comprobante contabilizado (%) no puede modificarse directamente. Use reversión o nota de ajuste.', OLD.voucher_number;
      END IF;
    END IF;
    RETURN NEW;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_prevent_posted_voucher_mutation ON public.journal_vouchers;
CREATE TRIGGER trg_prevent_posted_voucher_mutation
  BEFORE UPDATE OR DELETE ON public.journal_vouchers
  FOR EACH ROW EXECUTE FUNCTION public.prevent_posted_voucher_mutation();

-- 10. FUNCIÓN ATÓMICA DE CONTABILIZACIÓN
CREATE OR REPLACE FUNCTION public.post_journal_voucher(p_voucher_id UUID, p_user_id UUID)
RETURNS JSONB AS $$
DECLARE
  v_voucher RECORD;
  v_period RECORD;
  v_sum_debit NUMERIC(18,2);
  v_sum_credit NUMERIC(18,2);
  v_line_count INTEGER;
  v_invalid_line RECORD;
BEGIN
  SELECT * INTO v_voucher FROM public.journal_vouchers WHERE id = p_voucher_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Comprobante no encontrado: %', p_voucher_id;
  END IF;

  IF v_voucher.status NOT IN ('draft', 'approved') THEN
    RAISE EXCEPTION 'El comprobante % no está en estado borrador o aprobado (estado actual: %).', v_voucher.voucher_number, v_voucher.status;
  END IF;

  SELECT * INTO v_period FROM public.accounting_periods WHERE id = v_voucher.period_id;
  IF NOT FOUND OR v_period.status NOT IN ('open', 'reopened') THEN
    RAISE EXCEPTION 'El período contable (%) está cerrado o no existe.', COALESCE(v_period.name, 'N/A');
  END IF;

  SELECT COUNT(*), COALESCE(SUM(debit), 0), COALESCE(SUM(credit), 0)
  INTO v_line_count, v_sum_debit, v_sum_credit
  FROM public.journal_voucher_lines
  WHERE voucher_id = p_voucher_id;

  IF v_line_count < 2 THEN
    RAISE EXCEPTION 'El comprobante debe tener al menos 2 líneas para cumplir partida doble.';
  END IF;

  IF v_sum_debit <= 0 OR v_sum_debit <> v_sum_credit THEN
    RAISE EXCEPTION 'Comprobante descuadrado: Débitos (%) != Créditos (%).', v_sum_debit, v_sum_credit;
  END IF;

  -- Validar cuentas activas, de movimiento, terceros y centros de costos
  FOR v_invalid_line IN
    SELECT l.line_number, c.code, c.is_active, c.is_movement, c.requires_third_party, c.requires_cost_center,
           l.third_party_id, l.cost_center_id
    FROM public.journal_voucher_lines l
    JOIN public.chart_of_accounts c ON c.id = l.account_id
    WHERE l.voucher_id = p_voucher_id
  LOOP
    IF NOT v_invalid_line.is_active THEN
      RAISE EXCEPTION 'Línea %: La cuenta % está inactiva.', v_invalid_line.line_number, v_invalid_line.code;
    END IF;
    IF NOT v_invalid_line.is_movement THEN
      RAISE EXCEPTION 'Línea %: La cuenta % no es una cuenta de movimiento.', v_invalid_line.line_number, v_invalid_line.code;
    END IF;
    IF v_invalid_line.requires_third_party AND v_invalid_line.third_party_id IS NULL THEN
      RAISE EXCEPTION 'Línea %: La cuenta % exige tercero obligatorio.', v_invalid_line.line_number, v_invalid_line.code;
    END IF;
    IF v_invalid_line.requires_cost_center AND v_invalid_line.cost_center_id IS NULL THEN
      RAISE EXCEPTION 'Línea %: La cuenta % exige centro de costos obligatorio.', v_invalid_line.line_number, v_invalid_line.code;
    END IF;
  END LOOP;

  UPDATE public.journal_vouchers
  SET total_debit = v_sum_debit,
      total_credit = v_sum_credit,
      status = 'posted',
      posted_at = now(),
      posted_by = p_user_id,
      updated_at = now(),
      updated_by = p_user_id
  WHERE id = p_voucher_id;

  INSERT INTO public.audit_logs (company_id, table_name, record_id, action, new_data, performed_by)
  VALUES (
    v_voucher.company_id,
    'journal_vouchers',
    p_voucher_id,
    'POST',
    jsonb_build_object('voucher_number', v_voucher.voucher_number, 'total_debit', v_sum_debit, 'total_credit', v_sum_credit),
    p_user_id
  );

  RETURN jsonb_build_object('success', true, 'voucher_id', p_voucher_id, 'total_debit', v_sum_debit, 'total_credit', v_sum_credit);
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 11. ROW LEVEL SECURITY (RLS)
ALTER TABLE public.companies ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.company_branches ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.company_tax_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.company_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.company_users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.fiscal_years ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.accounting_periods ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.accounting_dimensions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cost_centers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.third_parties ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.chart_of_accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.document_types ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.journal_vouchers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.journal_voucher_lines ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;

-- Función auxiliar para validar pertenencia a empresa
CREATE OR REPLACE FUNCTION public.user_has_company_access(p_company_id UUID)
RETURNS BOOLEAN AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.company_users
    WHERE company_id = p_company_id
      AND user_id = auth.uid()
      AND is_active = true
  );
$$ LANGUAGE sql STABLE SECURITY DEFINER;

DO $$
DECLARE
  t TEXT;
  tables TEXT[] := ARRAY[
    'company_branches', 'company_tax_profiles', 'company_settings',
    'fiscal_years', 'accounting_periods', 'accounting_dimensions',
    'cost_centers', 'third_parties', 'chart_of_accounts',
    'document_types', 'journal_vouchers', 'journal_voucher_lines', 'audit_logs'
  ];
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

DROP POLICY IF EXISTS rls_companies_select ON public.companies;
CREATE POLICY rls_companies_select ON public.companies FOR SELECT USING (public.user_has_company_access(id));
DROP POLICY IF EXISTS rls_company_users_select ON public.company_users;
CREATE POLICY rls_company_users_select ON public.company_users FOR SELECT USING (user_id = auth.uid() OR public.user_has_company_access(company_id));
