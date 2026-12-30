# PWA de jugadores y diseño de notificaciones

PadelCentral se instala como aplicación desde la experiencia de jugadores, sin dejar de ser la misma web: una sola app Next.js, una sola API y una sola base de datos. El panel administrativo no es instalable ni queda controlado por el service worker.

## Cómo está implementado

- Las rutas de jugador viven en el grupo `src/app/(jugador)/` (no cambia ninguna URL): `/jugar`, `/ingresar`, `/perfil`, `/mis-turnos`, `/mis-complejos`, `/vincular` y `/[slug]`. Ese layout declara el manifest, `appleWebApp`, el ícono Apple y el viewport con `viewport-fit=cover`.
- `GET /manifest.webmanifest` sale de `src/lib/pwa/manifest.ts`: nombre **PadelCentral**, `id` y `start_url` en `/jugar`, scope `/` (los complejos viven en la raíz), `display: standalone`, colores de la marca e íconos 192/512 + maskable generados desde `public/meta/padelcentral-app-icon-1024.png`.
- `GET /sw.js` sale de `src/lib/pwa/service-worker.ts`. La versión sigue el commit del deploy. Estrategias:
  - Assets versionados (`/_next/static`, `/meta`): Cache First.
  - Navegaciones de jugador: siempre red; sin conexión se muestra `public/offline.html`. Nunca se sirve disponibilidad vieja como vigente.
  - API (`/api/*`), auth, `/admin`, `/tv` y el resto: el worker no interviene. Nada de datos personales, reservas, pagos ni respuestas autenticadas va a Cache Storage.
- Las actualizaciones no son automáticas: cuando hay una versión esperando, `PwaRegistration` muestra “Hay una nueva versión de PadelCentral disponible” y recién al tocar **Actualizar** se activa (SKIP_WAITING + recarga). Al volver a primer plano se consulta si hay novedades.
- Interruptor de emergencia: `NEXT_PUBLIC_PWA_ENABLED=false` desregistra los service workers instalados. La web sigue funcionando sin PWA.

### Invitación a instalar

`src/components/pwa/InstallPrompt.tsx`:

- No aparece en modo standalone ni durante el ingreso.
- Aparece tras una interacción significativa: ingresar con cuenta o completar una reserva (evento `pcp:booking-confirmed` que emite `AvailabilityBoard`). El descarte se recuerda 14 días en `pc-pwa-install-dismissed-at`.
- Android/Chrome: captura `beforeinstallprompt` y dispara el diálogo con un toque (`appinstalled` cierra el cartel).
- iOS: instrucciones manuales (Compartir → Agregar a pantalla de inicio), porque iOS no permite disparar el diálogo.
- Navegadores embebidos (WhatsApp, Instagram, Facebook, WebViews): el cartel explica que hay que abrir la página en Safari o Chrome.
- Acceso permanente: “Instalar aplicación” en el menú de la cuenta del jugador (`PlayerAccountNav`), que fuerza el cartel vía el evento `pcp:show-install-prompt`.

### Sesión y datos locales

La sesión es la misma cookie de Supabase que usa el admin (una identidad por navegador). Al cerrar sesión desde el menú de jugador se limpia la caché de React Query, los favoritos/recientes (`pc-player-prefs`) y la navegación recordada por complejo (`pc-club-nav:*`). Las reservas y cancelaciones ya exigen conexión: sin red muestran un mensaje y no confirman nada a medias.

## Cómo probarla

Automático (contra el servidor local, nunca producción):

```bash
npm run test:pwa
```

Eso levanta `next dev` en el puerto 3100 y valida manifest, íconos, registro del SW, que no cachea API/admin y el fallback offline. Los tests unitarios de la lógica viven en `src/test/unit/lib/pwa/pwa.test.ts`.

Manual, en dispositivos reales:

- **Android (Chrome):** abrir `https://padelcentral.com.ar/jugar`, ingresar o reservar, esperar el cartel “Instalá PadelCentral” → Instalar aplicación. La app instalada debe abrir en `/jugar`, con la barra del sistema integrada y sin barra de direcciones.
- **iPhone (Safari):** abrir `/jugar` en Safari → Compartir → Agregar a pantalla de inicio. Verificar notch/Dynamic Island (safe areas), teclado sin tapar los campos, scroll y que el regreso desde Google/OAuth vuelve a la pantalla de origen.
- **Desde WhatsApp/Instagram:** el enlace abre en el navegador embebido; verificar que el cartel indica abrir en Safari/Chrome y que la instalación solo ocurre desde ahí.
- **Admin:** entrar a `/admin...` en el mismo navegador y confirmar que no aparece invitación a instalar ni navegación offline; el service worker no debe controlar esas páginas.
- **Actualización:** con la app instalada, publicar un cambio y reabrir: debe aparecer el aviso de nueva versión y actualizar sin perder la sesión.

La emulación WebKit de Playwright no reemplaza estas pruebas: la instalación en iOS y el retorno de OAuth en modo standalone solo se validan en un iPhone real.

## Fase 4 — Diseño de Web Push (sin implementación todavía)

Objetivo: reemplazar parte del WhatsApp pago con push web abierto (Push API + VAPID), sin tocar la integración actual de WhatsApp.

### Identidad y suscripciones

- La suscripción se guarda contra la **cuenta global del jugador** (`player_accounts`), no contra un complejo: el jugador puede tener varios clubes vinculados desde la misma cuenta.
- Una suscripción por dispositivo/navegador (endpoint único). Varias suscripciones por jugador son esperables: teléfono, tablet, computadora.
- Modelo propuesto (script SQL aditivo, no creado aún): `player_push_subscriptions` con `player_account_id`, endpoint único, claves p256dh/auth, user-agent, complejo de origen de la alta, último uso, fecha de baja y estado. Al cerrar sesión se borran las suscripciones de ese dispositivo.
- El service worker mantendrá un handler `push` que muestra la notificación y un `notificationclick` que navega solo a rutas internas permitidas (mismo criterio que `safePlayerReturnPath`): nunca URLs externas ni rutas del admin sin revalidar permisos en destino.

### Servicio central de notificaciones

- Un módulo `src/lib/notifications/` desacoplado de reservas y torneos, con una interfaz por canal: `push`, `whatsapp`, `in-app` y (eventual) `email`. Los dominios emiten eventos de negocio; el servicio decide canal según preferencias.
- Fuentes de eventos existentes hoy: `court_reservation_events` (reservas/cancelaciones web y WhatsApp), `player_account_audit` (login, vinculación, reservas) y los resultados/cierres de torneos. No hace falta un broker nuevo: alcanza con leer esas tablas o con ganchos internos al confirmar cada acción.
- Cada envío lleva una clave de idempotencia (tipo de evento + entidad + jugador) para no duplicar si un cron reintenta.
- Preferencias por jugador y por complejo: tipos de aviso (confirmación, recordatorio, cancelación, disponibilidad, torneos, novedades), opt-in por canal y horario silencioso. El backend valida pertenencia al complejo y vínculo activo antes de enviar.
- Higiene de suscripciones: ante un 404/410 del servicio push se marca la suscripción como expirada y no se reintenta; ante revocación de permiso se deja de enviar en ese dispositivo.
- Contenido visible en pantalla bloqueada: mínimo necesario (ej. “Tu turno de hoy a las 19:00 en [complejo]”), sin datos sensibles ni saldos.
- Auditoría: cada envío registra canal, evento, jugador, complejo, resultado y fecha (la bitácora actual de cuentas ya sigue ese patrón).

### Restricciones conocidas

- iOS: Web Push exige iOS 16.4+ y que la PWA esté instalada; en Safari de escritorio el soporte varía. El alta de suscripción debe pedir permiso solo tras una acción del usuario (nunca al primer load) y explicar el beneficio en contexto (ej. justo después de reservar).
- Costos: cero (VAPID propio, sin proveedores). Lo único a crear en su momento son las claves VAPID en el servidor; jamás van al frontend las privadas.
- Los envíos productivos de push quedan fuera de esta etapa, junto con el alta de suscripciones. WhatsApp sigue igual mientras tanto.

## Pasos siguientes sugeridos

1. Actualizar Next.js 14.2.5 a 14.2.25+ en un PR separado (parche CVE-2025-29927 del middleware) y revisar `scripts/patch-next-font-loader.js` contra la versión nueva.
2. Ejecutar la matriz manual en iPhone y Android reales; corregir safe areas, teclado y retorno OAuth si aparecen diferencias.
3. Recién ahí, pedir permiso de notificaciones en contexto y crear la tabla de suscripciones + claves VAPID.
