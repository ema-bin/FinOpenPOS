# Reservas online de jugadores

Segunda etapa: un jugador con cuenta y ficha vinculada puede reservar un turno libre desde el portal público.

## Qué hace

- Muestra **Reservar turno** en `/[slug]/turnos` solo si las reservas online están activas.
- Exige cuenta de jugador y vinculación `ACTIVE` con un Player existente.
- No crea Players.
- Reusa la agenda de `court_slots`, los bloqueos y las reglas de anticipación y tope de reservas futuras.
- Deja el canal `web` en la reserva.
- Lista los turnos próximos en `/mis-turnos`.
- Mantiene la solicitud por WhatsApp como alternativa.

La cancelación online queda para una etapa posterior. El complejo puede cancelar desde la administración, como hasta ahora.

## Flags

Todo queda apagado por defecto.

```
PLAYER_ONLINE_BOOKING_ENABLED=false
```

Además hace falta:

- `PLAYER_ACCOUNTS_ENABLED=true`
- cuentas habilitadas en el club
- `club_player_account_settings.online_booking_enabled = TRUE`
- reservas de cancha habilitadas en el entorno y en el complejo

## Migración

1. Tener aplicado `scripts/add-player-accounts.sql` y `scripts/add-whatsapp-bookings.sql`.
2. Correr `scripts/add-player-online-booking.sql`.
3. No activar el flag ni la fila del club hasta querer usarlo.

## Activar más adelante

1. Activar cuentas de jugadores.
2. Poner `PLAYER_ONLINE_BOOKING_ENABLED=true`.
3. En el club:

```
UPDATE club_player_account_settings
SET online_booking_enabled = TRUE
WHERE club_id = <id>;
```

## Rollback

1. `scripts/rollback-player-online-booking.sql`
2. `PLAYER_ONLINE_BOOKING_ENABLED=false`
3. Redeploy

Las reservas ya hechas no se borran.
