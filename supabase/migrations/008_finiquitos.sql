BEGIN;

ALTER TABLE public.contratos
  ADD CONSTRAINT contratos_empresa_id_id_trabajador_id_key
    UNIQUE (empresa_id, id, trabajador_id);

CREATE TABLE public.finiquitos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  empresa_id uuid NOT NULL REFERENCES public.empresas (id) ON DELETE RESTRICT,
  trabajador_id uuid NOT NULL,
  contrato_id uuid NOT NULL,
  fecha_inicio_contrato date NOT NULL,
  fecha_termino date NOT NULL,
  causal_termino text NOT NULL CHECK (
    causal_termino IN (
      'renuncia_voluntaria_159_2',
      'mutuo_acuerdo_159_1',
      'vencimiento_plazo_159_4',
      'conclusion_obra_159_5',
      'necesidades_empresa_161_1',
      'despido_disciplinario_160'
    )
  ),
  aviso_previo_dado boolean NOT NULL DEFAULT false,
  base_calculo_mensual numeric(14,2) NOT NULL CHECK (base_calculo_mensual > 0),
  anos_servicio integer NOT NULL DEFAULT 0 CHECK (anos_servicio BETWEEN 0 AND 11),
  dias_vacaciones_pendientes numeric(8,2) NOT NULL DEFAULT 0 CHECK (dias_vacaciones_pendientes >= 0),
  monto_vacaciones_proporcionales numeric(14,2) NOT NULL DEFAULT 0 CHECK (monto_vacaciones_proporcionales >= 0),
  monto_mes_aviso numeric(14,2) NOT NULL DEFAULT 0 CHECK (monto_mes_aviso >= 0),
  monto_anos_servicio numeric(14,2) NOT NULL DEFAULT 0 CHECK (monto_anos_servicio >= 0),
  otros_haberes numeric(14,2) NOT NULL DEFAULT 0 CHECK (otros_haberes >= 0),
  descuentos_afc_empleador numeric(14,2) NOT NULL DEFAULT 0 CHECK (descuentos_afc_empleador >= 0),
  otros_descuentos numeric(14,2) NOT NULL DEFAULT 0 CHECK (otros_descuentos >= 0),
  total_haberes numeric(14,2) NOT NULL CHECK (total_haberes >= 0),
  total_descuentos numeric(14,2) NOT NULL CHECK (total_descuentos >= 0),
  total_finiquito numeric(14,2) NOT NULL CHECK (total_finiquito >= 0),
  estado text NOT NULL DEFAULT 'borrador'
    CHECK (estado IN ('borrador', 'emitido', 'pagado', 'anulado')),
  observacion text,
  created_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (empresa_id, trabajador_id)
    REFERENCES public.trabajadores (empresa_id, id) ON DELETE RESTRICT,
  FOREIGN KEY (empresa_id, contrato_id, trabajador_id)
    REFERENCES public.contratos (empresa_id, id, trabajador_id) ON DELETE RESTRICT,
  CHECK (fecha_termino >= fecha_inicio_contrato),
  CHECK (total_finiquito = total_haberes - total_descuentos)
);

CREATE INDEX finiquitos_empresa_fecha_idx
  ON public.finiquitos (empresa_id, fecha_termino DESC);
CREATE INDEX finiquitos_empresa_estado_idx
  ON public.finiquitos (empresa_id, estado);
CREATE UNIQUE INDEX finiquitos_unico_no_anulado_contrato_idx
  ON public.finiquitos (empresa_id, contrato_id)
  WHERE estado <> 'anulado';

ALTER TABLE public.finiquitos ENABLE ROW LEVEL SECURITY;
CREATE POLICY finiquitos_tenant_access ON public.finiquitos
  FOR ALL TO authenticated
  USING (public.is_superadmin() OR empresa_id = public.get_user_empresa_id())
  WITH CHECK (public.is_superadmin() OR empresa_id = public.get_user_empresa_id());

GRANT SELECT, INSERT, UPDATE ON public.finiquitos TO authenticated;

CREATE OR REPLACE FUNCTION public.emitir_finiquito(
  p_empresa_id uuid,
  p_finiquito_id uuid
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_finiquito public.finiquitos%ROWTYPE;
  v_worker_deactivated boolean := false;
  v_rows integer;
BEGIN
  IF NOT (public.is_superadmin() OR p_empresa_id = public.get_user_empresa_id()) THEN
    RAISE EXCEPTION 'No autorizado para emitir este finiquito.';
  END IF;

  UPDATE public.finiquitos
  SET estado = 'emitido'
  WHERE id = p_finiquito_id
    AND empresa_id = p_empresa_id
    AND estado = 'borrador'
  RETURNING * INTO v_finiquito;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'El finiquito no existe o ya no está en borrador.';
  END IF;
  IF v_finiquito.fecha_termino > (now() AT TIME ZONE 'America/Santiago')::date THEN
    RAISE EXCEPTION 'No se puede emitir un finiquito con fecha futura.';
  END IF;

  UPDATE public.contratos
  SET estado = 'finalizado',
      fecha_termino = v_finiquito.fecha_termino
  WHERE id = v_finiquito.contrato_id
    AND empresa_id = p_empresa_id
    AND trabajador_id = v_finiquito.trabajador_id
    AND estado = 'vigente';
  IF NOT FOUND THEN
    RAISE EXCEPTION 'El contrato ya no está vigente; no se emitió el finiquito.';
  END IF;

  UPDATE public.trabajadores AS trabajador
  SET activo = false,
      updated_at = now()
  WHERE trabajador.id = v_finiquito.trabajador_id
    AND trabajador.empresa_id = p_empresa_id
    AND NOT EXISTS (
      SELECT 1
      FROM public.contratos AS otro_contrato
      WHERE otro_contrato.empresa_id = p_empresa_id
        AND otro_contrato.trabajador_id = v_finiquito.trabajador_id
        AND otro_contrato.estado = 'vigente'
    );
  GET DIAGNOSTICS v_rows = ROW_COUNT;
  v_worker_deactivated := v_rows > 0;
  RETURN v_worker_deactivated;
END;
$$;

CREATE OR REPLACE FUNCTION public.anular_finiquito(
  p_empresa_id uuid,
  p_finiquito_id uuid
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_finiquito public.finiquitos%ROWTYPE;
  v_previous_state text;
  v_contract_reopened boolean := false;
BEGIN
  IF NOT (public.is_superadmin() OR p_empresa_id = public.get_user_empresa_id()) THEN
    RAISE EXCEPTION 'No autorizado para anular este finiquito.';
  END IF;

  SELECT *
  INTO v_finiquito
  FROM public.finiquitos
  WHERE id = p_finiquito_id
    AND empresa_id = p_empresa_id
    AND estado IN ('borrador', 'emitido')
  FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'El finiquito no existe o no puede anularse.';
  END IF;
  v_previous_state := v_finiquito.estado;

  IF v_previous_state = 'emitido' AND EXISTS (
    SELECT 1
    FROM public.finiquitos AS otro_finiquito
    WHERE otro_finiquito.empresa_id = p_empresa_id
      AND otro_finiquito.contrato_id = v_finiquito.contrato_id
      AND otro_finiquito.id <> v_finiquito.id
      AND otro_finiquito.estado IN ('emitido', 'pagado')
  ) THEN
    RAISE EXCEPTION 'Existe otro finiquito emitido o pagado para este contrato.';
  END IF;

  UPDATE public.finiquitos
  SET estado = 'anulado'
  WHERE id = p_finiquito_id
    AND empresa_id = p_empresa_id
    AND estado = v_previous_state;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'El finiquito cambió de estado y no se anuló.';
  END IF;

  IF v_previous_state = 'emitido' THEN
    UPDATE public.contratos
    SET estado = 'vigente',
        fecha_termino = NULL
    WHERE id = v_finiquito.contrato_id
      AND empresa_id = p_empresa_id
      AND trabajador_id = v_finiquito.trabajador_id
      AND estado = 'finalizado'
      AND fecha_termino = v_finiquito.fecha_termino;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'No se pudo reabrir el contrato; el finiquito no se anuló.';
    END IF;

    UPDATE public.trabajadores
    SET activo = true,
        updated_at = now()
    WHERE id = v_finiquito.trabajador_id
      AND empresa_id = p_empresa_id;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'No se pudo reactivar al trabajador; el finiquito no se anuló.';
    END IF;
    v_contract_reopened := true;
  END IF;

  RETURN v_contract_reopened;
END;
$$;

REVOKE ALL ON FUNCTION public.emitir_finiquito(uuid, uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.anular_finiquito(uuid, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.emitir_finiquito(uuid, uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.anular_finiquito(uuid, uuid) TO authenticated;

COMMIT;
