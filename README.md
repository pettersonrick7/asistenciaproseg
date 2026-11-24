# Asistencia, RR. HH. y Nómina

Plataforma operativa unificada construida con Next.js 16, TypeScript, Supabase, PostgreSQL y PostGIS. La asistencia conserva la verdad operativa; la nómina mantiene interpretación, procedencia, ajustes, revisiones y snapshots inmutables.

> Las reglas fiscales y de prorrateo siguen **provisionales** hasta que RH y el responsable contable aprueben una matriz de ejemplos. El sistema rechaza el cierre cuando el conjunto de parámetros indica `provisional: true`.

## Arquitectura de verdad

- `profiles` representa la identidad de acceso de Supabase Auth.
- `employee_hr` representa el expediente laboral y de nómina.
- `attendance_events` conserva eventos aceptados y rechazados; no se reescriben.
- `attendance_adjustments` representa correcciones operativas aprobadas.
- `payroll_day_entries` materializa la interpretación de asistencia usada por nómina, con procedencia y fuente.
- `payroll_adjustments` representa ajustes monetarios con flujo de aprobación.
- `payroll_week_revisions`, `payroll_lines` y `payroll_line_items` guardan el cálculo publicado.
- `payroll_snapshots` congela el resultado aprobado y cerrado con checksum.
- El motor de cálculo es puro, determinista, versionado y usa aritmética decimal (`decimal.js`).

## Requisitos

- Bun 1.4 o posterior.
- Docker Desktop o Podman para Supabase local y las pruebas SQL/pgTAP.
- Un proyecto Supabase para el entorno remoto.

Sin Docker, la aplicación todavía puede compilarse y probarse con Vitest, pero no pueden ejecutarse `supabase db reset` ni `supabase test db`.

## Configuración

1. Instalar dependencias:

   ```bash
   bun install
   ```

2. Copiar `.env.example` a `.env.local` y configurar el entorno:

   | Variable | Uso |
   | --- | --- |
   | `NEXT_PUBLIC_SUPABASE_URL` | URL pública de Supabase |
   | `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Clave publicable para el navegador |
   | `NEXT_PUBLIC_SITE_URL` | URL pública de la aplicación |
   | `SUPABASE_URL` | URL usada por el servidor |
   | `SUPABASE_SECRET_KEY` | Secret Key; solo servidor |
   | `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `ADMIN_FULL_NAME` | Solo para el bootstrap local |

3. Levantar y preparar Supabase local:

   ```bash
   bun run db:start
   bun run db:reset
   bun run db:test
   ```

4. Para el entorno remoto, iniciar sesión, vincular el proyecto y ensayar las migraciones antes de cualquier cierre:

   ```bash
   bunx supabase login
   bunx supabase link --project-ref <PROJECT_REF>
   ```

En Supabase Auth, agregar `${NEXT_PUBLIC_SITE_URL}/auth/callback?next=/change-password` como URL de redirección. El registro público permanece deshabilitado.

## Rutas y responsabilidades

| Rol | Superficie principal |
| --- | --- |
| `admin` | Toda la aplicación, configuración global, cuentas del sistema, cierre y reapertura de nómina |
| `rh` | Empleados, asistencia, reportes, ajustes y preparación/aprobación de nómina |
| `supervisor` | Team, revisión, incidencias y reportes de asistencia de su equipo |
| `employee` | Checada, historial e incidencias propias |

- `/admin/payroll/employees` es el directorio operativo de empleados y expedientes HR.
- `/admin/employees` es el directorio **Admin-only** de cuentas del sistema, roles y acceso no operativo.
- `/admin/payroll/employees/[id]` concentra términos, asistencia, nómina, acceso, dispositivos y auditoría.
- `/admin/payroll/weeks/[id]` es el espacio de cálculo, reconciliación, aprobación, cierre e historial.
- `/admin/reports` contiene los reportes acotados y las exportaciones PDF/XLSX.
- Los artefactos de nómina se generan exclusivamente desde snapshots cerrados.

## Migraciones

| Migración | Responsabilidad |
| --- | --- |
| `0001`–`0012` | Identidad, estaciones, geocerca, RLS, dispositivos, checada, horarios y asignaciones |
| `0013`–`0017` | `employee_hr`, semanas, entradas de nómina, ajustes, líneas y snapshots |
| `0018` | Catálogo de puestos |
| `0019` | Parámetros versionados, términos laborales y metadatos de revisión |
| `0020` | RPCs transaccionales de cierre y reapertura |
| `0021` | Invariantes de periodos, procedencia manual, monotonicidad, inmutabilidad y sanitización de snapshots |
| `0022` | Publicación/aprobación atómicas, diagnósticos inmutables, invalidación laboral y sincronización de acceso |
| `0023` | Snapshot schema v2, identidad capturada de empleado/estación/puesto y manifiestos inmutables de artefactos |
| `0024` | Publicación de cálculo exclusivamente en servidor mediante `service_role` y actor Admin/RH explícito |

Las migraciones son aditivas y secuenciales. `0021` puede abortar si encuentra periodos solapados existentes; se deben reconciliar esos datos antes de aplicarla.

## Ciclo de nómina

1. Crear un periodo no solapado.
2. Sincronizar asistencia sin sobrescribir una resolución `rh_manual` ni mover días a otro periodo.
3. Resolver términos laborales aplicables; una alta o baja a mitad de periodo bloquea el cálculo hasta que exista una regla de prorrateo aprobada.
4. Calcular en el servidor y publicar una revisión atómica con líneas, conceptos, diagnósticos, checksum de entrada y versión de fuente. La RPC de publicación no es ejecutable por el navegador.
5. Resolver días pendientes, ajustes pendientes, bloqueadores y diferencias de reconciliación.
6. Aprobar la revisión actual mediante la RPC transaccional.
7. Cerrar como Admin. La RPC construye el snapshot desde filas persistidas, valida totales y congela el resultado.
8. Generar XLSX, resumen PDF, recibo individual o batch desde el snapshot cerrado.

Cambios posteriores en asistencia, términos o estado laboral incrementan la versión de fuente y marcan abierta la revisión afectada. Una nómina cerrada no se modifica: una corrección requiere reapertura formal y una nueva revisión.

## Reportes y documentos

- Reportes de asistencia, incidencias, variaciones y registro de nómina.
- XLSX de registro con pestañas `Resumen`, `Empleados` y `Conceptos`, celdas numéricas tipadas y sin fórmulas.
- PDF de resumen y recibos internos deterministas, con plantilla versionada.
- Checksums de snapshot y de artefacto en las respuestas de descarga.
- Manifiestos inmutables por artefacto con checksum del archivo, checksum del snapshot, alcance, versión de renderer/plantilla, actor y hora.
- Sin coordenadas GPS, notas internas ni identificadores fiscales en exportaciones generales.

Los recibos se etiquetan como **recibo interno de nómina**; no sustituyen comprobantes fiscales oficiales.

## Seguridad

- RLS y validación de rol se aplican en servidor y base de datos.
- La geocerca se calcula en PostGIS, en metros. La precisión GPS reportada nunca se resta al radio.
- Identificadores, rol, fecha, hora, estado, distancia, aprobación y totales no se aceptan como autoridad desde el navegador.
- Los eventos de asistencia y la auditoría no admiten escritura directa desde la aplicación.
- Las revisiones, líneas, conceptos y snapshots tienen controles de escritura e inmutabilidad.
- La publicación de cálculos exige `service_role` en servidor y un actor Admin/RH validado en base de datos; el rol `authenticated` no puede invocarla directamente.
- Los parámetros usados por una revisión conservan versión, checksum y vigencia.
- Los errores de sincronización entre Auth y PostgreSQL no se ocultan: la base de datos conserva el estado autoritativo y Auth se compensa con una advertencia explícita.

## Desarrollo y validación

```bash
bun run dev
bun run lint
bun run typecheck
bun run test
bun run build
bun run db:test
```

Vitest cubre permisos, motor, términos efectivos, sincronización, publicación, reconciliación, reportes, filtros y renderizadores. Las pruebas SQL/pgTAP cubren RLS, guardas de administrador, configuración, invariantes de nómina, publicación/aprobación atómicas, idempotencia, cierre provisional e invalidación por cambios laborales.

## Primer administrador

El bootstrap es un proceso local controlado; no existe un endpoint público para elevar privilegios.

```bash
bun --env-file=.env.local scripts/bootstrap-admin.ts
```

Después de crear la cuenta, retirar `ADMIN_PASSWORD` del entorno local y entregar la contraseña temporal únicamente por un canal seguro.

## Estado de liberación

Antes de habilitar cierres productivos se requiere:

1. matriz de reglas y ejemplos reconciliados por el responsable contable;
2. parámetros no provisionales con vigencia y checksum;
3. ensayo de migraciones `0013`–`0024` en staging;
4. ejecución de pgTAP contra PostgreSQL real;
5. recorridos autenticados de Admin, RH, Supervisor y Empleado;
6. pruebas concurrentes de publicación, aprobación, cierre y reapertura.

Hasta entonces, el flujo debe usarse en staging y los documentos conservarán la etiqueta de resultado provisional o interno.
