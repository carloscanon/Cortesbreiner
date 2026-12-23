import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://plsvbuzcjtztpidsjmua.supabase.co';
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '';

function getClient() {
  return createClient(supabaseUrl, supabaseServiceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

function isDianInvoiced(observaciones: string | null | undefined): boolean {
  if (!observaciones) return false;
  const obs = observaciones.toUpperCase();
  return (
    obs.includes('ALEGRA DIAN') ||
    obs.includes('FACTURADO ALEGRA') ||
    obs.includes('DIAN:') ||
    /\bFEA\d+/i.test(observaciones) ||
    obs.includes('STAMPED_AND_ACCEPTED')
  );
}

function extractDianInvoiceNumber(observaciones: string | null | undefined): string | null {
  if (!observaciones) return null;
  const match = observaciones.match(/(FEA\d+|FE\d+|SETT\d+)/i);
  if (match) return match[1].toUpperCase();
  const dianMatch = observaciones.match(/DIAN:\s*([A-Z0-9-]+)/i);
  return dianMatch ? dianMatch[1].toUpperCase() : null;
}

function isOnlineStore(store: { codigo?: string | null; nombre?: string | null } | null | undefined): boolean {
  if (!store) return false;
  const code = (store.codigo || '').toUpperCase();
  const name = (store.nombre || '').toLowerCase();
  return code === 'T002' || name.includes('online') || name.includes('shopify') || name.includes('web');
}

function isTestStore(store: { codigo?: string | null; nombre?: string | null } | null | undefined): boolean {
  if (!store) return false;
  const code = (store.codigo || '').toUpperCase();
  const name = (store.nombre || '').toLowerCase();
  return code === 'PRUE' || name.includes('prueba') || name.includes('test');
}

function getBogotaDateStr(isoDate: string): string {
  try {
    return new Date(isoDate).toLocaleDateString('en-CA', { timeZone: 'America/Bogota' });
  } catch {
    return isoDate.slice(0, 10);
  }
}

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const nowBogota = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Bogota' });
    const monthParam = searchParams.get('month') || nowBogota.slice(0, 7); // YYYY-MM
    const includeTest = searchParams.get('includeTest') === 'true';

    if (!/^\d{4}-\d{2}$/.test(monthParam)) {
      return NextResponse.json({ error: 'Formato de mes inválido. Use YYYY-MM.' }, { status: 400 });
    }

    const [yearStr, monStr] = monthParam.split('-');
    const year = Number(yearStr);
    const month = Number(monStr); // 1-12
    const daysInMonth = new Date(year, month, 0).getDate();

    // Expand UTC query bounds by 1 day on each side so America/Bogota (UTC-5) never misses edge sales
    const startUtc = new Date(Date.UTC(year, month - 1, 1, 0, 0, 0)).toISOString();
    const endUtc = new Date(Date.UTC(year, month, 1, 6, 0, 0)).toISOString();

    // Previous month range for MoM comparison
    const prevDate = new Date(Date.UTC(year, month - 2, 1));
    const prevYear = prevDate.getUTCFullYear();
    const prevMonth = prevDate.getUTCMonth() + 1;
    const prevMonthParam = `${prevYear}-${String(prevMonth).padStart(2, '0')}`;
    const prevStartUtc = new Date(Date.UTC(prevYear, prevMonth - 1, 1, 0, 0, 0)).toISOString();
    const prevEndUtc = new Date(Date.UTC(prevYear, prevMonth, 1, 6, 0, 0)).toISOString();

    const supabase = getClient();

    // Fetch stores
    const { data: storesData, error: storesError } = await supabase
      .from('stores')
      .select('id, codigo, nombre')
      .order('codigo', { ascending: true });

    if (storesError) throw storesError;

    const storeMap = new Map<string, { id: string; codigo: string; nombre: string; channel: 'online' | 'presencial'; isTest: boolean }>();
    for (const st of storesData || []) {
      storeMap.set(st.id, {
        id: st.id,
        codigo: st.codigo || '',
        nombre: st.nombre || 'Sin nombre',
        channel: isOnlineStore(st) ? 'online' : 'presencial',
        isTest: isTestStore(st),
      });
    }

    // Fetch all sales for the selected month in pages of 1000
    const fetchAllSales = async (fromIso: string, toIso: string) => {
      const all: any[] = [];
      let offset = 0;
      const pageSize = 1000;
      while (true) {
        const { data, error } = await supabase
          .from('pos_sales')
          .select('id, consecutive, store_id, client_name, client_document, vendedor, subtotal, descuento, impuestos, total, estado, sincronizado_erp, created_at, observaciones, concepto_venta')
          .gte('created_at', fromIso)
          .lt('created_at', toIso)
          .order('created_at', { ascending: false })
          .range(offset, offset + pageSize - 1);
        if (error) throw error;
        if (!data || data.length === 0) break;
        all.push(...data);
        if (data.length < pageSize) break;
        offset += pageSize;
      }
      return all;
    };

    const [rawMonthSales, rawPrevSales] = await Promise.all([
      fetchAllSales(startUtc, endUtc),
      fetchAllSales(prevStartUtc, prevEndUtc),
    ]);

    const normalizeSales = (rows: any[], targetMonth: string) => {
      return rows
        .map((row) => {
          const dateStr = getBogotaDateStr(row.created_at);
          if (!dateStr.startsWith(targetMonth)) return null;
          const estadoLower = String(row.estado || '').toLowerCase();
          if (estadoLower === 'anulada' || estadoLower === 'cancelada' || estadoLower === 'cancelled') {
            return null;
          }
          const store = storeMap.get(row.store_id) || {
            id: row.store_id || 'unknown',
            codigo: 'N/A',
            nombre: 'Sin Punto',
            channel: 'presencial' as const,
            isTest: false,
          };
          if (!includeTest && store.isTest) return null;

          const dian = isDianInvoiced(row.observaciones);
          const dianInvoice = dian ? extractDianInvoiceNumber(row.observaciones) : null;
          const total = Number(row.total) || 0;
          const descuento = Number(row.descuento) || 0;
          const impuestos = Number(row.impuestos) || 0;
          const subtotal = Number(row.subtotal) || total - impuestos;

          // Detect payment hint from observaciones
          let paymentHint = 'Efectivo / Otro';
          const obs = String(row.observaciones || '').toLowerCase();
          if (obs.includes('transferencia') || obs.includes('bancolombia') || obs.includes('nequi') || obs.includes('daviplata')) {
            paymentHint = 'Transferencia';
          } else if (obs.includes('tarjeta') || obs.includes('datafono') || obs.includes('bold') || obs.includes('redeban')) {
            paymentHint = 'Tarjeta / Datáfono';
          } else if (obs.includes('contraentrega') || obs.includes('sistecredito') || obs.includes('addi')) {
            paymentHint = 'Crédito / Contraentrega';
          } else if (obs.includes('efectivo')) {
            paymentHint = 'Efectivo';
          }

          return {
            id: row.id,
            consecutive: row.consecutive,
            date: dateStr,
            day: Number(dateStr.slice(8, 10)),
            created_at: row.created_at,
            store_id: store.id,
            store_code: store.codigo,
            store_name: store.nombre,
            channel: store.channel,
            client_name: row.client_name || 'Consumidor Final',
            client_document: row.client_document || '',
            vendedor: row.vendedor || 'Sin asignar',
            concepto_venta: row.concepto_venta || 'Venta Detal / Minorista',
            subtotal,
            descuento,
            impuestos,
            total,
            estado: row.estado || 'completada',
            dian,
            dian_invoice: dianInvoice,
            payment_hint: paymentHint,
            observaciones: row.observaciones || '',
          };
        })
        .filter(Boolean) as Array<{
          id: string;
          consecutive: number;
          date: string;
          day: number;
          created_at: string;
          store_id: string;
          store_code: string;
          store_name: string;
          channel: 'online' | 'presencial';
          client_name: string;
          client_document: string;
          vendedor: string;
          concepto_venta: string;
          subtotal: number;
          descuento: number;
          impuestos: number;
          total: number;
          estado: string;
          dian: boolean;
          dian_invoice: string | null;
          payment_hint: string;
          observaciones: string;
        }>;
    };

    const sales = normalizeSales(rawMonthSales, monthParam);
    const prevSales = normalizeSales(rawPrevSales, prevMonthParam);

    const prevMonthTotal = prevSales.reduce((acc, s) => acc + s.total, 0);
    const prevMonthCount = prevSales.length;

    const visibleStores = Array.from(storeMap.values()).filter((st) => includeTest || !st.isTest);

    return NextResponse.json({
      month: monthParam,
      prevMonth: prevMonthParam,
      daysInMonth,
      stores: visibleStores,
      prevSummary: {
        total: prevMonthTotal,
        count: prevMonthCount,
      },
      sales,
    });
  } catch (err: any) {
    console.error('Error in /api/analytics/monthly-sales:', err);
    return NextResponse.json(
      { error: err?.message || 'Error al cargar reporte gerencial de ventas del mes' },
      { status: 500 }
    );
  }
}
