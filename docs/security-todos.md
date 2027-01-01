# Seguridad — TODOs y riesgos pendientes

Lista de mejoras de seguridad detectadas en la auditoría de centralización de API y subdominios, ordenadas por prioridad.

## Alta prioridad

- [x] **Actualizar Next.js (`14.2.5` -> `14.2.35`)**
  - Actualizado a `14.2.35` (junto con `eslint-config-next`), cerrando CVE-2025-29927 (`x-middleware-subrequest`).

- [ ] **Validar permisos por rol en las políticas RLS de Supabase**
  - Hoy `roles`, `role_permissions` y `user_roles` existen en la base, pero las políticas `club_isolation` de las tablas operativas solo validan `public.can_access_club(club_id)`.
  - Un empleado con sesión y conocimientos técnicos podría llamar directo a Supabase con su token y operar sobre tablas de **su propio complejo** fuera de su rol (no llega a otros complejos ni a tablas cerradas como `payment_method_credentials`).
  - **Enfoque sugerido:**
    1. Crear una función SQL (ej. `public.has_permission(perm text, access text)`) que lea los claims del JWT (`app_is_system`, `app_permissions`, `app_read_permissions`) o `role_permissions`.
    2. Separar las policies en `SELECT` vs `INSERT`/`UPDATE`/`DELETE`, empezando por tablas financieras/operativas (`orders`, `products`, `partners`, `payment_methods`, `transactions`, `purchases`, `daily_sales_closures`, `monthly_sales_closures`).
    3. Revisar en `src/lib/auth/route-permissions.ts` (`API_RULES`) qué roles leen cada tabla para no cortar pantallas existentes (ej. un Cajero lee `products` y `payment_methods` aunque no pueda editarlos).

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

- [ ] **Rate limiting compartido entre instancias**
  - El rate limiting actual (`src/lib/player-accounts/rate-limit.ts`) vive en memoria por instancia serverless. Si crece el tráfico o aparecen abusos, migrarlo a un store compartido (ej. Upstash/Redis o tabla/RPC en Supabase).

- [ ] **Evaluar cookies de sesión `HttpOnly`**
  - Hoy las cookies de Supabase llevan `Secure` (en HTTPS) y `SameSite=Lax`, sin `Domain`, pero no son `HttpOnly` porque el navegador usa el cliente de Supabase directamente (`admin-layout.tsx`, `permissions-provider.tsx`, `admin/platform/page.tsx`).
  - Requiere mover esas lecturas de sesión al servidor/API.

- [ ] **Revisar `FUTURE-API-SEPARATION.md`**
  - Ese documento propone un servidor separado y llamadas cross-origin; ya no coincide con la estrategia elegida (same-origin `/api` en cada app + `api.` para integraciones). Actualizarlo o archivarlo para no confundir a futuro.
