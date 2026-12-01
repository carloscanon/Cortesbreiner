-- ============================================================================
-- CONTROLES DE INTEGRIDAD Y AUDITORÍA FORENSE EN BASE DE DATOS (POSTGRESQL)
-- Garantiza consistencia permanente entre individual_garments, bodegas y estados.
-- ============================================================================

-- 1. Tabla de auditoría automática de cambios de bodega y estado de prendas
CREATE TABLE IF NOT EXISTS public.garment_warehouse_audit_log (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  garment_id UUID NOT NULL,
  barcode TEXT,
  old_warehouse_id UUID,
  new_warehouse_id UUID,
  old_status TEXT,
  new_status TEXT,
  notes TEXT,
  changed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_garment_audit_garment_id ON public.garment_warehouse_audit_log(garment_id);
CREATE INDEX IF NOT EXISTS idx_garment_audit_changed_at ON public.garment_warehouse_audit_log(changed_at DESC);
CREATE INDEX IF NOT EXISTS idx_garment_audit_new_wh ON public.garment_warehouse_audit_log(new_warehouse_id);

-- 2. Trigger BEFORE INSERT OR UPDATE: Normalización estricta de estados y updated_at
CREATE OR REPLACE FUNCTION public.fn_enforce_garment_integrity()
RETURNS TRIGGER AS $$
BEGIN
  -- Siempre mantener updated_at actualizado al instante del cambio
  IF TG_OP = 'UPDATE' THEN
    NEW.updated_at := NOW();
  END IF;

  -- Si está marcada como vendida en checklist o status, forzar consistencia total
  IF NEW.status = 'vendido' OR COALESCE((NEW.defect_checklist->>'is_sold')::boolean, false) = true THEN
    NEW.status := 'vendido';
    NEW.warehouse_id := NULL;
    NEW.store_id := NULL;
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_individual_garments_integrity ON public.individual_garments;
CREATE TRIGGER trg_individual_garments_integrity
  BEFORE INSERT OR UPDATE ON public.individual_garments
  FOR EACH ROW
  EXECUTE FUNCTION public.fn_enforce_garment_integrity();

-- 3. Trigger AFTER UPDATE: Registro forense inmutable de movimientos entre bodegas o cambios de estado
CREATE OR REPLACE FUNCTION public.fn_audit_garment_warehouse_change()
RETURNS TRIGGER AS $$
BEGIN
  IF (OLD.warehouse_id IS DISTINCT FROM NEW.warehouse_id) OR (OLD.status IS DISTINCT FROM NEW.status) THEN
    INSERT INTO public.garment_warehouse_audit_log (
      garment_id,
      barcode,
      old_warehouse_id,
      new_warehouse_id,
      old_status,
      new_status,
      notes,
      changed_at
    ) VALUES (
      NEW.id,
      NEW.barcode,
      OLD.warehouse_id,
      NEW.warehouse_id,
      OLD.status,
      NEW.status,
      NEW.notes,
      NOW()
    );
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_individual_garments_audit_log ON public.individual_garments;
CREATE TRIGGER trg_individual_garments_audit_log
  AFTER UPDATE ON public.individual_garments
  FOR EACH ROW
  EXECUTE FUNCTION public.fn_audit_garment_warehouse_change();
