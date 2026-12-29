# Cuentas de jugadores y vinculación

Primera etapa de identificación, registro y vinculación de jugadores en PadelCentral.

## 1. Arquitectura implementada

La app sigue en Next.js 14 App Router, Supabase Auth/Postgres y el portal público `/jugar` + `/[slug]`.

Se extendió el login existente. No hay un segundo sistema de autenticación.

Tres conceptos separados:

- **Cuenta global**: identidad de acceso (`player_accounts` + `auth.users`).
- **Player**: ficha operativa de un complejo. Sigue administrada por el club.
- **Vinculación**: relación autorizada entre una cuenta y un Player existente (`player_account_links`).

El registro público **no crea Players** y **no otorga permisos administrativos**.

`getCurrentPlayerForClub(userId, clubId)` es el punto central para resolver la ficha vinculada. Las reservas online usan esa ficha y no crean Players. Ver `docs/online-booking.md`.

## 2. Modelo de datos

Script aditivo: `scripts/add-player-accounts.sql`.

- `player_accounts`
- `club_player_account_settings`
- `player_account_links`
- `player_link_requests`
- `player_link_invitations`
- `player_phone_otp_challenges`
- `player_account_audit`: bitácora de acciones de la cuenta y del jugador, con fecha y hora
- `players.phone_e164` y `players.phone_norm_status`

Los teléfonos originales de Players no se modifican.

## 3. Relaciones

```
auth.users 1──1 player_accounts
player_accounts 1──* player_account_links *──1 players
clubs 1──* players
clubs 1──* player_link_requests
players 1──* player_link_invitations
```

Restricciones:

- un Player: máximo una vinculación `ACTIVE`
- un usuario: máximo una vinculación `ACTIVE` por club
- una solicitud `PENDING` por usuario y club
- invitaciones de un solo uso, hasheadas

## 4. Autenticación

1. El jugador toca **Ingresar**.
2. **Continuar con Google**.
3. Supabase OAuth + PKCE.
4. Callback `/auth/callback`.
5. Se crea solo `player_accounts` si no existía.
6. Vuelve a la ruta segura de origen.

No se pide contraseña extra.
No se asocian roles de club.
Un administrador puede tener cuenta de jugador, pero sus permisos de club no se mezclan con el portal.

El login administrativo `/login` no cambia.

## 5. Flujos de vinculación

### Autovinculación

El jugador toca **Vincular mi ficha** y el sistema intenta vincularlo automáticamente usando los datos de su cuenta (nombre/apellido del proveedor y teléfono del perfil si existe):

- Teléfono único que coincide con una sola ficha, con nombre compatible, y cuenta con email verificado (u OTP verificado): se le muestra la ficha encontrada (nombre, categoría y celular) para que confirme “Sí, soy yo”; recién ahí se vincula.
- Sin teléfono en la cuenta, nombre completo exacto y único en el club: se le muestra para confirmar “Sí, soy yo” y recién ahí se vincula.
- Si hay varias coincidencias, no hay coincidencias o la ficha ya está vinculada: queda **pendiente de aprobación** del admin.

La respuesta pública es genérica. En este flujo la persona no escribe nombre ni teléfono: se usan el nombre/apellido de la cuenta de Google/Facebook (y el teléfono solo si quedó verificado por OTP cuando esté habilitado). Si el proveedor no trae nombre completo, el encargado puede vincular con invitación o QR.

### Invitación

El admin genera un enlace opaco. El GET no consume el token. Completar pide confirmación. Si el teléfono de la cuenta está verificado y coincide con la ficha, se puede vincular; si no, queda pendiente.

### QR presencial

El admin genera un QR de 5 minutos. El jugador inicia sesión y confirma. El admin ve la cuenta y confirma. No marca el teléfono como verificado. No requiere WhatsApp.

### Desvinculación

Revoca el acceso, guarda motivo, actor y fecha. No borra el Player ni su historial.

### Mi perfil por complejo

`/perfil` muestra, por cada ficha con vinculación `ACTIVE`, los datos de `GET /api/player/club-summaries`: próximos turnos, créditos de packs, ranking y torneos, clases y saldo pendiente.

- El club y la ficha salen de la vinculación. La ruta no recibe parámetros.
- El nombre y el apellido se muestran tal cual vienen del proveedor (Google/Facebook) y no se pueden editar desde `/perfil`: son los datos contra los que se contrasta la ficha al vincular. Solo son editables localidad y provincia.
- Cada bloque respeta el módulo del complejo. Si está apagado, no aparece.
- Si un bloque falla, los demás se muestran igual.
- La posición usa `src/lib/category-ranking.ts`, el mismo cálculo que el ranking del admin.
- El saldo suma la cuenta de cantina abierta, las cuotas de clases pendientes y las inscripciones impagas de torneos sin terminar.
- El saldo no incluye turnos: un lugar sin medio de pago no guarda a qué jugador corresponde.
- Los packs no tienen vencimiento en la base, por eso no se muestra.

## 6. Autorización

- APIs de jugador: sesión propia. Nunca se confía en `playerId` del cliente para datos privados.
- APIs de administración: `players.manage` + club del actor.
- Un admin no ve fichas de otro complejo.
- Un admin no edita la cuenta global del jugador.
- DTOs públicos sin notas internas, tokens ni listados de Players.

## 7. Google OAuth

En Google Cloud Console:

1. Crear credencial OAuth de aplicación web.
2. Orígenes: `https://padelcentral.com.ar` y `http://localhost:3000`.
3. Redirect URI de Supabase: `https://<project>.supabase.co/auth/v1/callback`.

En Supabase Auth:

1. Habilitar Google.
2. Cargar Client ID y Secret.
3. Redirect URLs: `https://padelcentral.com.ar/auth/callback` y `http://localhost:3000/auth/callback`.
4. Revisar el enlace automático de identidades por email para no fusionar una cuenta de jugador con un admin solo porque coincida el correo.

## 8. WhatsApp OTP

Reutiliza el número central y `sendWhatsAppTemplateMessage`.

Hace falta una plantilla de autenticación aprobada por Meta. El código no asume que ya exista.

El OTP:

- no se envía en el login
- solo sale si el jugador lo pide
- no se reenvía si el teléfono ya está verificado, salvo cambio de número
- se guarda hasheado
- en test/dev puede usarse mock; en producción nunca

## 9. Variables de entorno

```
PLAYER_ACCOUNTS_ENABLED=false
PLAYER_ACCOUNTS_LINK_REQUESTS=false
PLAYER_ACCOUNTS_INVITATIONS=false
PLAYER_ACCOUNTS_QR=false
PLAYER_ACCOUNTS_WHATSAPP_OTP=false
PLAYER_ACCOUNTS_CLUB_SLUGS=
PLAYER_ACCOUNTS_INVITATION_TTL_HOURS=168
PLAYER_ACCOUNTS_QR_TTL_SECONDS=300
PLAYER_ACCOUNTS_OTP_SECRET=
WHATSAPP_OTP_TEMPLATE=
WHATSAPP_OTP_TEMPLATE_LANG=es_AR
PLAYER_ACCOUNTS_TEST_AUTH=0
PLAYER_ACCOUNTS_MOCK_MESSAGING=0
PLAYER_ACCOUNTS_TEST_PASSWORD=
NEXT_PUBLIC_PLAYER_ACCOUNTS_TEST_AUTH=0
PLAYER_ONLINE_BOOKING_ENABLED=false
PLAYER_ONLINE_CANCELLATION_ENABLED=false
```

`PLAYER_ACCOUNTS_CLUB_SLUGS` vacío = ningún club. `pcp` = solo PCP. `*` = todos, siempre combinado con la fila del club.

## 10. Feature flags

El backend y el frontend respetan los flags. En producción quedan apagados hasta configurarlos.

También hay flags por club en `club_player_account_settings`, todos en `FALSE` por defecto.

## 11. Migraciones

1. Correr `scripts/add-player-accounts.sql` en el SQL editor.
2. No correr backfill masivo en producción.
3. Para el informe de teléfonos: `node scripts/backfill-player-phones.mjs`
4. `--apply` solo en un entorno controlado y por lotes.

## 12. Pruebas

```
npm run test:unit
```

Las pruebas de esta etapa cubren normalización, matching, flags, tokens y redirects.

La bitácora registra login, logout, perfil, vinculación, invitaciones, QR, reservas y cancelaciones. El admin del complejo la ve en Jugadores cuando las cuentas están activas.

Los escenarios con base real requieren el script SQL aplicado y datos aislados. No usar datos personales reales. No enviar WhatsApp real.

Auth y mensajería de prueba solo funcionan fuera de producción.

## 13. Activar primero en PCP

1. Aplicar `scripts/add-player-accounts.sql`.
2. Configurar Google en Supabase.
3. En el entorno:

```
PLAYER_ACCOUNTS_ENABLED=true
PLAYER_ACCOUNTS_LINK_REQUESTS=true
PLAYER_ACCOUNTS_INVITATIONS=true
PLAYER_ACCOUNTS_QR=true
PLAYER_ACCOUNTS_WHATSAPP_OTP=false
PLAYER_ACCOUNTS_CLUB_SLUGS=pcp
```

4. Correr `scripts/enable-player-accounts-pcp.sql`.
5. Dejar WhatsApp OTP apagado hasta tener plantilla aprobada.

## 14. Rollback

1. `scripts/rollback-player-accounts.sql`
2. Apagar los flags de entorno
3. Redeploy

Los Players y el historial no se tocan. Las tablas nuevas pueden quedar.

## 15. Limitaciones conocidas

- Google y WhatsApp reales dependen de credenciales externas. Esta etapa incluye mocks solo para desarrollo y pruebas.
- El portal local puede no publicar `/pcp` si el complejo no está habilitado en esa base.
- El rate limit actual es por instancia.
- No hay cuentas familiares ni múltiples fichas del mismo usuario en un club.
- La verificación de teléfono no vincula sola una ficha histórica.
