import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';

export async function POST(req: Request) {
  try {
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const supabaseServiceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

    if (!supabaseUrl || !supabaseServiceRoleKey) {
      return NextResponse.json({ error: 'SUPABASE_SERVICE_ROLE_KEY no configurado en el servidor.' }, { status: 500 });
    }

    const supabaseAdmin = createClient(supabaseUrl, supabaseServiceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false }
    });

    const body = await req.json();
    const {
      orderDetailId,
      isSewingOrder,
      parentOrderId,
      savedInspectionId,
      rowApproved,
      rowRejected,
      detailRows,
      preserveBarcodes = false
    } = body;

    if (!orderDetailId) {
      return NextResponse.json({ error: 'Falta orderDetailId.' }, { status: 400 });
    }

    // 1. Obtener prendas existentes de la base de datos
    const query = supabaseAdmin.from('individual_garments').select('*');
    if (isSewingOrder) {
      query.eq('sewing_order_id', orderDetailId);
    } else {
      query.eq('order_id', orderDetailId);
    }
    const { data: garments, error: garmentErr } = await query;
    if (garmentErr) {
      return NextResponse.json({ error: 'Error al consultar prendas: ' + garmentErr.message }, { status: 500 });
    }

    const inserts: any[] = [];
    const updates: any[] = [];
    const deletes: string[] = [];

    const matchedGarmentIds = new Set<string>();

    const isRefMatch = (garmentRef: string, rowProdName: string) => {
      if (!garmentRef || !rowProdName) return false;
      const gClean = garmentRef.replace(/\s*\[.*?\]/g, '').trim().toUpperCase();
      const rClean = rowProdName.replace(/\s*\[.*?\]/g, '').trim().toUpperCase();
      if (gClean === rClean) return true;

      const gFirst = gClean.split(' ')[0];
      const rFirst = rClean.split(' ')[0];
      const gSecond = gClean.split(' ')[1] || '';
      const rSecond = rClean.split(' ')[1] || '';

      const gPrefix = (gFirst + ' ' + gSecond).trim();
      const rPrefix = (rFirst + ' ' + rSecond).trim();

      return gClean.includes(rPrefix) || rClean.includes(gPrefix) || (gFirst.length >= 3 && gFirst === rFirst);
    };

    const isColorMatch = (garmentColor: string, rowColName: string) => {
      const normalize = (val: string) => {
        if (val.includes('6943')) return 'VERDE BOTELLA';
        if (val.includes('60620')) return 'VERDE MILITAR';
        return (val || '').replace(/\d+/g, '').replace(/[\/\-,]/g, ' ').trim().toUpperCase();
      };
      const gClean = normalize(garmentColor || '');
      const rClean = normalize(rowColName || '');
      if (!gClean || !rClean) return true;
      if (gClean === rClean) return true;
      if (gClean.includes('VERDE') || rClean.includes('VERDE')) {
        return gClean === rClean;
      }
      const gFirst = gClean.split(' ')[0];
      const rFirst = rClean.split(' ')[0];
      return gClean.includes(rClean) || rClean.includes(gClean) || (gFirst.length >= 3 && gFirst === rFirst);
    };

    // Pass 1: Reclamar primero todas las coincidencias exactas (ref + color + talla) para todas las filas
    const rowContexts: Array<{ row: any; existing: any[]; targets: string[] }> = (detailRows || []).map((row: any) => {
      const existing = (garments || []).filter(g =>
        !matchedGarmentIds.has(g.id) &&
        isRefMatch(g.reference_name || '', row.productName || '') &&
        isColorMatch(g.color_name || '', row.colorName || '') &&
        (g.size_code || '').toUpperCase().trim() === (row.size || '').toUpperCase().trim()
      );
      existing.forEach(g => matchedGarmentIds.add(g.id));

      const approvedQty = Number(rowApproved?.[row.key]) || 0;
      const rejectedQty = Number(rowRejected?.[row.key]) || 0;
      const plannedQty = Number(row.quantity ?? row.qty ?? 0);

      const targets: string[] = [];
      for (let i = 0; i < approvedQty; i++) targets.push('Aprobada');
      for (let i = 0; i < rejectedQty; i++) targets.push('Rechazada');
      if (preserveBarcodes && targets.length === 0 && plannedQty > 0) {
        for (let i = 0; i < plannedQty; i++) targets.push('__KEEP_STATUS__');
      }

      return { row, existing, targets };
    });

    // Pass 2: Si preserveBarcodes es true, reasignar prendas sin emparejar (ej. antiguo 'VERDE') por talla/base-color
    if (preserveBarcodes) {
      rowContexts.forEach(({ row, existing, targets }) => {
        if (existing.length < targets.length) {
          const needed = targets.length - existing.length;
          const rowSize = (row.size || '').toUpperCase().trim();
          const rowBaseWord = (row.colorName || '').trim().toUpperCase().split(' ')[0];
          const candidates = (garments || []).filter(g =>
            !matchedGarmentIds.has(g.id) &&
            (g.size_code || '').toUpperCase().trim() === rowSize
          );
          // Priorizar las prendas cuyo color actual comparte palabra base (ej. 'VERDE' -> 'VERDE BOTELLA')
          candidates.sort((a, b) => {
            const aMatch = rowBaseWord && (a.color_name || '').toUpperCase().includes(rowBaseWord) ? 0 : 1;
            const bMatch = rowBaseWord && (b.color_name || '').toUpperCase().includes(rowBaseWord) ? 0 : 1;
            return aMatch - bMatch;
          });
          const fallbackMatches = candidates.slice(0, needed);
          fallbackMatches.forEach(g => {
            matchedGarmentIds.add(g.id);
            existing.push(g);
          });
        }
      });
    }

    // 2. Reconciliar prendas individuales
    rowContexts.forEach(({ row, existing, targets }) => {
      const sizeCode = row.size || 'ST';
      const maxLen = Math.max(existing.length, targets.length);
      for (let i = 0; i < maxLen; i++) {
        const g = existing[i];
        const rawTarget = targets[i];
        const targetStatus = rawTarget === '__KEEP_STATUS__' ? (g?.status || 'Aprobada') : rawTarget;

        const BODEGA_RECHAZOS_ID = '710e4d52-771c-4ca5-a24b-83ba1aa9dc04';
        const BODEGA_TRANSITO_ID = 'a7de052c-cff0-46a4-989d-ed6eaab21a0e';
        const assignedWarehouseId = targetStatus === 'Rechazada' ? BODEGA_RECHAZOS_ID : BODEGA_TRANSITO_ID;

        if (g && targetStatus) {
          // Ambos existen: check if status changed, warehouse cambió, inspection_id falta, o color_name necesita actualizarse
          const effectiveColor = (row.colorName || g.color_name || 'Color Único').trim();
          const colorNeedsUpdate = !g.color_name || (row.colorName && g.color_name !== row.colorName);
          const needsUpdate = g.status !== targetStatus || 
            (!preserveBarcodes && targetStatus === 'Rechazada' && g.warehouse_id !== BODEGA_RECHAZOS_ID) || 
            (savedInspectionId && g.quality_inspection_id !== savedInspectionId) ||
            colorNeedsUpdate;
            
          if (needsUpdate) {
            updates.push({
              id: g.id,
              status: targetStatus,
              warehouse_id: assignedWarehouseId,
              quality_inspection_id: savedInspectionId || g.quality_inspection_id || null,
              color_name: effectiveColor
            });
          }
        } else if (targetStatus && !preserveBarcodes) {
          // No existe: INSERT
          const effectiveColor = (row.colorName || 'Color Único').trim();
          inserts.push({
            sewing_order_id: isSewingOrder ? orderDetailId : null,
            order_id: isSewingOrder ? (parentOrderId || null) : orderDetailId,
            quality_inspection_id: savedInspectionId || null,
            barcode: '', 
            reference_name: row.productName,
            color_name: effectiveColor,
            size_code: sizeCode,
            status: targetStatus,
            defect_checklist: {},
            warehouse_id: assignedWarehouseId
          });
        } else if (g && !preserveBarcodes) {
          // No hay target: DELETE
          deletes.push(g.id);
        }
      }
    });

    // 3. Asignar códigos de barras a las inserciones
    if (inserts.length > 0) {
      // 1. Intentar buscar el código de barra de 10 dígitos más alto
      let { data: maxGarment, error: maxErr } = await supabaseAdmin
        .from('individual_garments')
        .select('barcode')
        .like('barcode', '__________') // 10 guiones bajos para exactamente 10 caracteres
        .order('barcode', { ascending: false })
        .limit(1)
        .maybeSingle();

      if (maxErr) {
        return NextResponse.json({ error: 'Error al consultar código de barras (10 dgt): ' + maxErr.message }, { status: 500 });
      }

      // 2. Si no hay de 10 dígitos, buscar el de 8 dígitos más alto como fallback
      if (!maxGarment?.barcode) {
        const fallbackQuery = await supabaseAdmin
          .from('individual_garments')
          .select('barcode')
          .like('barcode', '________') // 8 guiones bajos para exactamente 8 caracteres
          .order('barcode', { ascending: false })
          .limit(1)
          .maybeSingle();

        if (fallbackQuery.error) {
          return NextResponse.json({ error: 'Error al consultar código de barras (8 dgt): ' + fallbackQuery.error.message }, { status: 500 });
        }
        maxGarment = fallbackQuery.data;
      }

      let maxGlobalSeq = 0;
      if (maxGarment?.barcode) {
        const num = parseInt(maxGarment.barcode, 10);
        if (!isNaN(num)) {
          maxGlobalSeq = num;
        }
      }

      inserts.forEach(ins => {
        maxGlobalSeq++;
        ins.barcode = maxGlobalSeq.toString().padStart(10, '0');
      });
    }

    // 4. Ejecutar cambios en la DB con rol de servicio
    if (deletes.length > 0) {
      const { error: delErr } = await supabaseAdmin.from('individual_garments').delete().in('id', deletes);
      if (delErr) {
        return NextResponse.json({ error: 'Error al borrar prendas: ' + delErr.message }, { status: 500 });
      }
    }

    if (updates.length > 0) {
      const results = await Promise.all(updates.map(upd =>
        supabaseAdmin.from('individual_garments').update({
          status: upd.status,
          quality_inspection_id: upd.quality_inspection_id,
          color_name: upd.color_name
        }).eq('id', upd.id)
      ));
      const failed = results.find(r => r.error);
      if (failed) {
        return NextResponse.json({ error: 'Error al actualizar prendas: ' + (failed.error?.message || 'Error desconocido') }, { status: 500 });
      }
    }

    if (inserts.length > 0) {
      const { error: insErr } = await supabaseAdmin.from('individual_garments').insert(inserts);
      if (insErr) {
        return NextResponse.json({ error: 'Error al insertar prendas: ' + insErr.message }, { status: 500 });
      }
    }

    return NextResponse.json({ success: true, updatedCount: updates.length });
  } catch (error: any) {
    return NextResponse.json({ error: error.message || 'Error interno.' }, { status: 500 });
  }
}
