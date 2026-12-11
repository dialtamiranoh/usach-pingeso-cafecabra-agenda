# Galería de experiencias

En el panel: **Mantenedores → Galería de experiencias**.

1. Sube las fotografías en **Biblioteca de imágenes**. Se mantienen los límites existentes de optimización y tamaño.
2. En **Galería de experiencias**, pulsa **Seleccionar desde la biblioteca** y elige hasta 24 fotos.
3. Pulsa **Usar selección**, cambia el orden con **Antes / Después** y pulsa **Guardar galería**.

El inicio forma automáticamente las dos filas con esta selección. No usa las fotos de los cursos como respaldo. Si la selección está vacía, la sección permanece oculta. La selección se conserva al recargar.

**Quitar** una foto y guardar solo la retira del inicio: conserva el archivo y sus asociaciones con cursos. La biblioteca impide eliminar archivos que sigan publicados en la galería o asociados a cursos. Para eliminarlos, primero hay que retirarlos de esos lugares.

## Base de datos y despliegue

La migración `0014_galeria_experiencias.sql` agrega una tabla con `imagen_id` y `orden`, una referencia a la biblioteca y validaciones para no seleccionar imágenes en eliminación. No modifica cursos, reservas ni archivos de R2. La tabla empieza vacía para que el administrador elija las fotografías correctas.

La migración ya se aplicó en local. Antes de desplegar este cambio en desarrollo, aplicar las migraciones pendientes sobre D1 de desarrollo desde `backend`:

```powershell
node ../node_modules/wrangler/bin/wrangler.js d1 migrations list cafe-cabra-agenda-db-dev --env staging --remote
node ../node_modules/wrangler/bin/wrangler.js d1 migrations apply cafe-cabra-agenda-db-dev --env staging --remote
```

Luego desplegar la aplicación siguiendo el flujo habitual del repositorio. Estos comandos remotos no se han ejecutado como parte del desarrollo local.
