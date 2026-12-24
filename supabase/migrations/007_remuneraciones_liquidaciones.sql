BEGIN;

ALTER TABLE public.parametros_previsionales
  RENAME TO parametros_previsionales_legacy;

ALTER TABLE public.parametros_previsionales_legacy ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS parametros_previsionales_read ON public.parametros_previsionales_legacy;
DROP POLICY IF EXISTS parametros_previsionales_superadmin_write ON public.parametros_previsionales_legacy;
REVOKE ALL ON public.parametros_previsionales_legacy FROM anon, authenticated;

CREATE TABLE public.parametros_previsionales (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  empresa_id uuid NOT NULL REFERENCES public.empresas (id) ON DELETE RESTRICT,
  periodo text NOT NULL CHECK (periodo ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'),
  sueldo_minimo numeric(12,2),
  valor_uf numeric(12,2),
  valor_utm numeric(12,2),
  tope_imponible_afp_uf numeric(8,3),
  tope_imponible_afc_uf numeric(8,3),
  sis_porcentaje numeric(6,3) NOT NULL DEFAULT 1.78,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (empresa_id, periodo)
);

INSERT INTO public.parametros_previsionales (
  empresa_id, periodo, sueldo_minimo, valor_uf, valor_utm,
  tope_imponible_afp_uf, tope_imponible_afc_uf
)
SELECT
  e.id,
  format('%s-%s', l.periodo_anio, lpad(l.periodo_mes::text, 2, '0')),
  l.sueldo_minimo,
  l.valor_uf,
  l.valor_utm,
  l.tope_imponible_afp_uf,
  l.tope_imponible_afc_uf
FROM public.parametros_previsionales_legacy AS l
CROSS JOIN public.empresas AS e;

CREATE INDEX parametros_previsionales_empresa_periodo_idx
  ON public.parametros_previsionales (empresa_id, periodo);

ALTER TABLE public.conceptos_remuneracion
  ADD COLUMN IF NOT EXISTS es_fijo boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS activo boolean NOT NULL DEFAULT true;

ALTER TABLE public.conceptos_remuneracion
  DROP CONSTRAINT IF EXISTS conceptos_remuneracion_tipo_check;

UPDATE public.conceptos_remuneracion
SET tipo = 'descuento_otro'
WHERE tipo = 'descuento_voluntario';

ALTER TABLE public.conceptos_remuneracion
  ADD CONSTRAINT conceptos_remuneracion_tipo_check
    CHECK (tipo IN ('haber_imponible', 'haber_no_imponible', 'descuento_legal', 'descuento_otro'));

ALTER TABLE public.liquidaciones
  ADD COLUMN IF NOT EXISTS periodo text,
  ADD COLUMN IF NOT EXISTS sueldo_base numeric(12,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS horas_extras_cantidad numeric(8,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS horas_extras_monto numeric(12,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS gratificacion_legal numeric(12,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS total_imponible numeric(12,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS total_no_imponible numeric(12,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS total_haberes numeric(12,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS descuento_afp numeric(12,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS descuento_salud numeric(12,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS descuento_afc numeric(12,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS impuesto_unico numeric(12,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS otros_descuentos numeric(12,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS total_descuentos numeric(12,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS fecha_pago date,
  ADD COLUMN IF NOT EXISTS observacion text;

ALTER TABLE public.liquidaciones
  ALTER COLUMN dias_trabajados TYPE numeric(5,2)
    USING dias_trabajados::numeric(5,2);

UPDATE public.liquidaciones
SET periodo = format('%s-%s', periodo_anio, lpad(periodo_mes::text, 2, '0')),
    total_imponible = total_haberes_imponibles,
    total_no_imponible = total_haberes_no_imponibles,
    total_haberes = total_haberes_imponibles + total_haberes_no_imponibles,
    otros_descuentos = total_otros_descuentos,
    total_descuentos = total_descuentos_legales + total_otros_descuentos,
    estado = CASE WHEN estado = 'calculada' THEN 'borrador' ELSE estado END;

ALTER TABLE public.liquidaciones
  ALTER COLUMN periodo SET NOT NULL,
  DROP CONSTRAINT IF EXISTS liquidaciones_estado_check,
  DROP CONSTRAINT IF EXISTS liquidaciones_periodo_check,
  ADD CONSTRAINT liquidaciones_estado_check
    CHECK (estado IN ('borrador', 'emitida', 'pagada', 'anulada')),
  ADD CONSTRAINT liquidaciones_periodo_check
    CHECK (periodo ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'),
  ADD CONSTRAINT liquidaciones_empresa_trabajador_periodo_key
    UNIQUE (empresa_id, trabajador_id, periodo);

ALTER TABLE public.liquidacion_detalles
  RENAME COLUMN nombre_concepto TO descripcion;

ALTER TABLE public.liquidacion_detalles
  DROP CONSTRAINT IF EXISTS liquidacion_detalles_tipo_check;

UPDATE public.liquidacion_detalles
SET tipo = 'descuento_otro'
WHERE tipo = 'descuento_voluntario';

ALTER TABLE public.liquidacion_detalles
  ADD CONSTRAINT liquidacion_detalles_tipo_check
    CHECK (tipo IN ('haber_imponible', 'haber_no_imponible', 'descuento_legal', 'descuento_otro'));

CREATE INDEX IF NOT EXISTS liquidaciones_empresa_periodo_idx
  ON public.liquidaciones (empresa_id, periodo);
CREATE INDEX IF NOT EXISTS liquidacion_detalles_empresa_liquidacion_idx
  ON public.liquidacion_detalles (empresa_id, liquidacion_id);

ALTER TABLE public.parametros_previsionales ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.conceptos_remuneracion ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.liquidaciones ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.liquidacion_detalles ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS parametros_previsionales_read ON public.parametros_previsionales;
DROP POLICY IF EXISTS parametros_previsionales_superadmin_write ON public.parametros_previsionales;
CREATE POLICY parametros_previsionales_tenant_access ON public.parametros_previsionales
  FOR ALL TO authenticated
  USING (public.is_superadmin() OR empresa_id = public.get_user_empresa_id())
  WITH CHECK (public.is_superadmin() OR empresa_id = public.get_user_empresa_id());

DROP POLICY IF EXISTS tenant_access ON public.conceptos_remuneracion;
DROP POLICY IF EXISTS conceptos_remuneracion_tenant_access ON public.conceptos_remuneracion;
CREATE POLICY conceptos_remuneracion_tenant_access ON public.conceptos_remuneracion
  FOR ALL TO authenticated
  USING (public.is_superadmin() OR empresa_id = public.get_user_empresa_id())
  WITH CHECK (public.is_superadmin() OR empresa_id = public.get_user_empresa_id());

DROP POLICY IF EXISTS tenant_access ON public.liquidaciones;
DROP POLICY IF EXISTS liquidaciones_tenant_access ON public.liquidaciones;
CREATE POLICY liquidaciones_tenant_access ON public.liquidaciones
  FOR ALL TO authenticated
  USING (public.is_superadmin() OR empresa_id = public.get_user_empresa_id())
  WITH CHECK (public.is_superadmin() OR empresa_id = public.get_user_empresa_id());

DROP POLICY IF EXISTS tenant_access ON public.liquidacion_detalles;
DROP POLICY IF EXISTS liquidacion_detalles_tenant_access ON public.liquidacion_detalles;
CREATE POLICY liquidacion_detalles_tenant_access ON public.liquidacion_detalles
  FOR ALL TO authenticated
  USING (public.is_superadmin() OR empresa_id = public.get_user_empresa_id())
  WITH CHECK (public.is_superadmin() OR empresa_id = public.get_user_empresa_id());

GRANT SELECT, INSERT, UPDATE, DELETE ON
  public.parametros_previsionales,
  public.conceptos_remuneracion,
  public.liquidaciones,
  public.liquidacion_detalles
TO authenticated;

COMMIT;
