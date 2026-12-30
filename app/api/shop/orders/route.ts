import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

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
    const status = searchParams.get('status') || 'all';
    const financial = searchParams.get('financial') || 'all';
    const logistic = searchParams.get('logistic') || 'all';
    const datePreset = searchParams.get('datePreset') || 'all';
    const startDate = searchParams.get('startDate') || '';
    const endDate = searchParams.get('endDate') || '';
    const q = (searchParams.get('q') || '').trim().toLowerCase();
    const sortBy = searchParams.get('sortBy') || 'placed_at';
    const sortDir = searchParams.get('sortDir') === 'asc' ? 'asc' : 'desc';
    const page = Math.max(1, Number(searchParams.get('page') || 1));
    const pageSize = Math.min(100, Math.max(10, Number(searchParams.get('pageSize') || 25)));

    let query = supabaseAdmin
      .from('shop_orders')
      .select('*, shop_order_items(*)')
      .order(sortBy === 'total_amount' ? 'total_amount' : (sortBy === 'order_number' ? 'order_number' : 'placed_at'), {
        ascending: sortDir === 'asc'
      })
      .limit(1000);

    const { data, error } = await query;
    if (error) {
      return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
    }

    const allOrders = data || [];
    const now = new Date();
    const todayStr = now.toLocaleDateString('en-CA', { timeZone: 'America/Bogota' });
    const weekAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
    const monthAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);

    const stageCounts: Record<string, number> = {
      all: allOrders.length,
      new: 0,
      pending_payment: 0,
      sourcing: 0,
      allocated: 0,
      picking: 0,
      packing: 0,
      ready_to_ship: 0,
      shipped: 0,
      exception: 0
    };

    allOrders.forEach((o: any) => {
      const op = o.operational_status || 'new';
      const fin = (o.financial_status || '').toUpperCase();
      if (stageCounts[op] !== undefined) stageCounts[op]++;
      if (fin === 'PENDING' || fin === 'AUTHORIZED') stageCounts.pending_payment++;
    });

    const filtered = allOrders.filter((o: any) => {
      if (q) {
        const cust = `${o.customer_snapshot?.firstName || ''} ${o.customer_snapshot?.lastName || ''} ${o.customer_snapshot?.email || ''}`.toLowerCase();
        const skus = (o.shop_order_items || []).map((i: any) => `${i.sku || ''} ${i.title || ''}`).join(' ').toLowerCase();
        if (!((o.order_number || '').toLowerCase().includes(q) || cust.includes(q) || skus.includes(q))) {
          return false;
        }
      }

      if (status !== 'all') {
        if (status === 'pending_payment') {
          const fin = (o.financial_status || '').toUpperCase();
          if (fin !== 'PENDING' && fin !== 'AUTHORIZED') return false;
        } else if (o.operational_status !== status) {
          return false;
        }
      }

      const fin = (o.financial_status || '').toUpperCase();
      if (financial === 'paid' && fin !== 'PAID' && fin !== 'PARTIALLY_PAID') return false;
      if (financial === 'pending' && fin !== 'PENDING' && fin !== 'AUTHORIZED') return false;

      const log = (o.fulfillment_status || 'UNFULFILLED').toUpperCase();
      if (logistic === 'unfulfilled' && log === 'FULFILLED') return false;
      if (logistic === 'fulfilled' && log !== 'FULFILLED') return false;

      const placed = new Date(o.placed_at);
      const placedBogota = placed.toLocaleDateString('en-CA', { timeZone: 'America/Bogota' });
      if (datePreset === 'today' && placedBogota !== todayStr) return false;
      if (datePreset === 'week' && placed < weekAgo) return false;
      if (datePreset === 'month' && placed < monthAgo) return false;
      if (datePreset === 'custom') {
        if (startDate && placedBogota < startDate) return false;
        if (endDate && placedBogota > endDate) return false;
      }

      return true;
    });

    const totalCount = filtered.length;
    const consolidatedTotal = filtered.reduce((sum: number, o: any) => {
      if ((o.operational_status || '') === 'cancelled') return sum;
      return sum + (Number(o.total_amount) || 0);
    }, 0);
    const inProcessCount = filtered.filter((o: any) =>
      !['shipped', 'delivered', 'cancelled'].includes(String(o.operational_status || 'new'))
    ).length;
    const dispatchedCount = filtered.filter((o: any) =>
      ['shipped', 'delivered'].includes(String(o.operational_status || ''))
    ).length;

    const startIdx = (page - 1) * pageSize;
    const paginated = filtered.slice(startIdx, startIdx + pageSize);

    return NextResponse.json({
      ok: true,
      orders: paginated,
      totalCount,
      consolidatedTotal,
      inProcessCount,
      dispatchedCount,
      page,
      pageSize,
      stageCounts
    });
  } catch (err: any) {
    return NextResponse.json({ ok: false, error: err.message || 'Error interno' }, { status: 500 });
  }
}
