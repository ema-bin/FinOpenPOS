/**
 * Punto de extensión para preferencias y consentimiento.
 * En esta etapa Web Push transaccional/de prueba no exige un opt-in extra
 * más allá de la suscripción. Las promociones quedarán sujetas a un
 * consentimiento explícito cuando existan.
 */
export type NotificationPreferenceKind = "transactional" | "promotional";

export function channelAllowedForPreference(kind: NotificationPreferenceKind): boolean {
  return kind === "transactional";
}
