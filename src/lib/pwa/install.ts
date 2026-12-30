/**
 * Detección de contexto para la invitación a instalar la PWA.
 * Todo es feature detection: el user-agent solo distingue la plataforma y
 * los navegadores embebidos, nunca decide por sí solo.
 */

export type InstallPlatform = "ios" | "android" | "desktop";

export const INSTALL_DISMISSED_KEY = "pc-pwa-install-dismissed-at";
export const BOOKING_CONFIRMED_EVENT = "pcp:booking-confirmed";
export const SHOW_INSTALL_EVENT = "pcp:show-install-prompt";
export const INSTALL_DISMISS_DAYS = 14;

export function isStandaloneDisplay(matchStandalone: boolean, navStandalone?: boolean): boolean {
  return matchStandalone || navStandalone === true;
}

export function detectPlatform(userAgent: string, maxTouchPoints = 0): InstallPlatform {
  const ua = userAgent.toLowerCase();
  if (/iphone|ipad|ipod/.test(ua)) return "ios";
  // iPadOS 13+ se anuncia como Macintosh: lo delata el tacto múltiple.
  if (ua.includes("macintosh") && maxTouchPoints > 1) return "ios";
  if (ua.includes("android")) return "android";
  return "desktop";
}

const EMBEDDED_RE =
  /instagram|fban|fbav|facebook|line\/|micromessenger|twitter|whatsapp|\bwv\)/i;

export function isEmbeddedBrowser(userAgent: string): boolean {
  return EMBEDDED_RE.test(userAgent);
}

export function installDismissedRecently(
  storedValue: string | null,
  now: number,
  days: number = INSTALL_DISMISS_DAYS
): boolean {
  if (!storedValue) return false;
  const dismissedAt = Number(storedValue);
  if (!Number.isFinite(dismissedAt)) return false;
  return now - dismissedAt < days * 24 * 60 * 60 * 1000;
}

export function installHint(platform: InstallPlatform, embedded: boolean): string[] {
  if (embedded) {
    return [
      "Abrí esta página en Safari (iPhone) o en Chrome (Android): desde WhatsApp o Instagram no se puede instalar.",
      ...(platform === "ios"
        ? ["Tocá Compartir y después Agregar a pantalla de inicio.", "Confirmá con Agregar."]
        : ["Tocá el menú ⋮ y después Instalar aplicación o Agregar a pantalla de inicio."]),
    ];
  }
  if (platform === "ios") {
    return [
      "Tocá Compartir en la barra de Safari.",
      "Elegí Agregar a pantalla de inicio.",
      "Confirmá con Agregar: PadelCentral queda como una app más en tu pantalla.",
    ];
  }
  if (platform === "android") {
    return [
      "Tocá el menú ⋮ de Chrome.",
      "Elegí Instalar aplicación (o Agregar a pantalla de inicio).",
      "Confirmá la instalación en el cartel que aparece.",
    ];
  }
  return [
    "En la barra de direcciones de Chrome o Edge, tocá el ícono de instalar que aparece a la derecha.",
    "Si no lo ves, abrí el menú ⋮ y elegí Instalar aplicación.",
  ];
}
