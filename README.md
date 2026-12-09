# Café Cabra Agenda

Repositorio con frontend React/Vite y backend Hono/Cloudflare Workers separados mediante npm workspaces.

## Carpetas

- `frontend/`: pantallas React, navegación, estilos, logo oficial y cliente Better Auth.
- `backend/`: API, Better Auth, correos, configuración Cloudflare y acceso a D1.
- `backend/src/db/schema.ts`: esquema Drizzle aportado por el equipo.
- `backend/migrations/`: las migraciones de la base y sus snapshots.
- `shared/`: contratos públicos de cliente y servidor.
- `docs/`: arquitectura y procedimiento de integración.

## Desarrollo local

Utilizar Node.js 22 y npm. Desde la raíz:

```sh
npm ci
npm run db:migrate:local --workspace backend
npm run dev
```

La migración crea las tablas en D1 **local**. No copia los datos remotos de Cloudflare. Vite muestra la interfaz en http://localhost:5173 y reenvía `/api` al Worker en http://localhost:8787. `npm run dev:frontend` y `npm run dev:backend` permiten ejecutarlos por separado. Para detener el iniciador conjunto, presionar Ctrl+C o Q en su terminal.

`GET /api/health` verifica las tablas y el marcador `entorno` de D1. `environment` identifica el ambiente de configuración (`local`, `staging`, `production`); `entorno` identifica el marcador almacenado en la base y puede ser null en local. Devuelve 503 si no puede consultar el esquema.

El frontend contiene catálogo, detalle, calendario e inscripción. Consulta las actividades en D1 local mediante la API y permite guardar inscripciones gratuitas. Las actividades con pago siguen en modo de demostración.

## Autenticación y correo

La autenticación original se adaptó a `backend/src/auth/index.ts` y `/api/auth/*`, conservando la configuración de registro, sesiones y rate limiting de Better Auth. El cliente está en `frontend/src/services/auth-client.ts`. El panel ya cuenta con login, sesión y recuperación de contraseña por correo (ver la sección correspondiente más abajo).

Para probar autenticación, crear `backend/.dev.vars` a partir de `.dev.vars.example` si no existe y configurar `BETTER_AUTH_SECRET` con un valor local aleatorio. Generar uno con:

```sh
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

No versionar ni compartir ese archivo. Sin secreto, la API de autenticación devuelve 503. El origen local configurado es http://localhost:5173. En remoto, cada ambiente tiene su propia URL y lista de orígenes en Wrangler.

La ruta `POST /api/email/pagos` conserva el procesamiento RFC822 y las plantillas del equipo. Sin `RESEND_API_KEY` responde 503. No utilizar una clave real para pruebas que puedan enviar correos a terceros.

## Validación y esquema

```sh
npm run typecheck
npm run build
npm run db:generate --workspace backend
```

La compilación genera `frontend/dist` y empaqueta el backend con un dry-run de staging, sin publicar. Drizzle genera SQL local y no contiene credenciales remotas. Para aplicar las migraciones pendientes en Cloudflare existen comandos explícitos:

- `npm run db:list:dev --workspace backend`: consulta migraciones de desarrollo.
- `npm run db:migrate:dev --workspace backend`: aplica a D1 de desarrollo.
- `npm run db:migrate:prod --workspace backend`: aplica a D1 de producción.

No utilizar los comandos remotos durante el trabajo diario. Wrangler mantiene el historial de migraciones en `d1_migrations`.

## Ambientes y GitHub Actions

La configuración única es `backend/wrangler.jsonc`:

| Ambiente | Worker | D1 |
| --- | --- | --- |
| Local | ejecución local (`env local`) | emulación local de la base dev |
| Desarrollo | `usach-pingeso-cafecabra-agenda-dev` (`env staging`) | `cafe-cabra-agenda-db-dev` |
| Producción | `usach-pingeso-cafecabra-agenda` (raíz) | `cafe-cabra-agenda-db` |

El Worker sirve los assets de React y ejecuta `/api` primero. Se conservan los nombres e IDs remotos existentes. El bucket `cafecabra-pagos` todavía es compartido por dev y producción: su separación sigue pendiente.

Las PR a `dev`/`main` instalan, validan tipos y compilan. Un push a `dev` aplica migraciones pendientes y despliega **solo desarrollo**; un push a `main` hace lo mismo en producción. Se conserva el comportamiento de migraciones del workflow aportado por el compañero, adaptado a workspaces y a la configuración explícita de cada ambiente. La concurrencia serializa ejecuciones por rama.

Se requieren los secretos de GitHub `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`, `RESEND_API_KEY` y `BETTER_AUTH_SECRET`. El workflow conserva los secretos del repositorio que usaba el equipo; separar sus valores por ambiente es una mejora pendiente. Los secretos no están dentro de los archivos versionados.

`npm run deploy:dev` y `npm run deploy:prod` compilan y publican, pero no aplican migraciones automáticamente fuera de CI.

El formulario también incluye preferencias alimentarias, alergias, Instagram y datos declarados de quien transferirá en actividades de pago. Los eventos gratuitos permiten persistencia local; los de pago siguen en demostración. Ver docs/formulario-inscripcion.md para validaciones y campos pendientes de acordar en D1.

## Certificados

Los certificados se emiten al terminar el curso **solo a quienes asistieron** (asistencia marcada en el panel), con número tipo `CC20261207K7Q2M9`, PDF guardado en R2, envío opcional por correo, verificación pública en `/verificar` y se administran en la sección **Certificados** del panel (ver, descargar PDF, comprobar validez y enviar por correo). Los cursos pueden tener prueba final: en ese caso el certificado exige asistir y aprobar. El diseño del PDF es provisional. Ver docs/certificados.md.

## Cursos de ejemplo en D1 local

Después de aplicar las migraciones locales, ejecutar `npm run db:seed:local --workspace backend` para cargar los tres cursos reales de noviembre de 2026. Consultarlos con `npm run db:courses:local --workspace backend`. Estos comandos solo utilizan D1 local y no publican cambios. Ver `docs/cursos-ejemplo.md` para fechas, estados y datos pendientes. El catálogo del frontend consulta estos datos mediante la API.

### Consulta desde la aplicación

El catálogo ya consulta D1 mediante `GET /api/catalogo`; muestra eventos abiertos cuyo tipo y ubicación están activos y cuyo cierre de inscripción no ha vencido. Incluye las jornadas, docentes, precio y cupos restantes del evento completo. En local también previsualiza los borradores como próximos cursos, sin habilitar su inscripción. La carga agrega las fotografías provisionales usadas anteriormente; los cursos sin imagen muestran un bloque de marca. Hay estados de carga, error con reintento y catálogo vacío.

Con `npm run dev`, visitar `http://localhost:5173/` para ver los tres cursos en el inicio. Se retiró el listado de gestión y su API; la ruta antigua `/gestion/cursos` redirige al catálogo. La gestión del administrador queda para una etapa posterior.

Con ambos servidores en ejecución, `node scripts/check-catalog.mjs` verifica el recorrido frontend → API → D1 y que el intensivo tenga dos jornadas dentro de una sola edición. Los formularios gratuitos y de pago guardan reservas; los correos requieren una clave de Resend.

## Inscripción gratuita local

El evento de ejemplo permite guardar una inscripción confirmada con código en D1 local mediante `POST /api/inscripciones`. Incluye revisión previa, validación de cupos y prevención de duplicados por edición. Los cursos con pago guardan reservas pendientes de confirmación. Los campos adicionales se conservan provisionalmente en `reservas.observaciones` como JSON. Ver `docs/inscripcion-gratuita.md` para el flujo, consultas y pruebas (`node scripts/check-enrollments.mjs`).

## Revisión compartida en dev

El avance se publica en `dev` con GitHub Actions: aplica migraciones, carga `backend/seeds/catalogo-dev.sql` y despliega solo el Worker de desarrollo. La carga no sobrescribe registros existentes ni copia reservas locales. La inscripción gratuita está habilitada en local y staging; producción conserva la escritura deshabilitada. Ver `docs/pruebas-desarrollo.md` para la URL y el flujo de prueba. `node scripts/check-dev-seed.mjs` valida la carga en una D1 temporal.

## Confirmación manual en el panel local

La sección **Inscritos** de `/admin` permite consultar todas las inscripciones, filtrar, abrir el detalle y confirmar pagos o cancelar reservas pendientes. Se requiere sesión. La migración `0003_petite_lady_ursula.sql` registra el monto esperado de nuevas reservas, decisiones manuales y notificaciones pendientes. Aplicar con `npm run db:migrate:local --workspace backend`. Los correos requieren Resend; sin clave quedan pendientes y se pueden previsualizar o reintentar. No se alteraron los datos remotos. Ver `docs/confirmacion-manual.md` y `node scripts/check-manual-reservations.mjs` para el flujo y sus pruebas aisladas.

## Ediciones y cupos por fecha

La migración `0004_far_ogun.sql` relaciona cada reserva con la edición elegida. Las fechas alternativas tienen cupos independientes; las jornadas de una misma edición comparten cupos. Las reservas anteriores con varias ediciones posibles requieren asignación manual antes de confirmar. Ver `docs/ediciones-inscripciones.md`. La prueba `node scripts/check-editions.mjs` usa D1 temporal, sin modificar Cloudflare ni enviar correos reales.

## Biblioteca de imágenes

Mantenedores incluye una biblioteca con carga por botón o arrastre, optimización a WebP y eliminación protegida de imágenes en uso. En Eventos se pueden seleccionar hasta tres imágenes y definir la principal. La migración `0007_biblioteca_imagenes.sql` agrega la biblioteca y su relación con `evento_media`; las fotos anteriores se conservan hasta reemplazarlas explícitamente. En local los archivos usan R2 simulado. Antes de publicar en dev hay que crear o verificar el bucket `cafecabra-imagenes-dev` para la conexión `R2_MEDIA`. Ver `docs/biblioteca-imagenes.md`. Prueba aislada: `node scripts/check-image-library.mjs`.

## Recuperación de contraseña

El login del panel incluye recuperación por correo (Better Auth + Resend). El administrador solicita el enlace en `/admin/recuperar`, recibe un correo con el token y fija una nueva contraseña en esa misma pantalla. Requiere `RESEND_API_KEY` y que el origen esté en la lista de orígenes confiables. No agrega migración. Archivos: `auth/index.ts` (callback `sendResetPassword`), `integrations/email/password-reset.ts`, y las pantallas `AdminRecuperarPage`, `AdminGate` y `AdminLoginPage`. En better-auth 1.7.12 el endpoint es `/request-password-reset`.

## Centro de notificaciones del panel

La campanita del panel persiste las notificaciones en la tabla `notificacion` (migración `0009_notificaciones`), de modo que al entrar se recupera lo ocurrido mientras la sesión estuvo cerrada. Genera alertas por inscripción nueva, comprobante de pago recibido, confirmación y cancelación de reserva, fallo de envío de correo y cupo completo. Se agregan en vivo por el WebSocket y se marcan como leídas al abrir la campanita.

## Estado temporal de eventos

El panel de eventos y el catálogo muestran una etiqueta derivada, "Iniciado" o "Finalizado", calculada a partir de las jornadas del evento, sin alterar el estado real (BORRADOR, ABIERTO, CERRADO, CANCELADO). Es solo visual y no toca la lógica de inscripción ni de catálogo.

## Filtro y orden del catálogo

El catálogo público permite filtrar por tipo y ordenar (más próximos, precio, nombre), con componentes de HyperUI y diseño responsive para mobile. El hero muestra el video a todo el ancho con el título y la bajada encima, y una franja de acento en el borde inferior.

## Conciliación de transferencias

La casilla `pagos@cafecabra.cl` alimenta la conciliación. Un Worker puente reenvía el correo crudo al endpoint `POST /api/email/pagos`, protegido con el token compartido `X-Pagos-Token` (sin token responde 401). Cada correo se registra como fila PENDIENTE en `notificaciones_pago` (la migración `0010_conciliacion_pagos` agrega `cuenta_destino`, `transaccion` y `comprobante_key`), guardando el comprobante en el bucket `R2_PAGOS`. El banco se detecta por remitente o por contenido (para correos reenviados). De los correos de Banco de Chile en texto se parsean monto, cuentas y transacción; de los pantallazos se extraen con OCR vía Workers AI (`llama-3.2-11b-vision-instruct`, requiere el binding `AI` y aceptar la licencia de Meta una vez por cuenta). La conciliación corre en el cron: cruza monto, banco y últimos 4 de la cuenta de origen contra las reservas RESERVADO, verifica que el destino sea la cuenta de Café Cabra, y confirma la reserva con origen SISTEMA cuando hay una única coincidencia. Para sumar bancos se agrega un archivo en `backend/src/integrations/banks/`. Requiere los bindings `AI` y `R2_PAGOS` en `wrangler.jsonc` y el secreto `PAGOS_WEBHOOK_TOKEN` en el backend (staging y producción) y en el Worker puente.
