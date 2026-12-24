BEGIN;

CREATE TABLE public.empresas (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  razon_social text NOT NULL,
  rut text NOT NULL UNIQUE,
  giro text,
  direccion text,
  comuna text,
  telefono text,
  email text,
  activa boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.perfiles (
  id uuid PRIMARY KEY REFERENCES auth.users (id) ON DELETE CASCADE,
  empresa_id uuid REFERENCES public.empresas (id) ON DELETE RESTRICT,
  nombre_completo text NOT NULL,
  email text NOT NULL,
  rol text NOT NULL CHECK (rol IN ('superadmin', 'admin')),
  activo boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (empresa_id, id)
);

CREATE TABLE public.departamentos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  empresa_id uuid NOT NULL REFERENCES public.empresas (id) ON DELETE RESTRICT,
  nombre text NOT NULL,
  descripcion text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (empresa_id, id),
  UNIQUE (empresa_id, nombre)
);

CREATE TABLE public.cargos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  empresa_id uuid NOT NULL REFERENCES public.empresas (id) ON DELETE RESTRICT,
  departamento_id uuid,
  nombre text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (empresa_id, id),
  FOREIGN KEY (empresa_id, departamento_id)
    REFERENCES public.departamentos (empresa_id, id) ON DELETE RESTRICT
);

CREATE TABLE public.trabajadores (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  empresa_id uuid NOT NULL REFERENCES public.empresas (id) ON DELETE RESTRICT,
  rut text NOT NULL,
  nombres text,
  apellido_paterno text,
  apellido_materno text,
  fecha_nacimiento date,
  email text,
  telefono text,
  direccion text,
  afp text CHECK (afp IS NULL OR afp IN ('Habitat', 'Provida', 'Capital', 'Modelo', 'Uno', 'PlanVital')),
  sistema_salud text CHECK (sistema_salud IS NULL OR sistema_salud IN ('Fonasa', 'Isapre')),
  isapre_nombre text,
  plan_isapre_uf numeric(6,3) NOT NULL DEFAULT 0 CHECK (plan_isapre_uf >= 0),
  cargas_familiares integer NOT NULL DEFAULT 0 CHECK (cargas_familiares >= 0),
  banco text,
  tipo_cuenta text,
  numero_cuenta text,
  activo boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (empresa_id, id),
  UNIQUE (empresa_id, rut)
);

CREATE TABLE public.contratos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  empresa_id uuid NOT NULL REFERENCES public.empresas (id) ON DELETE RESTRICT,
  trabajador_id uuid NOT NULL,
  cargo_id uuid,
  tipo_contrato text NOT NULL CHECK (tipo_contrato IN ('indefinido', 'plazo_fijo', 'obra_faena', 'honorarios')),
  fecha_inicio date NOT NULL,
  fecha_termino date,
  sueldo_base numeric(12,2) NOT NULL DEFAULT 0 CHECK (sueldo_base >= 0),
  gratificacion_legal boolean NOT NULL DEFAULT true,
  horas_semanales integer NOT NULL DEFAULT 44 CHECK (horas_semanales > 0),
  estado text NOT NULL DEFAULT 'vigente' CHECK (estado IN ('vigente', 'finalizado', 'anexo_pendiente')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (empresa_id, id),
  FOREIGN KEY (empresa_id, trabajador_id)
    REFERENCES public.trabajadores (empresa_id, id) ON DELETE RESTRICT,
  FOREIGN KEY (empresa_id, cargo_id)
    REFERENCES public.cargos (empresa_id, id) ON DELETE RESTRICT,
  CHECK (fecha_termino IS NULL OR fecha_termino >= fecha_inicio)
);

CREATE TABLE public.turnos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  empresa_id uuid NOT NULL REFERENCES public.empresas (id) ON DELETE RESTRICT,
  nombre text NOT NULL,
  hora_entrada time NOT NULL,
  hora_salida time NOT NULL,
  minutos_colacion integer NOT NULL DEFAULT 60 CHECK (minutos_colacion >= 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (empresa_id, id)
);

CREATE TABLE public.asistencia (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  empresa_id uuid NOT NULL REFERENCES public.empresas (id) ON DELETE RESTRICT,
  trabajador_id uuid NOT NULL,
  turno_id uuid,
  fecha date NOT NULL,
  hora_entrada timestamptz,
  hora_salida timestamptz,
  minutos_atraso integer NOT NULL DEFAULT 0 CHECK (minutos_atraso >= 0),
  estado text NOT NULL DEFAULT 'presente'
    CHECK (estado IN ('presente', 'ausente', 'atraso', 'licencia', 'vacaciones', 'permiso', 'feriado')),
  observacion text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (empresa_id, id),
  UNIQUE (empresa_id, trabajador_id, fecha),
  FOREIGN KEY (empresa_id, trabajador_id)
    REFERENCES public.trabajadores (empresa_id, id) ON DELETE RESTRICT,
  FOREIGN KEY (empresa_id, turno_id)
    REFERENCES public.turnos (empresa_id, id) ON DELETE RESTRICT,
  CHECK (hora_salida IS NULL OR hora_entrada IS NULL OR hora_salida >= hora_entrada)
);

CREATE TABLE public.horas_extras (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  empresa_id uuid NOT NULL REFERENCES public.empresas (id) ON DELETE RESTRICT,
  trabajador_id uuid NOT NULL,
  fecha date NOT NULL,
  cantidad_horas numeric(5,2) NOT NULL CHECK (cantidad_horas > 0),
  recargo_porcentaje integer NOT NULL DEFAULT 50 CHECK (recargo_porcentaje IN (50, 100)),
  motivo text,
  estado text NOT NULL DEFAULT 'pendiente'
    CHECK (estado IN ('pendiente', 'aprobada', 'rechazada', 'pagada')),
  aprobada_por uuid REFERENCES public.perfiles (id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (empresa_id, id),
  FOREIGN KEY (empresa_id, trabajador_id)
    REFERENCES public.trabajadores (empresa_id, id) ON DELETE RESTRICT
);

CREATE TABLE public.vacaciones_saldos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  empresa_id uuid NOT NULL REFERENCES public.empresas (id) ON DELETE RESTRICT,
  trabajador_id uuid NOT NULL,
  dias_acumulados numeric(6,2) NOT NULL DEFAULT 0 CHECK (dias_acumulados >= 0),
  dias_tomados numeric(6,2) NOT NULL DEFAULT 0 CHECK (dias_tomados >= 0),
  dias_disponibles numeric(6,2) NOT NULL DEFAULT 0 CHECK (dias_disponibles >= 0),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (empresa_id, id),
  UNIQUE (empresa_id, trabajador_id),
  FOREIGN KEY (empresa_id, trabajador_id)
    REFERENCES public.trabajadores (empresa_id, id) ON DELETE RESTRICT
);

CREATE TABLE public.solicitudes_ausencia (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  empresa_id uuid NOT NULL REFERENCES public.empresas (id) ON DELETE RESTRICT,
  trabajador_id uuid NOT NULL,
  tipo text NOT NULL
    CHECK (tipo IN ('vacaciones', 'permiso_con_goce', 'permiso_sin_goce', 'licencia_medica', 'administrativo')),
  fecha_inicio date NOT NULL,
  fecha_fin date NOT NULL,
  dias_habiles numeric(5,2) NOT NULL CHECK (dias_habiles > 0),
  estado text NOT NULL DEFAULT 'pendiente'
    CHECK (estado IN ('pendiente', 'aprobada', 'rechazada', 'cancelada')),
  motivo text,
  aprobada_por uuid REFERENCES public.perfiles (id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (empresa_id, id),
  FOREIGN KEY (empresa_id, trabajador_id)
    REFERENCES public.trabajadores (empresa_id, id) ON DELETE RESTRICT,
  CHECK (fecha_fin >= fecha_inicio)
);

CREATE TABLE public.parametros_previsionales (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  periodo_anio integer NOT NULL CHECK (periodo_anio >= 2000),
  periodo_mes integer NOT NULL CHECK (periodo_mes BETWEEN 1 AND 12),
  valor_uf numeric(10,2),
  valor_utm numeric(10,2),
  sueldo_minimo numeric(10,2),
  tope_imponible_afp_uf numeric(6,2) DEFAULT 84.3,
  tope_imponible_afc_uf numeric(6,2) DEFAULT 126.6,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (periodo_anio, periodo_mes),
  CHECK (valor_uf IS NULL OR valor_uf > 0),
  CHECK (valor_utm IS NULL OR valor_utm > 0),
  CHECK (sueldo_minimo IS NULL OR sueldo_minimo >= 0)
);

CREATE TABLE public.conceptos_remuneracion (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  empresa_id uuid NOT NULL REFERENCES public.empresas (id) ON DELETE RESTRICT,
  codigo text NOT NULL,
  nombre text NOT NULL,
  tipo text NOT NULL
    CHECK (tipo IN ('haber_imponible', 'haber_no_imponible', 'descuento_legal', 'descuento_voluntario')),
  tributable boolean NOT NULL DEFAULT true,
  monto_default numeric(12,2) NOT NULL DEFAULT 0 CHECK (monto_default >= 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (empresa_id, id),
  UNIQUE (empresa_id, codigo)
);

CREATE TABLE public.anticipos_prestamos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  empresa_id uuid NOT NULL REFERENCES public.empresas (id) ON DELETE RESTRICT,
  trabajador_id uuid NOT NULL,
  tipo text NOT NULL CHECK (tipo IN ('anticipo', 'prestamo_empresa')),
  monto_total numeric(12,2) NOT NULL CHECK (monto_total > 0),
  cuotas integer NOT NULL DEFAULT 1 CHECK (cuotas > 0),
  cuota_actual integer NOT NULL DEFAULT 0 CHECK (cuota_actual >= 0),
  estado text NOT NULL DEFAULT 'activo' CHECK (estado IN ('activo', 'pagado', 'cancelado')),
  fecha_otorgamiento date NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (empresa_id, id),
  FOREIGN KEY (empresa_id, trabajador_id)
    REFERENCES public.trabajadores (empresa_id, id) ON DELETE RESTRICT,
  CHECK (cuota_actual <= cuotas)
);

CREATE TABLE public.liquidaciones (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  empresa_id uuid NOT NULL REFERENCES public.empresas (id) ON DELETE RESTRICT,
  trabajador_id uuid NOT NULL,
  contrato_id uuid NOT NULL,
  periodo_anio integer NOT NULL CHECK (periodo_anio >= 2000),
  periodo_mes integer NOT NULL CHECK (periodo_mes BETWEEN 1 AND 12),
  dias_trabajados integer NOT NULL DEFAULT 30 CHECK (dias_trabajados BETWEEN 0 AND 31),
  total_haberes_imponibles numeric(12,2) NOT NULL DEFAULT 0,
  total_haberes_no_imponibles numeric(12,2) NOT NULL DEFAULT 0,
  total_descuentos_legales numeric(12,2) NOT NULL DEFAULT 0,
  total_otros_descuentos numeric(12,2) NOT NULL DEFAULT 0,
  sueldo_liquido numeric(12,2) NOT NULL DEFAULT 0,
  estado text NOT NULL DEFAULT 'borrador' CHECK (estado IN ('borrador', 'calculada', 'pagada', 'anulada')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (empresa_id, id),
  UNIQUE (empresa_id, trabajador_id, periodo_anio, periodo_mes),
  FOREIGN KEY (empresa_id, trabajador_id)
    REFERENCES public.trabajadores (empresa_id, id) ON DELETE RESTRICT,
  FOREIGN KEY (empresa_id, contrato_id)
    REFERENCES public.contratos (empresa_id, id) ON DELETE RESTRICT
);

CREATE TABLE public.liquidacion_detalles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  empresa_id uuid NOT NULL REFERENCES public.empresas (id) ON DELETE RESTRICT,
  liquidacion_id uuid NOT NULL,
  concepto_id uuid,
  nombre_concepto text NOT NULL,
  tipo text NOT NULL
    CHECK (tipo IN ('haber_imponible', 'haber_no_imponible', 'descuento_legal', 'descuento_voluntario')),
  monto numeric(12,2) NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (empresa_id, id),
  FOREIGN KEY (empresa_id, liquidacion_id)
    REFERENCES public.liquidaciones (empresa_id, id) ON DELETE CASCADE,
  FOREIGN KEY (empresa_id, concepto_id)
    REFERENCES public.conceptos_remuneracion (empresa_id, id) ON DELETE RESTRICT
);

CREATE TABLE public.documentos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  empresa_id uuid NOT NULL REFERENCES public.empresas (id) ON DELETE RESTRICT,
  trabajador_id uuid,
  tipo text NOT NULL CHECK (tipo IN ('contrato', 'anexo', 'liquidacion', 'licencia_medica', 'finiquito', 'otro')),
  nombre_archivo text NOT NULL,
  storage_path text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (empresa_id, id),
  FOREIGN KEY (empresa_id, trabajador_id)
    REFERENCES public.trabajadores (empresa_id, id) ON DELETE RESTRICT
);

CREATE TABLE public.auditoria_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  empresa_id uuid NOT NULL REFERENCES public.empresas (id) ON DELETE RESTRICT,
  usuario_id uuid REFERENCES public.perfiles (id) ON DELETE SET NULL,
  accion text NOT NULL,
  tabla_afectada text NOT NULL,
  registro_id uuid,
  detalles jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX perfiles_empresa_id_idx ON public.perfiles (empresa_id);
CREATE INDEX departamentos_empresa_id_idx ON public.departamentos (empresa_id);
CREATE INDEX cargos_empresa_id_idx ON public.cargos (empresa_id);
CREATE INDEX trabajadores_empresa_id_idx ON public.trabajadores (empresa_id);
CREATE INDEX contratos_empresa_id_idx ON public.contratos (empresa_id);
CREATE INDEX contratos_trabajador_id_idx ON public.contratos (trabajador_id);
CREATE INDEX turnos_empresa_id_idx ON public.turnos (empresa_id);
CREATE INDEX asistencia_empresa_id_idx ON public.asistencia (empresa_id);
CREATE INDEX asistencia_trabajador_id_idx ON public.asistencia (trabajador_id);
CREATE INDEX asistencia_fecha_idx ON public.asistencia (fecha);
CREATE INDEX horas_extras_empresa_id_idx ON public.horas_extras (empresa_id);
CREATE INDEX horas_extras_trabajador_id_idx ON public.horas_extras (trabajador_id);
CREATE INDEX horas_extras_fecha_idx ON public.horas_extras (fecha);
CREATE INDEX vacaciones_saldos_empresa_id_idx ON public.vacaciones_saldos (empresa_id);
CREATE INDEX solicitudes_ausencia_empresa_id_idx ON public.solicitudes_ausencia (empresa_id);
CREATE INDEX solicitudes_ausencia_trabajador_id_idx ON public.solicitudes_ausencia (trabajador_id);
CREATE INDEX parametros_previsionales_periodo_idx
  ON public.parametros_previsionales (periodo_anio, periodo_mes);
CREATE INDEX conceptos_remuneracion_empresa_id_idx ON public.conceptos_remuneracion (empresa_id);
CREATE INDEX anticipos_prestamos_empresa_id_idx ON public.anticipos_prestamos (empresa_id);
CREATE INDEX anticipos_prestamos_trabajador_id_idx ON public.anticipos_prestamos (trabajador_id);
CREATE INDEX liquidaciones_empresa_id_idx ON public.liquidaciones (empresa_id);
CREATE INDEX liquidaciones_trabajador_id_idx ON public.liquidaciones (trabajador_id);
CREATE INDEX liquidaciones_periodo_idx ON public.liquidaciones (periodo_anio, periodo_mes);
CREATE INDEX liquidacion_detalles_empresa_id_idx ON public.liquidacion_detalles (empresa_id);
CREATE INDEX liquidacion_detalles_liquidacion_id_idx ON public.liquidacion_detalles (liquidacion_id);
CREATE INDEX documentos_empresa_id_idx ON public.documentos (empresa_id);
CREATE INDEX auditoria_logs_empresa_id_idx ON public.auditoria_logs (empresa_id);

CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

DO $$
DECLARE
  table_name text;
BEGIN
  FOREACH table_name IN ARRAY ARRAY[
    'empresas', 'perfiles', 'departamentos', 'cargos', 'trabajadores',
    'contratos', 'turnos', 'asistencia', 'horas_extras', 'vacaciones_saldos',
    'solicitudes_ausencia', 'conceptos_remuneracion', 'anticipos_prestamos',
    'liquidaciones'
  ]
  LOOP
    EXECUTE format(
      'CREATE TRIGGER set_updated_at BEFORE UPDATE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.set_updated_at()',
      table_name
    );
  END LOOP;
END;
$$;

CREATE OR REPLACE FUNCTION public.get_user_empresa_id()
RETURNS uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT p.empresa_id
  FROM public.perfiles AS p
  WHERE p.id = (SELECT auth.uid())
    AND p.activo = true
  LIMIT 1
$$;

CREATE OR REPLACE FUNCTION public.is_superadmin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.perfiles AS p
    WHERE p.id = (SELECT auth.uid())
      AND p.rol = 'superadmin'
      AND p.activo = true
  )
$$;

CREATE OR REPLACE FUNCTION public.guard_profile_privileges()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF public.is_superadmin() THEN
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

CREATE TRIGGER guard_profile_privileges
  BEFORE INSERT OR UPDATE ON public.perfiles
  FOR EACH ROW EXECUTE FUNCTION public.guard_profile_privileges();

ALTER TABLE public.empresas ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.perfiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.parametros_previsionales ENABLE ROW LEVEL SECURITY;

DO $$
DECLARE
  table_name text;
BEGIN
  FOREACH table_name IN ARRAY ARRAY[
    'departamentos', 'cargos', 'trabajadores', 'contratos', 'turnos',
    'asistencia', 'horas_extras', 'vacaciones_saldos', 'solicitudes_ausencia',
    'conceptos_remuneracion', 'anticipos_prestamos', 'liquidaciones',
    'liquidacion_detalles', 'documentos', 'auditoria_logs'
  ]
  LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', table_name);
    EXECUTE format(
      'CREATE POLICY tenant_access ON public.%I FOR ALL TO authenticated USING (public.is_superadmin() OR empresa_id = public.get_user_empresa_id()) WITH CHECK (public.is_superadmin() OR empresa_id = public.get_user_empresa_id())',
      table_name
    );
  END LOOP;
END;
$$;

CREATE POLICY empresas_tenant_access ON public.empresas
  FOR ALL TO authenticated
  USING (public.is_superadmin() OR id = public.get_user_empresa_id())
  WITH CHECK (public.is_superadmin() OR id = public.get_user_empresa_id());

CREATE POLICY perfiles_select_access ON public.perfiles
  FOR SELECT TO authenticated
  USING (
    public.is_superadmin()
    OR empresa_id = public.get_user_empresa_id()
    OR id = (SELECT auth.uid())
  );

CREATE POLICY perfiles_insert_access ON public.perfiles
  FOR INSERT TO authenticated
  WITH CHECK (
    public.is_superadmin()
    OR (empresa_id = public.get_user_empresa_id() AND rol = 'admin')
  );

CREATE POLICY perfiles_update_access ON public.perfiles
  FOR UPDATE TO authenticated
  USING (public.is_superadmin() OR empresa_id = public.get_user_empresa_id())
  WITH CHECK (
    public.is_superadmin()
    OR (empresa_id = public.get_user_empresa_id() AND rol = 'admin')
  );

CREATE POLICY perfiles_delete_access ON public.perfiles
  FOR DELETE TO authenticated
  USING (public.is_superadmin() OR empresa_id = public.get_user_empresa_id());

CREATE POLICY parametros_previsionales_read ON public.parametros_previsionales
  FOR SELECT TO authenticated
  USING (true);

CREATE POLICY parametros_previsionales_superadmin_write ON public.parametros_previsionales
  FOR ALL TO authenticated
  USING (public.is_superadmin())
  WITH CHECK (public.is_superadmin());

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE
  public.empresas,
  public.perfiles,
  public.departamentos,
  public.cargos,
  public.trabajadores,
  public.contratos,
  public.turnos,
  public.asistencia,
  public.horas_extras,
  public.vacaciones_saldos,
  public.solicitudes_ausencia,
  public.parametros_previsionales,
  public.conceptos_remuneracion,
  public.anticipos_prestamos,
  public.liquidaciones,
  public.liquidacion_detalles,
  public.documentos,
  public.auditoria_logs
TO authenticated;

GRANT EXECUTE ON FUNCTION public.get_user_empresa_id() TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_superadmin() TO authenticated;

COMMIT;
