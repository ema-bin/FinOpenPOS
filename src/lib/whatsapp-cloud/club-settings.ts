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
};

export type ClubWhatsAppSettingsInput = {
  enabled: boolean;
  publiclyListed: boolean;
  publicName: string | null;
  city: string | null;
  province: string | null;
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
  return { ok: true, value: { enabled, publiclyListed, publicName, city, province } };
}

export function effectiveClubName(view: Pick<ClubWhatsAppSettingsView, "publicName" | "clubName">): string {
  return view.publicName?.trim() || view.clubName;
}
