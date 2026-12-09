-- Asistencia: el administrador marca quién asistió. El certificado solo se emite automáticamente
-- a quien tiene asistio=1. NULL = sin registrar (no recibe certificado), 0 = no asistió.
ALTER TABLE reservas ADD COLUMN asistio INTEGER;
ALTER TABLE reservas ADD COLUMN asistencia_por TEXT REFERENCES user(id);
ALTER TABLE reservas ADD COLUMN asistencia_en INTEGER;
-- Certificados: PDF guardado en R2 y estado del envío por correo.
ALTER TABLE certificados ADD COLUMN pdf_clave TEXT;
ALTER TABLE certificados ADD COLUMN correo_estado TEXT NOT NULL DEFAULT 'PENDIENTE';
ALTER TABLE certificados ADD COLUMN correo_intentos INTEGER NOT NULL DEFAULT 0;
ALTER TABLE certificados ADD COLUMN correo_bloqueado_en INTEGER;
ALTER TABLE certificados ADD COLUMN correo_enviado_en INTEGER;
ALTER TABLE certificados ADD COLUMN correo_proveedor_id TEXT;
