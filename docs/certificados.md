# Certificados

## Cómo funciona
1. **Asistencia**: en *Panel → Inscritos*, cada inscripción confirmada tiene los botones «Asistió / No asistió» (solo cuando el curso ya comenzó). Sin asistencia marcada no hay certificado.
2. **Emisión automática**: cada 15 minutos (o con «Emitir ahora») se emiten los certificados de las inscripciones **confirmadas + con asistencia + curso que incluye certificado + curso ya terminado** (fecha Chile) y no cancelado.
3. **Número**: `CC` + fecha de emisión `AAAAMMDD` + 6 caracteres al azar. Ej.: `CC20261207K7Q2M9`. Las letras confusas (I, O, 0, 1) no se usan.
4. **PDF**: se genera y se **guarda en R2** (`certificados/<numero>.pdf`) al emitirse; cambios posteriores de diseño no alteran los ya emitidos.
5. **Correo**: con el interruptor «Enviar el certificado por correo al emitirlo» activado (viene **apagado**), se envía por Resend al correo de contacto de la inscripción. «Enviar correos pendientes» y el botón por certificado permiten envío manual/reenvío. Los fallos se reintentan (hasta 5 veces).
6. **Verificación**: pública en `/verificar/<numero>` (el QR del PDF apunta ahí, usando `BETTER_AUTH_URL`); muestra solo curso, fecha y nombre abreviado, con límite de 30 consultas/minuto por IP. En el panel se ve el detalle completo.
7. **Desde la tabla de Inscritos**: cada fila confirmada tiene los botones «Asistió / No asistió» y «Generar certificado» (cuando el curso ya terminó). El detalle de la inscripción solo muestra la asistencia y el certificado.
8. **Exportar**: CSV (respeta la búsqueda) y ZIP (hasta 100 PDFs por descarga).

## Migración
`0012_certificados_asistencia.sql` (asistencia en `reservas`, campos de correo/PDF en `certificados`). Local: `npm run db:migrate:local --workspace backend`.

## Pruebas y CI
`node scripts/check-certificados.mjs` (D1 y R2 efímeros). Corre en GitHub Actions en cada PR/push junto con una comprobación de que el esquema de Drizzle coincide con las migraciones.

## Pendiente
Diseño final del PDF (PSD). Asistencia es por inscripción, no por día.

La lista de Certificados busca mientras se escribe, muestra el contador «Correos enviados: X de Y» y tiene un botón Enviar/Reenviar correo por fila (requiere RESEND_API_KEY). No hay revocación de certificados.

**Cursos con prueba:** en el formulario del curso, la casilla «Tiene prueba final» (solo si incluye certificado) agrega los botones «Aprobó / No aprobó» en Inscritos. Con prueba, el certificado exige asistir **y** aprobar; sin prueba basta con asistir. Con certificado emitido ya no se puede cambiar la aprobación ni la asistencia.

**Búsqueda:** la lista de Certificados ignora tildes y mayúsculas (`anais` encuentra Anaís) y acepta fechas (`08/12/2026`, `08-12-2026` o `2026-12-08`), que buscan por inicio, término o emisión; también `2026-12` para un mes del curso.

