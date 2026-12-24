BEGIN;

CREATE TABLE IF NOT EXISTS public.solicitudes_ausencia (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  empresa_id uuid NOT NULL REFERENCES public.empresas (id) ON DELETE RESTRICT,
  trabajador_id uuid NOT NULL,
  tipo text NOT NULL,
  fecha_inicio date NOT NULL,
  fecha_fin date NOT NULL,
  dias_habiles numeric(5,2) NOT NULL DEFAULT 1,
  estado text NOT NULL DEFAULT 'pendiente',
  motivo text,
  observacion_admin text,
  resuelto_por uuid REFERENCES public.perfiles (id) ON DELETE SET NULL,
  resuelto_at timestamptz,
  aprobada_por uuid REFERENCES public.perfiles (id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (empresa_id, id),
  FOREIGN KEY (empresa_id, trabajador_id)
    REFERENCES public.trabajadores (empresa_id, id) ON DELETE RESTRICT,
  CONSTRAINT solicitudes_ausencia_fechas_check CHECK (fecha_fin >= fecha_inicio),
  CONSTRAINT solicitudes_ausencia_dias_habiles_check CHECK (dias_habiles > 0),
  CONSTRAINT solicitudes_ausencia_tipo_check
    CHECK (tipo IN ('vacaciones', 'licencia_medica', 'permiso_con_goce', 'permiso_sin_goce', 'dia_administrativo')),
  CONSTRAINT solicitudes_ausencia_estado_check
    CHECK (estado IN ('pendiente', 'aprobada', 'rechazada', 'cancelada'))
);

ALTER TABLE public.solicitudes_ausencia
  ADD COLUMN IF NOT EXISTS observacion_admin text,
  ADD COLUMN IF NOT EXISTS resuelto_por uuid REFERENCES public.perfiles (id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS resuelto_at timestamptz,
  ADD COLUMN IF NOT EXISTS aprobada_por uuid REFERENCES public.perfiles (id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();

ALTER TABLE public.solicitudes_ausencia
  DROP CONSTRAINT IF EXISTS solicitudes_ausencia_tipo_check,
  DROP CONSTRAINT IF EXISTS solicitudes_ausencia_estado_check,
  DROP CONSTRAINT IF EXISTS solicitudes_ausencia_fechas_check,
  DROP CONSTRAINT IF EXISTS solicitudes_ausencia_dias_habiles_check;

UPDATE public.solicitudes_ausencia
SET tipo = 'dia_administrativo'
WHERE tipo = 'administrativo';

UPDATE public.solicitudes_ausencia
SET resuelto_por = aprobada_por
WHERE resuelto_por IS NULL
  AND aprobada_por IS NOT NULL;

UPDATE public.solicitudes_ausencia
SET resuelto_at = updated_at
WHERE estado <> 'pendiente'
  AND resuelto_at IS NULL;

ALTER TABLE public.solicitudes_ausencia
  ADD CONSTRAINT solicitudes_ausencia_fechas_check CHECK (fecha_fin >= fecha_inicio),
  ADD CONSTRAINT solicitudes_ausencia_dias_habiles_check CHECK (dias_habiles > 0),
  ADD CONSTRAINT solicitudes_ausencia_tipo_check
    CHECK (tipo IN ('vacaciones', 'licencia_medica', 'permiso_con_goce', 'permiso_sin_goce', 'dia_administrativo')),
  ADD CONSTRAINT solicitudes_ausencia_estado_check
    CHECK (estado IN ('pendiente', 'aprobada', 'rechazada', 'cancelada'));

CREATE INDEX IF NOT EXISTS solicitudes_ausencia_empresa_estado_idx
  ON public.solicitudes_ausencia (empresa_id, estado, created_at DESC);
CREATE INDEX IF NOT EXISTS solicitudes_ausencia_empresa_fechas_idx
  ON public.solicitudes_ausencia (empresa_id, fecha_inicio, fecha_fin);

DROP TRIGGER IF EXISTS set_updated_at ON public.solicitudes_ausencia;
CREATE TRIGGER set_updated_at
  BEFORE UPDATE ON public.solicitudes_ausencia
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.solicitudes_ausencia ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_access ON public.solicitudes_ausencia;
DROP POLICY IF EXISTS solicitudes_ausencia_tenant_access ON public.solicitudes_ausencia;
CREATE POLICY solicitudes_ausencia_tenant_access ON public.solicitudes_ausencia
  FOR ALL TO authenticated
  USING (public.is_superadmin() OR empresa_id = public.get_user_empresa_id())
  WITH CHECK (public.is_superadmin() OR empresa_id = public.get_user_empresa_id());

GRANT SELECT, INSERT, UPDATE, DELETE ON public.solicitudes_ausencia TO authenticated;

COMMIT;
