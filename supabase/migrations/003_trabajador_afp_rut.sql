BEGIN;

ALTER TABLE public.trabajadores
  DROP CONSTRAINT IF EXISTS trabajadores_afp_check;

UPDATE public.trabajadores
SET afp = 'ProVida'
WHERE afp = 'Provida';

UPDATE public.trabajadores
SET tipo_cuenta = 'Cuenta vista / CuentaRUT'
WHERE tipo_cuenta = 'Cuenta vista';

UPDATE public.trabajadores
SET rut = '00.000.000-0'
WHERE id = '00000000-0000-4000-8000-000000000031'
  AND rut = '00.000.000-1';

UPDATE public.trabajadores
SET rut = '00.000.001-9'
WHERE id = '00000000-0000-4000-8000-000000000032'
  AND rut = '00.000.000-2';

ALTER TABLE public.trabajadores
  ADD CONSTRAINT trabajadores_afp_check
  CHECK (afp IS NULL OR afp IN ('Capital', 'Cuprum', 'Habitat', 'Modelo', 'PlanVital', 'ProVida', 'Uno'));

COMMIT;
