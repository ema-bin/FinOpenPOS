export type PlayerAccountFeature =
  | "accounts"
  | "linkRequests"
  | "invitations"
  | "qr"
  | "whatsappOtp";

export type PlayerAccountFlags = Record<PlayerAccountFeature, boolean>;

export type ClubPlayerAccountSettings = {
  accounts_enabled?: boolean | null;
  link_requests_enabled?: boolean | null;
  invitations_enabled?: boolean | null;
  qr_enabled?: boolean | null;
  whatsapp_otp_enabled?: boolean | null;
  online_booking_enabled?: boolean | null;
  online_cancellation_enabled?: boolean | null;
  invitation_ttl_hours?: number | null;
  qr_ttl_seconds?: number | null;
};

/** Interruptores que el club puede prender o apagar desde Configuración. */
export type ClubPlayerAccountSettingsInput = {
  accountsEnabled: boolean;
  linkRequestsEnabled: boolean;
  invitationsEnabled: boolean;
  qrEnabled: boolean;
  onlineBookingEnabled: boolean;
  onlineCancellationEnabled: boolean;
};

export function parseClubPlayerAccountSettingsInput(
  body: unknown,
): { ok: true; value: ClubPlayerAccountSettingsInput } | { ok: false; error: string } {
  const raw = (body ?? {}) as Record<string, unknown>;
  const read = (key: string): boolean | null => {
    const value = raw[key];
    if (value == null) return false;
    return typeof value === "boolean" ? value : null;
  };
  const accountsEnabled = read("accounts_enabled");
  const linkRequestsEnabled = read("link_requests_enabled");
  const invitationsEnabled = read("invitations_enabled");
  const qrEnabled = read("qr_enabled");
  const onlineBookingEnabled = read("online_booking_enabled");
  const onlineCancellationEnabled = read("online_cancellation_enabled");
  if (
    accountsEnabled == null ||
    linkRequestsEnabled == null ||
    invitationsEnabled == null ||
    qrEnabled == null ||
    onlineBookingEnabled == null ||
    onlineCancellationEnabled == null
  ) {
    return { ok: false, error: "Hay un interruptor inválido" };
  }
  // Sin cuentas de jugadores en el club, el resto no tiene efecto.
  if (!accountsEnabled) {
    return {
      ok: true,
      value: {
        accountsEnabled: false,
        linkRequestsEnabled: false,
        invitationsEnabled: false,
        qrEnabled: false,
        onlineBookingEnabled: false,
        onlineCancellationEnabled: false,
      },
    };
  }
  return {
    ok: true,
    value: {
      accountsEnabled,
      linkRequestsEnabled,
      invitationsEnabled,
      qrEnabled,
      onlineBookingEnabled,
      onlineCancellationEnabled,
    },
  };
}

function envFlag(name: string): boolean {
  return (process.env[name] ?? "").trim().toLowerCase() === "true";
}

function allowedClubSlugs(): Set<string> | null {
  const raw = (process.env.PLAYER_ACCOUNTS_CLUB_SLUGS ?? "").trim();
  if (!raw) return new Set();
  if (raw === "*") return null;
  return new Set(
    raw
      .split(",")
      .map((item) => item.trim().toLowerCase())
      .filter(Boolean)
  );
}

export function globalPlayerAccountFlags(): PlayerAccountFlags {
  const accounts = envFlag("PLAYER_ACCOUNTS_ENABLED");
  return {
    accounts,
    linkRequests: accounts && envFlag("PLAYER_ACCOUNTS_LINK_REQUESTS"),
    invitations: accounts && envFlag("PLAYER_ACCOUNTS_INVITATIONS"),
    qr: accounts && envFlag("PLAYER_ACCOUNTS_QR"),
    whatsappOtp: accounts && envFlag("PLAYER_ACCOUNTS_WHATSAPP_OTP"),
  };
}

export function clubSlugAllowed(slug: string | null | undefined): boolean {
  const allowed = allowedClubSlugs();
  if (allowed == null) return true;
  if (!slug) return false;
  return allowed.has(slug.trim().toLowerCase());
}

export function resolvePlayerAccountFlags(
  slug: string | null | undefined,
  club?: ClubPlayerAccountSettings | null
): PlayerAccountFlags {
  const global = globalPlayerAccountFlags();
  if (!global.accounts || !clubSlugAllowed(slug)) {
    return { accounts: false, linkRequests: false, invitations: false, qr: false, whatsappOtp: false };
  }
  const clubOn = club?.accounts_enabled === true;
  return {
    accounts: clubOn,
    linkRequests: clubOn && global.linkRequests && club?.link_requests_enabled === true,
    invitations: clubOn && global.invitations && club?.invitations_enabled === true,
    qr: clubOn && global.qr && club?.qr_enabled === true,
    whatsappOtp: clubOn && global.whatsappOtp && club?.whatsapp_otp_enabled === true,
  };
}

export function onlineBookingEnabled(
  slug: string | null | undefined,
  club?: ClubPlayerAccountSettings | null
): boolean {
  const accounts = resolvePlayerAccountFlags(slug, club);
  if (!accounts.accounts) return false;
  if (!envFlag("PLAYER_ONLINE_BOOKING_ENABLED")) return false;
  return club?.online_booking_enabled === true;
}

export function onlineCancellationEnabled(
  slug: string | null | undefined,
  club?: ClubPlayerAccountSettings | null
): boolean {
  const accounts = resolvePlayerAccountFlags(slug, club);
  if (!accounts.accounts) return false;
  if (!envFlag("PLAYER_ONLINE_CANCELLATION_ENABLED")) return false;
  return club?.online_cancellation_enabled === true;
}

export function invitationTtlHours(club?: ClubPlayerAccountSettings | null): number {
  const fromClub = Number(club?.invitation_ttl_hours);
  if (Number.isFinite(fromClub) && fromClub > 0) return Math.min(fromClub, 24 * 30);
  const fromEnv = Number(process.env.PLAYER_ACCOUNTS_INVITATION_TTL_HOURS ?? 168);
  return Number.isFinite(fromEnv) && fromEnv > 0 ? fromEnv : 168;
}

export function qrTtlSeconds(club?: ClubPlayerAccountSettings | null): number {
  const fromClub = Number(club?.qr_ttl_seconds);
  if (Number.isFinite(fromClub) && fromClub > 0) return Math.min(fromClub, 1800);
  const fromEnv = Number(process.env.PLAYER_ACCOUNTS_QR_TTL_SECONDS ?? 300);
  return Number.isFinite(fromEnv) && fromEnv > 0 ? fromEnv : 300;
}

export function playerAccountsTestAuthEnabled(): boolean {
  if (process.env.NODE_ENV === "production") return false;
  if ((process.env.PLAYER_ACCOUNTS_ENV ?? "").trim() === "production") return false;
  return (process.env.PLAYER_ACCOUNTS_TEST_AUTH ?? "").trim() === "1";
}

export function playerAccountsMockMessaging(): boolean {
  if (process.env.NODE_ENV === "production") return false;
  return (process.env.PLAYER_ACCOUNTS_MOCK_MESSAGING ?? "1").trim() !== "0";
}
