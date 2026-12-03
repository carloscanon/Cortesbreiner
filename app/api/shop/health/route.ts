import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';

export async function GET() {
  try {
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const supabaseServiceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

    if (!supabaseUrl || !supabaseServiceRoleKey) {
      return NextResponse.json(
        { ok: false, error: 'Configuración de servidor incompleta.' },
        { status: 500 }
      );
    }

    const supabaseAdmin = createClient(supabaseUrl, supabaseServiceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false }
    });

    const { data: conn, error: connErr } = await supabaseAdmin
      .from('shop_connections')
      .select('id, shop_domain, api_version, status, last_connected_at')
      .limit(1)
      .maybeSingle();

    if (connErr) {
      return NextResponse.json({
        ok: true,
        migrated: false,
        message: 'Tablas shop_* pendientes de migración.',
        connection: null,
        kpis: null
      });
    }

    const [ordersRes, inboxRes, outboxRes, errorsRes] = await Promise.all([
      supabaseAdmin.from('shop_orders').select('operational_status', { count: 'exact', head: false }).limit(500),
      supabaseAdmin.from('shop_inbox').select('status', { count: 'exact', head: true }).in('status', ['pending', 'retry']),
      supabaseAdmin.from('shop_outbox').select('status', { count: 'exact', head: true }).in('status', ['pending', 'retry']),
      supabaseAdmin.from('shop_errors').select('id', { count: 'exact', head: true }).eq('resolved', false)
    ]);

    const orders = ordersRes.data || [];
    const countByStatus = (st: string) => orders.filter(o => o.operational_status === st).length;

    return NextResponse.json({
      ok: true,
      migrated: true,
      connection: conn || null,
      kpis: {
        totalOrders: orders.length,
        newPending: countByStatus('new') + countByStatus('sourcing'),
        allocated: countByStatus('allocated'),
        picking: countByStatus('picking'),
        packing: countByStatus('packing'),
        readyToShip: countByStatus('ready_to_ship'),
        shipped: countByStatus('shipped'),
        exceptions: countByStatus('exception'),
        inboxPending: inboxRes.count || 0,
        outboxPending: outboxRes.count || 0,
        unresolvedErrors: errorsRes.count || 0
      }
    });
  } catch (err: any) {
    return NextResponse.json({ ok: false, error: err.message || 'Error interno' }, { status: 500 });
  }
}
