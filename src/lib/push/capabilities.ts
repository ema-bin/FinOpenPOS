import {
  detectPlatform,
  isEmbeddedBrowser,
  isStandaloneDisplay,
  type InstallPlatform,
} from "@/lib/pwa/install";

export type NotificationPermissionState = "unsupported" | "default" | "granted" | "denied";

export type PushCapabilitySnapshot = {
  serviceWorker: boolean;
  pushApi: boolean;
  notificationsApi: boolean;
  standalone: boolean;
  platform: InstallPlatform;
  embedded: boolean;
  permission: NotificationPermissionState;
  compatible: boolean;
  iosNeedsInstall: boolean;
};

export function notificationPermission(): NotificationPermissionState {
  if (typeof Notification === "undefined") return "unsupported";
  if (Notification.permission === "granted" || Notification.permission === "denied" || Notification.permission === "default") {
    return Notification.permission;
  }
  return "unsupported";
}

export function readPushCapabilities(input?: {
  userAgent?: string;
  maxTouchPoints?: number;
  standalone?: boolean;
  hasServiceWorker?: boolean;
  hasPushManager?: boolean;
  hasNotification?: boolean;
  permission?: NotificationPermissionState;
}): PushCapabilitySnapshot {
  const userAgent = input?.userAgent ?? (typeof navigator !== "undefined" ? navigator.userAgent : "");
  const maxTouchPoints = input?.maxTouchPoints ?? (typeof navigator !== "undefined" ? navigator.maxTouchPoints ?? 0 : 0);
  const standalone =
    input?.standalone ??
    (typeof window !== "undefined"
      ? isStandaloneDisplay(
          window.matchMedia("(display-mode: standalone)").matches,
          (navigator as Navigator & { standalone?: boolean }).standalone
        )
      : false);
  const serviceWorker = input?.hasServiceWorker ?? (typeof navigator !== "undefined" && "serviceWorker" in navigator);
  const pushApi = input?.hasPushManager ?? (typeof window !== "undefined" && "PushManager" in window);
  const notificationsApi = input?.hasNotification ?? typeof Notification !== "undefined";
  const platform = detectPlatform(userAgent, maxTouchPoints);
  const embedded = isEmbeddedBrowser(userAgent);
  const permission = input?.permission ?? (typeof window !== "undefined" ? notificationPermission() : "unsupported");
  const iosNeedsInstall = platform === "ios" && !standalone;
  const compatible = serviceWorker && pushApi && notificationsApi && !embedded && !iosNeedsInstall;
  return {
    serviceWorker,
    pushApi,
    notificationsApi,
    standalone,
    platform,
    embedded,
    permission,
    compatible,
    iosNeedsInstall,
  };
}
