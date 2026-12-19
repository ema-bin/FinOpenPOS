import { normalizeSearchText } from "@/lib/whatsapp-cloud/conversation/text";

export type GlobalCommand =
  | "change_club"
  | "restart"
  | "where"
  | "help"
  | "menu"
  | "back"
  | "book"
  | "availability"
  | "my_bookings"
  | "contact"
  | "abandon";

/** Frases de varias palabras: alcanza con que aparezcan en el mensaje. */
const PHRASES: Record<GlobalCommand, string[]> = {
  change_club: [
    "cambiar complejo",
    "cambiar de complejo",
    "cambiar club",
    "cambiar de club",
    "otro complejo",
    "otro club",
    "otra cancha",
    "cambiar cancha",
    "cambiar de cancha",
  ],
  restart: ["volver al inicio", "empezar de nuevo", "empezar otra vez", "arrancar de nuevo"],
  where: ["donde estoy", "que complejo", "mi complejo", "en que club", "mi club"],
  help: [],
  menu: [],
  back: [],
  book: ["reservar turno", "quiero reservar"],
  availability: ["ver disponibilidad", "consultar disponibilidad"],
  my_bookings: ["mis reservas", "mis turnos", "ver reservas"],
  contact: ["contactar al complejo", "contactar complejo", "hablar con el complejo"],
  abandon: [],
};

/** Palabras sueltas: solo si son el mensaje completo ("menú del buffet" no es ayuda). */
const WORDS: Record<GlobalCommand, string[]> = {
  change_club: [],
  restart: ["reiniciar", "reinicio", "reset"],
  where: [],
  help: ["ayuda", "opciones", "help"],
  menu: ["menu", "inicio"],
  back: ["volver"],
  book: ["reservar"],
  availability: ["disponibilidad"],
  my_bookings: [],
  contact: ["contactar"],
  abandon: ["cancelar"],
};

const ORDER: GlobalCommand[] = [
  "change_club",
  "restart",
  "where",
  "my_bookings",
  "book",
  "availability",
  "contact",
  "menu",
  "back",
  "abandon",
  "help",
];

export function detectGlobalCommand(text: string | null | undefined): GlobalCommand | null {
  const normalized = normalizeSearchText(text);
  if (!normalized) return null;
  const padded = ` ${normalized} `;
  for (const command of ORDER) {
    if (WORDS[command].includes(normalized)) return command;
    if (PHRASES[command].some((phrase) => padded.includes(` ${phrase} `))) return command;
  }
  return null;
}
