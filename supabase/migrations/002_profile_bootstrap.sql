BEGIN;

CREATE OR REPLACE FUNCTION public.guard_profile_privileges()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF session_user IN ('postgres', 'supabase_admin')
    OR (SELECT auth.role()) = 'service_role'
    OR public.is_superadmin() THEN
    RETURN NEW;
  END IF;

  IF NEW.empresa_id IS DISTINCT FROM public.get_user_empresa_id()
    OR NEW.rol <> 'admin' THEN
    RAISE EXCEPTION 'Solo un superadmin puede asignar roles globales o cambiar de empresa'
      USING ERRCODE = '42501';
  END IF;

  IF TG_OP = 'UPDATE' AND NEW.id IS DISTINCT FROM OLD.id THEN
    RAISE EXCEPTION 'No se puede cambiar el usuario asociado al perfil'
      USING ERRCODE = '42501';
  END IF;

  RETURN NEW;
END;
$$;

COMMIT;
