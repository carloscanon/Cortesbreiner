import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase';

export async function GET(req: NextRequest) {
  const search = (req.nextUrl.searchParams.get('search') || '').trim();
  let query = supabaseAdmin
    .from('products')
    .select('id, codigo_referencia, nombre_producto, categoria, descripcion, precio, precio_con_iva, precio_costo, iva, estado')
    .order('nombre_producto', { ascending: true })
    .limit(500);

  if (search) {
    query = query.or(`nombre_producto.ilike.%${search}%,codigo_referencia.ilike.%${search}%`);
  }

  const { data, error } = await query;
  if (error) {
    return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
  }

  return NextResponse.json({ ok: true, products: data || [] });
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const nombre_producto = String(body?.nombre_producto || '').trim();
    const codigo_referencia = String(body?.codigo_referencia || '').trim();
    const categoria = String(body?.categoria || 'General').trim();
    const descripcion = body?.descripcion ? String(body.descripcion).trim() : null;
    const precio = Number(body?.precio || 0);
    const iva = Number(body?.iva ?? 19);
    const precio_costo = Number(body?.precio_costo || 0);
    const precio_con_iva = Math.round(precio * (1 + iva / 100));

    if (!nombre_producto) {
      return NextResponse.json({ ok: false, error: 'El nombre del producto es obligatorio.' }, { status: 400 });
    }

    const { data, error } = await supabaseAdmin
      .from('products')
      .insert({
        codigo_referencia: codigo_referencia || null,
        nombre_producto,
        categoria,
        descripcion,
        precio,
        iva,
        precio_con_iva,
        precio_costo,
        estado: 'activo',
      })
      .select('id, codigo_referencia, nombre_producto, categoria, descripcion, precio, precio_con_iva, precio_costo, iva, estado')
      .single();

    if (error) {
      return NextResponse.json({ ok: false, error: error.message }, { status: 400 });
    }

    return NextResponse.json({ ok: true, product: data }, { status: 201 });
  } catch (err: any) {
    return NextResponse.json({ ok: false, error: err?.message || 'Error creando producto' }, { status: 500 });
  }
}
