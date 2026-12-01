/**
 * Marca y destinos de conversión de la landing comercial.
 * Cambiar el nombre del producto o el flujo de alta se hace solo acá.
 */
export const BRAND = {
  /** Nombre comercial provisorio. */
  name: "ClubCenter",
  concept: "Nacido en un club real. Creado para aprovechar todo el potencial del tuyo.",
  originClub: "Padel Center Puan",
  originPlace: "Puan, provincia de Buenos Aires",
  description:
    "Plataforma integral de gestión para complejos de pádel: turnos, packs, clases, torneos, cantina, caja, Mercado Pago, publicidades y cartelería digital en un solo sistema.",
} as const;

const SIGNUP_URL = (process.env.NEXT_PUBLIC_SIGNUP_URL ?? "").trim();
const SALES_WHATSAPP = (process.env.NEXT_PUBLIC_SALES_WHATSAPP ?? "").replace(/\D/g, "");
const SALES_EMAIL = (process.env.NEXT_PUBLIC_SALES_EMAIL ?? "").trim();
export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL ?? "").trim();

/**
 * - signup: alta autogestionada configurada.
 * - contact: todavía no hay alta pública; el pedido llega por WhatsApp o mail.
 * - pending: sin alta ni contacto configurados.
 */
export type SignupMode = "signup" | "contact" | "pending";

export type SignupTarget = {
  mode: SignupMode;
  href: string;
  external: boolean;
};

export function signupTarget(): SignupTarget {
  if (SIGNUP_URL) {
    return { mode: "signup", href: SIGNUP_URL, external: /^https?:\/\//i.test(SIGNUP_URL) };
  }
  const text = `Hola! Quiero crear mi club en ${BRAND.name}.`;
  if (SALES_WHATSAPP) {
    return { mode: "contact", href: `https://wa.me/${SALES_WHATSAPP}?text=${encodeURIComponent(text)}`, external: true };
  }
  if (SALES_EMAIL) {
    return {
      mode: "contact",
      href: `mailto:${SALES_EMAIL}?subject=${encodeURIComponent(`Quiero crear mi club en ${BRAND.name}`)}&body=${encodeURIComponent(text)}`,
      external: false,
    };
  }
  return { mode: "pending", href: "#empezar", external: false };
}

export const LOGIN_HREF = "/login";
