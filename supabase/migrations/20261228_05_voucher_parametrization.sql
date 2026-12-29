-- ============================================================================
-- Parametrización de Comprobantes Contables (PUC Colombia + NIIF)
-- Reversible: DROP TABLE IF EXISTS accounting_voucher_rules, accounting_voucher_types;
-- ============================================================================

CREATE TABLE IF NOT EXISTS accounting_voucher_types (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  code VARCHAR(20) NOT NULL,
  name VARCHAR(120) NOT NULL,
  description TEXT,
  document_type_id UUID REFERENCES document_types(id) ON DELETE SET NULL,
  blocked_prefixes TEXT[] NOT NULL DEFAULT '{}',
  required_fields TEXT[] NOT NULL DEFAULT '{}',
  siigo_document_type VARCHAR(20),
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (company_id, code)
);

CREATE TABLE IF NOT EXISTS accounting_voucher_rules (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  voucher_type_id UUID NOT NULL REFERENCES accounting_voucher_types(id) ON DELETE CASCADE,
  line_order INT NOT NULL DEFAULT 1,
  role_label VARCHAR(120) NOT NULL,
  account_prefix VARCHAR(20) NOT NULL,
  allowed_side VARCHAR(10) NOT NULL CHECK (allowed_side IN ('DEBIT', 'CREDIT', 'BOTH')),
  is_required BOOLEAN NOT NULL DEFAULT false,
  default_description TEXT,
  UNIQUE (voucher_type_id, line_order, account_prefix)
);

-- Asegurar document_types base por empresa
INSERT INTO document_types (company_id, code, name, category, prefix, next_number, requires_approval, is_active)
SELECT c.id, v.code, v.name, v.category, v.prefix, 1, false, true
FROM companies c
CROSS JOIN (
  VALUES
    ('FV', 'Factura de Venta', 'diario', 'FV'),
    ('FC', 'Factura de Compra / Causación', 'diario', 'FC'),
    ('NC', 'Nota Crédito', 'diario', 'NC'),
    ('ND', 'Nota Débito', 'diario', 'ND'),
    ('NM', 'Nómina y Provisiones', 'diario', 'NM'),
    ('AJ-NIIF', 'Ajustes y Depreciaciones NIIF', 'ajuste', 'AJ')
) AS v(code, name, category, prefix)
ON CONFLICT (company_id, code) DO NOTHING;

-- Seed idempotente de accounting_voucher_types
INSERT INTO accounting_voucher_types (company_id, code, name, description, document_type_id, blocked_prefixes, required_fields, siigo_document_type)
SELECT
  c.id,
  t.code,
  t.name,
  t.description,
  dt.id,
  t.blocked_prefixes,
  t.required_fields,
  t.siigo_document_type
FROM companies c
CROSS JOIN (
  VALUES
    ('FV', 'Factura de Venta', 'Causación de venta de mercancía/servicios, IVA generado, retenciones y costo de ventas', ARRAY['2205','2335']::TEXT[], ARRAY['third_party_id','tax_base']::TEXT[], 'FV'),
    ('FC', 'Factura de Compra / Causación', 'Causación de compras o gastos a crédito sin salida directa de caja/banco', ARRAY['1105','1110']::TEXT[], ARRAY['third_party_id','tax_base']::TEXT[], 'FC'),
    ('CI', 'Comprobante de Ingreso', 'Recaudos de cartera, anticipos de clientes o ingresos a caja/banco', ARRAY[]::TEXT[], ARRAY['third_party_id']::TEXT[], 'RC'),
    ('CE', 'Comprobante de Egreso', 'Pagos a proveedores, acreedores y retenciones desde banco o caja', ARRAY[]::TEXT[], ARRAY['third_party_id']::TEXT[], 'RP'),
    ('NC', 'Nota Crédito', 'Devoluciones en venta/compra y reversión proporcional de IVA y retenciones', ARRAY[]::TEXT[], ARRAY['third_party_id','reference_document']::TEXT[], 'NC'),
    ('ND', 'Nota Débito', 'Ajustes o cargos adicionales con referencia a documento origen', ARRAY[]::TEXT[], ARRAY['third_party_id','reference_document']::TEXT[], 'ND'),
    ('NM', 'Nómina y Provisiones', 'Causación de nómina, aportes parafiscales, seguridad social y prestaciones', ARRAY[]::TEXT[], ARRAY['cost_center_id']::TEXT[], 'NM'),
    ('AJ-NIIF', 'Ajustes y Depreciaciones NIIF', 'Depreciación, deterioro de cartera, diferidos y diferencia en cambio', ARRAY['1105','1110']::TEXT[], ARRAY[]::TEXT[], 'CC')
) AS t(code, name, description, blocked_prefixes, required_fields, siigo_document_type)
LEFT JOIN document_types dt ON dt.company_id = c.id AND dt.code = t.code
ON CONFLICT (company_id, code) DO UPDATE SET
  name = EXCLUDED.name,
  description = EXCLUDED.description,
  document_type_id = COALESCE(accounting_voucher_types.document_type_id, EXCLUDED.document_type_id),
  blocked_prefixes = EXCLUDED.blocked_prefixes,
  required_fields = EXCLUDED.required_fields,
  siigo_document_type = EXCLUDED.siigo_document_type;

-- Seed idempotente de accounting_voucher_rules
INSERT INTO accounting_voucher_rules (voucher_type_id, line_order, role_label, account_prefix, allowed_side, is_required, default_description)
SELECT vt.id, r.line_order, r.role_label, r.account_prefix, r.allowed_side, r.is_required, r.default_description
FROM accounting_voucher_types vt
JOIN (
  VALUES
    -- FV
    ('FV', 1, 'Clientes Nacionales', '130505', 'DEBIT', true, 'Cuenta por cobrar cliente'),
    ('FV', 2, 'Anticipo ReteFuente', '135515', 'DEBIT', false, 'Anticipo retención en la fuente'),
    ('FV', 3, 'Anticipo ReteIVA', '135517', 'DEBIT', false, 'Anticipo IVA retenido'),
    ('FV', 4, 'Anticipo ReteICA', '135518', 'DEBIT', false, 'Anticipo ICA retenido'),
    ('FV', 5, 'Ingresos Comercio / Servicios', '4135', 'CREDIT', true, 'Ingreso por venta'),
    ('FV', 6, 'IVA Generado', '240805', 'CREDIT', false, 'IVA generado en ventas'),
    ('FV', 7, 'Costo de Ventas', '6135', 'DEBIT', false, 'Costo de mercancía vendida'),
    ('FV', 8, 'Inventarios', '1435', 'CREDIT', false, 'Salida de inventario'),
    -- FC
    ('FC', 1, 'Inventario / Gasto Admin / Gasto Ventas', '1435', 'DEBIT', true, 'Compra de mercancía o gasto'),
    ('FC', 2, 'Gastos Administrativos', '51', 'DEBIT', false, 'Gasto administrativo'),
    ('FC', 3, 'Gastos de Ventas', '52', 'DEBIT', false, 'Gasto de ventas'),
    ('FC', 4, 'IVA Descontable', '240810', 'DEBIT', false, 'IVA descontable en compras'),
    ('FC', 5, 'ReteFuente por Pagar', '2365', 'CREDIT', false, 'Retención en la fuente practicada'),
    ('FC', 6, 'ReteIVA por Pagar', '236705', 'CREDIT', false, 'IVA retenido por pagar'),
    ('FC', 7, 'ReteICA por Pagar', '236805', 'CREDIT', false, 'ICA retenido por pagar'),
    ('FC', 8, 'Proveedores / Costos y Gastos por Pagar', '220505', 'CREDIT', true, 'Cuenta por pagar proveedor'),
    -- CI
    ('CI', 1, 'Caja / Bancos', '111005', 'DEBIT', true, 'Ingreso a banco o caja'),
    ('CI', 2, 'Caja General', '110505', 'DEBIT', false, 'Ingreso a caja general'),
    ('CI', 3, 'Descuentos Condicionados', '530535', 'DEBIT', false, 'Descuento por pronto pago'),
    ('CI', 4, 'Clientes Nacionales', '130505', 'CREDIT', true, 'Abono a cartera de cliente'),
    ('CI', 5, 'Anticipos de Clientes', '280505', 'CREDIT', false, 'Anticipo recibido de cliente'),
    -- CE
    ('CE', 1, 'Proveedores / Acreedores', '220505', 'DEBIT', true, 'Pago a proveedor'),
    ('CE', 2, 'Costos y Gastos por Pagar', '2335', 'DEBIT', false, 'Pago de obligación'),
    ('CE', 3, 'Retenciones por Pagar', '2365', 'DEBIT', false, 'Pago de retenciones'),
    ('CE', 4, 'Bancos / Caja', '111005', 'CREDIT', true, 'Salida de banco o caja'),
    -- NC
    ('NC', 1, 'Devolución en Ventas', '417505', 'DEBIT', true, 'Devolución en ventas'),
    ('NC', 2, 'IVA Descontable Devoluciones', '240820', 'DEBIT', false, 'Reversión IVA en devolución'),
    ('NC', 3, 'Clientes Nacionales', '130505', 'CREDIT', true, 'Disminución de cartera'),
    -- ND
    ('ND', 1, 'Clientes / Proveedores', '130505', 'DEBIT', true, 'Cargo adicional'),
    ('ND', 2, 'Otros Ingresos / Ajustes', '4295', 'CREDIT', true, 'Contrapartida nota débito'),
    -- NM
    ('NM', 1, 'Gastos de Personal', '5105', 'DEBIT', true, 'Salarios y prestaciones'),
    ('NM', 2, 'Salarios por Pagar', '250505', 'CREDIT', true, 'Neto a pagar nómina'),
    ('NM', 3, 'Aportes EPS / ARL / Parafiscales', '2370', 'CREDIT', false, 'Aportes seguridad social'),
    ('NM', 4, 'Fondos de Pensión / Cesantías', '238030', 'CREDIT', false, 'Aportes pensión y cesantías'),
    ('NM', 5, 'Provisiones Laborales', '2510', 'CREDIT', false, 'Provisión prestaciones'),
    -- AJ-NIIF
    ('AJ-NIIF', 1, 'Gasto Depreciación', '5160', 'DEBIT', true, 'Depreciación del período'),
    ('AJ-NIIF', 2, 'Depreciación Acumulada', '1592', 'CREDIT', true, 'Depreciación acumulada'),
    ('AJ-NIIF', 3, 'Provisión Cartera', '139905', 'BOTH', false, 'Deterioro de cartera'),
    ('AJ-NIIF', 4, 'Diferencia en Cambio (Ingreso/Gasto)', '421020', 'BOTH', false, 'Ajuste diferencia en cambio')
) AS r(voucher_code, line_order, role_label, account_prefix, allowed_side, is_required, default_description)
ON vt.code = r.voucher_code
ON CONFLICT (voucher_type_id, line_order, account_prefix) DO NOTHING;
