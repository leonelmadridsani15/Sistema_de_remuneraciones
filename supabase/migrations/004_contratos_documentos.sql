BEGIN;

ALTER TABLE public.contratos
  ADD COLUMN IF NOT EXISTS documento_url text,
  ADD COLUMN IF NOT EXISTS documento_nombre text;

CREATE OR REPLACE FUNCTION public.get_user_empresa_id()
RETURNS uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT COALESCE(
    p.empresa_id,
    CASE
      WHEN p.rol = 'superadmin'
        AND (SELECT count(*) FROM public.empresas WHERE activa = true) = 1
      THEN (SELECT id FROM public.empresas WHERE activa = true LIMIT 1)
      ELSE NULL
    END
  )
  FROM public.perfiles AS p
  WHERE p.id = (SELECT auth.uid())
    AND p.activo = true
  LIMIT 1
$$;

INSERT INTO storage.buckets (
  id,
  name,
  public,
  file_size_limit,
  allowed_mime_types
)
VALUES (
  'contratos',
  'contratos',
  false,
  10485760,
  ARRAY[
    'application/pdf',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'image/jpeg',
    'image/png'
  ]
)
ON CONFLICT (id) DO UPDATE
SET
  public = false,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

DROP POLICY IF EXISTS contrato_documents_select ON storage.objects;
CREATE POLICY contrato_documents_select ON storage.objects
  FOR SELECT TO authenticated
  USING (
    bucket_id = 'contratos'
    AND public.get_user_empresa_id() IS NOT NULL
    AND (storage.foldername(name))[1] = public.get_user_empresa_id()::text
    AND EXISTS (
      SELECT 1
      FROM public.perfiles AS p
      WHERE p.id = (SELECT auth.uid())
        AND p.activo = true
        AND p.rol IN ('admin', 'superadmin')
    )
  );

DROP POLICY IF EXISTS contrato_documents_insert ON storage.objects;
CREATE POLICY contrato_documents_insert ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'contratos'
    AND public.get_user_empresa_id() IS NOT NULL
    AND (storage.foldername(name))[1] = public.get_user_empresa_id()::text
    AND EXISTS (
      SELECT 1
      FROM public.perfiles AS p
      WHERE p.id = (SELECT auth.uid())
        AND p.activo = true
        AND p.rol IN ('admin', 'superadmin')
    )
  );

DROP POLICY IF EXISTS contrato_documents_delete ON storage.objects;
CREATE POLICY contrato_documents_delete ON storage.objects
  FOR DELETE TO authenticated
  USING (
    bucket_id = 'contratos'
    AND public.get_user_empresa_id() IS NOT NULL
    AND (storage.foldername(name))[1] = public.get_user_empresa_id()::text
    AND EXISTS (
      SELECT 1
      FROM public.perfiles AS p
      WHERE p.id = (SELECT auth.uid())
        AND p.activo = true
        AND p.rol IN ('admin', 'superadmin')
    )
  );

COMMIT;
