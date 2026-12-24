-- Datos ficticios de demostración. Los RUT y datos bancarios no corresponden a personas reales.
BEGIN;

INSERT INTO public.empresas (
  id, razon_social, rut, giro, direccion, comuna, telefono, email
) VALUES (
  '00000000-0000-4000-8000-000000000001',
  'F-STACK Mantención Automotriz SpA',
  '00.000.000-0',
  'Mantención automotriz (datos ficticios)',
  'Av. Demostración 100',
  'Santiago',
  '+56 9 0000 0000',
  'contacto@example.invalid'
)
ON CONFLICT (id) DO UPDATE SET
  razon_social = EXCLUDED.razon_social,
  rut = EXCLUDED.rut,
  giro = EXCLUDED.giro,
  direccion = EXCLUDED.direccion,
  comuna = EXCLUDED.comuna,
  telefono = EXCLUDED.telefono,
  email = EXCLUDED.email;

INSERT INTO public.departamentos (id, empresa_id, nombre, descripcion) VALUES
  (
    '00000000-0000-4000-8000-000000000011',
    '00000000-0000-4000-8000-000000000001',
    'Taller Mecánico',
    'Área de servicio y mantención.'
  ),
  (
    '00000000-0000-4000-8000-000000000012',
    '00000000-0000-4000-8000-000000000001',
    'Administración',
    'Área administrativa y de personas.'
  )
ON CONFLICT (id) DO UPDATE SET
  empresa_id = EXCLUDED.empresa_id,
  nombre = EXCLUDED.nombre,
  descripcion = EXCLUDED.descripcion;

INSERT INTO public.cargos (id, empresa_id, departamento_id, nombre) VALUES
  (
    '00000000-0000-4000-8000-000000000021',
    '00000000-0000-4000-8000-000000000001',
    '00000000-0000-4000-8000-000000000011',
    'Mecánico Automotriz'
  ),
  (
    '00000000-0000-4000-8000-000000000022',
    '00000000-0000-4000-8000-000000000001',
    '00000000-0000-4000-8000-000000000012',
    'Asistente RR. HH.'
  )
ON CONFLICT (id) DO UPDATE SET
  empresa_id = EXCLUDED.empresa_id,
  departamento_id = EXCLUDED.departamento_id,
  nombre = EXCLUDED.nombre;

INSERT INTO public.trabajadores (
  id, empresa_id, rut, nombres, apellido_paterno, apellido_materno,
  fecha_nacimiento, email, telefono, direccion, afp, sistema_salud,
  isapre_nombre, plan_isapre_uf, cargas_familiares, banco, tipo_cuenta,
  numero_cuenta, activo
) VALUES
  (
    '00000000-0000-4000-8000-000000000031',
    '00000000-0000-4000-8000-000000000001',
    '00.000.000-0',
    'Trabajador Demo Uno',
    'Ejemplo',
    'Ficticio',
    '1990-04-12',
    'trabajador1@example.invalid',
    '+56 9 0000 0001',
    'Dirección ficticia 1',
    'Habitat',
    'Fonasa',
    NULL,
    0,
    0,
    'Banco Demo',
    'Cuenta vista / CuentaRUT',
    '0000000001',
    true
  ),
  (
    '00000000-0000-4000-8000-000000000032',
    '00000000-0000-4000-8000-000000000001',
    '00.000.001-9',
    'Trabajadora Demo Dos',
    'Ejemplo',
    'Ficticio',
    '1993-09-25',
    'trabajador2@example.invalid',
    '+56 9 0000 0002',
    'Dirección ficticia 2',
    'Modelo',
    'Isapre',
    'Isapre Demo',
    2.500,
    1,
    'Banco Demo',
    'Cuenta vista / CuentaRUT',
    '0000000002',
    true
  )
ON CONFLICT (id) DO UPDATE SET
  empresa_id = EXCLUDED.empresa_id,
  rut = EXCLUDED.rut,
  nombres = EXCLUDED.nombres,
  apellido_paterno = EXCLUDED.apellido_paterno,
  apellido_materno = EXCLUDED.apellido_materno,
  fecha_nacimiento = EXCLUDED.fecha_nacimiento,
  email = EXCLUDED.email,
  telefono = EXCLUDED.telefono,
  direccion = EXCLUDED.direccion,
  afp = EXCLUDED.afp,
  sistema_salud = EXCLUDED.sistema_salud,
  isapre_nombre = EXCLUDED.isapre_nombre,
  plan_isapre_uf = EXCLUDED.plan_isapre_uf,
  cargas_familiares = EXCLUDED.cargas_familiares,
  banco = EXCLUDED.banco,
  tipo_cuenta = EXCLUDED.tipo_cuenta,
  numero_cuenta = EXCLUDED.numero_cuenta,
  activo = EXCLUDED.activo;

INSERT INTO public.contratos (
  id, empresa_id, trabajador_id, cargo_id, tipo_contrato, fecha_inicio,
  fecha_termino, sueldo_base, gratificacion_legal, horas_semanales, estado
) VALUES
  (
    '00000000-0000-4000-8000-000000000041',
    '00000000-0000-4000-8000-000000000001',
    '00000000-0000-4000-8000-000000000031',
    '00000000-0000-4000-8000-000000000021',
    'indefinido',
    '2024-01-08',
    NULL,
    850000,
    true,
    44,
    'vigente'
  ),
  (
    '00000000-0000-4000-8000-000000000042',
    '00000000-0000-4000-8000-000000000001',
    '00000000-0000-4000-8000-000000000032',
    '00000000-0000-4000-8000-000000000022',
    'indefinido',
    '2024-04-01',
    NULL,
    920000,
    true,
    44,
    'vigente'
  )
ON CONFLICT (id) DO UPDATE SET
  empresa_id = EXCLUDED.empresa_id,
  trabajador_id = EXCLUDED.trabajador_id,
  cargo_id = EXCLUDED.cargo_id,
  tipo_contrato = EXCLUDED.tipo_contrato,
  fecha_inicio = EXCLUDED.fecha_inicio,
  fecha_termino = EXCLUDED.fecha_termino,
  sueldo_base = EXCLUDED.sueldo_base,
  gratificacion_legal = EXCLUDED.gratificacion_legal,
  horas_semanales = EXCLUDED.horas_semanales,
  estado = EXCLUDED.estado;

INSERT INTO public.turnos (
  id, empresa_id, nombre, hora_entrada, hora_salida, minutos_colacion, activo
) VALUES (
  '00000000-0000-4000-8000-000000000051',
  '00000000-0000-4000-8000-000000000001',
  'Turno Taller',
  '08:30',
  '18:00',
  60,
  true
)
ON CONFLICT (id) DO UPDATE SET
  empresa_id = EXCLUDED.empresa_id,
  nombre = EXCLUDED.nombre,
  hora_entrada = EXCLUDED.hora_entrada,
  hora_salida = EXCLUDED.hora_salida,
  minutos_colacion = EXCLUDED.minutos_colacion,
  activo = EXCLUDED.activo;

INSERT INTO public.asistencias (
  id, empresa_id, trabajador_id, turno_id, fecha, hora_entrada,
  hora_salida, minutos_atraso, horas_trabajadas, horas_extras, estado, observacion
) VALUES
  (
    '00000000-0000-4000-8000-000000000061',
    '00000000-0000-4000-8000-000000000001',
    '00000000-0000-4000-8000-000000000031',
    '00000000-0000-4000-8000-000000000051',
    '2026-12-23',
    '08:30',
    '18:00',
    0,
    8.5,
    0,
    'presente',
    'Registro ficticio de demostración.'
  ),
  (
    '00000000-0000-4000-8000-000000000062',
    '00000000-0000-4000-8000-000000000001',
    '00000000-0000-4000-8000-000000000032',
    '00000000-0000-4000-8000-000000000051',
    '2026-12-23',
    '08:35',
    '18:00',
    5,
    8.42,
    0,
    'atraso',
    'Registro ficticio de demostración.'
  )
ON CONFLICT (empresa_id, trabajador_id, fecha) DO UPDATE SET
  id = EXCLUDED.id,
  empresa_id = EXCLUDED.empresa_id,
  trabajador_id = EXCLUDED.trabajador_id,
  turno_id = EXCLUDED.turno_id,
  fecha = EXCLUDED.fecha,
  hora_entrada = EXCLUDED.hora_entrada,
  hora_salida = EXCLUDED.hora_salida,
  minutos_atraso = EXCLUDED.minutos_atraso,
  horas_trabajadas = EXCLUDED.horas_trabajadas,
  horas_extras = EXCLUDED.horas_extras,
  estado = EXCLUDED.estado,
  observacion = EXCLUDED.observacion;

INSERT INTO public.horas_extras (
  id, empresa_id, trabajador_id, fecha, cantidad_horas, recargo_porcentaje,
  motivo, estado
) VALUES (
  '00000000-0000-4000-8000-000000000071',
  '00000000-0000-4000-8000-000000000001',
  '00000000-0000-4000-8000-000000000031',
  '2026-12-22',
  2,
  50,
  'Apoyo ficticio en cierre de mantención.',
  'pendiente'
)
ON CONFLICT (id) DO UPDATE SET
  empresa_id = EXCLUDED.empresa_id,
  trabajador_id = EXCLUDED.trabajador_id,
  fecha = EXCLUDED.fecha,
  cantidad_horas = EXCLUDED.cantidad_horas,
  recargo_porcentaje = EXCLUDED.recargo_porcentaje,
  motivo = EXCLUDED.motivo,
  estado = EXCLUDED.estado;

INSERT INTO public.vacaciones_saldos (
  id, empresa_id, trabajador_id, dias_acumulados, dias_tomados, dias_disponibles
) VALUES
  (
    '00000000-0000-4000-8000-000000000081',
    '00000000-0000-4000-8000-000000000001',
    '00000000-0000-4000-8000-000000000031',
    15,
    5,
    10
  ),
  (
    '00000000-0000-4000-8000-000000000082',
    '00000000-0000-4000-8000-000000000001',
    '00000000-0000-4000-8000-000000000032',
    15,
    2,
    13
  )
ON CONFLICT (id) DO UPDATE SET
  empresa_id = EXCLUDED.empresa_id,
  trabajador_id = EXCLUDED.trabajador_id,
  dias_acumulados = EXCLUDED.dias_acumulados,
  dias_tomados = EXCLUDED.dias_tomados,
  dias_disponibles = EXCLUDED.dias_disponibles;

INSERT INTO public.solicitudes_ausencia (
  id, empresa_id, trabajador_id, tipo, fecha_inicio, fecha_fin,
  dias_habiles, estado, motivo
) VALUES (
  '00000000-0000-4000-8000-000000000091',
  '00000000-0000-4000-8000-000000000001',
  '00000000-0000-4000-8000-000000000032',
  'vacaciones',
  '2026-12-29',
  '2026-12-30',
  2,
  'pendiente',
  'Solicitud ficticia de vacaciones.'
)
ON CONFLICT (id) DO UPDATE SET
  empresa_id = EXCLUDED.empresa_id,
  trabajador_id = EXCLUDED.trabajador_id,
  tipo = EXCLUDED.tipo,
  fecha_inicio = EXCLUDED.fecha_inicio,
  fecha_fin = EXCLUDED.fecha_fin,
  dias_habiles = EXCLUDED.dias_habiles,
  estado = EXCLUDED.estado,
  motivo = EXCLUDED.motivo;

INSERT INTO public.conceptos_remuneracion (
  id, empresa_id, codigo, nombre, tipo, tributable, monto_default
) VALUES
  (
    '00000000-0000-4000-8000-000000000101',
    '00000000-0000-4000-8000-000000000001',
    'BONO_PRODUCCION',
    'Bono Producción',
    'haber_imponible',
    true,
    0
  ),
  (
    '00000000-0000-4000-8000-000000000102',
    '00000000-0000-4000-8000-000000000001',
    'BONO_ASISTENCIA',
    'Bono Asistencia',
    'haber_imponible',
    true,
    0
  ),
  (
    '00000000-0000-4000-8000-000000000103',
    '00000000-0000-4000-8000-000000000001',
    'COLACION',
    'Colación',
    'haber_no_imponible',
    false,
    0
  ),
  (
    '00000000-0000-4000-8000-000000000104',
    '00000000-0000-4000-8000-000000000001',
    'MOVILIZACION',
    'Movilización',
    'haber_no_imponible',
    false,
    0
  ),
  (
    '00000000-0000-4000-8000-000000000105',
    '00000000-0000-4000-8000-000000000001',
    'COTIZACION_AFP',
    'Cotización AFP',
    'descuento_legal',
    false,
    0
  ),
  (
    '00000000-0000-4000-8000-000000000106',
    '00000000-0000-4000-8000-000000000001',
    'COTIZACION_SALUD',
    'Cotización Salud',
    'descuento_legal',
    false,
    0
  ),
  (
    '00000000-0000-4000-8000-000000000107',
    '00000000-0000-4000-8000-000000000001',
    'SEGURO_CESANTIA',
    'Seguro Cesantía',
    'descuento_legal',
    false,
    0
  )
ON CONFLICT (id) DO UPDATE SET
  empresa_id = EXCLUDED.empresa_id,
  codigo = EXCLUDED.codigo,
  nombre = EXCLUDED.nombre,
  tipo = EXCLUDED.tipo,
  tributable = EXCLUDED.tributable,
  monto_default = EXCLUDED.monto_default;

COMMIT;
