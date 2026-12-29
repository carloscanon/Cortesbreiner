import { AccountNature, AccountType } from './types';

export interface PucTemplateAccount {
  code: string;
  name: string;
  level: number;
  nature: AccountNature;
  account_type: AccountType;
  is_movement: boolean;
  requires_third_party?: boolean;
  requires_cost_center?: boolean;
  is_bank_account?: boolean;
  is_cash_account?: boolean;
  is_tax_account?: boolean;
  is_inventory_account?: boolean;
  is_cost_account?: boolean;
  is_revenue_account?: boolean;
  is_expense_account?: boolean;
  is_equity_account?: boolean;
  niif_category?: string;
}

export const COLOMBIA_BASE_PUC: PucTemplateAccount[] = [
  // CLASE 1: ACTIVO
  { code: '1', name: 'ACTIVO', level: 1, nature: 'D', account_type: 'activo', is_movement: false },
  { code: '11', name: 'EFECTIVO Y EQUIVALENTES DE EFECTIVO', level: 2, nature: 'D', account_type: 'activo', is_movement: false },
  { code: '1105', name: 'CAJA', level: 3, nature: 'D', account_type: 'activo', is_movement: false },
  { code: '110505', name: 'Caja general', level: 4, nature: 'D', account_type: 'activo', is_movement: true, is_cash_account: true, niif_category: 'EFECTIVO_EQUIVALENTES' },
  { code: '110510', name: 'Cajas menores', level: 4, nature: 'D', account_type: 'activo', is_movement: true, is_cash_account: true, requires_third_party: true, niif_category: 'EFECTIVO_EQUIVALENTES' },
  { code: '1110', name: 'BANCOS', level: 3, nature: 'D', account_type: 'activo', is_movement: false },
  { code: '111005', name: 'Bancos moneda nacional', level: 4, nature: 'D', account_type: 'activo', is_movement: true, is_bank_account: true, niif_category: 'EFECTIVO_EQUIVALENTES' },
  { code: '13', name: 'DEUDORES COMERCIALES Y OTRAS CUENTAS POR COBRAR', level: 2, nature: 'D', account_type: 'activo', is_movement: false },
  { code: '1305', name: 'CLIENTES', level: 3, nature: 'D', account_type: 'activo', is_movement: false },
  { code: '130505', name: 'Clientes nacionales', level: 4, nature: 'D', account_type: 'activo', is_movement: true, requires_third_party: true, niif_category: 'CXC_COMERCIALES' },
  { code: '1355', name: 'ANTICIPO DE IMPUESTOS Y CONTRIBUCIONES', level: 3, nature: 'D', account_type: 'activo', is_movement: false },
  { code: '135515', name: 'Retención en la fuente a favor', level: 4, nature: 'D', account_type: 'activo', is_movement: true, requires_third_party: true, is_tax_account: true, niif_category: 'ACTIVOS_IMPUESTOS_CORRIENTES' },
  { code: '135517', name: 'Impuesto a las ventas retenido (ReteIVA)', level: 4, nature: 'D', account_type: 'activo', is_movement: true, requires_third_party: true, is_tax_account: true, niif_category: 'ACTIVOS_IMPUESTOS_CORRIENTES' },
  { code: '135518', name: 'Impuesto de industria y comercio retenido (ReteICA)', level: 4, nature: 'D', account_type: 'activo', is_movement: true, requires_third_party: true, is_tax_account: true, niif_category: 'ACTIVOS_IMPUESTOS_CORRIENTES' },
  { code: '14', name: 'INVENTARIOS', level: 2, nature: 'D', account_type: 'activo', is_movement: false },
  { code: '1405', name: 'MATERIAS PRIMAS', level: 3, nature: 'D', account_type: 'activo', is_movement: false },
  { code: '140505', name: 'Telas e insumos textiles', level: 4, nature: 'D', account_type: 'activo', is_movement: true, is_inventory_account: true, niif_category: 'INVENTARIOS' },
  { code: '1410', name: 'PRODUCTOS EN PROCESO', level: 3, nature: 'D', account_type: 'activo', is_movement: false },
  { code: '141005', name: 'Órdenes de producción en proceso', level: 4, nature: 'D', account_type: 'activo', is_movement: true, is_inventory_account: true, requires_cost_center: true, niif_category: 'INVENTARIOS' },
  { code: '1430', name: 'PRODUCTOS TERMINADOS', level: 3, nature: 'D', account_type: 'activo', is_movement: false },
  { code: '143005', name: 'Prendas terminadas', level: 4, nature: 'D', account_type: 'activo', is_movement: true, is_inventory_account: true, niif_category: 'INVENTARIOS' },
  { code: '1435', name: 'MERCANCÍAS NO FABRICADAS POR LA EMPRESA', level: 3, nature: 'D', account_type: 'activo', is_movement: false },
  { code: '143505', name: 'Mercancías disponibles para la venta', level: 4, nature: 'D', account_type: 'activo', is_movement: true, is_inventory_account: true, niif_category: 'INVENTARIOS' },
  { code: '15', name: 'PROPIEDADES, PLANTA Y EQUIPO', level: 2, nature: 'D', account_type: 'activo', is_movement: false },
  { code: '1520', name: 'MAQUINARIA Y EQUIPO', level: 3, nature: 'D', account_type: 'activo', is_movement: false },
  { code: '152005', name: 'Maquinaria de confección y corte', level: 4, nature: 'D', account_type: 'activo', is_movement: true, niif_category: 'PPE' },
  { code: '1592', name: 'DEPRECIACIÓN ACUMULADA', level: 3, nature: 'C', account_type: 'activo', is_movement: false },
  { code: '159210', name: 'Depreciación acumulada maquinaria y equipo', level: 4, nature: 'C', account_type: 'activo', is_movement: true, niif_category: 'PPE' },

  // CLASE 2: PASIVO
  { code: '2', name: 'PASIVO', level: 1, nature: 'C', account_type: 'pasivo', is_movement: false },
  { code: '22', name: 'PROVEEDORES', level: 2, nature: 'C', account_type: 'pasivo', is_movement: false },
  { code: '2205', name: 'PROVEEDORES NACIONALES', level: 3, nature: 'C', account_type: 'pasivo', is_movement: false },
  { code: '220505', name: 'Proveedores nacionales', level: 4, nature: 'C', account_type: 'pasivo', is_movement: true, requires_third_party: true, niif_category: 'CXP_COMERCIALES' },
  { code: '23', name: 'CUENTAS POR PAGAR', level: 2, nature: 'C', account_type: 'pasivo', is_movement: false },
  { code: '2335', name: 'COSTOS Y GASTOS POR PAGAR', level: 3, nature: 'C', account_type: 'pasivo', is_movement: false },
  { code: '233525', name: 'Honorarios por pagar', level: 4, nature: 'C', account_type: 'pasivo', is_movement: true, requires_third_party: true, niif_category: 'OTRAS_CXP' },
  { code: '233550', name: 'Servicios públicos por pagar', level: 4, nature: 'C', account_type: 'pasivo', is_movement: true, requires_third_party: true, niif_category: 'OTRAS_CXP' },
  { code: '2365', name: 'RETENCIÓN EN LA FUENTE POR PAGAR', level: 3, nature: 'C', account_type: 'pasivo', is_movement: false },
  { code: '236515', name: 'Retención por honorarios', level: 4, nature: 'C', account_type: 'pasivo', is_movement: true, requires_third_party: true, is_tax_account: true, niif_category: 'PASIVOS_IMPUESTOS_CORRIENTES' },
  { code: '236525', name: 'Retención por servicios', level: 4, nature: 'C', account_type: 'pasivo', is_movement: true, requires_third_party: true, is_tax_account: true, niif_category: 'PASIVOS_IMPUESTOS_CORRIENTES' },
  { code: '236540', name: 'Retención por compras', level: 4, nature: 'C', account_type: 'pasivo', is_movement: true, requires_third_party: true, is_tax_account: true, niif_category: 'PASIVOS_IMPUESTOS_CORRIENTES' },
  { code: '2367', name: 'IMPUESTO A LAS VENTAS RETENIDO (RETEIVA)', level: 3, nature: 'C', account_type: 'pasivo', is_movement: false },
  { code: '236705', name: 'ReteIVA por pagar', level: 4, nature: 'C', account_type: 'pasivo', is_movement: true, requires_third_party: true, is_tax_account: true, niif_category: 'PASIVOS_IMPUESTOS_CORRIENTES' },
  { code: '2368', name: 'IMPUESTO DE INDUSTRIA Y COMERCIO RETENIDO', level: 3, nature: 'C', account_type: 'pasivo', is_movement: false },
  { code: '236805', name: 'ReteICA por pagar', level: 4, nature: 'C', account_type: 'pasivo', is_movement: true, requires_third_party: true, is_tax_account: true, niif_category: 'PASIVOS_IMPUESTOS_CORRIENTES' },
  { code: '24', name: 'IMPUESTOS, GRAVÁMENES Y TASAS', level: 2, nature: 'C', account_type: 'pasivo', is_movement: false },
  { code: '2408', name: 'IMPUESTO SOBRE LAS VENTAS POR PAGAR (IVA)', level: 3, nature: 'C', account_type: 'pasivo', is_movement: false },
  { code: '240805', name: 'IVA generado en ventas', level: 4, nature: 'C', account_type: 'pasivo', is_movement: true, is_tax_account: true, niif_category: 'PASIVOS_IMPUESTOS_CORRIENTES' },
  { code: '240810', name: 'IVA descontable en compras', level: 4, nature: 'D', account_type: 'pasivo', is_movement: true, is_tax_account: true, niif_category: 'PASIVOS_IMPUESTOS_CORRIENTES' },
  { code: '25', name: 'OBLIGACIONES LABORALES', level: 2, nature: 'C', account_type: 'pasivo', is_movement: false },
  { code: '2505', name: 'SALARIOS POR PAGAR', level: 3, nature: 'C', account_type: 'pasivo', is_movement: false },
  { code: '250505', name: 'Salarios por pagar', level: 4, nature: 'C', account_type: 'pasivo', is_movement: true, requires_third_party: true, niif_category: 'BENEFICIOS_EMPLEADOS' },

  // CLASE 3: PATRIMONIO
  { code: '3', name: 'PATRIMONIO', level: 1, nature: 'C', account_type: 'patrimonio', is_movement: false },
  { code: '31', name: 'CAPITAL SOCIAL', level: 2, nature: 'C', account_type: 'patrimonio', is_movement: false },
  { code: '3115', name: 'APORTES SOCIALES', level: 3, nature: 'C', account_type: 'patrimonio', is_movement: false },
  { code: '311505', name: 'Capital suscrito y pagado', level: 4, nature: 'C', account_type: 'patrimonio', is_movement: true, requires_third_party: true, is_equity_account: true, niif_category: 'CAPITAL_EMITIDO' },
  { code: '36', name: 'RESULTADOS DEL EJERCICIO', level: 2, nature: 'C', account_type: 'patrimonio', is_movement: false },
  { code: '3605', name: 'UTILIDAD DEL EJERCICIO', level: 3, nature: 'C', account_type: 'patrimonio', is_movement: false },
  { code: '360505', name: 'Utilidad del ejercicio', level: 4, nature: 'C', account_type: 'patrimonio', is_movement: true, is_equity_account: true, niif_category: 'RESULTADOS_EJERCICIO' },

  // CLASE 4: INGRESOS
  { code: '4', name: 'INGRESOS', level: 1, nature: 'C', account_type: 'ingreso', is_movement: false },
  { code: '41', name: 'OPERACIONALES', level: 2, nature: 'C', account_type: 'ingreso', is_movement: false },
  { code: '4120', name: 'INDUSTRIAS MANUFACTURERAS', level: 3, nature: 'C', account_type: 'ingreso', is_movement: false },
  { code: '412020', name: 'Venta de prendas de vestir confeccionadas', level: 4, nature: 'C', account_type: 'ingreso', is_movement: true, is_revenue_account: true, niif_category: 'INGRESOS_ACTIVIDADES_ORDINARIAS' },
  { code: '4135', name: 'COMERCIO AL POR MAYOR Y AL POR MENOR', level: 3, nature: 'C', account_type: 'ingreso', is_movement: false },
  { code: '413524', name: 'Venta de productos textiles y prendas', level: 4, nature: 'C', account_type: 'ingreso', is_movement: true, is_revenue_account: true, niif_category: 'INGRESOS_ACTIVIDADES_ORDINARIAS' },
  { code: '4175', name: 'DEVOLUCIONES EN VENTAS (DB)', level: 3, nature: 'D', account_type: 'ingreso', is_movement: false },
  { code: '417505', name: 'Devoluciones en ventas', level: 4, nature: 'D', account_type: 'ingreso', is_movement: true, is_revenue_account: true, niif_category: 'INGRESOS_ACTIVIDADES_ORDINARIAS' },

  // CLASE 5: GASTOS
  { code: '5', name: 'GASTOS', level: 1, nature: 'D', account_type: 'gasto', is_movement: false },
  { code: '51', name: 'OPERACIONALES DE ADMINISTRACIÓN', level: 2, nature: 'D', account_type: 'gasto', is_movement: false },
  { code: '5105', name: 'GASTOS DE PERSONAL', level: 3, nature: 'D', account_type: 'gasto', is_movement: false },
  { code: '510506', name: 'Sueldos administración', level: 4, nature: 'D', account_type: 'gasto', is_movement: true, is_expense_account: true, requires_cost_center: true, niif_category: 'GASTOS_ADMINISTRACION' },
  { code: '5110', name: 'HONORARIOS', level: 3, nature: 'D', account_type: 'gasto', is_movement: false },
  { code: '511025', name: 'Asesoría contable y revisoría', level: 4, nature: 'D', account_type: 'gasto', is_movement: true, is_expense_account: true, requires_third_party: true, niif_category: 'GASTOS_ADMINISTRACION' },
  { code: '5135', name: 'SERVICIOS', level: 3, nature: 'D', account_type: 'gasto', is_movement: false },
  { code: '513525', name: 'Acueducto, energía y telecomunicaciones', level: 4, nature: 'D', account_type: 'gasto', is_movement: true, is_expense_account: true, requires_third_party: true, niif_category: 'GASTOS_ADMINISTRACION' },
  { code: '5160', name: 'DEPRECIACIONES', level: 3, nature: 'D', account_type: 'gasto', is_movement: false },
  { code: '516010', name: 'Depreciación maquinaria y equipo', level: 4, nature: 'D', account_type: 'gasto', is_movement: true, is_expense_account: true, niif_category: 'GASTOS_ADMINISTRACION' },
  { code: '52', name: 'OPERACIONALES DE VENTAS', level: 2, nature: 'D', account_type: 'gasto', is_movement: false },
  { code: '5205', name: 'GASTOS DE PERSONAL VENTAS', level: 3, nature: 'D', account_type: 'gasto', is_movement: false },
  { code: '520506', name: 'Sueldos y comisiones tiendas', level: 4, nature: 'D', account_type: 'gasto', is_movement: true, is_expense_account: true, requires_cost_center: true, niif_category: 'GASTOS_VENTAS' },
  { code: '53', name: 'NO OPERACIONALES', level: 2, nature: 'D', account_type: 'gasto', is_movement: false },
  { code: '5305', name: 'FINANCIEROS', level: 3, nature: 'D', account_type: 'gasto', is_movement: false },
  { code: '530505', name: 'Gastos bancarios y GMF (4x1000)', level: 4, nature: 'D', account_type: 'gasto', is_movement: true, is_expense_account: true, niif_category: 'COSTOS_FINANCIEROS' },

  // CLASE 6: COSTOS DE VENTAS
  { code: '6', name: 'COSTOS DE VENTAS', level: 1, nature: 'D', account_type: 'costo_venta', is_movement: false },
  { code: '61', name: 'COSTO DE VENTAS Y DE PRESTACIÓN DE SERVICIOS', level: 2, nature: 'D', account_type: 'costo_venta', is_movement: false },
  { code: '6120', name: 'INDUSTRIAS MANUFACTURERAS', level: 3, nature: 'D', account_type: 'costo_venta', is_movement: false },
  { code: '612020', name: 'Costo de prendas confeccionadas vendidas', level: 4, nature: 'D', account_type: 'costo_venta', is_movement: true, is_cost_account: true, niif_category: 'COSTO_VENTAS' },
  { code: '6135', name: 'COMERCIO AL POR MAYOR Y AL POR MENOR', level: 3, nature: 'D', account_type: 'costo_venta', is_movement: false },
  { code: '613524', name: 'Costo de mercancía vendida', level: 4, nature: 'D', account_type: 'costo_venta', is_movement: true, is_cost_account: true, niif_category: 'COSTO_VENTAS' },

  // CLASE 7: COSTOS DE PRODUCCIÓN O DE OPERACIÓN
  { code: '7', name: 'COSTOS DE PRODUCCIÓN', level: 1, nature: 'D', account_type: 'costo_produccion', is_movement: false },
  { code: '71', name: 'MATERIA PRIMA', level: 2, nature: 'D', account_type: 'costo_produccion', is_movement: false },
  { code: '7105', name: 'MATERIA PRIMA DIRECTA', level: 3, nature: 'D', account_type: 'costo_produccion', is_movement: true, is_cost_account: true, requires_cost_center: true },
  { code: '72', name: 'MANO DE OBRA DIRECTA', level: 2, nature: 'D', account_type: 'costo_produccion', is_movement: false },
  { code: '7205', name: 'MANO DE OBRA CONFECCIÓN Y CORTE', level: 3, nature: 'D', account_type: 'costo_produccion', is_movement: true, is_cost_account: true, requires_cost_center: true },
  { code: '73', name: 'COSTOS INDIRECTOS DE FABRICACIÓN (CIF)', level: 2, nature: 'D', account_type: 'costo_produccion', is_movement: false },
  { code: '7305', name: 'CIF TALLERES Y PLANTA', level: 3, nature: 'D', account_type: 'costo_produccion', is_movement: true, is_cost_account: true, requires_cost_center: true },
];
