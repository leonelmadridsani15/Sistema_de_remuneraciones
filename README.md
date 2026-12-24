# Sistema de remuneraciones

Base de una plataforma SaaS multiempresa de gestión de personas y
remuneraciones para Chile, construida con Next.js App Router, TypeScript,
PostgreSQL y Supabase.

## Requisitos

- Node.js 20.19 o superior
- npm
- Un proyecto Supabase

## Desarrollo local

```bash
npm install
npm run dev
```

Abre [http://localhost:3000](http://localhost:3000). La ruta inicial redirige al
panel de configuración.

## Configuración de Supabase

Configura `.env.local` en la raíz del proyecto con los valores de Supabase
(Project Settings > API):

```env
NEXT_PUBLIC_SUPABASE_URL=https://<project-ref>.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=<publishable-key>
SUPABASE_SERVICE_ROLE_KEY=<service-role-secret>
```

`SUPABASE_SERVICE_ROLE_KEY` solo se utiliza en el servidor para crear cuentas de
administradores. Nunca la expongas con el prefijo `NEXT_PUBLIC_` ni la uses en
componentes cliente o en el proxy.

Si la base ya fue creada con etapas anteriores, ejecuta en **Supabase > SQL Editor**
las migraciones pendientes `002_profile_bootstrap.sql` a
`008_finiquitos.sql`, en orden. Si aún no existe, aplica
`001_initial_schema.sql`, luego `002` a `008`, y finalmente `supabase/seed.sql`.

La migración `004_contratos_documentos.sql` crea el bucket privado `contratos`
(límite 10 MB) y políticas de lectura, carga y eliminación que validan el rol
activo y la empresa de la carpeta raíz. Los documentos se consultan mediante
URLs firmadas temporales; no hagas público el bucket.

La migración `005_turnos_asistencia.sql` transforma la tabla anterior
`asistencia` a `asistencias`, conserva sus registros y agrega duración trabajada,
horas extras, estado activo de turnos, índices y políticas tenant-scoped.

La migración `006_vacaciones_ausencias.sql` adapta las solicitudes de ausencia
existentes, conserva su historial, agrega datos de resolución y reemplaza el tipo
`administrativo` por `dia_administrativo`.

La migración `007_remuneraciones_liquidaciones.sql` adapta el esquema de conceptos
y liquidaciones, conserva los registros anteriores, y crea parámetros previsionales
por empresa y período. Antes de generar un mes, completa manualmente el sueldo
mínimo, UF, UTM y topes imponibles de ese período en **Liquidaciones > Parámetros**.
Las tasas y tablas incluidas en el motor son una base operativa: deben revisarse
con la normativa vigente y la asesoría contable/laboral antes de emitir pagos.
Los contratos a honorarios se excluyen deliberadamente del cálculo de dependientes.

La migración `008_finiquitos.sql` agrega los finiquitos con aislamiento por empresa
y las funciones transaccionales para emitirlos o anularlos. Antes de crear un
borrador, configura el valor UF del período de término. La base mensual se prellena
con la última liquidación emitida/pagada o el sueldo contractual y puede editarse;
el saldo de vacaciones también es estimado y editable. El cálculo y el documento
son referenciales: valida la base conforme al artículo 172, el valor UF aplicable
y cada causal con asesoría laboral antes de emitir o firmar.

La sección **Reportes de nómina** exporta liquidaciones emitidas y pagadas, con
opción de incluir borradores. Los reportes Previred y de centralización son CSV
resumen del sistema; el LRE se entrega delimitado por punto y coma. Revisa y
contrasta los archivos con las especificaciones vigentes antes de declararlos:
la DT exige mantener exactamente los encabezados de su plantilla oficial y el
CSV LRE generado aquí es un resumen y no está validado para carga directa.
Consulta la [guía del LRE de la Dirección del Trabajo](https://www.dt.gob.cl/portal/1626/w3-article-119843.html)
y confirma los códigos de Previred con sus tablas de equivalencia vigentes.

Para crear el primer superadmin, crea el usuario en **Authentication > Users**
y luego inserta su perfil desde SQL Editor usando el UUID, correo y empresa de
ese usuario. Si hay una sola empresa activa, `empresa_id` también puede ser
`NULL`; el panel la asociará automáticamente. Con varias empresas, asígnale una:

```sql
INSERT INTO public.perfiles (id, empresa_id, nombre_completo, email, rol)
VALUES ('<auth-user-uuid>', '<empresa-uuid>', '<nombre>', '<correo>', 'superadmin');
```

Los administradores pueden crearse desde la sección **Administradores** del
panel, disponible solo para superadmin. No hay registro público en la aplicación.

El seed usa nombres, RUT, contacto y cuentas ficticios; no crea usuarios de
autenticación ni perfiles.

`NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` es una clave pública protegida por RLS.
No agregues `service_role`, claves secretas ni credenciales privadas a variables
`NEXT_PUBLIC_*` ni al navegador.

## Estructura principal

- `src/app`: rutas y pantallas iniciales.
- `src/components`: componentes compartidos de interfaz.
- `src/modules`: funcionalidades organizadas por dominio.
- `src/lib/supabase`: clientes tipados de navegador y servidor.
- `src/types/database.ts`: interfaces y tipos de la base de datos.
- `supabase/migrations`: esquema, funciones y políticas RLS.
- `supabase/seed.sql`: datos de demostración.

Los clientes SSR usan cookies. El Proxy renueva la sesión y verifica el perfil
activo y su rol antes de permitir el acceso a las rutas protegidas.

## Comandos

```bash
npm run dev
npm run lint
npm run build
```

## Validación

```bash
npm run lint
npx tsc --noEmit
npm run build
```
