import crypto from 'crypto';
import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';

export async function POST(req: Request) {
  try {
    const clientSecret = process.env.SHOPIFY_CLIENT_SECRET?.trim();
    const expectedDomain = process.env.SHOPIFY_SHOP_DOMAIN?.trim().toLowerCase();
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const supabaseServiceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

    if (!clientSecret || !supabaseUrl || !supabaseServiceRoleKey) {
      return NextResponse.json({ error: 'Configuración de servidor incompleta.' }, { status: 500 });
    }

    const rawBody = await req.text();
    const hmacHeader = req.headers.get('x-shopify-hmac-sha256') || '';
    const shopDomain = (req.headers.get('x-shopify-shop-domain') || '').trim().toLowerCase();
    const topic = req.headers.get('x-shopify-topic') || 'unknown';
    const webhookId =
      req.headers.get('x-shopify-webhook-id') ||
      req.headers.get('x-shopify-event-id') ||
      crypto.createHash('sha256').update(`${topic}:${shopDomain}:${rawBody}`).digest('hex');

    if (expectedDomain && shopDomain !== expectedDomain) {
      return NextResponse.json({ error: 'Tienda no autorizada.' }, { status: 403 });
    }

    const computedHmac = crypto
      .createHmac('sha256', clientSecret)
      .update(rawBody, 'utf8')
      .digest('base64');

    const a = Buffer.from(hmacHeader, 'utf8');
    const b = Buffer.from(computedHmac, 'utf8');
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      return NextResponse.json({ error: 'Firma HMAC inválida.' }, { status: 401 });
    }

    let payload: any = {};
    try {
      payload = JSON.parse(rawBody);
    } catch {
      return NextResponse.json({ error: 'Payload JSON inválido.' }, { status: 400 });
    }

    const supabaseAdmin = createClient(supabaseUrl, supabaseServiceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false }
    });

    const { error: inboxErr } = await supabaseAdmin
      .from('shop_inbox')
      .upsert(
        {
          external_event_id: webhookId,
          topic,
          shop_domain: shopDomain,
          payload,
          status: 'pending'
        },
        { onConflict: 'external_event_id', ignoreDuplicates: true }
      );

    if (inboxErr) {
      return NextResponse.json({ error: 'Error persistiendo evento: ' + inboxErr.message }, { status: 500 });
    }

    return NextResponse.json({ ok: true, webhookId, topic }, { status: 200 });
  } catch (err: any) {
    return NextResponse.json({ error: err.message || 'Error interno' }, { status: 500 });
  }
}
