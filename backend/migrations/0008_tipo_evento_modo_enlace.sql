-- Tercer modo de tipo de evento. Antes el tipo solo distinguía si exige pago previo
-- (requiere_pago); ahora se agrega requiere_inscripcion para separar los eventos que piden
-- inscripción (con formulario y cupo) de los puramente informativos (ej. música en vivo),
-- que no tienen formulario. Los tres modos quedan así:
--   requiere_pago=1, requiere_inscripcion=1  -> con pago e instructor (ej. Curso)
--   requiere_pago=0, requiere_inscripcion=1  -> sin pago, con inscripción (ej. Cata)
--   requiere_pago=0, requiere_inscripcion=0  -> sin inscripción, informativo (ej. Música)
-- Los tipos existentes quedan con requiere_inscripcion = 1 para no cambiar su comportamiento.
-- enlace_externo guarda el enlace "Más info" que el catálogo muestra en los eventos sin
-- inscripción.
ALTER TABLE tipo_evento ADD COLUMN requiere_inscripcion INTEGER NOT NULL DEFAULT 1;
ALTER TABLE eventos ADD COLUMN enlace_externo TEXT;