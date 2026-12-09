-- Certificados de participación. Se emite uno por reserva CONFIRMADA de un evento con
-- incluye_certificado=1, una vez que pasó la última fecha de su edición.
-- Se guardan los datos tal como quedaron al emitir (nombre, curso y fechas) para que el
-- certificado no cambie si después se renombra el evento o se edita la reserva.
-- numero: CC + AAAAMMDD de emisión + 6 caracteres al azar (ej. CC20261207K7Q2M9),
-- de modo que un número no se puede deducir a partir de otro.
CREATE TABLE certificados (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  reserva_id INTEGER NOT NULL UNIQUE REFERENCES reservas(id),
  numero TEXT NOT NULL UNIQUE,
  anio INTEGER NOT NULL,
  secuencia INTEGER NOT NULL,
  alumno_nombre TEXT NOT NULL,
  curso_nombre TEXT NOT NULL,
  fecha_inicio TEXT NOT NULL,
  fecha_fin TEXT NOT NULL,
  emitido_por TEXT REFERENCES user(id),
  emitido_en INTEGER NOT NULL DEFAULT (unixepoch())
);
CREATE UNIQUE INDEX uq_certificados_anio_secuencia ON certificados (anio, secuencia);
