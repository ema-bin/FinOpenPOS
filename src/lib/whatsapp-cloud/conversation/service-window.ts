export const SERVICE_WINDOW_HOURS = 24;

/**
 * Ventana de atención de Meta: se pueden mandar mensajes libres hasta 24 h después
 * del último mensaje ENTRANTE del usuario. Los mensajes del sistema no la renuevan.
 * Fuera de la ventana solo se pueden mandar plantillas aprobadas.
 */
export function serviceWindowStatus(
  lastInboundAt: string | Date | null | undefined,
  now: Date = new Date()
): { open: boolean; closesAt: string | null } {
  if (!lastInboundAt) return { open: false, closesAt: null };
  const last = lastInboundAt instanceof Date ? lastInboundAt : new Date(lastInboundAt);
  if (Number.isNaN(last.getTime())) return { open: false, closesAt: null };
  const closes = new Date(last.getTime() + SERVICE_WINDOW_HOURS * 60 * 60 * 1000);
  return { open: now.getTime() < closes.getTime(), closesAt: closes.toISOString() };
}

export function isServiceWindowOpen(
  lastInboundAt: string | Date | null | undefined,
  now: Date = new Date()
): boolean {
  return serviceWindowStatus(lastInboundAt, now).open;
}
