-- ============================================================================
-- BRAINER SHOP — P0 Fundación (Database First)
-- Migración versionada, no destructiva y reversible.
-- Todas las fechas en UTC; montos en NUMERIC(14,2).
-- ============================================================================

-- 1. Conexiones Shopify (una tienda activa inicialmente)
CREATE TABLE IF NOT EXISTS public.shop_connections (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  shop_domain TEXT NOT NULL UNIQUE,
  secret_ref TEXT,
  api_version TEXT NOT NULL DEFAULT '2025-10',
  status TEXT NOT NULL DEFAULT 'inactive' CHECK (status IN ('inactive', 'connected', 'paused', 'error', 'uninstalled')),
  scopes TEXT[] DEFAULT '{}',
  last_connected_at TIMESTAMPTZ,
  token_expires_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. Configuración y reglas operativas (CFG-001..CFG-023)
CREATE TABLE IF NOT EXISTS public.shop_settings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  connection_id UUID REFERENCES public.shop_connections(id) ON DELETE CASCADE,
  portal_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  writes_paused_domains TEXT[] NOT NULL DEFAULT '{}',
  primary_warehouse_id UUID,
  eligible_warehouse_ids UUID[] NOT NULL DEFAULT '{}',
  warehouse_priorities JSONB NOT NULL DEFAULT '[]'::jsonb,
  safety_stock_default INTEGER NOT NULL DEFAULT 0 CHECK (safety_stock_default >= 0),
  allow_oversell BOOLEAN NOT NULL DEFAULT FALSE,
  allow_partial_dispatch BOOLEAN NOT NULL DEFAULT FALSE,
  auto_production_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  production_cutoff_time TEXT DEFAULT '17:00',
  sync_prices_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  rules_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_by TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.shop_rule_versions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  settings_id UUID NOT NULL REFERENCES public.shop_settings(id) ON DELETE CASCADE,
  version_number INTEGER NOT NULL,
  rules_snapshot JSONB NOT NULL,
  effective_from TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_by TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (settings_id, version_number)
);

-- 3. Homologación de catálogo y ubicaciones (CAT-001..CAT-017, INV-009)
CREATE TABLE IF NOT EXISTS public.shop_variant_mapping (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  connection_id UUID REFERENCES public.shop_connections(id) ON DELETE CASCADE,
  product_gid TEXT NOT NULL,
  variant_gid TEXT NOT NULL UNIQUE,
  inventory_item_gid TEXT,
  shopify_sku TEXT,
  shopify_barcode TEXT,
  erp_product_id UUID,
  erp_color_id UUID,
  erp_size_id UUID,
  mapping_status TEXT NOT NULL DEFAULT 'pending' CHECK (mapping_status IN ('pending', 'mapped', 'ambiguous', 'disabled')),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_shop_variant_mapping_sku ON public.shop_variant_mapping (shopify_sku);
CREATE INDEX IF NOT EXISTS idx_shop_variant_mapping_erp ON public.shop_variant_mapping (erp_product_id, erp_color_id, erp_size_id);

CREATE TABLE IF NOT EXISTS public.shop_location_mapping (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  connection_id UUID REFERENCES public.shop_connections(id) ON DELETE CASCADE,
  location_gid TEXT NOT NULL UNIQUE,
  location_name TEXT,
  erp_warehouse_id UUID,
  publish_policy TEXT NOT NULL DEFAULT 'available' CHECK (publish_policy IN ('available', 'none', 'grouped')),
  priority_order INTEGER NOT NULL DEFAULT 100,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 4. Pedidos Shopify y líneas (PED-001..PED-026)
CREATE TABLE IF NOT EXISTS public.shop_orders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  connection_id UUID REFERENCES public.shop_connections(id) ON DELETE SET NULL,
  external_order_id TEXT NOT NULL UNIQUE,
  external_order_gid TEXT,
  order_number TEXT NOT NULL,
  is_test BOOLEAN NOT NULL DEFAULT FALSE,
  financial_status TEXT,
  fulfillment_status TEXT,
  operational_status TEXT NOT NULL DEFAULT 'new' CHECK (
    operational_status IN ('new', 'sourcing', 'allocated', 'picking', 'packing', 'ready_to_ship', 'shipped', 'delivered', 'cancelled', 'exception')
  ),
  currency TEXT NOT NULL DEFAULT 'COP',
  subtotal_amount NUMERIC(14,2) NOT NULL DEFAULT 0,
  discount_amount NUMERIC(14,2) NOT NULL DEFAULT 0,
  tax_amount NUMERIC(14,2) NOT NULL DEFAULT 0,
  shipping_amount NUMERIC(14,2) NOT NULL DEFAULT 0,
  total_amount NUMERIC(14,2) NOT NULL DEFAULT 0,
  customer_id UUID,
  customer_snapshot JSONB NOT NULL DEFAULT '{}'::jsonb,
  shipping_address_snapshot JSONB NOT NULL DEFAULT '{}'::jsonb,
  external_updated_at TIMESTAMPTZ,
  placed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_shop_orders_status_date ON public.shop_orders (operational_status, placed_at DESC);

CREATE TABLE IF NOT EXISTS public.shop_order_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  shop_order_id UUID NOT NULL REFERENCES public.shop_orders(id) ON DELETE CASCADE,
  external_line_id TEXT NOT NULL,
  variant_gid TEXT,
  sku TEXT,
  title TEXT NOT NULL,
  variant_title TEXT,
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  unit_price NUMERIC(14,2) NOT NULL DEFAULT 0,
  discount_amount NUMERIC(14,2) NOT NULL DEFAULT 0,
  tax_amount NUMERIC(14,2) NOT NULL DEFAULT 0,
  total_amount NUMERIC(14,2) NOT NULL DEFAULT 0,
  sourcing_status TEXT NOT NULL DEFAULT 'pending' CHECK (sourcing_status IN ('pending', 'allocated', 'partial', 'shortage', 'cancelled', 'blocked_sku')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (shop_order_id, external_line_id)
);

-- 5. Abastecimiento, traslados y producción por demanda (ABA, TRA, PRO)
CREATE TABLE IF NOT EXISTS public.shop_allocations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  shop_order_item_id UUID NOT NULL REFERENCES public.shop_order_items(id) ON DELETE CASCADE,
  source_type TEXT NOT NULL CHECK (source_type IN ('warehouse', 'store', 'production')),
  warehouse_id UUID,
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  status TEXT NOT NULL DEFAULT 'reserved' CHECK (status IN ('reserved', 'in_transfer', 'picked', 'packed', 'dispatched', 'released', 'cancelled')),
  expires_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.shop_transfer_links (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  shop_order_item_id UUID NOT NULL REFERENCES public.shop_order_items(id) ON DELETE CASCADE,
  erp_transfer_id UUID NOT NULL,
  allocated_qty INTEGER NOT NULL CHECK (allocated_qty > 0),
  received_qty INTEGER NOT NULL DEFAULT 0 CHECK (received_qty >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (shop_order_item_id, erp_transfer_id)
);

CREATE TABLE IF NOT EXISTS public.shop_production_requirements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  consolidation_key TEXT NOT NULL UNIQUE,
  cutoff_date DATE NOT NULL,
  erp_product_id UUID,
  erp_color_id UUID,
  erp_size_id UUID,
  sku TEXT,
  net_quantity INTEGER NOT NULL CHECK (net_quantity > 0),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'ordered', 'in_progress', 'completed', 'cancelled')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.shop_production_links (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  shop_order_item_id UUID NOT NULL REFERENCES public.shop_order_items(id) ON DELETE CASCADE,
  erp_order_id UUID NOT NULL,
  allocated_qty INTEGER NOT NULL CHECK (allocated_qty > 0),
  fulfilled_qty INTEGER NOT NULL DEFAULT 0 CHECK (fulfilled_qty >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (shop_order_item_id, erp_order_id)
);

-- 6. Impresión, Picking, Packing y Despachos (PED-011, PIC, PAC, LOG, DES)
CREATE TABLE IF NOT EXISTS public.shop_print_batches (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  printed_by TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'succeeded', 'failed')),
  total_orders INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  confirmed_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS public.shop_print_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  batch_id UUID NOT NULL REFERENCES public.shop_print_batches(id) ON DELETE CASCADE,
  shop_order_id UUID NOT NULL REFERENCES public.shop_orders(id) ON DELETE CASCADE,
  result TEXT NOT NULL DEFAULT 'pending' CHECK (result IN ('pending', 'printed', 'failed')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.shop_picking_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  shop_order_id UUID REFERENCES public.shop_orders(id) ON DELETE CASCADE,
  operator_name TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'partial', 'completed', 'cancelled')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  closed_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS public.shop_packing_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  shop_order_id UUID NOT NULL REFERENCES public.shop_orders(id) ON DELETE CASCADE,
  operator_name TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'partial_authorized', 'closed', 'reopened')),
  package_count INTEGER NOT NULL DEFAULT 1,
  weight_kg NUMERIC(10,3),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  closed_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS public.shop_scan_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  session_type TEXT NOT NULL CHECK (session_type IN ('picking', 'packing')),
  session_id UUID NOT NULL,
  barcode TEXT NOT NULL,
  garment_id UUID,
  is_valid BOOLEAN NOT NULL DEFAULT TRUE,
  error_reason TEXT,
  scanned_by TEXT,
  scanned_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.shop_shipments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  shop_order_id UUID NOT NULL REFERENCES public.shop_orders(id) ON DELETE CASCADE,
  carrier_code TEXT NOT NULL,
  tracking_number TEXT,
  tracking_url TEXT,
  label_url TEXT,
  fulfillment_gid TEXT,
  status TEXT NOT NULL DEFAULT 'label_created' CHECK (status IN ('label_created', 'dispatched', 'in_transit', 'delivered', 'exception', 'cancelled')),
  dispatched_by TEXT,
  dispatched_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.shop_shipment_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  shipment_id UUID NOT NULL REFERENCES public.shop_shipments(id) ON DELETE CASCADE,
  shop_order_item_id UUID NOT NULL REFERENCES public.shop_order_items(id) ON DELETE CASCADE,
  quantity INTEGER NOT NULL CHECK (quantity > 0)
);

-- 7. Inbox / Outbox / Checkpoints / Errores / Auditoría (INT-020, AUD-001..AUD-014)
CREATE TABLE IF NOT EXISTS public.shop_inbox (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  external_event_id TEXT NOT NULL UNIQUE,
  topic TEXT NOT NULL,
  shop_domain TEXT NOT NULL,
  payload JSONB NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'processing', 'succeeded', 'retry', 'dead')),
  attempts INTEGER NOT NULL DEFAULT 0,
  lease_until TIMESTAMPTZ,
  last_error TEXT,
  received_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  processed_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_shop_inbox_status_lease ON public.shop_inbox (status, lease_until);

CREATE TABLE IF NOT EXISTS public.shop_outbox (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  idempotency_key TEXT NOT NULL UNIQUE,
  operation TEXT NOT NULL,
  reference_id TEXT,
  payload JSONB NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'processing', 'succeeded', 'retry', 'dead')),
  attempts INTEGER NOT NULL DEFAULT 0,
  next_attempt_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  lease_until TIMESTAMPTZ,
  result_payload JSONB,
  last_error TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_shop_outbox_status_next ON public.shop_outbox (status, next_attempt_at);

CREATE TABLE IF NOT EXISTS public.shop_checkpoints (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  domain TEXT NOT NULL UNIQUE,
  cursor_value TEXT,
  last_synced_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.shop_errors (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  domain TEXT NOT NULL,
  error_code TEXT,
  message TEXT NOT NULL,
  correlation_id TEXT,
  context JSONB,
  resolved BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.shop_audit (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  actor TEXT NOT NULL,
  origin TEXT NOT NULL,
  action TEXT NOT NULL,
  shop_order_id UUID REFERENCES public.shop_orders(id) ON DELETE SET NULL,
  correlation_id TEXT,
  details JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_shop_audit_order_date ON public.shop_audit (shop_order_id, created_at DESC);
