-- ============================================================================
-- BRAINER CONTABILIDAD COLOMBIA - FASE 2: CARTERA, PROVEEDORES Y TESORERÍA
-- Migración: 20261226_02_accounting_operations.sql
-- ============================================================================

-- 1. CUENTAS POR COBRAR (CARTERA)
CREATE TABLE IF NOT EXISTS public.accounts_receivable (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  branch_id UUID REFERENCES public.company_branches(id) ON DELETE SET NULL,
  third_party_id UUID NOT NULL REFERENCES public.third_parties(id) ON DELETE RESTRICT,
  voucher_id UUID REFERENCES public.journal_vouchers(id) ON DELETE RESTRICT,
  document_number TEXT NOT NULL,
  issue_date DATE NOT NULL,
  due_date DATE NOT NULL,
  currency_code TEXT NOT NULL DEFAULT 'COP',
  original_amount NUMERIC(18,2) NOT NULL CHECK (original_amount > 0),
  paid_amount NUMERIC(18,2) NOT NULL DEFAULT 0 CHECK (paid_amount >= 0),
  balance NUMERIC(18,2) GENERATED ALWAYS AS (original_amount - paid_amount) STORED,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'partial', 'paid', 'overdue', 'written_off')),
  source_module TEXT DEFAULT 'manual',
  source_record_id TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_by UUID,
  UNIQUE(company_id, document_number)
);

CREATE TABLE IF NOT EXISTS public.accounts_receivable_payments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  receivable_id UUID NOT NULL REFERENCES public.accounts_receivable(id) ON DELETE CASCADE,
  voucher_id UUID REFERENCES public.journal_vouchers(id) ON DELETE RESTRICT,
  payment_date DATE NOT NULL,
  amount NUMERIC(18,2) NOT NULL CHECK (amount > 0),
  payment_method TEXT NOT NULL,
  reference TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_by UUID
);

-- 2. CUENTAS POR PAGAR (PROVEEDORES)
CREATE TABLE IF NOT EXISTS public.accounts_payable (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  branch_id UUID REFERENCES public.company_branches(id) ON DELETE SET NULL,
  third_party_id UUID NOT NULL REFERENCES public.third_parties(id) ON DELETE RESTRICT,
  voucher_id UUID REFERENCES public.journal_vouchers(id) ON DELETE RESTRICT,
  document_number TEXT NOT NULL,
  supplier_invoice_number TEXT,
  issue_date DATE NOT NULL,
  due_date DATE NOT NULL,
  currency_code TEXT NOT NULL DEFAULT 'COP',
  original_amount NUMERIC(18,2) NOT NULL CHECK (original_amount > 0),
  paid_amount NUMERIC(18,2) NOT NULL DEFAULT 0 CHECK (paid_amount >= 0),
  balance NUMERIC(18,2) GENERATED ALWAYS AS (original_amount - paid_amount) STORED,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'partial', 'paid', 'overdue', 'approved_for_payment')),
  source_module TEXT DEFAULT 'manual',
  source_record_id TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_by UUID,
  UNIQUE(company_id, third_party_id, document_number)
);

CREATE TABLE IF NOT EXISTS public.accounts_payable_payments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  payable_id UUID NOT NULL REFERENCES public.accounts_payable(id) ON DELETE CASCADE,
  voucher_id UUID REFERENCES public.journal_vouchers(id) ON DELETE RESTRICT,
  payment_date DATE NOT NULL,
  amount NUMERIC(18,2) NOT NULL CHECK (amount > 0),
  payment_method TEXT NOT NULL,
  reference TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_by UUID
);

-- 3. TESORERÍA, BANCOS Y CONCILIACIÓN BANCARIA
CREATE TABLE IF NOT EXISTS public.bank_accounts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  branch_id UUID REFERENCES public.company_branches(id) ON DELETE SET NULL,
  account_id UUID NOT NULL REFERENCES public.chart_of_accounts(id) ON DELETE RESTRICT,
  bank_name TEXT NOT NULL,
  account_type TEXT NOT NULL CHECK (account_type IN ('corriente', 'ahorros', 'fiduciaria', 'credito')),
  account_number TEXT NOT NULL,
  currency_code TEXT NOT NULL DEFAULT 'COP',
  current_balance NUMERIC(18,2) NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(company_id, account_number)
);

CREATE TABLE IF NOT EXISTS public.bank_transactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  bank_account_id UUID NOT NULL REFERENCES public.bank_accounts(id) ON DELETE CASCADE,
  voucher_id UUID REFERENCES public.journal_vouchers(id) ON DELETE SET NULL,
  transaction_date DATE NOT NULL,
  transaction_type TEXT NOT NULL CHECK (transaction_type IN ('deposit', 'withdrawal', 'transfer_in', 'transfer_out', 'fee', 'gmf', 'interest')),
  reference TEXT,
  description TEXT NOT NULL,
  amount NUMERIC(18,2) NOT NULL,
  is_reconciled BOOLEAN NOT NULL DEFAULT false,
  reconciled_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_by UUID
);

CREATE TABLE IF NOT EXISTS public.bank_reconciliations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  bank_account_id UUID NOT NULL REFERENCES public.bank_accounts(id) ON DELETE CASCADE,
  period_id UUID NOT NULL REFERENCES public.accounting_periods(id) ON DELETE RESTRICT,
  statement_date DATE NOT NULL,
  statement_balance NUMERIC(18,2) NOT NULL,
  book_balance NUMERIC(18,2) NOT NULL,
  difference NUMERIC(18,2) GENERATED ALWAYS AS (statement_balance - book_balance) STORED,
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'reconciled', 'closed')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_by UUID
);

-- RLS
ALTER TABLE public.accounts_receivable ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.accounts_receivable_payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.accounts_payable ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.accounts_payable_payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bank_accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bank_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bank_reconciliations ENABLE ROW LEVEL SECURITY;

DO $$
DECLARE
  t TEXT;
  tables TEXT[] := ARRAY[
    'accounts_receivable', 'accounts_receivable_payments',
    'accounts_payable', 'accounts_payable_payments',
    'bank_accounts', 'bank_transactions', 'bank_reconciliations'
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
