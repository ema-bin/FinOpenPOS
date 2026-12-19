/**
 * Estados de la conversación. Cada estado tiene su handler en engine.ts.
 * Para sumar uno (reservas, registro, derivación) se agrega acá y en STATE_HANDLERS.
 */
export const CONVERSATION_STATES = [
  "INITIAL",
  "AWAITING_LOCATION",
  "AWAITING_LOCATION_CHOICE",
  "AWAITING_CLUB_SELECTION",
  "AWAITING_CLUB_CONFIRMATION",
  "CLUB_SELECTED",
  "MAIN_MENU",
  "AWAITING_BOOKING_DATE",
  "AWAITING_CUSTOM_DATE",
  "AWAITING_DATE_CLARIFICATION",
  "VIEWING_AVAILABILITY",
  "AWAITING_TIME_SLOT",
  "AWAITING_PLAYER_NAME",
  "AWAITING_PLAYER_CONFIRMATION",
  "AWAITING_BOOKING_CONFIRMATION",
  "VIEWING_BOOKINGS",
  "VIEWING_BOOKING_DETAIL",
  "AWAITING_CANCELLATION_CONFIRMATION",
] as const;

export type ConversationState = (typeof CONVERSATION_STATES)[number];

export function isConversationState(value: unknown): value is ConversationState {
  return typeof value === "string" && (CONVERSATION_STATES as readonly string[]).includes(value);
}

/** Opción ofrecida al usuario. El id es estable y no depende del texto visible. */
export type FlowOption = {
  id: string;
  label: string;
  description?: string;
  clubId?: number;
  city?: string;
  province?: string;
  slotId?: number;
  date?: string;
};

export type FlowLocality = { city: string; province: string };

/** Datos temporales del paso actual. Se descartan al cambiar de complejo, reiniciar o expirar. */
export type FlowData = {
  /** Identifica el último menú enviado: respuestas de menús anteriores se rechazan. */
  nonce?: string;
  options?: FlowOption[];
  locality?: FlowLocality;
  offset?: number;
  /** availability = solo consulta. book = puede confirmar. */
  intent?: "availability" | "book";
  date?: string;
  slotId?: number;
  expectedStart?: string;
  expectedEnd?: string;
  expectedPrice?: number | null;
  confirmationKey?: string;
  pendingFirstName?: string;
  pendingLastName?: string;
  clarifyDates?: string[];
};

export type ConversationContext = {
  state: ConversationState;
  activeClubId: number | null;
  activeCity: string | null;
  activeProvince: string | null;
  activePlayerId: number | null;
  flow: FlowData;
  lastActivityAt: string | null;
  expiresAt: string | null;
};

export const EMPTY_CONTEXT: ConversationContext = {
  state: "INITIAL",
  activeClubId: null,
  activeCity: null,
  activeProvince: null,
  activePlayerId: null,
  flow: {},
  lastActivityAt: null,
  expiresAt: null,
};

/** Identidad y preferencias persistentes del contacto. */
export type ContactSnapshot = {
  id: number;
  waId: string;
  phoneKey: string | null;
  profileName: string | null;
  lastClubId: number | null;
  favoriteClubId: number | null;
  lastCity: string | null;
  lastProvince: string | null;
  lastInboundAt: string | null;
};

export type IncomingMessage = {
  /** text | interactive (botón o lista) | otro tipo no soportado todavía. */
  kind: "text" | "interactive" | "unsupported";
  text: string | null;
  /** id de la opción elegida en un botón o lista. */
  replyId: string | null;
};

/** Complejo habilitado tal como lo ve el bot (nunca datos privados). */
export type ClubCard = {
  id: number;
  name: string;
  city: string | null;
  province: string | null;
  publiclyListed: boolean;
};

export type LocalityMatch = {
  city: string;
  province: string;
  clubCount: number;
  exact: boolean;
};

export type PlayerMatch = {
  playerId: number;
  clubId: number;
  firstName: string;
  phone: string | null;
  status: string;
};

/**
 * Directorio que consulta el bot. Todas las búsquedas devuelven solo complejos
 * activos y habilitados; las públicas, además, visibles en búsquedas.
 */
export interface ConversationDirectory {
  getClub(clubId: number): Promise<ClubCard | null>;
  findClubByCode(code: string): Promise<ClubCard | null>;
  searchLocalities(query: string, limit: number): Promise<LocalityMatch[]>;
  listClubsInLocality(
    locality: FlowLocality,
    page: { limit: number; offset: number }
  ): Promise<{ clubs: ClubCard[]; total: number }>;
  searchClubsByName(query: string, limit: number): Promise<ClubCard[]>;
  findMentionedClubs(text: string, limit: number): Promise<ClubCard[]>;
  /** Jugadores (de cualquier complejo) cuyo teléfono coincide exactamente con la clave. */
  findPlayersByPhoneKey(phoneKey: string): Promise<PlayerMatch[]>;
}

export type ReplyButton = { id: string; title: string };
export type ReplyListRow = { id: string; title: string; description?: string };

export type OutboundReply =
  | { kind: "text"; body: string }
  | { kind: "buttons"; body: string; buttons: ReplyButton[] }
  | { kind: "list"; body: string; buttonLabel: string; rows: ReplyListRow[] };

export type ContactPreferencesPatch = {
  lastClubId?: number;
  lastCity?: string | null;
  lastProvince?: string | null;
};

export type PlayerLink = { clubId: number; playerId: number | null };

export type EngineResult = {
  context: ConversationContext;
  replies: OutboundReply[];
  preferences: ContactPreferencesPatch | null;
  playerLink: PlayerLink | null;
  transition: { from: ConversationState; to: ConversationState };
  /** Motivo principal, para trazabilidad (ej. "club_selected:link"). */
  outcome: string;
};
