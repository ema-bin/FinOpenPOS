import { describe, expect, it } from "vitest";
import { isAllowedPushEndpoint, isPushKey } from "@/lib/push/endpoint";
import { parsePushSubscriptionBody } from "@/lib/push/subscription-input";
import { buildPushPayload, safePushPath, serializePushPayload } from "@/lib/push/payload";
import { readPushCapabilities } from "@/lib/push/capabilities";
import {
  pushInviteDismissedRecently,
  shouldShowPushInvite,
  shouldSkipPushInvitePath,
} from "@/lib/push/onboarding";
import { loadVapidConfig } from "@/lib/push/vapid";
import { buildServiceWorker } from "@/lib/pwa/service-worker";
import { safePlayerReturnPath } from "@/lib/player-accounts/redirects";

const P256DH = "B".repeat(87);
const AUTH = "A".repeat(22);
const ENDPOINT = "https://fcm.googleapis.com/fcm/send/abc123";

describe("endpoints Web Push", () => {
  it("acepta servicios push conocidos por HTTPS", () => {
    expect(isAllowedPushEndpoint(ENDPOINT)).toBe(true);
    expect(isAllowedPushEndpoint("https://updates.push.services.mozilla.com/wpush/v2/xyz")).toBe(true);
    expect(isAllowedPushEndpoint("https://web.push.apple.com/Qabc")).toBe(true);
    expect(isAllowedPushEndpoint("https://wns2-bn1p.notify.windows.com/w/?token=1")).toBe(true);
  });

  it("rechaza SSRF, HTTP, IPs y hosts ajenos", () => {
    expect(isAllowedPushEndpoint("http://fcm.googleapis.com/fcm/send/abc")).toBe(false);
    expect(isAllowedPushEndpoint("https://127.0.0.1/push")).toBe(false);
    expect(isAllowedPushEndpoint("https://localhost/push")).toBe(false);
    expect(isAllowedPushEndpoint("https://evil.example/push")).toBe(false);
    expect(isAllowedPushEndpoint("https://fcm.googleapis.com.evil.test/send")).toBe(false);
    expect(isAllowedPushEndpoint("https://user:pass@fcm.googleapis.com/send")).toBe(false);
    expect(isAllowedPushEndpoint("https://169.254.169.254/latest")).toBe(false);
  });

  it("valida las claves de la suscripción", () => {
    expect(isPushKey(P256DH, 80, 120)).toBe(true);
    expect(isPushKey("%%%", 80, 120)).toBe(false);
    expect(
      parsePushSubscriptionBody({
        endpoint: ENDPOINT,
        keys: { p256dh: P256DH, auth: AUTH },
        platform: "android",
      })
    ).toMatchObject({ endpoint: ENDPOINT, platform: "android" });
    expect(parsePushSubscriptionBody({ endpoint: "https://evil.example", keys: { p256dh: P256DH, auth: AUTH } })).toBeNull();
  });
});

describe("payload y deep links", () => {
  it("solo permite rutas internas de jugador", () => {
    expect(safePlayerReturnPath("/perfil")).toBe("/perfil");
    expect(safePlayerReturnPath("https://evil.example")).toBe("/jugar");
    expect(safePlayerReturnPath("//evil.example")).toBe("/jugar");
    expect(buildPushPayload({ url: "https://evil.example", title: "Hola" }).url).toBe("/perfil");
    expect(safePushPath("/admin")).toBe("/perfil");
    expect(buildPushPayload({ url: "/admin" }).url).toBe("/perfil");
  });

  it("arma el payload de un aviso sin datos sensibles", () => {
    const payload = buildPushPayload({
      id: "booking-1",
      type: "booking",
      title: "Turno reservado",
      body: "hoy a las 19:00 · Cancha 2 · Padel Norte",
      url: "/mis-turnos",
      tag: "pc-booking-1",
    });
    expect(payload.title).toBe("Turno reservado");
    expect(payload.url).toBe("/mis-turnos");
    expect(serializePushPayload(payload).length).toBeLessThan(3500);
  });
});

describe("onboarding de notificaciones", () => {
  const base = {
    authenticated: true,
    compatible: true,
    permission: "default" as const,
    fullyActivated: false,
    deniedRemembered: false,
    dismissedRecently: false,
    installPromptVisible: false,
    updatePromptVisible: false,
    skipPath: false,
    iosNeedsInstall: false,
  };

  it("muestra la invitación solo después de autenticarse y si puede completarse", () => {
    expect(shouldShowPushInvite(base)).toBe(true);
    expect(shouldShowPushInvite({ ...base, authenticated: false })).toBe(false);
    expect(shouldShowPushInvite({ ...base, compatible: false })).toBe(false);
    expect(shouldShowPushInvite({ ...base, fullyActivated: true })).toBe(false);
    expect(shouldShowPushInvite({ ...base, permission: "denied" })).toBe(false);
    expect(shouldShowPushInvite({ ...base, iosNeedsInstall: true })).toBe(false);
    expect(shouldShowPushInvite({ ...base, installPromptVisible: true })).toBe(false);
    expect(shouldShowPushInvite({ ...base, dismissedRecently: true })).toBe(false);
  });

  it("no interrumpe ingreso, vinculación ni reserva", () => {
    expect(shouldSkipPushInvitePath("/ingresar")).toBe(true);
    expect(shouldSkipPushInvitePath("/vincular")).toBe(true);
    expect(shouldSkipPushInvitePath("/pcp/turnos")).toBe(true);
    expect(shouldSkipPushInvitePath("/jugar")).toBe(false);
    expect(shouldSkipPushInvitePath("/perfil")).toBe(false);
    expect(shouldSkipPushInvitePath("/notificaciones")).toBe(true);
  });

  it("el descarte dura 7 días por defecto", () => {
    const now = Date.parse("2027-01-01T12:00:00Z");
    expect(pushInviteDismissedRecently(null, now)).toBe(false);
    expect(pushInviteDismissedRecently(String(now - 6 * 24 * 3600 * 1000), now)).toBe(true);
    expect(pushInviteDismissedRecently(String(now - 8 * 24 * 3600 * 1000), now)).toBe(false);
  });
});

describe("capacidades", () => {
  it("en iPhone pide la PWA instalada y no depende solo del user-agent para APIs", () => {
    const safari = readPushCapabilities({
      userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0)",
      standalone: false,
      hasServiceWorker: true,
      hasPushManager: true,
      hasNotification: true,
      permission: "default",
    });
    expect(safari.iosNeedsInstall).toBe(true);
    expect(safari.compatible).toBe(false);

    const installed = readPushCapabilities({
      userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0)",
      standalone: true,
      hasServiceWorker: true,
      hasPushManager: true,
      hasNotification: true,
      permission: "default",
    });
    expect(installed.compatible).toBe(true);
  });

  it("un navegador embebido no es compatible", () => {
    const embedded = readPushCapabilities({
      userAgent: "Mozilla/5.0 (iPhone) Instagram 300.0",
      standalone: true,
      hasServiceWorker: true,
      hasPushManager: true,
      hasNotification: true,
      permission: "default",
    });
    expect(embedded.compatible).toBe(false);
  });
});

describe("service worker de push", () => {
  const sw = buildServiceWorker("test-push");

  it("escucha push y notificationclick sin cachear la API", () => {
    expect(sw).toContain('addEventListener("push"');
    expect(sw).toContain('addEventListener("notificationclick"');
    expect(sw).toContain("showNotification");
    expect(sw).toContain("safeNotificationPath");
    expect(sw).toContain('path.indexOf("/api/") === 0');
    expect(sw).toContain("waitUntil");
  });
});

describe("VAPID", () => {
  it("no inventa claves si faltan variables", () => {
    const previous = {
      publicKey: process.env.VAPID_PUBLIC_KEY,
      privateKey: process.env.VAPID_PRIVATE_KEY,
      subject: process.env.VAPID_SUBJECT,
    };
    delete process.env.VAPID_PUBLIC_KEY;
    delete process.env.VAPID_PRIVATE_KEY;
    delete process.env.VAPID_SUBJECT;
    expect(loadVapidConfig()).toBeNull();
    process.env.VAPID_PUBLIC_KEY = previous.publicKey;
    process.env.VAPID_PRIVATE_KEY = previous.privateKey;
    process.env.VAPID_SUBJECT = previous.subject;
  });
});
