import { BRAND, SITE_URL } from "@/app/producto/brand";

/**
 * Datos públicos de la política de privacidad.
 * No inventar contacto: configurar envs o completar en Meta App Dashboard.
 */
export function privacyProductName(): string {
  return (process.env.NEXT_PUBLIC_PRIVACY_PRODUCT_NAME ?? "").trim() || BRAND.name;
}

export function privacyControllerName(): string | null {
  const value = (process.env.NEXT_PUBLIC_PRIVACY_CONTROLLER_NAME ?? "").trim();
  return value || null;
}

export function privacyContactEmail(): string | null {
  const dedicated = (process.env.NEXT_PUBLIC_PRIVACY_CONTACT_EMAIL ?? "").trim();
  if (dedicated) return dedicated;
  const sales = (process.env.NEXT_PUBLIC_SALES_EMAIL ?? "").trim();
  return sales || null;
}

export function privacyContactAddress(): string | null {
  const value = (process.env.NEXT_PUBLIC_PRIVACY_CONTACT_ADDRESS ?? "").trim();
  return value || null;
}

export function publicSiteOrigin(requestOrigin?: string | null): string {
  if (SITE_URL) return SITE_URL.replace(/\/+$/, "");
  if (requestOrigin) return requestOrigin.replace(/\/+$/, "");
  return "";
}
