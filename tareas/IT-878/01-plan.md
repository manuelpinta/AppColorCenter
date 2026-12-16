# 01 — Plan técnico IT-878

> Vía 2. Techo 80 líneas. El ticket es el requerimiento.

## Objetivo

Las fotos nuevas de equipo y de mantenimiento se guardan en el Synology, bajo `/Sistema de Tickets/Color Center`, y la ficha las muestra con un enlace firmado de 60 minutos.

## Decisiones

1. Cliente `webdav`. Raíz `SYNO_WEBDAV_ROOT` (default `/Sistema de Tickets/Color Center`). `SYNO_WEBDAV_VERIFY=false` usa un agente TLS que no valida el certificado de Synology.
2. En MySQL queda la ruta relativa. `urlLectura` firma al responder. Un valor `http(s)` se deja igual.
3. `GET /api/archivos/nas/[token]` no pide Auth0. El middleware lo deja pasar. La firma HMAC es la autorización.
4. Si el NAS falla, el POST responde 503 y no inserta. Si el insert falla después de subir, se borra el archivo recién subido.
5. Al borrar, una ruta del NAS se borra en el Synology y una URL `http(s)` sigue yendo a `removeStoredFoto`.

## Tareas

- T1. `lib/nas-storage.ts`: validar ruta, carpetas `Equipos` y `Mantenimientos`, mes `America/Mexico_City`, empresa Pintacomex/Gallco/Belice/Salvador/Honduras, guardar, leer, eliminar, firmar.
- T2. `app/api/archivos/nas/[token]/route.ts` y excepción en `middleware.ts` para ese prefijo.
- T3. POST y DELETE de fotos de equipo y de mantenimiento. Las páginas firman la lista antes de pintarla. El JSON del POST también.
- T4. Dependencia `webdav` en `package.json`.

## Fuera de alcance

Migrar fotos viejas de Supabase. Segundo destino. Auth0. Cliente NAS de SPISYS. Hoja de servicio de auditoría. Cambiar el tope de 10 MB.

## Criterios

Los CA-1 a CA-6 del ticket. CA-4 de token alterado se prueba sin NAS. La subida real queda bloqueada hasta que el entorno tenga `SYNO_WEBDAV_*` y `SYNO_ENLACE_SECRET`.

## Router

```
TALLA M — 8 archivos (>3)
CRITICIDAD MEDIO
VÍA 2 — 2 sesiones · ≤15 min · 2 documentos
mysql inactivo · arquitectura inactivo · ui inactivo
```
