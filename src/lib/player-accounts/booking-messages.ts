const BOOKING_MESSAGES: Record<string, string> = {
  TAKEN: "Ese turno ya no está disponible.",
  CHANGED: "El turno cambió. Volvé a elegirlo.",
  NOTICE: "Ese horario ya no se puede reservar con tan poca anticipación.",
  LIMIT: "Llegaste al máximo de reservas futuras en este complejo.",
  LINK: "Primero tenés que vincular tu ficha en este complejo.",
  PLAYER: "Tu ficha no está disponible para reservar.",
  LATE: "Ya no se puede cancelar ese turno con tan poca anticipación.",
  STARTED: "Ese turno ya empezó y no se puede cancelar.",
  HAS_RECORD: "Ese turno ya tiene juego o pagos y no se puede cancelar.",
  NOT_ALLOWED: "Esa reserva no se puede cancelar desde acá.",
};

export function bookingPublicMessage(raw: string): string {
  const code = raw.replace(/^RESERVATION:/, "").trim();
  return BOOKING_MESSAGES[code] ?? (code || "No pudimos reservar el turno.");
}
