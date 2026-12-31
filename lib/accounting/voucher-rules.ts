import { CreateVoucherInput } from './types';

export type AllowedSide = 'DEBIT' | 'CREDIT' | 'BOTH';

export interface VoucherRuleLine {
  lineOrder: number;
  roleLabel: string;
  accountPrefix: string;
  allowedSide: AllowedSide;
  isRequired: boolean;
  defaultDescription: string;
}

export interface VoucherTypeParam {
  code: string;
  name: string;
  description: string;
  blockedPrefixes: string[];
  requiredFields: Array<'third_party_id' | 'cost_center_id' | 'tax_base' | 'reference_document'>;
  siigoDocumentType: string;
  rules: VoucherRuleLine[];
}

export const VOUCHER_TYPE_PARAMS: Record<string, VoucherTypeParam> = {
  RC: {
    code: 'RC',
    name: 'Recibo de Caja',
    description: 'Registro vertical de recaudos en efectivo, transferencias, abonos a cartera o anticipos de clientes',
    blockedPrefixes: [],
    requiredFields: ['third_party_id'],
    siigoDocumentType: 'RC',
    rules: [
      { lineOrder: 1, roleLabel: 'Caja General / Bancos', accountPrefix: '111005', allowedSide: 'DEBIT', isRequired: true, defaultDescription: 'Ingreso de dinero a banco o caja' },
      { lineOrder: 2, roleLabel: 'Clientes Nacionales', accountPrefix: '130505', allowedSide: 'CREDIT', isRequired: true, defaultDescription: 'Abono a factura / cartera cliente' },
      { lineOrder: 3, roleLabel: 'Anticipos de Clientes', accountPrefix: '280505', allowedSide: 'CREDIT', isRequired: false, defaultDescription: 'Anticipo recibido de cliente' },
      { lineOrder: 4, roleLabel: 'Descuentos Condicionados', accountPrefix: '530535', allowedSide: 'DEBIT', isRequired: false, defaultDescription: 'Descuento por pronto pago' },
    ],
  },
  AP: {
    code: 'AP',
    name: 'Comprobante de Apertura',
    description: 'Carga de saldos iniciales de Activos, Pasivos, Patrimonio y cuenta puente 99999999',
    blockedPrefixes: [],
    requiredFields: [],
    siigoDocumentType: 'CC',
    rules: [
      { lineOrder: 1, roleLabel: 'Caja / Bancos (Saldo Inicial)', accountPrefix: '111005', allowedSide: 'DEBIT', isRequired: false, defaultDescription: 'Saldo inicial bancos' },
      { lineOrder: 2, roleLabel: 'Clientes Nacionales (Saldo Inicial)', accountPrefix: '130505', allowedSide: 'DEBIT', isRequired: false, defaultDescription: 'Saldo inicial cartera' },
      { lineOrder: 3, roleLabel: 'Inventarios (Saldo Inicial)', accountPrefix: '1435', allowedSide: 'DEBIT', isRequired: false, defaultDescription: 'Saldo inicial inventario' },
      { lineOrder: 4, roleLabel: 'Proveedores (Saldo Inicial)', accountPrefix: '220505', allowedSide: 'CREDIT', isRequired: false, defaultDescription: 'Saldo inicial proveedores' },
      { lineOrder: 5, roleLabel: 'Capital / Patrimonio', accountPrefix: '310505', allowedSide: 'CREDIT', isRequired: false, defaultDescription: 'Saldo inicial patrimonio' },
      { lineOrder: 6, roleLabel: 'Saldos Iniciales por Conciliar', accountPrefix: '99999999', allowedSide: 'BOTH', isRequired: false, defaultDescription: 'Cuenta puente saldos iniciales' },
    ],
  },
  FV: {
    code: 'FV',
    name: 'Factura de Venta',
    description: 'Causación de venta de mercancía/servicios, IVA generado, retenciones y costo de ventas',
    blockedPrefixes: ['2205', '2335'],
    requiredFields: ['third_party_id', 'tax_base'],
    siigoDocumentType: 'FV',
    rules: [
      { lineOrder: 1, roleLabel: 'Clientes Nacionales', accountPrefix: '130505', allowedSide: 'DEBIT', isRequired: true, defaultDescription: 'Cuenta por cobrar cliente' },
      { lineOrder: 2, roleLabel: 'Anticipo ReteFuente', accountPrefix: '135515', allowedSide: 'DEBIT', isRequired: false, defaultDescription: 'Anticipo retención en la fuente' },
      { lineOrder: 3, roleLabel: 'Anticipo ReteIVA', accountPrefix: '135517', allowedSide: 'DEBIT', isRequired: false, defaultDescription: 'Anticipo IVA retenido' },
      { lineOrder: 4, roleLabel: 'Anticipo ReteICA', accountPrefix: '135518', allowedSide: 'DEBIT', isRequired: false, defaultDescription: 'Anticipo ICA retenido' },
      { lineOrder: 5, roleLabel: 'Ingresos Comercio / Servicios', accountPrefix: '4135', allowedSide: 'CREDIT', isRequired: true, defaultDescription: 'Ingreso por venta' },
      { lineOrder: 6, roleLabel: 'IVA Generado', accountPrefix: '240805', allowedSide: 'CREDIT', isRequired: false, defaultDescription: 'IVA generado en ventas' },
      { lineOrder: 7, roleLabel: 'Costo de Ventas', accountPrefix: '6135', allowedSide: 'DEBIT', isRequired: false, defaultDescription: 'Costo de mercancía vendida' },
      { lineOrder: 8, roleLabel: 'Inventarios', accountPrefix: '1435', allowedSide: 'CREDIT', isRequired: false, defaultDescription: 'Salida de inventario' },
    ],
  },
  FC: {
    code: 'FC',
    name: 'Factura de Compra / Causación',
    description: 'Causación de compras o gastos a crédito sin salida directa de caja/banco',
    blockedPrefixes: ['1105', '1110'],
    requiredFields: ['third_party_id', 'tax_base'],
    siigoDocumentType: 'FC',
    rules: [
      { lineOrder: 1, roleLabel: 'Inventarios', accountPrefix: '1435', allowedSide: 'DEBIT', isRequired: true, defaultDescription: 'Compra de mercancía o gasto' },
      { lineOrder: 2, roleLabel: 'Gastos Administrativos', accountPrefix: '51', allowedSide: 'DEBIT', isRequired: false, defaultDescription: 'Gasto administrativo' },
      { lineOrder: 3, roleLabel: 'Gastos de Ventas', accountPrefix: '52', allowedSide: 'DEBIT', isRequired: false, defaultDescription: 'Gasto de ventas' },
      { lineOrder: 4, roleLabel: 'IVA Descontable', accountPrefix: '240810', allowedSide: 'DEBIT', isRequired: false, defaultDescription: 'IVA descontable en compras' },
      { lineOrder: 5, roleLabel: 'ReteFuente por Pagar', accountPrefix: '2365', allowedSide: 'CREDIT', isRequired: false, defaultDescription: 'Retención en la fuente practicada' },
      { lineOrder: 6, roleLabel: 'ReteIVA por Pagar', accountPrefix: '236705', allowedSide: 'CREDIT', isRequired: false, defaultDescription: 'IVA retenido por pagar' },
      { lineOrder: 7, roleLabel: 'ReteICA por Pagar', accountPrefix: '236805', allowedSide: 'CREDIT', isRequired: false, defaultDescription: 'ICA retenido por pagar' },
      { lineOrder: 8, roleLabel: 'Proveedores Nacionales', accountPrefix: '220505', allowedSide: 'CREDIT', isRequired: true, defaultDescription: 'Cuenta por pagar proveedor' },
    ],
  },
  CI: {
    code: 'CI',
    name: 'Comprobante de Ingreso',
    description: 'Recaudos de cartera, anticipos de clientes o ingresos a caja/banco',
    blockedPrefixes: [],
    requiredFields: ['third_party_id'],
    siigoDocumentType: 'RC',
    rules: [
      { lineOrder: 1, roleLabel: 'Bancos Moneda Nacional', accountPrefix: '111005', allowedSide: 'DEBIT', isRequired: true, defaultDescription: 'Ingreso a banco' },
      { lineOrder: 2, roleLabel: 'Caja General', accountPrefix: '110505', allowedSide: 'DEBIT', isRequired: false, defaultDescription: 'Ingreso a caja general' },
      { lineOrder: 3, roleLabel: 'Descuentos Condicionados', accountPrefix: '530535', allowedSide: 'DEBIT', isRequired: false, defaultDescription: 'Descuento por pronto pago' },
      { lineOrder: 4, roleLabel: 'Clientes Nacionales', accountPrefix: '130505', allowedSide: 'CREDIT', isRequired: true, defaultDescription: 'Abono a cartera de cliente' },
      { lineOrder: 5, roleLabel: 'Anticipos de Clientes', accountPrefix: '280505', allowedSide: 'CREDIT', isRequired: false, defaultDescription: 'Anticipo recibido de cliente' },
    ],
  },
  CE: {
    code: 'CE',
    name: 'Comprobante de Egreso',
    description: 'Pagos a proveedores, acreedores y retenciones desde banco o caja',
    blockedPrefixes: [],
    requiredFields: ['third_party_id'],
    siigoDocumentType: 'RP',
    rules: [
      { lineOrder: 1, roleLabel: 'Proveedores Nacionales', accountPrefix: '220505', allowedSide: 'DEBIT', isRequired: true, defaultDescription: 'Pago a proveedor' },
      { lineOrder: 2, roleLabel: 'Costos y Gastos por Pagar', accountPrefix: '2335', allowedSide: 'DEBIT', isRequired: false, defaultDescription: 'Pago de obligación' },
      { lineOrder: 3, roleLabel: 'Retenciones por Pagar', accountPrefix: '2365', allowedSide: 'DEBIT', isRequired: false, defaultDescription: 'Pago de retenciones' },
      { lineOrder: 4, roleLabel: 'Bancos Moneda Nacional', accountPrefix: '111005', allowedSide: 'CREDIT', isRequired: true, defaultDescription: 'Salida de banco o caja' },
    ],
  },
  NC: {
    code: 'NC',
    name: 'Nota Crédito',
    description: 'Devoluciones en venta/compra y reversión proporcional de IVA y retenciones',
    blockedPrefixes: [],
    requiredFields: ['third_party_id', 'reference_document'],
    siigoDocumentType: 'NC',
    rules: [
      { lineOrder: 1, roleLabel: 'Devolución en Ventas', accountPrefix: '417505', allowedSide: 'DEBIT', isRequired: true, defaultDescription: 'Devolución en ventas' },
      { lineOrder: 2, roleLabel: 'IVA Descontable Devoluciones', accountPrefix: '240820', allowedSide: 'DEBIT', isRequired: false, defaultDescription: 'Reversión IVA en devolución' },
      { lineOrder: 3, roleLabel: 'Clientes Nacionales', accountPrefix: '130505', allowedSide: 'CREDIT', isRequired: true, defaultDescription: 'Disminución de cartera' },
    ],
  },
  ND: {
    code: 'ND',
    name: 'Nota Débito',
    description: 'Ajustes o cargos adicionales con referencia a documento origen',
    blockedPrefixes: [],
    requiredFields: ['third_party_id', 'reference_document'],
    siigoDocumentType: 'ND',
    rules: [
      { lineOrder: 1, roleLabel: 'Clientes Nacionales', accountPrefix: '130505', allowedSide: 'DEBIT', isRequired: true, defaultDescription: 'Cargo adicional' },
      { lineOrder: 2, roleLabel: 'Otros Ingresos / Ajustes', accountPrefix: '4295', allowedSide: 'CREDIT', isRequired: true, defaultDescription: 'Contrapartida nota débito' },
    ],
  },
  NM: {
    code: 'NM',
    name: 'Nómina y Provisiones',
    description: 'Causación de nómina, aportes parafiscales, seguridad social y prestaciones',
    blockedPrefixes: [],
    requiredFields: ['cost_center_id'],
    siigoDocumentType: 'NM',
    rules: [
      { lineOrder: 1, roleLabel: 'Gastos de Personal', accountPrefix: '5105', allowedSide: 'DEBIT', isRequired: true, defaultDescription: 'Salarios y prestaciones' },
      { lineOrder: 2, roleLabel: 'Salarios por Pagar', accountPrefix: '250505', allowedSide: 'CREDIT', isRequired: true, defaultDescription: 'Neto a pagar nómina' },
      { lineOrder: 3, roleLabel: 'Aportes EPS / ARL / Parafiscales', accountPrefix: '2370', allowedSide: 'CREDIT', isRequired: false, defaultDescription: 'Aportes seguridad social' },
      { lineOrder: 4, roleLabel: 'Fondos de Pensión / Cesantías', accountPrefix: '238030', allowedSide: 'CREDIT', isRequired: false, defaultDescription: 'Aportes pensión y cesantías' },
      { lineOrder: 5, roleLabel: 'Provisiones Laborales', accountPrefix: '2510', allowedSide: 'CREDIT', isRequired: false, defaultDescription: 'Provisión prestaciones' },
    ],
  },
  'AJ-NIIF': {
    code: 'AJ-NIIF',
    name: 'Ajustes y Depreciaciones NIIF',
    description: 'Depreciación, deterioro de cartera, diferidos y diferencia en cambio',
    blockedPrefixes: ['1105', '1110'],
    requiredFields: [],
    siigoDocumentType: 'CC',
    rules: [
      { lineOrder: 1, roleLabel: 'Gasto Depreciación', accountPrefix: '5160', allowedSide: 'DEBIT', isRequired: true, defaultDescription: 'Depreciación del período' },
      { lineOrder: 2, roleLabel: 'Depreciación Acumulada', accountPrefix: '1592', allowedSide: 'CREDIT', isRequired: true, defaultDescription: 'Depreciación acumulada' },
      { lineOrder: 3, roleLabel: 'Provisión Cartera', accountPrefix: '139905', allowedSide: 'BOTH', isRequired: false, defaultDescription: 'Deterioro de cartera' },
      { lineOrder: 4, roleLabel: 'Diferencia en Cambio', accountPrefix: '421020', allowedSide: 'BOTH', isRequired: false, defaultDescription: 'Ajuste diferencia en cambio' },
    ],
  },
};

export function mapVoucherToSiigoDocumentType(voucherCode: string): string {
  const param = VOUCHER_TYPE_PARAMS[voucherCode.toUpperCase()];
  return param ? param.siigoDocumentType : 'CC';
}

export interface TaxCalculationInput {
  taxBase: number;
  ivaRate?: number;
  reteFuenteRate?: number;
  reteIvaRate?: number;
  reteIcaPerMil?: number;
}

export interface TaxCalculationResult {
  taxBase: number;
  iva: number;
  reteFuente: number;
  reteIva: number;
  reteIca: number;
  netPayable: number;
}

export function calculateTaxesFromBase(input: TaxCalculationInput): TaxCalculationResult {
  const base = Math.max(0, Number(input.taxBase || 0));
  const iva = Math.round(base * ((input.ivaRate ?? 19) / 100));
  const reteFuente = Math.round(base * ((input.reteFuenteRate ?? 0) / 100));
  const reteIva = Math.round(iva * ((input.reteIvaRate ?? 0) / 100));
  const reteIca = Math.round(base * ((input.reteIcaPerMil ?? 0) / 1000));
  const netPayable = base + iva - reteFuente - reteIva - reteIca;
  return { taxBase: base, iva, reteFuente, reteIva, reteIca, netPayable };
}

export function validateVoucherAgainstRules(
  voucherCode: string,
  input: CreateVoucherInput,
  accountCodesById: Record<string, string>
): string[] {
  const errors: string[] = [];
  const param = VOUCHER_TYPE_PARAMS[voucherCode.toUpperCase()];

  if (!input.lines || input.lines.length < 2) {
    errors.push('El comprobante debe tener al menos 2 líneas de asiento.');
  }

  let totalDebit = 0;
  let totalCredit = 0;

  for (let i = 0; i < (input.lines || []).length; i++) {
    const line = input.lines[i];
    const d = Number(line.debit || 0);
    const c = Number(line.credit || 0);

    if (d < 0 || c < 0) {
      errors.push(`Línea ${i + 1}: los valores no pueden ser negativos.`);
    }
    if (d > 0 && c > 0) {
      errors.push(`Línea ${i + 1}: una línea no puede tener Débito y Crédito simultáneamente.`);
    }
    if (d === 0 && c === 0) {
      errors.push(`Línea ${i + 1}: debe registrar un valor en Débito o en Crédito.`);
    }

    totalDebit += d;
    totalCredit += c;

    const accCode = accountCodesById[line.account_id] || '';
    if (param && accCode) {
      const blocked = param.blockedPrefixes.find((pref) => accCode.startsWith(pref));
      if (blocked) {
        errors.push(`Línea ${i + 1}: la cuenta ${accCode} (prefijo ${blocked}) no está permitida en ${param.code} (${param.name}).`);
      }
    }
  }

  if (input.auto_post && Math.abs(totalDebit - totalCredit) > 0.01) {
    errors.push(`Partida doble inválida: Débitos (${totalDebit.toLocaleString('es-CO')}) != Créditos (${totalCredit.toLocaleString('es-CO')}).`);
  }

  if (param) {
    if (param.requiredFields.includes('third_party_id') && !input.third_party_id) {
      errors.push(`El comprobante ${param.code} requiere seleccionar un tercero.`);
    }
    if (param.requiredFields.includes('reference_document') && !input.source_record_id && !input.notes) {
      errors.push(`El comprobante ${param.code} requiere referencia al documento origen (en notas o documento fuente).`);
    }
    if (param.requiredFields.includes('cost_center_id')) {
      const hasCostCenter = input.lines.some((l) => Boolean(l.cost_center_id));
      if (!hasCostCenter) {
        errors.push(`El comprobante ${param.code} requiere centro de costos en al menos una línea.`);
      }
    }
  }

  return errors;
}
