# Bitácora IT-878

Sesión directa, Vía 2. Rama pedida: `adant/it-878-migracion-color-center-synology`. Esta copia del repo no tiene `.git`, así que el cambio quedó en el árbol de trabajo.

## Hecho

Fotos nuevas de equipo y mantenimiento se suben por WebDAV a `/Sistema de Tickets/Color Center`. En MySQL queda la ruta. La ficha y el JSON del POST reciben `/api/archivos/nas/{token}` (60 min). Una URL `http(s)` se deja igual. Si el NAS falla, el POST responde 503 y no inserta. `GET /api/archivos/nas` no pide Auth0.

## CA

| ID | Resultado |
|---|---|
| CA-1 | BLOCKED. No hay `SYNO_WEBDAV_*` en este entorno. La ruta que arma el código, con emp-1, sucursal 105 y equipo 45, es `Equipos/Pintacomex/2026-12/SUC105/45/171000-foto.jpg`. |
| CA-2 | BLOCKED por la misma razón. La ruta de Gallco sale `Mantenimientos/Gallco/{mes}/…`. |
| CA-3 | BLOCKED. Depende de la subida real. |
| CA-4 | PASS el token alterado: `leerEnlace` lanza `NasEnlaceInvalido`. Sin `SYNO_WEBDAV_URL` el POST cae en `NasNoConfigurado` y responde 503 antes de insertar. |
| CA-5 | PASS. `urlLectura("https://…")` devuelve la misma URL. |
| CA-6 | BLOCKED. El DELETE distingue ruta del NAS y URL externa; no se ejecutó contra el NAS ni contra Supabase. |
