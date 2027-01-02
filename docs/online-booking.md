# Reservas online de jugadores

Segunda etapa: un jugador con cuenta y ficha vinculada puede reservar un turno libre desde el portal público.

## Qué hace

- Muestra **Reservar turno** en `/[slug]/turnos` solo si las reservas online están activas.
- Exige cuenta de jugador y vinculación `ACTIVE` con un Player existente.
- No crea Players.
- Reusa la agenda de `court_slots`, los bloqueos y las reglas de anticipación y tope de reservas futuras.
- Deja el canal `web` en la reserva.
- Lista los turnos próximos en `/mis-turnos`.
- Si la cancelación online está activa, el jugador puede cancelar desde `/mis-turnos` cualquier turno suyo (web, WhatsApp o cargado por el club), con 24 hs de anticipación. El turno fijo semanal no se cancela desde la app. Si el día de esta semana o de la siguiente ya está generado, el jugador puede liberar solo esa fecha; se carga una excepción para que la generación no lo vuelva a aplicar.
- Mantiene la solicitud por WhatsApp como alternativa.

Cada reserva y cancelación del jugador queda en `player_account_audit`, con fecha, hora, cancha, complejo y canal. El registro de la agenda sigue en `court_reservation_events`. El admin del complejo ve esas acciones, junto con el resto de la bitácora, en Jugadores cuando las cuentas están activas. Si el jugador activó notificaciones, también recibe el aviso de reserva, cancelación y el recordatorio cercano al horario.

## Flags

Todo queda apagado por defecto.

```
PLAYER_ONLINE_BOOKING_ENABLED=false
PLAYER_ONLINE_CANCELLATION_ENABLED=false
```

Además hace falta:

- `PLAYER_ACCOUNTS_ENABLED=true`
- cuentas habilitadas en el club
- `club_player_account_settings.online_booking_enabled = TRUE` para reservar
- `club_player_account_settings.online_cancellation_enabled = TRUE` para cancelar
- reservas de cancha habilitadas en el entorno y en el complejo

## Migración

1. Tener aplicado `scripts/add-player-accounts.sql` y `scripts/add-whatsapp-bookings.sql`.
2. Correr `scripts/add-player-online-booking.sql`.
3. Correr `scripts/add-player-online-cancellation.sql`. Si esa función ya estaba aplicada, correr también `scripts/patch-player-cancel-fixed-day.sql`.
4. No activar los flags ni las filas del club hasta querer usarlos.

## Activar más adelante

1. Activar cuentas de jugadores.
2. Poner `PLAYER_ONLINE_BOOKING_ENABLED=true` y, si corresponde, `PLAYER_ONLINE_CANCELLATION_ENABLED=true`.
3. En el club:

```
UPDATE club_player_account_settings
SET online_booking_enabled = TRUE,
    online_cancellation_enabled = TRUE
WHERE club_id = <id>;
```

## Rollback

1. `scripts/rollback-player-online-cancellation.sql`
2. `scripts/rollback-player-online-booking.sql`
3. Apagar los flags de entorno
4. Redeploy

Las reservas ya hechas no se borran.
