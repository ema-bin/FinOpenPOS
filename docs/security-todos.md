# Seguridad — TODOs y riesgos pendientes

Lista de mejoras de seguridad detectadas en la auditoría de centralización de API y subdominios, ordenadas por prioridad.

## Alta prioridad

- [ ] **Actualizar Next.js (`14.2.5` -> `>= 14.2.25`)**
  - La versión actual es vulnerable a bypass de middleware vía header `x-middleware-subrequest` (CVE-2025-29927).
  - Muchos handlers de API dependen solo del middleware para validar el permiso por rol, por lo que mantener Next actualizado es crítico incluso si Vercel mitiga el vector en su edge.

- [ ] **Validar permisos por rol en las políticas RLS de Supabase**
  - Hoy `roles`, `role_permissions` y `user_roles` existen en la base, pero las políticas `club_isolation` de las tablas operativas solo validan `public.can_access_club(club_id)`.
  - Un empleado con sesión y conocimientos técnicos podría llamar directo a Supabase con su token y operar sobre tablas de **su propio complejo** fuera de su rol (no llega a otros complejos ni a tablas cerradas como `payment_method_credentials`).
  - **Enfoque sugerido:**
    1. Crear una función SQL (ej. `public.has_permission(perm text, access text)`) que lea los claims del JWT (`app_is_system`, `app_permissions`, `app_read_permissions`) o `role_permissions`.
    2. Separar las policies en `SELECT` vs `INSERT`/`UPDATE`/`DELETE`, empezando por tablas financieras/operativas (`orders`, `products`, `partners`, `payment_methods`, `transactions`, `purchases`, `daily_sales_closures`, `monthly_sales_closures`).
    3. Revisar en `src/lib/auth/route-permissions.ts` (`API_RULES`) qué roles leen cada tabla para no cortar pantallas existentes (ej. un Cajero lee `products` y `payment_methods` aunque no pueda editarlos).

- [ ] **Confirmar configuración en Supabase y estado real de RLS**
  - Verificar que `https://app.padelcentral.com.ar/auth/callback` esté cargada en **Redirect URLs** de Supabase.
  - Auditar en la base real que todos los scripts de RLS del repo estén efectivamente aplicados en producción.

## Media prioridad

- [ ] **Evitar escalada de privilegios dentro del mismo complejo (`/api/users`)**
  - Hoy un usuario con `users.manage` que no sea Admin de sistema puede asignar el rol Admin o resetear la contraseña de un Admin de su propio complejo.
  - **Acción:** restringir que solo un Admin de sistema (o platform admin) pueda asignar roles de sistema o modificar cuentas que tengan un rol de sistema.

- [ ] **Devolver `401` consistente ante tokens inválidos (en vez de `500`)**
  - En las pruebas contra el build local, 61 rutas `GET` protegidas devolvieron `500` con un JWT falsificado (no exponen datos, pero ensucian logs y monitoreo).
  - Causas principales: `await assertRequestModule()` llamado antes del `try/catch` en muchas rutas, y errores `AuthApiError` / `ClubContextError` sin mapear a `401`.

- [ ] **Ocultar `error.message` en respuestas `500` administrativas**
  - Las rutas públicas de complejos ya devuelven mensajes genéricos, pero muchas rutas administrativas todavía devuelven `error.message` crudo (en parte porque la UI muestra avisos tipo "Falta aplicar script").
  - Conviene separar errores controlados (códigos/mensajes propios) de errores inesperados de Postgres/SDK.

## Baja prioridad / Largo plazo

- [ ] **Rate limiting compartido entre instancias**
  - El rate limiting actual (`src/lib/player-accounts/rate-limit.ts`) vive en memoria por instancia serverless. Si crece el tráfico o aparecen abusos, migrarlo a un store compartido (ej. Upstash/Redis o tabla/RPC en Supabase).

- [ ] **Evaluar cookies de sesión `HttpOnly`**
  - Hoy las cookies de Supabase llevan `Secure` (en HTTPS) y `SameSite=Lax`, sin `Domain`, pero no son `HttpOnly` porque el navegador usa el cliente de Supabase directamente (`admin-layout.tsx`, `permissions-provider.tsx`, `admin/platform/page.tsx`).
  - Requiere mover esas lecturas de sesión al servidor/API.

- [ ] **Revisar `FUTURE-API-SEPARATION.md`**
  - Ese documento propone un servidor separado y llamadas cross-origin; ya no coincide con la estrategia elegida (same-origin `/api` en cada app + `api.` para integraciones). Actualizarlo o archivarlo para no confundir a futuro.
