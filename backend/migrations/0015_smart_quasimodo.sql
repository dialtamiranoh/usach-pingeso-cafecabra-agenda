CREATE TABLE `galeria_experiencias` (
	`imagen_id` text PRIMARY KEY NOT NULL,
	`orden` integer DEFAULT 0 NOT NULL,
	FOREIGN KEY (`imagen_id`) REFERENCES `biblioteca_imagenes`(`id`) ON UPDATE no action ON DELETE no action
);

--> statement-breakpoint
CREATE TRIGGER galeria_imagen_valida_insert BEFORE INSERT ON galeria_experiencias BEGIN
 SELECT CASE WHEN NOT EXISTS(SELECT 1 FROM biblioteca_imagenes WHERE id=NEW.imagen_id AND estado='ACTIVA')
   THEN RAISE(ABORT,'Imagen no disponible en la biblioteca') END;
 SELECT CASE WHEN (SELECT COUNT(*) FROM galeria_experiencias)>=24
   THEN RAISE(ABORT,'Hasta 24 imagenes en la galeria') END;
END;

--> statement-breakpoint
CREATE TRIGGER galeria_imagen_valida_update BEFORE UPDATE OF imagen_id ON galeria_experiencias BEGIN
 SELECT CASE WHEN NOT EXISTS(SELECT 1 FROM biblioteca_imagenes WHERE id=NEW.imagen_id AND estado='ACTIVA')
   THEN RAISE(ABORT,'Imagen no disponible en la biblioteca') END;
END;