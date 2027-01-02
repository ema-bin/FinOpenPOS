export const PUSH_DEVICE_ID_KEY = "pc-push-device-id";
export const PUSH_DISMISS_DAYS = 7;
export const PUSH_ONBOARDING_DELAY_MS = 1800;

export function pushDismissKey(userId: string, deviceId: string): string {
  return `pc-push-invite-dismissed:${userId}:${deviceId}`;
}

export function pushDeniedKey(userId: string, deviceId: string): string {
  return `pc-push-permission-denied:${userId}:${deviceId}`;
}

export function ensurePushDeviceId(storage: Pick<Storage, "getItem" | "setItem">): string {
  const existing = storage.getItem(PUSH_DEVICE_ID_KEY);
  if (existing && existing.length >= 8) return existing;
  const created = `d-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
  storage.setItem(PUSH_DEVICE_ID_KEY, created);
  return created;
}

export function pushInviteDismissedRecently(
  storedValue: string | null,
  now: number,
  days: number = PUSH_DISMISS_DAYS
): boolean {
  if (!storedValue) return false;
  const dismissedAt = Number(storedValue);
  if (!Number.isFinite(dismissedAt)) return false;
  return now - dismissedAt < days * 24 * 60 * 60 * 1000;
}

export function shouldSkipPushInvitePath(pathname: string | null | undefined): boolean {
  if (!pathname) return false;
  if (pathname.startsWith("/ingresar") || pathname.startsWith("/auth") || pathname.startsWith("/vincular")) return true;
  if (pathname.startsWith("/notificaciones")) return true;
  const parts = pathname.split("/").filter(Boolean);
  return parts.length === 2 && parts[1] === "turnos";
}

export type PushInviteDecisionInput = {
  authenticated: boolean;
  compatible: boolean;
  permission: "unsupported" | "default" | "granted" | "denied";
  fullyActivated: boolean;
  deniedRemembered: boolean;
  dismissedRecently: boolean;
  installPromptVisible: boolean;
  updatePromptVisible: boolean;
  skipPath: boolean;
  iosNeedsInstall: boolean;
};

export function shouldShowPushInvite(input: PushInviteDecisionInput): boolean {
  if (!input.authenticated) return false;
  if (input.skipPath) return false;
  if (input.installPromptVisible || input.updatePromptVisible) return false;
  if (input.iosNeedsInstall) return false;
  if (!input.compatible) return false;
  if (input.fullyActivated) return false;
  if (input.permission === "denied" || input.deniedRemembered) return false;
  if (input.permission === "unsupported") return false;
  if (input.dismissedRecently) return false;
  return true;
}
