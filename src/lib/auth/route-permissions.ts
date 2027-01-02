import { allows, type AccessLevel, type EffectiveAccess, type Permission } from "./permissions";
import type { PlatformScope } from "@/lib/clubs/session-club";

export type HttpMethod = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";

export type RouteRequirement =
  /** Sin sesión de usuario (la ruta se autentica sola, ej. cron con secreto). */
  | { kind: "public" }
  /** Cualquier usuario logueado. La ruta igual verifica la sesión. */
  | { kind: "authenticated" }
  /** Requiere tener al menos uno de los permisos en ese nivel. Escritura incluye lectura. */
  | { kind: "anyOf"; access: AccessLevel; permissions: readonly Permission[] };

const read = (...permissions: Permission[]): RouteRequirement => ({
  kind: "anyOf",
  access: "read",
  permissions,
});
const write = (...permissions: Permission[]): RouteRequirement => ({
  kind: "anyOf",
  access: "write",
  permissions,
});

/** GET pide lectura. El resto de los métodos pide escritura. */
function crud(...permissions: Permission[]): Record<HttpMethod, RouteRequirement> {
  return {
    GET: read(...permissions),
    POST: write(...permissions),
    PUT: write(...permissions),
    PATCH: write(...permissions),
    DELETE: write(...permissions),
  };
}

// ---------------------------------------------------------------------------
// Páginas (/admin/...). Se aplica el prefijo más largo que matchee.
// ---------------------------------------------------------------------------

export const PAGE_RULES: ReadonlyArray<{ prefix: string; requirement: RouteRequirement }> = [
  { prefix: "/admin", requirement: read("dashboard.view") },
  { prefix: "/admin/orders", requirement: read("sales.operate") },
  { prefix: "/admin/quick-sale", requirement: read("sales.operate") },
  { prefix: "/admin/daily-sales-closure", requirement: read("closures.daily") },
  { prefix: "/admin/monthly-sales-closure", requirement: read("closures.monthly") },
  { prefix: "/admin/balance", requirement: read("balance.manage") },
  { prefix: "/admin/purchases", requirement: read("purchases.manage") },
  { prefix: "/admin/purchases-history", requirement: read("purchases.manage") },
  { prefix: "/admin/suppliers", requirement: read("purchases.manage") },
  { prefix: "/admin/products", requirement: read("products.manage") },
  { prefix: "/admin/court-slots", requirement: read("courts.operate") },
  { prefix: "/admin/court-balance", requirement: read("finance.manage") },
  { prefix: "/admin/reservations", requirement: read("courts.reservations") },
  { prefix: "/admin/slot-packs", requirement: read("packs.define", "packs.sell", "packs.credits") },
  { prefix: "/admin/classes", requirement: read("classes.manage") },
  { prefix: "/admin/tournaments", requirement: read("tournaments.manage") },
  { prefix: "/admin/players", requirement: read("players.manage") },
  { prefix: "/admin/advertisements", requirement: read("advertisements.manage") },
  { prefix: "/admin/signage", requirement: read("signage.manage") },
  { prefix: "/admin/users", requirement: read("users.manage") },
  { prefix: "/admin/roles", requirement: read("users.manage") },
  { prefix: "/admin/club", requirement: read("users.manage") },
  { prefix: "/admin/tutorials", requirement: { kind: "authenticated" } },
  { prefix: "/admin/whatsapp", requirement: { kind: "authenticated" } },
  { prefix: "/admin/plan", requirement: { kind: "authenticated" } },
  { prefix: "/admin/platform", requirement: { kind: "authenticated" } },
];

/** Orden en que se elige la sección de destino cuando no hay acceso a la pedida. */
export const LANDING_PAGES: ReadonlyArray<{ path: string; permission: Permission }> = [
  { path: "/admin", permission: "dashboard.view" },
  { path: "/admin/court-slots", permission: "courts.operate" },
  { path: "/admin/court-balance", permission: "finance.manage" },
  { path: "/admin/reservations", permission: "courts.reservations" },
  { path: "/admin/slot-packs", permission: "packs.define" },
  { path: "/admin/slot-packs", permission: "packs.sell" },
  { path: "/admin/slot-packs", permission: "packs.credits" },
  { path: "/admin/classes", permission: "classes.manage" },
  { path: "/admin/orders", permission: "sales.operate" },
  { path: "/admin/tournaments", permission: "tournaments.manage" },
  { path: "/admin/players", permission: "players.manage" },
  { path: "/admin/purchases", permission: "purchases.manage" },
  { path: "/admin/products", permission: "products.manage" },
  { path: "/admin/balance", permission: "balance.manage" },
  { path: "/admin/daily-sales-closure", permission: "closures.daily" },
  { path: "/admin/monthly-sales-closure", permission: "closures.monthly" },
  { path: "/admin/advertisements", permission: "advertisements.manage" },
  { path: "/admin/signage", permission: "signage.manage" },
  { path: "/admin/users", permission: "users.manage" },
];

function matchesPrefix(pathname: string, prefix: string): boolean {
  return pathname === prefix || pathname.startsWith(`${prefix}/`);
}

/** null = página fuera de /admin (login, auth, etc.). Páginas /admin no mapeadas: solo Admin. */
export function resolvePageRequirement(pathname: string): RouteRequirement | null {
  if (!matchesPrefix(pathname, "/admin")) return null;
  const rule = PAGE_RULES.filter((r) => matchesPrefix(pathname, r.prefix)).sort(
    (a, b) => b.prefix.length - a.prefix.length
  )[0];
  if (!rule || (rule.prefix === "/admin" && pathname !== "/admin")) {
    return write("users.manage");
  }
  return rule.requirement;
}

export function firstAllowedPage(
  access: EffectiveAccess | readonly Permission[]
): string | null {
  return LANDING_PAGES.find((p) => allows(access, p.permission, "read"))?.path ?? null;
}

// ---------------------------------------------------------------------------
// APIs (/api/...). Las claves usan la misma forma que las carpetas de src/app/api.
// ---------------------------------------------------------------------------

const PLAYER_SOURCES = [
  "players.manage",
  "sales.operate",
  "tournaments.manage",
  "classes.manage",
  "courts.operate",
  "packs.sell",
] as const;
const PAYMENT_SOURCES = [
  "sales.operate",
  "balance.manage",
  "purchases.manage",
  "courts.operate",
  "tournaments.manage",
  "packs.sell",
] as const;
const COURT_SOURCES = [
  "courts.operate",
  "courts.pricing",
  "tournaments.manage",
  "classes.manage",
] as const;
const PRODUCT_SOURCES = ["sales.operate", "purchases.manage", "products.manage"] as const;
const CATEGORY_SOURCES = ["sales.operate", "products.manage"] as const;
const AD_SOURCES = ["advertisements.manage", "tournaments.manage"] as const;
const PUBLIC: RouteRequirement = { kind: "public" };

export const API_RULES: Readonly<Record<string, Partial<Record<HttpMethod, RouteRequirement>>>> = {
  "/api/cron/settlement-report": { GET: PUBLIC },
  "/api/cron/settlement-import": { GET: PUBLIC },
  "/api/cron/daily-sales-closure": { GET: PUBLIC },
  "/api/cron/booking-reminders": { GET: PUBLIC },

  // WhatsApp Cloud API (Meta firma el POST; GET usa verify token)
  "/api/webhooks/whatsapp": { GET: PUBLIC, POST: PUBLIC },
  "/api/whatsapp/flows/availability": { POST: PUBLIC },

  // Dashboard y reportes financieros
  "/api/admin/session": { GET: { kind: "authenticated" } },
  "/api/admin/dashboard/sales": { GET: read("sales.operate") },
  "/api/admin/dashboard/courts": { GET: read("courts.operate") },
  "/api/admin/dashboard/tournaments": { GET: read("tournaments.manage") },
  "/api/admin/cashflow": { GET: read("balance.manage") },
  "/api/admin/expenses/category": { GET: read("balance.manage") },
  "/api/admin/expenses/total": { GET: read("balance.manage") },
  "/api/admin/profit/margin": { GET: read("balance.manage") },
  "/api/admin/profit/total": { GET: read("balance.manage") },
  "/api/admin/revenue/category": { GET: read("balance.manage") },
  "/api/admin/revenue/total": { GET: read("balance.manage") },

  // Ventas
  "/api/orders": { GET: read("sales.operate"), POST: write("sales.operate") },
  "/api/orders/[id]": { GET: read("sales.operate"), PATCH: write("sales.operate") },
  "/api/orders/[id]/cancel": { POST: write("sales.cancel_discount") },
  "/api/orders/[id]/items": { POST: write("sales.operate") },
  "/api/orders/[id]/items/[itemId]": { PATCH: write("sales.operate"), DELETE: write("sales.operate") },
  "/api/orders/[id]/pay": { POST: write("sales.operate") },
  "/api/orders/quick-sale": { POST: write("sales.operate") },
  "/api/orders/statistics": { GET: read("sales.reports") },
  "/api/orders/client-ranking": { GET: read("sales.reports") },
  "/api/transactions": { GET: read("sales.reports", "balance.manage") },

  // Cierres y balance
  "/api/daily-sales-closures": crud("closures.daily"),
  "/api/daily-sales-closures/[date]": crud("closures.daily"),
  "/api/daily-sales-closures/preview": crud("closures.daily"),
  "/api/daily-sales-closures/settlement-match": {
    GET: read("closures.daily", "finance.manage"),
    PUT: write("closures.daily", "finance.manage"),
  },
  "/api/monthly-sales-closures": crud("closures.monthly"),
  "/api/monthly-sales-closures/[yearMonth]": crud("closures.monthly"),
  "/api/monthly-sales-closures/preview": crud("closures.monthly"),
  "/api/transactions/[id]": crud("balance.manage"),
  "/api/transactions/balance": crud("balance.manage"),
  "/api/transactions/adjustment": crud("balance.manage"),
  "/api/transactions/withdrawal": crud("balance.manage"),
  "/api/partners": crud("balance.manage"),
  "/api/payment-methods": { GET: read(...PAYMENT_SOURCES), POST: write("balance.manage") },
  "/api/payment-methods/[id]": {
    GET: read(...PAYMENT_SOURCES),
    PATCH: write("balance.manage"),
    DELETE: write("balance.manage"),
  },

  // Compras y productos
  "/api/purchases": crud("purchases.manage"),
  "/api/purchases/[id]": crud("purchases.manage"),
  "/api/purchases/[id]/items": crud("purchases.manage"),
  "/api/purchases/[id]/items/[itemId]": crud("purchases.manage"),
  "/api/purchases/quick-purchase": crud("purchases.manage"),
  "/api/suppliers": crud("purchases.manage"),
  "/api/suppliers/[id]": crud("purchases.manage"),
  "/api/products": { GET: read(...PRODUCT_SOURCES), POST: write("products.manage") },
  "/api/products/[id]": {
    GET: read(...PRODUCT_SOURCES),
    PATCH: write("products.manage"),
    DELETE: write("products.manage"),
  },
  "/api/product-categories": { GET: read(...CATEGORY_SOURCES), POST: write("products.manage") },
  "/api/product-categories/[id]": {
    GET: read(...CATEGORY_SOURCES),
    PATCH: write("products.manage"),
    DELETE: write("products.manage"),
  },
  "/api/stock-movements": crud("products.manage"),
  "/api/stock-movements/statistics": crud("products.manage"),

  // Clases
  "/api/classes/professors": crud("classes.manage"),
  "/api/classes/professors/[id]": crud("classes.manage"),
  "/api/classes/professors/[id]/rates": crud("classes.manage"),
  "/api/classes/rates/[id]": crud("classes.manage"),
  "/api/classes/schedules": crud("classes.manage"),
  "/api/classes/schedules/[id]": crud("classes.manage"),
  "/api/classes/schedules/[id]/enrollments": crud("classes.manage"),
  "/api/classes/enrollments/[id]": crud("classes.manage"),
  "/api/classes/sessions": crud("classes.manage"),
  "/api/classes/sessions/[id]": crud("classes.manage"),
  "/api/classes/sessions/[id]/players": crud("classes.manage"),
  "/api/classes/charges": crud("classes.manage"),
  "/api/classes/charges/[id]": crud("classes.manage"),
  "/api/classes/charges/[id]/pay": crud("classes.manage"),
  "/api/classes/charges/close": crud("classes.manage"),

  // Canchas
  "/api/court-slots": crud("courts.operate"),
  "/api/court-slots/[id]": crud("courts.operate"),
  "/api/court-slots/generate": crud("courts.operate"),
  "/api/court-balance": { GET: read("finance.manage") },
  "/api/court-balance/payment-credentials": {
    GET: read("users.manage", "finance.manage"),
    PUT: write("users.manage", "finance.manage"),
    DELETE: write("users.manage", "finance.manage"),
  },
  "/api/court-balance/settlement-import": { POST: write("users.manage", "finance.manage") },
  "/api/court-balance/settlement-report": { POST: write("users.manage", "finance.manage") },
  "/api/court-balance/settlement-match": {
    GET: read("finance.manage"),
    PUT: write("finance.manage"),
  },
  "/api/court-balance/analyze-diff": { POST: write("finance.manage") },
  "/api/court-balance/month": { GET: read("finance.manage") },
  "/api/court-balance/expense-note": { PATCH: write("finance.manage", "closures.daily") },
  "/api/court-balance/manual-expenses": {
    POST: write("finance.manage"),
    PATCH: write("finance.manage"),
    DELETE: write("finance.manage"),
  },
  "/api/court-slots/pricing": { GET: read("courts.operate", "courts.pricing") },
  "/api/court-slots/pricing/[courtId]": { PUT: write("courts.pricing") },
  "/api/court-slot-day-notes": crud("courts.operate"),
  "/api/court-reservations": { GET: read("courts.reservations"), POST: write("courts.reservations") },
  "/api/court-reservations/release-class": { POST: write("courts.reservations") },
  "/api/court-reservations/restore-class": { POST: write("courts.reservations") },
  "/api/court-reservations/generate-week": { POST: write("courts.reservations") },
  "/api/court-reservations/[id]": { PATCH: write("courts.reservations"), DELETE: write("courts.reservations") },
  "/api/court-fixed-bookings": { GET: read("courts.reservations"), POST: write("courts.reservations") },
  "/api/court-fixed-bookings/[id]": { PATCH: write("courts.reservations"), DELETE: write("courts.reservations") },
  "/api/court-fixed-bookings/[id]/exceptions": { POST: write("courts.reservations") },
  "/api/slot-packs": { GET: read("packs.credits"), POST: write("packs.sell") },
  "/api/slot-packs/[id]": { PATCH: write("packs.sell") },
  "/api/slot-packs/sales": { GET: read("packs.sell") },
  "/api/slot-pack-definitions": {
    GET: read("packs.define", "packs.sell"),
    POST: write("packs.define"),
  },
  "/api/slot-pack-definitions/[id]": { PATCH: write("packs.define") },
  "/api/slot-credits": { GET: read("packs.credits", "courts.operate") },
  "/api/slot-credits/movements": { GET: read("packs.credits") },
  "/api/slot-credits/adjustments": { POST: write("packs.credits") },
  "/api/courts": { GET: read(...COURT_SOURCES), POST: write("courts.pricing") },
  "/api/courts/[id]": {
    GET: read(...COURT_SOURCES),
    PATCH: write("courts.pricing"),
    DELETE: write("courts.pricing"),
  },

  // Clientes. Buscar es lectura de la sección que lo necesita. Crear pide escritura
  // de esa sección. Editar y borrar queda en clientes.
  "/api/players": { GET: read(...PLAYER_SOURCES), POST: write(...PLAYER_SOURCES) },
  "/api/players/duplicate-suggestions": { GET: read(...PLAYER_SOURCES) },
  "/api/players/[id]": {
    GET: read(...PLAYER_SOURCES),
    PATCH: write("players.manage"),
    DELETE: write("players.manage"),
  },
  "/api/categories": { GET: read("players.manage", "tournaments.manage") },

  // Publicidades
  "/api/advertisements": { GET: read(...AD_SOURCES), POST: write("advertisements.manage") },
  "/api/advertisements/[id]": {
    GET: read(...AD_SOURCES),
    PATCH: write("advertisements.manage"),
    DELETE: write("advertisements.manage"),
  },
  "/api/advertisements/upload": { POST: write("advertisements.manage") },
  "/api/signage/promotions": { GET: read("signage.manage"), POST: write("signage.manage") },
  "/api/signage/promotions/[id]": { PATCH: write("signage.manage"), DELETE: write("signage.manage") },
  "/api/signage/upload": { POST: write("signage.manage") },
  "/api/signage/playlists": { GET: read("signage.manage"), POST: write("signage.manage") },
  "/api/signage/playlists/[id]": { PATCH: write("signage.manage"), DELETE: write("signage.manage") },
  "/api/signage/playlists/[id]/items": { PUT: write("signage.manage") },
  "/api/signage/screens": { GET: read("signage.manage"), POST: write("signage.manage") },
  "/api/signage/screens/[id]": { PATCH: write("signage.manage") },
  "/api/signage/screens/[id]/override": { POST: write("signage.manage"), DELETE: write("signage.manage") },
  "/api/signage/schedules": { GET: read("signage.manage"), POST: write("signage.manage") },
  "/api/signage/schedules/[id]": { PATCH: write("signage.manage"), DELETE: write("signage.manage") },
  "/api/signage/play/[token]": { GET: PUBLIC },
  "/api/tv/americano/[id]": { GET: PUBLIC },

  // Mensajes de WhatsApp (invitaciones de torneo; recordatorios de deuda a futuro)
  "/api/whatsapp-message-templates": crud("tournaments.manage", "sales.operate"),
  "/api/whatsapp-message-templates/[id]": crud("tournaments.manage", "sales.operate"),

  // Torneos
  "/api/ranking": crud("tournaments.manage"),
  "/api/ranking/player-breakdown": crud("tournaments.manage"),
  "/api/ranking-point-rules": {
    GET: read("tournaments.manage", "users.manage"),
    PATCH: write("users.manage"),
  },
  "/api/registration-pricing-settings": crud("tournaments.manage"),
  "/api/tournaments": crud("tournaments.manage"),
  "/api/tournaments/[id]": { ...crud("tournaments.manage"), DELETE: write("tournaments.delete") },
  "/api/tournaments/[id]/americano": crud("tournaments.manage"),
  "/api/tournaments/[id]/americano/entries": crud("tournaments.manage"),
  "/api/tournaments/[id]/americano/fixture": crud("tournaments.manage"),
  "/api/tournaments/[id]/americano/matches/[matchId]": crud("tournaments.manage"),
  "/api/tournaments/[id]/americano/start": crud("tournaments.manage"),
  "/api/tournaments/[id]/americano/finish": crud("tournaments.manage"),
  "/api/tournaments/[id]/clear-group-results": crud("tournaments.manage"),
  "/api/tournaments/[id]/close-groups": crud("tournaments.manage"),
  "/api/tournaments/[id]/close-groups/preview": crud("tournaments.manage"),
  "/api/tournaments/[id]/close-registration": crud("tournaments.manage"),
  "/api/tournaments/[id]/close-registration-stream": crud("tournaments.manage"),
  "/api/tournaments/[id]/close-schedule-review": crud("tournaments.manage"),
  "/api/tournaments/[id]/finish": crud("tournaments.manage"),
  "/api/tournaments/[id]/groups": crud("tournaments.manage"),
  "/api/tournaments/[id]/groups/[groupId]/first-round-pairing": crud("tournaments.manage"),
  "/api/tournaments/[id]/group-slots": crud("tournaments.manage"),
  "/api/tournaments/[id]/group-slots/append": crud("tournaments.manage"),
  "/api/tournaments/[id]/mark-playoffs-ready": crud("tournaments.manage"),
  "/api/tournaments/[id]/optimize-group-assignments": crud("tournaments.manage"),
  "/api/tournaments/[id]/payments": crud("tournaments.manage"),
  "/api/tournaments/[id]/prize": { GET: read("tournaments.manage"), PATCH: write("tournaments.manage") },
  "/api/tournaments/[id]/playoff-preview": crud("tournaments.manage"),
  "/api/tournaments/[id]/playoffs": crud("tournaments.manage"),
  "/api/tournaments/[id]/promo-flyer": crud("tournaments.manage"),
  "/api/tournaments/[id]/promo-flyer/blob": crud("tournaments.manage"),
  "/api/tournaments/[id]/regenerate-schedule": crud("tournaments.manage"),
  "/api/tournaments/[id]/regenerate-schedule-stream": crud("tournaments.manage"),
  "/api/tournaments/[id]/registration-notifications": crud("tournaments.manage"),
  "/api/tournaments/[id]/registration-notifications/mark": crud("tournaments.manage"),
  "/api/tournaments/[id]/reopen-groups-phase": crud("tournaments.manage"),
  "/api/tournaments/[id]/reopen-schedule-review": crud("tournaments.manage"),
  "/api/tournaments/[id]/simulate-group-results": crud("tournaments.manage"),
  "/api/tournaments/[id]/simulate-playoff-results": crud("tournaments.manage"),
  "/api/tournaments/[id]/standings": crud("tournaments.manage"),
  "/api/tournaments/[id]/swap-groups": crud("tournaments.manage"),
  "/api/tournaments/[id]/swap-teams": crud("tournaments.manage"),
  "/api/tournaments/[id]/teams": crud("tournaments.manage"),
  "/api/tournaments/[id]/teams/[teamId]": crud("tournaments.manage"),
  "/api/tournaments/[id]/teams/[teamId]/restrictions": crud("tournaments.manage"),
  "/api/tournaments/[id]/teams/[teamId]/restrictions/initialize": crud("tournaments.manage"),
  "/api/tournaments/[id]/teams/initialize-restrictions": crud("tournaments.manage"),
  "/api/tournaments/playoffs-ready/close-groups": crud("tournaments.manage"),
  "/api/tournaments/playoffs-ready/group-slots": crud("tournaments.manage"),
  "/api/tournaments/playoffs-ready/preview": crud("tournaments.manage"),
  "/api/tournaments/playoffs-ready/schedule-preview": crud("tournaments.manage"),
  "/api/tournaments/playoffs-ready/summary": crud("tournaments.manage"),
  "/api/tournaments/schedule-review/group-slots": crud("tournaments.manage"),
  "/api/tournaments/schedule-review/groups-preview": crud("tournaments.manage"),
  "/api/tournaments/schedule-review/regenerate-stream": crud("tournaments.manage"),
  "/api/account/password": { POST: { kind: "authenticated" } },
  "/api/users": { GET: read("users.manage"), POST: write("users.manage") },
  "/api/users/[id]": { PATCH: write("users.manage") },
  "/api/users/[id]/password": { POST: write("users.manage") },
  "/api/users/[id]/status": { POST: write("users.manage") },
  "/api/roles": { GET: read("users.manage"), POST: write("users.manage") },
  "/api/roles/[id]": { PATCH: write("users.manage"), DELETE: write("users.manage") },
  "/api/club": { GET: { kind: "authenticated" }, PATCH: write("users.manage") },
  "/api/club/tournament-prize": { GET: read("users.manage"), PATCH: write("users.manage") },
  "/api/club/plan": { GET: { kind: "authenticated" } },
  "/api/club/plan/request": { POST: write("plan.request"), DELETE: write("plan.request") },
  "/api/club/logo": { POST: write("users.manage") },
  "/api/club/logo-image": { GET: PUBLIC },
  "/api/club/share-background": { POST: write("users.manage") },
  "/api/club/share-background-image": { GET: { kind: "authenticated" } },
  "/api/club/payment-methods": { GET: read("users.manage"), POST: write("users.manage") },
  "/api/club/payment-methods/[id]": { PATCH: write("users.manage") },
  "/api/club/whatsapp/account": { GET: { kind: "authenticated" } },
  "/api/club/whatsapp/send": { POST: { kind: "authenticated" } },
  "/api/club/whatsapp/templates": { GET: { kind: "authenticated" }, POST: { kind: "authenticated" } },
  "/api/club/whatsapp/settings": { GET: read("users.manage"), PUT: write("users.manage") },
  "/api/club/public-page": { GET: read("users.manage"), PUT: write("users.manage") },
  "/api/club/player-accounts/settings": { GET: read("users.manage"), PUT: write("users.manage") },
  "/api/club/public-gallery": { POST: write("users.manage") },
  "/api/public/clubs": { GET: PUBLIC },
  "/api/public/clubs/[slug]": { GET: PUBLIC },
  "/api/public/clubs/[slug]/availability": { GET: PUBLIC },
  "/api/public/clubs/[slug]/availability-summary": { GET: PUBLIC },

  // Cuentas de jugadores. Públicas o de sesión propia; no usan permisos de club.
  "/api/player/session": { GET: PUBLIC },
  "/api/player/auth/google": { POST: PUBLIC },
  "/api/player/auth/facebook": { POST: PUBLIC },
  "/api/player/auth/logout": { POST: PUBLIC },
  "/api/player/auth/test-login": { POST: PUBLIC },
  "/api/player/me": { GET: { kind: "authenticated" }, PATCH: { kind: "authenticated" } },
  "/api/player/push/public-key": { GET: PUBLIC },
  "/api/player/push/subscriptions": { GET: { kind: "authenticated" }, POST: { kind: "authenticated" } },
  "/api/player/push/subscriptions/[id]": { DELETE: { kind: "authenticated" } },
  "/api/player/push/unsubscribe": { POST: { kind: "authenticated" } },
  "/api/player/push/status": { POST: { kind: "authenticated" } },
  "/api/player/notifications": { GET: { kind: "authenticated" } },
  "/api/player/clubs": { GET: { kind: "authenticated" } },
  "/api/player/club-summaries": { GET: { kind: "authenticated" } },
  "/api/player/clubs/[slug]/status": { GET: PUBLIC },
  "/api/player/clubs/[slug]/link-request": { POST: { kind: "authenticated" } },
  "/api/player/clubs/[slug]/link-request/confirm": { POST: { kind: "authenticated" } },
  "/api/player/clubs/[slug]/booking-status": { GET: PUBLIC },
  "/api/player/clubs/[slug]/fixed-bookings": { GET: PUBLIC },
  "/api/player/clubs/[slug]/bookings": { POST: { kind: "authenticated" } },
  "/api/player/bookings": { GET: { kind: "authenticated" } },
  "/api/player/bookings/cancel": { POST: { kind: "authenticated" } },
  "/api/player/requests": { GET: { kind: "authenticated" } },
  "/api/player/requests/[id]/cancel": { POST: { kind: "authenticated" } },
  "/api/player/otp/send": { POST: { kind: "authenticated" } },
  "/api/player/otp/verify": { POST: { kind: "authenticated" } },
  "/api/player/invitations/[token]": { GET: PUBLIC },
  "/api/player/invitations/[token]/accept": { POST: { kind: "authenticated" } },
  "/api/player/qr/[token]/scan": { POST: { kind: "authenticated" } },
  "/api/player/qr/[token]/status": { GET: { kind: "authenticated" } },
  "/api/player-accounts/admin/overview": { GET: read("players.manage") },
  "/api/player-accounts/admin/audit": { GET: read("players.manage") },
  "/api/player-accounts/admin/requests": { GET: read("players.manage") },
  "/api/player-accounts/admin/requests/[id]/approve": { POST: write("players.manage") },
  "/api/player-accounts/admin/requests/[id]/reject": { POST: write("players.manage") },
  "/api/player-accounts/admin/invitations": { POST: write("players.manage") },
  "/api/player-accounts/admin/invitations/[id]/revoke": { POST: write("players.manage") },
  "/api/player-accounts/admin/qr/[id]": { GET: read("players.manage") },
  "/api/player-accounts/admin/qr/[id]/confirm": { POST: write("players.manage") },
  "/api/player-accounts/admin/links/[id]/revoke": { POST: write("players.manage") },
  "/api/meta/data-deletion": { POST: PUBLIC },
  "/api/platform/clubs": { GET: { kind: "authenticated" }, POST: { kind: "authenticated" } },
  "/api/platform/clubs/[id]/plan": { POST: { kind: "authenticated" }, PATCH: { kind: "authenticated" } },
  "/api/platform/clubs/[id]/overrides": { POST: { kind: "authenticated" }, DELETE: { kind: "authenticated" } },
  "/api/platform/access-requests": { GET: { kind: "authenticated" } },
  "/api/platform/access-requests/[id]": { GET: { kind: "authenticated" }, PATCH: { kind: "authenticated" } },
  "/api/platform/context": { POST: { kind: "authenticated" } },
  "/api/platform/plans": { GET: { kind: "authenticated" } },
  "/api/platform/whatsapp/account": { GET: { kind: "authenticated" } },
  "/api/platform/whatsapp/send": { POST: { kind: "authenticated" } },
  "/api/platform/whatsapp/templates": { GET: { kind: "authenticated" }, POST: { kind: "authenticated" } },
  "/api/platform/whatsapp/conversations": { GET: { kind: "authenticated" } },
  "/api/platform/whatsapp/conversations/[contactId]": { GET: { kind: "authenticated" } },
  "/api/platform/whatsapp/conversations/[contactId]/reset": { POST: { kind: "authenticated" } },
  "/api/platform/whatsapp/flows/pricing": { GET: { kind: "authenticated" } },
  "/api/platform/whatsapp/usage": { GET: { kind: "authenticated" } },

  "/api/tournament-matches/[id]/photo/upload": crud("tournaments.manage"),
  "/api/tournament-matches/[id]/result": crud("tournaments.manage"),
  "/api/tournament-matches/[id]/schedule": crud("tournaments.manage"),
};

const splitPath = (path: string) => path.split("/").filter(Boolean);
const isDynamic = (segment: string) => segment.startsWith("[") && segment.endsWith("]");

/** Patrón de API_RULES que corresponde a un pathname concreto (estático gana a [param], como en Next). */
export function matchApiPattern(pathname: string): string | null {
  const parts = splitPath(pathname);
  const candidates = Object.keys(API_RULES).filter((pattern) => {
    const segs = splitPath(pattern);
    return (
      segs.length === parts.length &&
      segs.every((s, i) => isDynamic(s) || s === parts[i])
    );
  });
  candidates.sort((a, b) => {
    const sa = splitPath(a);
    const sb = splitPath(b);
    for (let i = 0; i < sa.length; i++) {
      const da = isDynamic(sa[i]);
      const db = isDynamic(sb[i]);
      if (da !== db) return da ? 1 : -1;
    }
    return 0;
  });
  return candidates[0] ?? null;
}

/** null = ruta o método no mapeado (se deniega). */
export function resolveApiRequirement(pathname: string, method: string): RouteRequirement | null {
  const pattern = matchApiPattern(pathname);
  if (!pattern) return null;
  return API_RULES[pattern][method.toUpperCase() as HttpMethod] ?? null;
}

export type ApiAccess = "allow" | "unauthorized" | "forbidden";

/** Decisión de acceso a una API. `public` pasa sin sesión; el resto exige sesión y el permiso del mapa. */
/**
 * El alcance "whatsapp" no entra a complejos ni a sus APIs.
 * null = no aplica esta restricción.
 */
export function restrictWhatsAppPlatform(
  pathname: string,
  method: string,
  scope: PlatformScope | null
): "allow" | "platform" | "forbidden" | null {
  if (scope !== "whatsapp") return null;
  if (pathname === "/admin/platform" || pathname.startsWith("/admin/platform/")) return "allow";
  if (pathname.startsWith("/admin") || pathname === "/sin-acceso") return "platform";
  if (!pathname.startsWith("/api")) return null;
  if (pathname === "/api/platform/whatsapp" || pathname.startsWith("/api/platform/whatsapp/")) {
    return "allow";
  }
  if (pathname === "/api/admin/session") return "allow";
  return resolveApiRequirement(pathname, method)?.kind === "public" ? "allow" : "forbidden";
}

export function decideApiAccess(
  pathname: string,
  method: string,
  hasSession: boolean,
  permissions: EffectiveAccess | readonly Permission[]
): ApiAccess {
  const requirement = resolveApiRequirement(pathname, method);
  if (requirement?.kind === "public") return "allow";
  if (!hasSession) return "unauthorized";
  if (!isAllowed(requirement, permissions)) return "forbidden";
  return "allow";
}

export function isAllowed(
  requirement: RouteRequirement | null,
  permissions: EffectiveAccess | readonly Permission[]
): boolean {
  if (!requirement) return false;
  if (requirement.kind === "public" || requirement.kind === "authenticated") return true;
  return requirement.permissions.some((permission) =>
    allows(permissions, permission, requirement.access)
  );
}
