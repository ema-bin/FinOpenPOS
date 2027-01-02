# PWA de jugadores y diseño de notificaciones

PadelCentral se instala como aplicación desde la experiencia de jugadores, sin dejar de ser la misma web: una sola app Next.js, una sola API y una sola base de datos. El panel administrativo no es instalable ni queda controlado por el service worker.

## Cómo está implementado

- Las rutas de jugador viven en el grupo `src/app/(jugador)/` (no cambia ninguna URL): `/jugar`, `/ingresar`, `/perfil`, `/mis-turnos`, `/mis-complejos`, `/notificaciones`, `/vincular` y `/[slug]`. Ese layout declara el manifest, `appleWebApp`, el ícono Apple y el viewport con `viewport-fit=cover`.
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

## Web Push

La PWA existente ahora también recibe notificaciones. El diseño, las claves VAPID, el SQL y el checklist de dispositivos están en `docs/web-push.md`. WhatsApp no se modifica.

## Pasos siguientes sugeridos

1. Validar Web Push en iPhone y Android reales con el checklist de `docs/web-push.md`.
2. Los avisos de turnos (reserva, cancelación y recordatorio) ya salen por ese servicio. Quedan pendientes los de torneos.
