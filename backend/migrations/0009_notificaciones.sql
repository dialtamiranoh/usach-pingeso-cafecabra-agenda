CREATE TABLE notificacion (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  tipo TEXT NOT NULL,
  texto TEXT NOT NULL,
  creada_en INTEGER NOT NULL DEFAULT (unixepoch()),
  leida_en INTEGER
);
CREATE INDEX idx_notificacion_creada_en ON notificacion (creada_en);