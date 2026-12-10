-- ============================================================================
-- TRIGGER AUTOMÁTICO EN POSTGRESQL PARA RECEPCIÓN DE TRASLADOS
-- Garantiza que al confirmar un traslado ('Recibida'), TODAS sus prendas
-- pasen automáticamente a la bodega destino en individual_garments.
-- ============================================================================

CREATE OR REPLACE FUNCTION public.fn_sync_garments_on_transfer_receipt()
RETURNS TRIGGER AS $$
DECLARE
  v_barcodes TEXT[];
BEGIN
  -- Actuar cuando el traslado pasa a estado 'Recibida' o 'Parcialmente Recibida'
  IF NEW.estado IN ('Recibida', 'Parcialmente Recibida')
     AND (OLD.estado IS NULL OR OLD.estado NOT IN ('Recibida', 'Parcialmente Recibida'))
     AND NEW.warehouse_dest_id IS NOT NULL THEN
    -- Recolectar todos los códigos de barras de los ítems de este traslado
    SELECT ARRAY_AGG(DISTINCT TRIM(bc))
    INTO v_barcodes
    FROM public.finished_goods_transfer_items ti,
         UNNEST(ti.barcodes) AS bc
    WHERE ti.transfer_id = NEW.id
      AND ti.barcodes IS NOT NULL
      AND TRIM(bc) <> '';

    IF v_barcodes IS NOT NULL AND ARRAY_LENGTH(v_barcodes, 1) > 0 THEN
      UPDATE public.individual_garments
      SET warehouse_id = NEW.warehouse_dest_id,
          status = 'Aprobada',
          updated_at = NOW(),
          notes = COALESCE(notes || ' | ', '') || 'Recepción automática TR-' || LPAD(COALESCE(NEW.consecutive::TEXT, '0'), 4, '0')
      WHERE TRIM(barcode) = ANY(v_barcodes);
    END IF;
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS trg_sync_garments_on_transfer_receipt ON public.finished_goods_transfers;
CREATE TRIGGER trg_sync_garments_on_transfer_receipt
  AFTER UPDATE OF estado ON public.finished_goods_transfers
  FOR EACH ROW
  EXECUTE FUNCTION public.fn_sync_garments_on_transfer_receipt();
