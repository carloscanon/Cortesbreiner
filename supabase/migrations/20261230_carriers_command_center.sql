-- Brainer Shop / Brainer ERP · Transportadoras Pro (Coordinadora v3.2.0)
-- Esquema relacional completo con índices y Row-Level Security (RLS)

CREATE TABLE IF NOT EXISTS public.dane_codes (
  code TEXT PRIMARY KEY,
  city_name TEXT NOT NULL,
  department TEXT,
  lat DOUBLE PRECISION NOT NULL,
  lng DOUBLE PRECISION NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO public.dane_codes (code, city_name, department, lat, lng) VALUES
  ('11001000', 'BOGOTA(CUN)', 'Bogotá D.C.', 4.60971, -74.08175),
  ('25754000', 'SOACHA(CUN)', 'Cundinamarca', 4.57937, -74.21682),
  ('25758000', 'SOPO(CUN)', 'Cundinamarca', 4.90694, -73.94083),
  ('25151000', 'CAQUEZA(CUN)', 'Cundinamarca', 4.40556, -73.94861),
  ('15299000', 'GARAGOA(BOY)', 'Boyacá', 5.08250, -73.36333),
  ('41551000', 'PITALITO(HUI)', 'Huila', 1.85371, -76.05071),
  ('05001000', 'MEDELLIN(ANT)', 'Antioquia', 6.24420, -75.58121),
  ('76001000', 'CALI(VAL)', 'Valle del Cauca', 3.45165, -76.53199),
  ('08001000', 'BARRANQUILLA(ATL)', 'Atlántico', 10.96854, -74.78132),
  ('68001000', 'BUCARAMANGA(SAN)', 'Santander', 7.12539, -73.11980)
ON CONFLICT (code) DO NOTHING;

CREATE TABLE IF NOT EXISTS public.carrier_connections (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  carrier_code TEXT NOT NULL,
  env TEXT NOT NULL CHECK (env IN ('test', 'prod')),
  nit TEXT NOT NULL,
  proceso_codigo TEXT,
  status TEXT NOT NULL DEFAULT 'connected',
  last_checked_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (carrier_code, env, nit)
);

CREATE TABLE IF NOT EXISTS public.shipments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  shop_order_id UUID REFERENCES public.shop_orders(id) ON DELETE SET NULL,
  carrier_code TEXT NOT NULL DEFAULT 'COORDINADORA',
  env TEXT NOT NULL DEFAULT 'prod' CHECK (env IN ('test', 'prod')),
  tracking_number TEXT NOT NULL UNIQUE,
  order_number TEXT,
  recipient_name TEXT,
  recipient_phone TEXT,
  recipient_address TEXT,
  origin_dane TEXT DEFAULT '11001000',
  dest_dane TEXT,
  origin_city TEXT DEFAULT 'BOGOTA(CUN)',
  dest_city TEXT,
  origin_lat DOUBLE PRECISION,
  origin_lng DOUBLE PRECISION,
  dest_lat DOUBLE PRECISION,
  dest_lng DOUBLE PRECISION,
  current_lat DOUBLE PRECISION,
  current_lng DOUBLE PRECISION,
  current_stage_id INTEGER DEFAULT 15,
  current_status TEXT NOT NULL DEFAULT 'label_created',
  weight_kg NUMERIC(10,2) DEFAULT 1,
  declared_value NUMERIC(14,2) DEFAULT 0,
  digital_guide_url TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.shipment_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  shipment_id UUID NOT NULL REFERENCES public.shipments(id) ON DELETE CASCADE,
  tracking_number TEXT NOT NULL,
  stage_id INTEGER,
  stage_name TEXT NOT NULL,
  event_date TEXT,
  event_time TEXT,
  lat DOUBLE PRECISION,
  lng DOUBLE PRECISION,
  raw_payload JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.shipment_evidence (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  shipment_id UUID NOT NULL REFERENCES public.shipments(id) ON DELETE CASCADE,
  tracking_number TEXT NOT NULL,
  evidence_type TEXT NOT NULL CHECK (evidence_type IN ('pdf', 'jpg', 'delivery_photo', 'signature')),
  file_url TEXT,
  base64_data TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.shipment_audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  shipment_id UUID REFERENCES public.shipments(id) ON DELETE SET NULL,
  tracking_number TEXT,
  actor TEXT NOT NULL,
  action TEXT NOT NULL,
  reason TEXT,
  details JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_shipments_created ON public.shipments (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_shipments_status ON public.shipments (current_status);
CREATE INDEX IF NOT EXISTS idx_shipment_events_shipment ON public.shipment_events (shipment_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_shipment_audit_tracking ON public.shipment_audit_logs (tracking_number, created_at DESC);

ALTER TABLE public.dane_codes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.carrier_connections ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.shipments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.shipment_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.shipment_evidence ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.shipment_audit_logs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "auth_read_dane_codes" ON public.dane_codes FOR SELECT TO authenticated USING (true);
CREATE POLICY "auth_read_shipments" ON public.shipments FOR SELECT TO authenticated USING (true);
CREATE POLICY "auth_read_shipment_events" ON public.shipment_events FOR SELECT TO authenticated USING (true);
CREATE POLICY "auth_read_shipment_evidence" ON public.shipment_evidence FOR SELECT TO authenticated USING (true);
CREATE POLICY "service_all_shipments" ON public.shipments FOR ALL TO service_role USING (true) WITH CHECK (true);
CREATE POLICY "service_all_shipment_events" ON public.shipment_events FOR ALL TO service_role USING (true) WITH CHECK (true);
CREATE POLICY "service_all_shipment_evidence" ON public.shipment_evidence FOR ALL TO service_role USING (true) WITH CHECK (true);
CREATE POLICY "service_all_carrier_connections" ON public.carrier_connections FOR ALL TO service_role USING (true) WITH CHECK (true);
CREATE POLICY "service_all_shipment_audit" ON public.shipment_audit_logs FOR ALL TO service_role USING (true) WITH CHECK (true);
