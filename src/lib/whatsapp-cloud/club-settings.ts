/** Configuración de WhatsApp del complejo (compartido entre API y pantalla). */

export const ARGENTINE_PROVINCES = [
  "Buenos Aires",
  "Ciudad Autónoma de Buenos Aires",
  "Catamarca",
  "Chaco",
  "Chubut",
  "Córdoba",
  "Corrientes",
  "Entre Ríos",
  "Formosa",
  "Jujuy",
  "La Pampa",
  "La Rioja",
  "Mendoza",
  "Misiones",
  "Neuquén",
  "Río Negro",
  "Salta",
  "San Juan",
  "San Luis",
  "Santa Cruz",
  "Santa Fe",
  "Santiago del Estero",
  "Tierra del Fuego",
  "Tucumán",
] as const;

const TEXT_MAX = 80;

export type ClubWhatsAppSettingsView = {
  enabled: boolean;
  publiclyListed: boolean;
  publicName: string | null;
  /** Nombre de la ficha del complejo (se usa si no hay nombre público). */
  clubName: string;
  city: string | null;
  province: string | null;
  publicCode: string;
  prefilledMessage: string;
  /** null si falta configurar el número central de la plataforma. */
  link: string | null;
  adminWhatsappPhone: string | null;
  availabilityEnabled: boolean;
  bookingsEnabled: boolean;
  myBookingsEnabled: boolean;
  cancellationsEnabled: boolean;
  showPrices: boolean;
  minBookingNoticeMinutes: number;
  minCancelNoticeMinutes: number;
  /** null = sin límite. */
  maxFutureBookings: number | null;
  allowNewPlayers: boolean;
  courtsMode: "all" | "selected";
  courtIds: number[];
  courts: Array<{ id: number; name: string }>;
};

export type ClubWhatsAppSettingsInput = {
  enabled: boolean;
  publiclyListed: boolean;
  publicName: string | null;
  city: string | null;
  province: string | null;
  adminWhatsappPhone: string | null;
  availabilityEnabled: boolean;
  bookingsEnabled: boolean;
  myBookingsEnabled: boolean;
  cancellationsEnabled: boolean;
  showPrices: boolean;
  minBookingNoticeMinutes: number;
  minCancelNoticeMinutes: number;
  maxFutureBookings: number | null;
  allowNewPlayers: boolean;
  courtsMode: "all" | "selected";
  courtIds: number[];
};

function optionalText(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim().replace(/\s+/g, " ");
  return trimmed || null;
}

export function parseClubWhatsAppSettingsInput(
  body: unknown
): { ok: true; value: ClubWhatsAppSettingsInput } | { ok: false; error: string } {
  if (!body || typeof body !== "object") return { ok: false, error: "Datos inválidos" };
  const raw = body as Record<string, unknown>;
  const enabled = raw.enabled === true;
  const publiclyListed = raw.publiclyListed === true;
  const publicName = optionalText(raw.publicName);
  const city = optionalText(raw.city);
  const province = optionalText(raw.province);
  const adminWhatsappPhone = optionalText(raw.adminWhatsappPhone);
  const availabilityEnabled = raw.availabilityEnabled !== false;
  const bookingsEnabled = raw.bookingsEnabled === true;
  const myBookingsEnabled = raw.myBookingsEnabled !== false;
  const cancellationsEnabled = raw.cancellationsEnabled === true;
  const showPrices = raw.showPrices !== false;
  const minBookingNoticeMinutes = Number(raw.minBookingNoticeMinutes ?? 30);
  const minCancelNoticeMinutes = Number(raw.minCancelNoticeMinutes ?? 720);
  const maxFutureBookings =
    raw.maxFutureBookings === undefined
      ? 3
      : raw.maxFutureBookings == null || raw.maxFutureBookings === ""
        ? null
        : Number(raw.maxFutureBookings);
  const allowNewPlayers = raw.allowNewPlayers !== false;
  const courtsMode = raw.courtsMode === "selected" ? "selected" : "all";
  const courtIds = Array.isArray(raw.courtIds)
    ? Array.from(new Set(raw.courtIds.map((id) => Number(id)).filter((id) => Number.isInteger(id) && id > 0)))
    : [];

  if ((publicName?.length ?? 0) > TEXT_MAX) return { ok: false, error: "El nombre público es demasiado largo" };
  if ((city?.length ?? 0) > TEXT_MAX) return { ok: false, error: "La localidad es demasiado larga" };
  if (province && !(ARGENTINE_PROVINCES as readonly string[]).includes(province)) {
    return { ok: false, error: "Elegí una provincia de la lista" };
  }
  if (publiclyListed && !enabled) {
    return { ok: false, error: "Para aparecer en las búsquedas, primero habilitá la atención por WhatsApp" };
  }
  if (publiclyListed && (!city || !province)) {
    return { ok: false, error: "Para aparecer en las búsquedas, cargá la localidad y la provincia" };
  }
  if (adminWhatsappPhone && adminWhatsappPhone.replace(/\D/g, "").length < 8) {
    return { ok: false, error: "El WhatsApp de administración no parece un teléfono" };
  }
  if (!Number.isInteger(minBookingNoticeMinutes) || minBookingNoticeMinutes < 0 || minBookingNoticeMinutes > 10080) {
    return { ok: false, error: "La anticipación para reservar no es válida" };
  }
  if (!Number.isInteger(minCancelNoticeMinutes) || minCancelNoticeMinutes < 0 || minCancelNoticeMinutes > 20160) {
    return { ok: false, error: "La anticipación para cancelar no es válida" };
  }
  if (maxFutureBookings != null && (!Number.isInteger(maxFutureBookings) || maxFutureBookings < 1 || maxFutureBookings > 50)) {
    return { ok: false, error: "El máximo de reservas futuras no es válido" };
  }
  if (courtsMode === "selected" && courtIds.length === 0) {
    return { ok: false, error: "Elegí al menos una cancha para WhatsApp" };
  }
  return {
    ok: true,
    value: {
      enabled,
      publiclyListed,
      publicName,
      city,
      province,
      adminWhatsappPhone,
      availabilityEnabled,
      bookingsEnabled,
      myBookingsEnabled,
      cancellationsEnabled,
      showPrices,
      minBookingNoticeMinutes,
      minCancelNoticeMinutes,
      maxFutureBookings,
      allowNewPlayers,
      courtsMode,
      courtIds,
    },
  };
}

export function effectiveClubName(view: Pick<ClubWhatsAppSettingsView, "publicName" | "clubName">): string {
  return view.publicName?.trim() || view.clubName;
}
