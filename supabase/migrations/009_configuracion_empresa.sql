BEGIN;

ALTER TABLE public.empresas
  ADD COLUMN IF NOT EXISTS giro text,
  ADD COLUMN IF NOT EXISTS direccion text,
  ADD COLUMN IF NOT EXISTS comuna text,
  ADD COLUMN IF NOT EXISTS ciudad text,
  ADD COLUMN IF NOT EXISTS telefono text,
  ADD COLUMN IF NOT EXISTS email_rrhh text,
  ADD COLUMN IF NOT EXISTS representante_legal_nombre text,
  ADD COLUMN IF NOT EXISTS representante_legal_rut text,
  ADD COLUMN IF NOT EXISTS mutual_seguridad text NOT NULL DEFAULT 'ACHS',
  ADD COLUMN IF NOT EXISTS jornada_semanal_hrs integer NOT NULL DEFAULT 44,
  ADD COLUMN IF NOT EXISTS dia_pago_habitual integer NOT NULL DEFAULT 5,
  ADD COLUMN IF NOT EXISTS logo_url text,
  ADD COLUMN IF NOT EXISTS mostrar_logo_documentos boolean NOT NULL DEFAULT true;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'empresas_jornada_semanal_hrs_range'
      AND conrelid = 'public.empresas'::regclass
  ) THEN
    ALTER TABLE public.empresas
      ADD CONSTRAINT empresas_jornada_semanal_hrs_range
      CHECK (jornada_semanal_hrs BETWEEN 1 AND 60);
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'empresas_dia_pago_habitual_range'
      AND conrelid = 'public.empresas'::regclass
  ) THEN
    ALTER TABLE public.empresas
      ADD CONSTRAINT empresas_dia_pago_habitual_range
      CHECK (dia_pago_habitual BETWEEN 1 AND 31);
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.get_effective_user_empresa_id()
RETURNS uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT COALESCE(
    public.get_user_empresa_id(),
    CASE
      WHEN public.is_superadmin() THEN (
        SELECT (array_agg(e.id))[1]
        FROM public.empresas AS e
        WHERE e.activa = true
        HAVING count(*) = 1
      )
      ELSE NULL
    END
  )
$$;

REVOKE ALL ON FUNCTION public.get_effective_user_empresa_id() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_effective_user_empresa_id() TO authenticated;

DROP POLICY IF EXISTS empresas_tenant_access ON public.empresas;
DROP POLICY IF EXISTS empresas_select_own ON public.empresas;
DROP POLICY IF EXISTS empresas_update_own ON public.empresas;

CREATE POLICY empresas_select_own ON public.empresas
  FOR SELECT TO authenticated
  USING (id = public.get_effective_user_empresa_id());

CREATE POLICY empresas_update_own ON public.empresas
  FOR UPDATE TO authenticated
  USING (id = public.get_effective_user_empresa_id())
  WITH CHECK (id = public.get_effective_user_empresa_id());

REVOKE INSERT, DELETE ON public.empresas FROM authenticated;
GRANT SELECT, UPDATE ON public.empresas TO authenticated;

COMMIT;
