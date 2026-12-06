# Fotos de perfil

Copiá acá tus fotos (`.jpg`, `.png` o `.webp`) y declaralas en `src/data/profilePhotos.ts`.

- `agustin.jpeg`: original; se usa en la vista previa al compartir.
- `avatar.jpg`, `icon-*.jpg`, `favicon-64.png`: recortes cuadrados derivados. Si cambiás la foto, hay que regenerarlos.

Los fondos que usa la app están en `../banners/optimized/`. Los originales pesados se guardan en `originales/banners/`, en la raíz del proyecto: no se publican ni se suben a Git.

Atención: todo lo que esté en `public/` se publica con el sitio, y si lo commiteás queda en el repositorio.
Antes de subir una foto, quitale los metadatos de ubicación (EXIF).
