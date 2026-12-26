const BOOKING_MESSAGES: Record<string, string> = {
  TAKEN: "Ese turno ya no está disponible.",
  CHANGED: "El turno cambió. Volvé a elegirlo.",
  NOTICE: "Ese horario ya no se puede reservar con tan poca anticipación.",
  LIMIT: "Llegaste al máximo de reservas futuras en este complejo.",
  LINK: "Primero tenés que vincular tu ficha en este complejo.",
  PLAYER: "Tu ficha no está disponible para reservar.",
};

export function bookingPublicMessage(raw: string): string {
  const code = raw.replace(/^RESERVATION:/, "").trim();
  return BOOKING_MESSAGES[code] ?? (code || "No pudimos reservar el turno.");
}
