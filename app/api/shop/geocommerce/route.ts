import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { normalizeGeoLocation } from '@/lib/colombia-divipola';

function getBogotaDateRange(preset: string, customStart?: string | null, customEnd?: string | null) {
  const now = new Date();
  const todayStr = now.toLocaleDateString('en-CA', { timeZone: 'America/Bogota' });
  const [y, m, d] = todayStr.split('-').map(Number);

  const makeBogotaISO = (year: number, month: number, day: number, endOfDay = false) => {
    const mm = String(month).padStart(2, '0');
    const dd = String(day).padStart(2, '0');
    return `${year}-${mm}-${dd}T${endOfDay ? '23:59:59.999' : '00:00:00.000'}-05:00`;
  };

  if (preset === 'today') {
    return { start: makeBogotaISO(y, m, d), end: makeBogotaISO(y, m, d, true) };
  }
  if (preset === 'yesterday') {
    const dt = new Date(now.getTime() - 86400000);
    const ys = dt.toLocaleDateString('en-CA', { timeZone: 'America/Bogota' });
    const [yy, ym, yd] = ys.split('-').map(Number);
    return { start: makeBogotaISO(yy, ym, yd), end: makeBogotaISO(yy, ym, yd, true) };
  }
  if (preset === '7d') {
    const dt = new Date(now.getTime() - 6 * 86400000);
    const s = dt.toLocaleDateString('en-CA', { timeZone: 'America/Bogota' });
    const [sy, sm, sd] = s.split('-').map(Number);
    return { start: makeBogotaISO(sy, sm, sd), end: makeBogotaISO(y, m, d, true) };
  }
  if (preset === '30d') {
    const dt = new Date(now.getTime() - 29 * 86400000);
    const s = dt.toLocaleDateString('en-CA', { timeZone: 'America/Bogota' });
    const [sy, sm, sd] = s.split('-').map(Number);
    return { start: makeBogotaISO(sy, sm, sd), end: makeBogotaISO(y, m, d, true) };
  }
  if (preset === '90d') {
    const dt = new Date(now.getTime() - 89 * 86400000);
    const s = dt.toLocaleDateString('en-CA', { timeZone: 'America/Bogota' });
    const [sy, sm, sd] = s.split('-').map(Number);
    return { start: makeBogotaISO(sy, sm, sd), end: makeBogotaISO(y, m, d, true) };
  }
  if (preset === 'this_month') {
    return { start: makeBogotaISO(y, m, 1), end: makeBogotaISO(y, m, d, true) };
  }
  if (preset === 'last_month') {
    const prevMonth = m === 1 ? 12 : m - 1;
    const prevYear = m === 1 ? y - 1 : y;
    const lastDay = new Date(prevYear, prevMonth, 0).getDate();
    return { start: makeBogotaISO(prevYear, prevMonth, 1), end: makeBogotaISO(prevYear, prevMonth, lastDay, true) };
  }
  if (preset === 'this_year') {
    return { start: makeBogotaISO(y, 1, 1), end: makeBogotaISO(y, m, d, true) };
  }
  if (preset === 'custom' && customStart && customEnd) {
    return { start: `${customStart}T00:00:00.000-05:00`, end: `${customEnd}T23:59:59.999-05:00` };
  }
  return { start: null, end: null };
}

export async function GET(req: Request) {
  try {
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const supabaseServiceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!supabaseUrl || !supabaseServiceRoleKey) {
      return NextResponse.json({ ok: false, error: 'Configuración de servidor incompleta.' }, { status: 500 });
    }

    const supabaseAdmin = createClient(supabaseUrl, supabaseServiceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false }
    });

    const { searchParams } = new URL(req.url);
    const datePreset = searchParams.get('datePreset') || 'all';
    const startDate = searchParams.get('startDate');
    const endDate = searchParams.get('endDate');
    const departmentFilter = searchParams.get('department') || 'all';
    const cityFilter = searchParams.get('city') || 'all';
    const financialFilter = searchParams.get('financialStatus') || 'all';
    const fulfillmentFilter = searchParams.get('fulfillmentStatus') || 'all';
    const search = (searchParams.get('search') || '').trim().toLowerCase();
    const detailCity = searchParams.get('detailCity');

    const { start, end } = getBogotaDateRange(datePreset, startDate, endDate);

    let ordersQuery = supabaseAdmin
      .from('shop_orders')
      .select(`
        id, order_number, placed_at, updated_at,
        operational_status, financial_status, fulfillment_status,
        subtotal_amount, discount_amount, tax_amount, shipping_amount, total_amount,
        customer_id, customer_snapshot, shipping_address_snapshot,
        shop_order_items (
          id, title, variant_title, sku, quantity, unit_price, discount_amount
        )
      `)
      .order('placed_at', { ascending: false })
      .limit(2000);

    if (start) ordersQuery = ordersQuery.gte('placed_at', start);
    if (end) ordersQuery = ordersQuery.lte('placed_at', end);
    if (financialFilter !== 'all') ordersQuery = ordersQuery.eq('financial_status', financialFilter);
    if (fulfillmentFilter !== 'all') ordersQuery = ordersQuery.eq('fulfillment_status', fulfillmentFilter);

    const { data: rawOrders, error: ordersErr } = await ordersQuery;
    if (ordersErr) {
      return NextResponse.json({ ok: false, error: ordersErr.message }, { status: 500 });
    }

    const orders = rawOrders || [];

    const cityAgg = new Map<string, any>();
    const deptAgg = new Map<string, any>();
    const unmatchedMap = new Map<string, { rawCity: string; rawProvince: string; count: number }>();

    let nationalSales = 0;
    let nationalGross = 0;
    let nationalDiscounts = 0;
    let nationalTaxes = 0;
    let nationalShipping = 0;
    let nationalCollected = 0;
    let nationalUnits = 0;
    let nationalOrders = 0;
    let lastUpdatedAt: string | null = null;

    const detailOrders: any[] = [];
    const detailProducts = new Map<string, { title: string; sku: string; units: number; revenue: number }>();
    const detailSizes = new Map<string, number>();
    const detailColors = new Map<string, number>();
    const detailTimeline = new Map<string, { date: string; orders: number; sales: number; units: number }>();
    const detailCustomers = new Set<string>();

    for (const o of orders) {
      if (!lastUpdatedAt || (o.updated_at && o.updated_at > lastUpdatedAt)) {
        lastUpdatedAt = o.updated_at;
      }

      const opStatus = o.operational_status || 'new';
      if (opStatus === 'cancelled') continue; // Regla: excluir cancelados de ventas efectivas

      const rawCity = o.shipping_address_snapshot?.city || '';
      const rawProv = o.shipping_address_snapshot?.province || '';
      const geo = normalizeGeoLocation(rawCity, rawProv);

      if (departmentFilter !== 'all' && geo.department !== departmentFilter) continue;
      if (cityFilter !== 'all' && geo.city !== cityFilter) continue;

      const items: any[] = Array.isArray(o.shop_order_items) ? o.shop_order_items : [];
      if (search) {
        const orderMatch =
          (o.order_number || '').toLowerCase().includes(search) ||
          geo.city.toLowerCase().includes(search) ||
          geo.department.toLowerCase().includes(search) ||
          items.some(
            it =>
              (it.title || '').toLowerCase().includes(search) ||
              (it.sku || '').toLowerCase().includes(search) ||
              (it.variant_title || '').toLowerCase().includes(search)
          );
        if (!orderMatch) continue;
      }

      const orderUnits = items.reduce((acc, it) => acc + Number(it.quantity || 0), 0);
      const totalAmt = Number(o.total_amount || 0);
      const subtotalAmt = Number(o.subtotal_amount || totalAmt);
      const discountAmt = Number(o.discount_amount || 0);
      const taxAmt = Number(o.tax_amount || 0);
      const shippingAmt = Number(o.shipping_amount || 0);

      const fin = (o.financial_status || '').toUpperCase();
      const log = (o.fulfillment_status || 'UNFULFILLED').toUpperCase();
      const isPaid = fin === 'PAID' || fin === 'PARTIALLY_PAID';
      const isPendingPay = fin === 'PENDING' || fin === 'AUTHORIZED';
      const isDispatched = opStatus === 'shipped' || opStatus === 'delivered' || log === 'FULFILLED';
      const isPendingDispatch = !isDispatched;
      const custKey =
        o.customer_id ||
        o.customer_snapshot?.email ||
        o.customer_snapshot?.name ||
        o.id;

      nationalOrders += 1;
      nationalUnits += orderUnits;
      nationalSales += totalAmt;
      nationalGross += subtotalAmt;
      nationalDiscounts += discountAmt;
      nationalTaxes += taxAmt;
      nationalShipping += shippingAmt;
      if (isPaid) nationalCollected += totalAmt;

      if (!geo.matched) {
        const uKey = `${rawCity}|${rawProv}`;
        const u = unmatchedMap.get(uKey) || { rawCity, rawProvince: rawProv, count: 0 };
        u.count += 1;
        unmatchedMap.set(uKey, u);
      }

      const cKey = geo.divipolaCode || `unmatched:${geo.city}`;
      const cEntry = cityAgg.get(cKey) || {
        key: cKey,
        divipolaCode: geo.divipolaCode,
        matched: geo.matched,
        city: geo.city,
        department: geo.department,
        deptCode: geo.deptCode,
        lat: geo.lat,
        lng: geo.lng,
        svgX: geo.svgX,
        svgY: geo.svgY,
        orders: 0,
        units: 0,
        sales: 0,
        collected: 0,
        pendingPayment: 0,
        pendingDispatch: 0,
        dispatched: 0,
        returnedUnits: 0,
        customerSet: new Set<string>(),
      };

      cEntry.orders += 1;
      cEntry.units += orderUnits;
      cEntry.sales += totalAmt;
      if (isPaid) cEntry.collected += totalAmt;
      if (isPendingPay) cEntry.pendingPayment += totalAmt;
      if (isDispatched) cEntry.dispatched += 1;
      if (isPendingDispatch) cEntry.pendingDispatch += 1;
      if (opStatus === 'exception') cEntry.returnedUnits += orderUnits;
      cEntry.customerSet.add(custKey);
      cityAgg.set(cKey, cEntry);

      const dKey = geo.department || 'Sin homologar';
      const dEntry = deptAgg.get(dKey) || {
        department: dKey,
        deptCode: geo.deptCode,
        orders: 0,
        units: 0,
        sales: 0,
        collected: 0,
      };
      dEntry.orders += 1;
      dEntry.units += orderUnits;
      dEntry.sales += totalAmt;
      if (isPaid) dEntry.collected += totalAmt;
      deptAgg.set(dKey, dEntry);

      // Detail panel aggregation if detailCity matches
      if (detailCity && geo.city.toLowerCase() === detailCity.toLowerCase()) {
        detailCustomers.add(custKey);
        const dayIso = new Date(o.placed_at).toLocaleDateString('en-CA', { timeZone: 'America/Bogota' });
        const tEntry = detailTimeline.get(dayIso) || { date: dayIso, orders: 0, sales: 0, units: 0 };
        tEntry.orders += 1;
        tEntry.sales += totalAmt;
        tEntry.units += orderUnits;
        detailTimeline.set(dayIso, tEntry);

        for (const it of items) {
          const pKey = it.sku || it.title || 'Producto';
          const pEntry = detailProducts.get(pKey) || {
            title: it.title || 'Producto',
            sku: it.sku || 'S/N',
            units: 0,
            revenue: 0
          };
          pEntry.units += Number(it.quantity || 0);
          pEntry.revenue += Number(it.unit_price || 0) * Number(it.quantity || 0);
          detailProducts.set(pKey, pEntry);

          if (it.variant_title) {
            const parts = String(it.variant_title).split('/').map(s => s.trim());
            if (parts[0]) detailSizes.set(parts[0], (detailSizes.get(parts[0]) || 0) + Number(it.quantity || 0));
            if (parts[1]) detailColors.set(parts[1], (detailColors.get(parts[1]) || 0) + Number(it.quantity || 0));
          }
        }

        detailOrders.push({
          id: o.id,
          order_number: o.order_number,
          placed_at: o.placed_at,
          customer_name:
            o.customer_snapshot?.name ||
            [o.customer_snapshot?.firstName, o.customer_snapshot?.lastName].filter(Boolean).join(' ') ||
            'Cliente Shopify',
          total_amount: totalAmt,
          units: orderUnits,
          operational_status: opStatus,
          financial_status: o.financial_status,
          fulfillment_status: o.fulfillment_status
        });
      }
    }

    const cities = Array.from(cityAgg.values()).map(c => ({
      key: c.key,
      divipolaCode: c.divipolaCode,
      matched: c.matched,
      city: c.city,
      department: c.department,
      deptCode: c.deptCode,
      lat: c.lat,
      lng: c.lng,
      svgX: c.svgX,
      svgY: c.svgY,
      orders: c.orders,
      units: c.units,
      sales: c.sales,
      collected: c.collected,
      pendingPayment: c.pendingPayment,
      avgTicket: c.orders > 0 ? Math.round(c.sales / c.orders) : 0,
      sharePct: nationalSales > 0 ? Number(((c.sales / nationalSales) * 100).toFixed(1)) : 0,
      uniqueCustomers: c.customerSet.size,
      pendingDispatch: c.pendingDispatch,
      dispatched: c.dispatched,
      returnedUnits: c.returnedUnits,
      growthPct: null as number | null
    }));

    cities.sort((a, b) => b.sales - a.sales);

    const departments = Array.from(deptAgg.values()).sort((a, b) => b.sales - a.sales);

    const topRevenueCity = cities[0] || null;
    const topUnitsCity = [...cities].sort((a, b) => b.units - a.units)[0] || null;

    return NextResponse.json({
      ok: true,
      lastUpdatedAt,
      nationalKpis: {
        totalSales: nationalSales,
        grossSales: nationalGross,
        discounts: nationalDiscounts,
        taxes: nationalTaxes,
        shipping: nationalShipping,
        collectedAmount: nationalCollected,
        totalUnits: nationalUnits,
        totalOrders: nationalOrders,
        departmentsCount: departments.filter(d => d.department !== 'Sin homologar').length,
        citiesCount: cities.length,
        topRevenueCity: topRevenueCity ? { city: topRevenueCity.city, sales: topRevenueCity.sales } : null,
        topUnitsCity: topUnitsCity ? { city: topUnitsCity.city, units: topUnitsCity.units } : null,
        avgTicket: nationalOrders > 0 ? Math.round(nationalSales / nationalOrders) : 0
      },
      cities,
      departments,
      unmatchedLocations: Array.from(unmatchedMap.values()),
      detail: detailCity
        ? {
            city: detailCity,
            uniqueCustomers: detailCustomers.size,
            timeline: Array.from(detailTimeline.values()).sort((a, b) => a.date.localeCompare(b.date)),
            topProducts: Array.from(detailProducts.values()).sort((a, b) => b.units - a.units).slice(0, 8),
            topSizes: Array.from(detailSizes.entries()).map(([name, units]) => ({ name, units })).sort((a, b) => b.units - a.units).slice(0, 6),
            topColors: Array.from(detailColors.entries()).map(([name, units]) => ({ name, units })).sort((a, b) => b.units - a.units).slice(0, 6),
            orders: detailOrders.slice(0, 30)
          }
        : null
    });
  } catch (err: any) {
    return NextResponse.json({ ok: false, error: err.message || 'Error interno en GeoCommerce' }, { status: 500 });
  }
}
