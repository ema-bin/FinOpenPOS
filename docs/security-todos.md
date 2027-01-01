# Seguridad — TODOs y riesgos pendientes

Lista de mejoras de seguridad detectadas en la auditoría de centralización de API y subdominios, ordenadas por prioridad.

## Alta prioridad

- [x] **Actualizar Next.js (`14.2.5` -> `14.2.35`)**
  - Actualizado a `14.2.35` (junto con `eslint-config-next`), cerrando CVE-2025-29927 (`x-middleware-subrequest`).

- [x] **Validar permisos por rol en las políticas RLS de Supabase**
  - `scripts/add-role-rls.sql` crea `has_permission` / `has_any_permission` y reemplaza `club_isolation` por políticas de lectura y escritura según el rol.
  - El mapa vive en `src/lib/auth/table-permissions.ts`. En producción se recorrieron las pantallas de Admin, Admin Canchas y Admin restringido.

- [x] **Confirmar configuración en Supabase y estado real de RLS**
  - Redirect URLs incluye `https://app.padelcentral.com.ar/auth/callback*`. El hook `custom_access_token_hook` está activo. Site URL es `https://padelcentral.com.ar`.
  - Las tablas de complejo tenían `club_isolation`. `tournament_entries`, `tournament_match_players` y `court_manual_expenses` quedaron cerradas con `scripts/patch-open-club-rls.sql`.
  - `categories` sigue abierta a propósito: es el catálogo compartido. `registration_pricing_settings` es una fila global de descuento.

## Media prioridad

- [x] **Evitar escalada de privilegios dentro del mismo complejo (`/api/users`)**
  - Hecho: solo un Admin de sistema del complejo (o un platform admin de alcance completo) puede asignar un rol de sistema o modificar cuentas que tienen un rol de sistema (rol, contraseña o estado). Ver `actorCanManageSystemAccounts` en `src/lib/auth/club-users.ts`.

- [x] **Devolver `401` consistente ante tokens inválidos (en vez de `500`)**
  - `assertRequestModule()` ahora devuelve la respuesta 401/403 cuando falla la sesión, y `createRepositories()` traduce un JWT inválido a `Unauthorized`. Las rutas que ya mapeaban ese mensaje responden 401.

- [x] **Ocultar `error.message` en respuestas `500` administrativas**
  - Los 500 administrativos responden `No pudimos completar la operación.` El detalle queda en el log. Se conservan los avisos operativos (`Falta aplicar…`, `Falta correr…`, error de conexión) y los mensajes de 4xx. Ver `publicFailureMessage` en `src/lib/api-error.ts`.

## Baja prioridad / Largo plazo

- [x] **Rate limiting compartido entre instancias**
  - `scripts/add-shared-rate-limit.sql` crea `rate_limit_buckets` y `take_rate_limit`. Las rutas de jugadores y del portal público cuentan en esa tabla.
  - Si el script todavía no está aplicado, o la base no responde, cada instancia sigue limitando en memoria.

- [x] **Cookies de sesión `HttpOnly`**
  - El login, el middleware y el cliente de servidor escriben las cookies de Supabase con `HttpOnly`, `SameSite=Lax` y `Secure` en HTTPS.
  - El admin lee la sesión en `/api/admin/session`. El navegador ya no instancia el cliente de Supabase.

- [x] **Revisar `FUTURE-API-SEPARATION.md`**
  - Quedó archivado: la arquitectura vigente es same-origin `/api` en cada host, más `api.` para integraciones.
