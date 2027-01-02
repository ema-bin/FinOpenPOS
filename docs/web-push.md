# Web Push de PadelCentral

Notificaciones push con estándares abiertos (Push API, Notifications API, Service Worker y VAPID). No usa Firebase, OneSignal, licencias de Apple/Google ni un proveedor pago. WhatsApp sigue igual.

## Arquitectura existente reutilizada

- Una app Next.js, una API y una base Supabase. Los jugadores usan el mismo origen (`app.` o el host de la PWA) para `/api`.
- Identidad global: `player_accounts.user_id`. La suscripción se asocia a esa cuenta, no a un complejo.
- PWA: un solo service worker (`GET /sw.js`) generado por `src/lib/pwa/service-worker.ts`. Cache First de estáticos; `/api` nunca se cachea.
- Invitación de instalación: `InstallPrompt`. La de notificaciones no aparece al mismo tiempo.
- Sesión HttpOnly. Las rutas de push toman el usuario con `requirePlayerSession()`.

## Arquitectura implementada

```text
Evento de negocio (reserva, cancelación, recordatorio)
        |
        v
sendNotification()
        |
        +-- Web Push (único canal operativo)
        +-- WhatsApp / in-app / email (reservados, sin implementar)
```

La confirmación y la cancelación se envían dentro de la request. El recordatorio corre cada hora en `/api/cron/booking-reminders`. WhatsApp no se modifica.

## Datos

Correr `scripts/add-player-push.sql` en Supabase (desarrollo y producción, cada uno en su proyecto). Ese script exige que ya exista `player_accounts`. Si la base todavía no tiene cuentas de jugadores, primero correr `scripts/add-player-accounts.sql`.

- `player_push_subscriptions`: una fila por endpoint. Varios dispositivos por jugador. RLS activo; solo `service_role`.
- `player_push_deliveries`: resultado de cada intento (`PENDING`, `ACCEPTED`, `TRANSIENT_ERROR`, `PERMANENT_ERROR`, `INVALID_SUBSCRIPTION`). Un `ACCEPTED` significa que el servicio push aceptó la solicitud, no que la persona la vio.

## Endpoints

| Método | Ruta | Acceso |
| --- | --- | --- |
| GET | `/api/player/push/public-key` | Pública. Solo la clave VAPID pública. |
| GET | `/api/player/push/subscriptions` | Sesión. Lista propia, sin claves. |
| POST | `/api/player/push/subscriptions` | Sesión. Alta idempotente. Ignora cualquier `userId` del cuerpo. |
| DELETE | `/api/player/push/subscriptions/:id` | Sesión. Solo propias. |
| POST | `/api/player/push/status` | Sesión. ¿Este endpoint local está asociado a la cuenta? |
| POST | `/api/player/push/unsubscribe` | Sesión. Revoca el dispositivo actual. |

## VAPID

Generar un par por ambiente:

```bash
node scripts/generate-vapid.mjs
```

Variables:

```text
VAPID_PUBLIC_KEY=
VAPID_PRIVATE_KEY=
VAPID_SUBJECT=mailto:notificaciones@padelcentral.com.ar
```

Opcional: `NEXT_PUBLIC_PUSH_DISMISS_DAYS=7`.

Reglas:

- No generar claves en cada deploy.
- La privada solo vive en el servidor / Vercel.
- No commitear `.env.local` ni pegar la privada en tickets.
- Desarrollo, preview y producción: pares distintos.
- Rotar claves invalida las suscripciones existentes: cada jugador tiene que volver a activar.

En Vercel: Project → Settings → Environment Variables. Cargar las tres en Production (y Preview si se prueba ahí). Después, redeploy.

Sin esas variables, la clave pública responde 503 y la PWA sigue funcionando.

## Experiencia

1. iPhone fuera de la PWA instalada: se reutiliza la invitación de instalación. No se ofrece push.
2. PWA instalada + sesión + dispositivo compatible: aparece “No te pierdas nada”.
3. El permiso nativo se pide solo al tocar **Activar notificaciones**.
4. **Ahora no** se recuerda 7 días, por usuario y dispositivo.
5. Si el permiso queda denegado, no se insiste; Notificaciones explica cómo habilitarlo.
6. En **Notificaciones** (menú de cuenta): estado real, activar, desactivar, avisos recientes e instrucciones. El perfil solo enlaza a esa sección.
7. Logout: se revoca la suscripción de ese dispositivo y se da de baja en el navegador.

## Service worker

Handlers `push` y `notificationclick`. El destino solo puede ser una ruta interna de jugador. Si hay una ventana de PadelCentral, se reutiliza.

## Checklist de dispositivos físicos

Estas pruebas no las reemplaza Playwright ni la emulación WebKit.

### iPhone (prioritario)

1. Abrir `https://app.padelcentral.com.ar` (o el host de jugadores) en Safari, con iOS 16.4 o superior.
2. Compartir → Agregar a pantalla de inicio.
3. Abrir la app instalada e iniciar sesión.
4. Verificar que aparece la invitación de notificaciones, y que no aparece el permiso nativo solo.
5. Tocar **Activar notificaciones** y conceder el permiso.
6. Confirmar el mensaje de activación.
7. Reservar o cancelar un turno y recibir el aviso con la app abierta, en segundo plano, cerrada y con el teléfono bloqueado.
8. Tocar la notificación y comprobar que abre PadelCentral en `/mis-turnos`.
9. Desactivar y confirmar que un aviso nuevo no llega.
10. Cerrar sesión e ingresar con otra cuenta: el dispositivo no debe seguir recibiendo avisos de la cuenta anterior.

### Android

Misma secuencia en Chrome, con la PWA instalada o desde el navegador compatible. Anotar diferencias de permiso y de recepción con la app cerrada.

### Escritorio

Chrome o Edge: activar, recibir un aviso de turno, clic y logout.

## Qué está verificado en automático y qué no

Automático: validación de endpoints/SSRF, payload, deep links, onboarding (reglas), API con sesión mock, 404/410, service worker con handlers de push, regresión de que `/api` no se cachea.

Pendiente de dispositivo real: permiso nativo, recepción con la app cerrada, iPhone instalado, diferencias iOS/Android.

## Limitaciones

- iOS exige PWA en pantalla de inicio.
- El sistema operativo puede retrasar o agrupar avisos.
- Un envío aceptado no garantiza visualización.
- Los avisos de torneos y de complejos todavía no se disparan.
- No hay fallback automático a WhatsApp.
- La idempotencia de envío en memoria no se comparte entre instancias serverless. Los recordatorios de turnos sí quedan registrados en `player_push_deliveries` para no reenviarse.

## Avisos de turnos

Si el jugador tiene cuenta vinculada y notificaciones activas, PadelCentral avisa:

- Turno reservado (web, WhatsApp o carga del club).
- Turno cancelado, incluido un día de un turno fijo.
- Alta o baja de un turno fijo.
- Recordatorio cuando faltan entre 45 y 150 minutos para el turno.

El toque abre `/mis-turnos`. El texto no incluye saldos ni teléfonos. WhatsApp no cambia: si el jugador reservó por ahí, sigue recibiendo el mensaje de siempre y, si activó push, también el aviso. Los avisos aceptados quedan listados en `/notificaciones`.

El recordatorio corre cada hora en `/api/cron/booking-reminders` (mismo `CRON_SECRET` que el resto de los crons). Sin claves VAPID no envía nada. Un fallo de push no deshace la reserva ni la cancelación.

## Costos

Cero adicionales: VAPID propio y las mismas funciones de Vercel/Supabase.
