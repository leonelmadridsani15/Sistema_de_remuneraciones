BEGIN;

ALTER TABLE public.turnos
  ADD COLUMN IF NOT EXISTS activo boolean NOT NULL DEFAULT true;

DO $$
BEGIN
  IF to_regclass('public.asistencias') IS NULL
    AND to_regclass('public.asistencia') IS NOT NULL THEN
    ALTER TABLE public.asistencia RENAME TO asistencias;
  END IF;
END;
$$;

ALTER TABLE public.asistencias
  ALTER COLUMN hora_entrada TYPE time USING timezone('America/Santiago', hora_entrada)::time,
  ALTER COLUMN hora_salida TYPE time USING timezone('America/Santiago', hora_salida)::time,
  ADD COLUMN IF NOT EXISTS horas_trabajadas numeric(6,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS horas_extras numeric(6,2) NOT NULL DEFAULT 0;

UPDATE public.asistencias
SET estado = 'presente'
WHERE estado = 'feriado';

ALTER TABLE public.asistencias
  DROP CONSTRAINT IF EXISTS asistencia_estado_check,
  DROP CONSTRAINT IF EXISTS asistencias_estado_check,
  ADD CONSTRAINT asistencias_estado_check
    CHECK (estado IN ('presente', 'ausente', 'atraso', 'licencia', 'vacaciones', 'permiso')),
  ADD CONSTRAINT asistencias_horas_trabajadas_check CHECK (horas_trabajadas >= 0),
  ADD CONSTRAINT asistencias_horas_extras_check CHECK (horas_extras >= 0);

CREATE INDEX IF NOT EXISTS asistencias_empresa_fecha_idx
  ON public.asistencias (empresa_id, fecha);

ALTER TABLE public.turnos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.asistencias ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_access ON public.turnos;
DROP POLICY IF EXISTS turnos_tenant_access ON public.turnos;
CREATE POLICY turnos_tenant_access ON public.turnos
  FOR ALL TO authenticated
  USING (public.is_superadmin() OR empresa_id = public.get_user_empresa_id())
  WITH CHECK (public.is_superadmin() OR empresa_id = public.get_user_empresa_id());

DROP POLICY IF EXISTS tenant_access ON public.asistencias;
DROP POLICY IF EXISTS asistencia_tenant_access ON public.asistencias;
DROP POLICY IF EXISTS asistencias_tenant_access ON public.asistencias;
CREATE POLICY asistencias_tenant_access ON public.asistencias
  FOR ALL TO authenticated
  USING (public.is_superadmin() OR empresa_id = public.get_user_empresa_id())
  WITH CHECK (public.is_superadmin() OR empresa_id = public.get_user_empresa_id());

GRANT SELECT, INSERT, UPDATE, DELETE ON public.turnos, public.asistencias TO authenticated;

COMMIT;
