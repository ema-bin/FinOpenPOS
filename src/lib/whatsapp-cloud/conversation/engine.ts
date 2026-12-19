import type { BookingDesk } from "@/lib/whatsapp-cloud/booking-desk";
import {
  handleBookingCommand,
  handleBookingOption,
  handleBookingText,
  showMainMenu,
  type BookingTurn,
} from "@/lib/whatsapp-cloud/conversation/booking-flow";
import { extractClubCode } from "@/lib/whatsapp-cloud/conversation/club-link";
import { detectGlobalCommand, type GlobalCommand } from "@/lib/whatsapp-cloud/conversation/commands";
import { COPY } from "@/lib/whatsapp-cloud/conversation/copy";
import {
  resolveClubForNewConversation,
  resolvePlayerInClub,
  sharedFirstName,
  type PlayerResolution,
} from "@/lib/whatsapp-cloud/conversation/resolve-club";
import {
  isGreeting,
  normalizeSearchText,
  parseOptionNumber,
  truncate,
} from "@/lib/whatsapp-cloud/conversation/text";
import {
  EMPTY_CONTEXT,
  isConversationState,
  type ClubCard,
  type ContactPreferencesPatch,
  type ContactSnapshot,
  type ConversationContext,
  type ConversationDirectory,
  type ConversationState,
  type EngineResult,
  type FlowLocality,
  type FlowOption,
  type IncomingMessage,
  type OutboundReply,
  type PlayerLink,
  type PlayerMatch,
} from "@/lib/whatsapp-cloud/conversation/types";

/** Límites de WhatsApp Cloud API para mensajes interactivos. */
const LIST_MAX_ROWS = 10;
const LIST_ROW_TITLE_MAX = 24;
const LIST_ROW_DESCRIPTION_MAX = 72;
const BUTTON_TITLE_MAX = 20;
const BODY_MAX = 1024;
const PAGE_SIZE_WITH_MORE = LIST_MAX_ROWS - 1;
const LOCALITY_LIMIT = LIST_MAX_ROWS;

const AFFIRMATIVE = new Set(["si", "dale", "ok", "okey", "continuar", "seguir", "aca", "si aca", "listo"]);
const NEGATIVE = new Set(["no", "cambiar", "otro"]);

export type EngineDeps = {
  directory: ConversationDirectory;
  /** Identificador corto para el menú vigente. */
  newNonce: () => string;
  contextTtlMinutes: number;
  /** Si falta, el bot queda en la etapa de elegir complejo. */
  booking?: BookingDesk;
};

export type EngineInput = {
  contact: ContactSnapshot;
  context: ConversationContext;
  message: IncomingMessage;
  now: Date;
};

export function isContextExpired(context: ConversationContext, now: Date): boolean {
  if (!context.expiresAt) return false;
  const expires = new Date(context.expiresAt).getTime();
  return Number.isFinite(expires) && now.getTime() >= expires;
}

/** Limpia estado, selecciones y datos del flujo. La identidad y preferencias viven en el contacto. */
export function resetTemporalContext(context: ConversationContext): ConversationContext {
  return { ...EMPTY_CONTEXT, lastActivityAt: context.lastActivityAt };
}

function withoutClub(context: ConversationContext): ConversationContext {
  return { ...context, activeClubId: null, activePlayerId: null, activeCity: null, activeProvince: null };
}

function clubOption(club: ClubCard): FlowOption {
  return {
    id: `club:${club.id}`,
    label: club.name,
    description: [club.city, club.province].filter(Boolean).join(", ") || undefined,
    clubId: club.id,
  };
}

function replyId(nonce: string, optionId: string): string {
  return `${nonce}|${optionId}`;
}

class Turn {
  context: ConversationContext;
  readonly replies: OutboundReply[] = [];
  preferences: ContactPreferencesPatch | null = null;
  playerLink: PlayerLink | null = null;
  outcome = "noop";
  private matches: PlayerMatch[] | null = null;

  constructor(
    readonly input: EngineInput,
    readonly deps: EngineDeps,
    context: ConversationContext
  ) {
    this.context = context;
  }

  get directory() {
    return this.deps.directory;
  }

  newNonce() {
    return this.deps.newNonce();
  }

  asBooking(): BookingTurn {
    return this;
  }

  say(body: string) {
    this.replies.push({ kind: "text", body });
  }

  setState(state: ConversationState, patch: Partial<ConversationContext> = {}) {
    this.context = { ...this.context, ...patch, state };
  }

  remember(patch: ContactPreferencesPatch) {
    this.preferences = { ...(this.preferences ?? {}), ...patch };
  }

  async players(): Promise<PlayerMatch[]> {
    if (this.matches) return this.matches;
    const key = this.input.contact.phoneKey;
    this.matches = key ? await this.directory.findPlayersByPhoneKey(key) : [];
    return this.matches;
  }
}

// ---------------------------------------------------------------------------
// Menús
// ---------------------------------------------------------------------------

function numberedBody(intro: string, options: FlowOption[], outro: string): string {
  const lines = options.map((option, index) => `${index + 1}. ${option.label}`);
  return truncate([intro, lines.join("\n"), outro].filter(Boolean).join("\n\n"), BODY_MAX);
}

/** Localidades: la ciudad como título y la provincia como descripción, para no cortar el nombre. */
function rowTitle(option: FlowOption): string {
  return option.clubId == null && option.city ? option.city : option.label;
}

function promptReply(context: ConversationContext, intro: string): OutboundReply | null {
  const { nonce, options } = context.flow;
  if (!nonce || !options?.length) return null;
  if (context.state === "AWAITING_CLUB_CONFIRMATION") {
    return {
      kind: "buttons",
      body: truncate(intro, BODY_MAX),
      buttons: options.map((option) => ({
        id: replyId(nonce, option.id),
        title: truncate(option.label, BUTTON_TITLE_MAX),
      })),
    };
  }
  return {
    kind: "list",
    body: numberedBody(intro, options, COPY.pickHint),
    buttonLabel: COPY.listButton,
    rows: options.map((option) => ({
      id: replyId(nonce, option.id),
      title: truncate(rowTitle(option), LIST_ROW_TITLE_MAX),
      description: option.description ? truncate(option.description, LIST_ROW_DESCRIPTION_MAX) : undefined,
    })),
  };
}

function offerOptions(
  turn: Turn,
  input: {
    state: "AWAITING_LOCATION_CHOICE" | "AWAITING_CLUB_SELECTION" | "AWAITING_CLUB_CONFIRMATION";
    intro: string;
    options: FlowOption[];
    locality?: FlowLocality;
    offset?: number;
    outcome: string;
  }
) {
  turn.setState(input.state, {
    flow: {
      nonce: turn.deps.newNonce(),
      options: input.options.slice(0, LIST_MAX_ROWS),
      locality: input.locality,
      offset: input.offset,
    },
  });
  const reply = promptReply(turn.context, input.intro);
  if (reply) turn.replies.push(reply);
  turn.outcome = input.outcome;
}

function currentPromptIntro(context: ConversationContext): string {
  if (context.state === "AWAITING_LOCATION_CHOICE") return COPY.localityChoice;
  if (context.state === "AWAITING_CLUB_CONFIRMATION") return "¿Querés continuar acá o cambiar de complejo?";
  return COPY.whichClub;
}

function askLocation(turn: Turn, body: string, outcome: string) {
  turn.context = { ...withoutClub(turn.context), state: "AWAITING_LOCATION", flow: {} };
  turn.say(body);
  turn.outcome = outcome;
}

// ---------------------------------------------------------------------------
// Selección de complejo
// ---------------------------------------------------------------------------

type SelectionMode =
  | "selection"
  | "search"
  | "link"
  | "mention"
  | "only_in_locality"
  | "recurring"
  | "single_association";

/**
 * Único punto donde se fija el complejo activo. Revalida que siga habilitado,
 * descarta el jugador y los datos del complejo anterior y resuelve el jugador en el nuevo.
 */
async function selectClub(
  turn: Turn,
  clubId: number,
  mode: SelectionMode
): Promise<{ club: ClubCard; player: PlayerResolution } | null> {
  const club = await turn.directory.getClub(clubId);
  if (!club) {
    askLocation(turn, COPY.clubUnavailable, "club_unavailable");
    return null;
  }
  const player = resolvePlayerInClub(await turn.players(), club.id);
  turn.context = {
    ...withoutClub(turn.context),
    state: mode === "single_association" ? "AWAITING_CLUB_CONFIRMATION" : "CLUB_SELECTED",
    activeClubId: club.id,
    activeCity: club.city,
    activeProvince: club.province,
    activePlayerId: player.playerId,
    flow: {},
  };
  turn.remember({ lastClubId: club.id, lastCity: club.city, lastProvince: club.province });
  turn.playerLink = { clubId: club.id, playerId: player.playerId };
  turn.outcome = `club_selected:${mode}`;
  return { club, player };
}

async function selectAndConfirm(turn: Turn, clubId: number, mode: SelectionMode) {
  const selected = await selectClub(turn, clubId, mode);
  if (selected) {
    await presentClub(turn, selected.club, selected.player.firstName, COPY.clubSelected(selected.club));
  }
}

async function showClubsInLocality(turn: Turn, locality: FlowLocality, offset: number) {
  const { clubs, total } = await turn.directory.listClubsInLocality(locality, {
    limit: LIST_MAX_ROWS,
    offset,
  });
  turn.remember({ lastCity: locality.city, lastProvince: locality.province });

  if (total === 0 || clubs.length === 0) {
    askLocation(turn, COPY.noClubsInLocality, "no_clubs_in_locality");
    return;
  }
  if (total === 1 && offset === 0) {
    const selected = await selectClub(turn, clubs[0].id, "only_in_locality");
    if (selected) {
      await presentClub(
        turn,
        selected.club,
        selected.player.firstName,
        COPY.onlyClubInLocality(selected.club)
      );
    }
    return;
  }

  const remaining = total - offset;
  const shown = remaining > LIST_MAX_ROWS ? clubs.slice(0, PAGE_SIZE_WITH_MORE) : clubs;
  const options = shown.map(clubOption);
  if (remaining > LIST_MAX_ROWS) options.push({ id: "more", label: COPY.moreOption });

  turn.context = { ...withoutClub(turn.context), activeCity: locality.city, activeProvince: locality.province };
  offerOptions(turn, {
    state: "AWAITING_CLUB_SELECTION",
    intro: `${COPY.clubsInLocality(locality.city)}\n\n${COPY.whichClub}`,
    options,
    locality,
    offset,
    outcome: offset === 0 ? "clubs_in_locality" : "clubs_in_locality:more",
  });
}

/** Busca por localidad y, si no hay, por nombre de complejo. false = no encontró nada. */
async function searchAndOffer(turn: Turn, text: string, silentIfEmpty: boolean): Promise<boolean> {
  const localities = await turn.directory.searchLocalities(text, LOCALITY_LIMIT + 1);
  const exact = localities.filter((locality) => locality.exact);
  const candidates = exact.length ? exact : localities;

  if (candidates.length === 1) {
    await showClubsInLocality(turn, candidates[0], 0);
    return true;
  }
  if (candidates.length > LOCALITY_LIMIT) {
    askLocation(turn, COPY.refineSearch, "refine_locality");
    return true;
  }
  if (candidates.length > 1) {
    offerOptions(turn, {
      state: "AWAITING_LOCATION_CHOICE",
      intro: COPY.localityChoice,
      options: candidates.map((locality, index) => ({
        id: `loc:${index}`,
        label: `${locality.city} (${locality.province})`,
        description: locality.province,
        city: locality.city,
        province: locality.province,
      })),
      outcome: "locality_choice",
    });
    return true;
  }

  const clubs = await turn.directory.searchClubsByName(text, LIST_MAX_ROWS + 1);
  if (clubs.length === 1) {
    await selectAndConfirm(turn, clubs[0].id, "search");
    return true;
  }
  if (clubs.length > LIST_MAX_ROWS) {
    askLocation(turn, COPY.refineSearch, "refine_club");
    return true;
  }
  if (clubs.length > 1) {
    offerOptions(turn, {
      state: "AWAITING_CLUB_SELECTION",
      intro: `${COPY.clubsMatching}\n\n${COPY.whichClub}`,
      options: clubs.map(clubOption),
      outcome: "clubs_by_name",
    });
    return true;
  }

  if (silentIfEmpty) return false;
  askLocation(turn, COPY.noClubsInLocality, "no_results");
  return true;
}

/** Complejo nombrado de forma inequívoca en el texto ("quiero jugar en X"). */
async function trySelectMentioned(turn: Turn, text: string, excludeClubId: number | null = null) {
  if (normalizeSearchText(text).length < 4) return false;
  const mentioned = (await turn.directory.findMentionedClubs(text, 3)).filter(
    (club) => club.id !== excludeClubId
  );
  if (mentioned.length === 1) {
    await selectAndConfirm(turn, mentioned[0].id, "mention");
    return true;
  }
  if (mentioned.length > 1) {
    offerOptions(turn, {
      state: "AWAITING_CLUB_SELECTION",
      intro: `${COPY.clubsMatching}\n\n${COPY.whichClub}`,
      options: mentioned.map(clubOption),
      outcome: "mentioned_ambiguous",
    });
    return true;
  }
  return false;
}

// ---------------------------------------------------------------------------
// Opciones, comandos y códigos
// ---------------------------------------------------------------------------

async function applyOption(turn: Turn, option: FlowOption) {
  if (option.clubId != null) {
    await selectAndConfirm(turn, option.clubId, "selection");
    return;
  }
  if (option.id.startsWith("loc:") && option.city && option.province) {
    await showClubsInLocality(turn, { city: option.city, province: option.province }, 0);
    return;
  }
  if (option.id === "more" && turn.context.flow.locality) {
    await showClubsInLocality(
      turn,
      turn.context.flow.locality,
      (turn.context.flow.offset ?? 0) + PAGE_SIZE_WITH_MORE
    );
    return;
  }
  if (option.id === "search") {
    askLocation(turn, COPY.askLocation, "search_other");
    return;
  }
  if (option.id === "continue") {
    const clubId = turn.context.activeClubId;
    const club = clubId != null ? await turn.directory.getClub(clubId) : null;
    if (!club) {
      askLocation(turn, COPY.clubNoLongerAvailable(null), "club_unavailable");
      return;
    }
    turn.setState("CLUB_SELECTED", { flow: {} });
    await presentClub(turn, club, await clubFirstName(turn, club.id), COPY.confirmedHere(club));
    turn.outcome = "club_confirmed";
    return;
  }
  if (option.id === "change") {
    await handleCommand(turn, "change_club");
    return;
  }
  if (turn.deps.booking && turn.context.activeClubId != null) {
    const club = await turn.directory.getClub(turn.context.activeClubId);
    if (club && (await handleBookingOption(turn.asBooking(), turn.deps.booking, option, club.name))) return;
  }
  turn.say(COPY.invalidOption);
  turn.outcome = "unknown_option";
}

function repeatPrompt(turn: Turn) {
  const reply = promptReply(turn.context, currentPromptIntro(turn.context));
  if (reply) turn.replies.push(reply);
  else turn.say(COPY.help(turn.context.activeClubId != null));
}

/**
 * Botón o lista: solo vale si pertenece al menú vigente (mismo nonce y opción ofrecida).
 * Si el botón ya venció pero su texto es un comando global ("Cambiar complejo"),
 * se ejecuta el comando: el usuario tocó una acción que sigue teniendo sentido.
 */
async function handleReply(turn: Turn, id: string, title: string | null) {
  const separator = id.indexOf("|");
  const nonce = separator > 0 ? id.slice(0, separator) : "";
  const optionId = separator > 0 ? id.slice(separator + 1) : "";
  const option = turn.context.flow.options?.find((candidate) => candidate.id === optionId);
  if (!nonce || nonce !== turn.context.flow.nonce || !option) {
    const command = detectGlobalCommand(title);
    if (command) {
      await handleCommand(turn, command);
      return;
    }
    turn.say(COPY.staleOption);
    repeatPrompt(turn);
    turn.outcome = "stale_reply";
    return;
  }
  await applyOption(turn, option);
}

/** Número o nombre de una opción del menú vigente. false = no era una opción. */
async function handleTypedChoice(turn: Turn, text: string): Promise<boolean> {
  const options = turn.context.flow.options ?? [];
  if (!options.length) return false;
  const normalized = normalizeSearchText(text);

  const number = parseOptionNumber(normalized);
  if (number != null) {
    if (number <= options.length) {
      await applyOption(turn, options[number - 1]);
    } else {
      turn.say(COPY.invalidOption);
      repeatPrompt(turn);
      turn.outcome = "invalid_option";
    }
    return true;
  }

  if (normalized === "ver mas" || normalized === "mas") {
    const more = options.find((option) => option.id === "more");
    if (more) {
      await applyOption(turn, more);
      return true;
    }
  }

  const exact = options.filter((option) => normalizeSearchText(option.label) === normalized);
  const partial =
    normalized.length >= 3
      ? options.filter((option) => normalizeSearchText(option.label).includes(normalized))
      : [];
  const match = exact.length === 1 ? exact[0] : partial.length === 1 ? partial[0] : null;
  if (match) {
    await applyOption(turn, match);
    return true;
  }
  return false;
}

async function handleCommand(turn: Turn, command: GlobalCommand) {
  if (
    turn.deps.booking &&
    turn.context.activeClubId != null &&
    command !== "change_club" &&
    command !== "restart" &&
    command !== "where"
  ) {
    const club = await turn.directory.getClub(turn.context.activeClubId);
    if (club && (await handleBookingCommand(turn.asBooking(), turn.deps.booking, command, club.name))) return;
  }
  if (command === "change_club") {
    askLocation(turn, COPY.changeClub, "command:change_club");
    return;
  }
  if (command === "restart") {
    turn.context = { ...resetTemporalContext(turn.context), state: "AWAITING_LOCATION" };
    turn.say(COPY.restart);
    turn.outcome = "command:restart";
    return;
  }
  if (command === "where") {
    const clubId = turn.context.activeClubId;
    const club = clubId != null ? await turn.directory.getClub(clubId) : null;
    if (club) {
      turn.say(COPY.whereAmI(club));
      turn.outcome = "command:where";
    } else {
      askLocation(turn, COPY.noActiveClub, "command:where_none");
    }
    return;
  }
  turn.say(COPY.help(turn.context.activeClubId != null));
  turn.outcome = "command:help";
}

async function handleCode(turn: Turn, code: string) {
  const club = await turn.directory.findClubByCode(code);
  if (!club) {
    askLocation(turn, COPY.clubUnavailable, "link_invalid");
    return;
  }
  const selected = await selectClub(turn, club.id, "link");
    if (selected) {
      await presentClub(turn, selected.club, selected.player.firstName, COPY.enteredByLink(selected.club, selected.player.firstName));
    }
}

// ---------------------------------------------------------------------------
// Handlers por estado
// ---------------------------------------------------------------------------

type StateHandler = (turn: Turn, text: string) => Promise<void>;

async function handleInitial(turn: Turn, text: string) {
  const normalized = normalizeSearchText(text);
  if (normalized && !isGreeting(normalized) && parseOptionNumber(normalized) == null) {
    if (await trySelectMentioned(turn, text)) return;
    if (await searchAndOffer(turn, text, true)) return;
  }

  const matches = await turn.players();
  const resolution = await resolveClubForNewConversation(
    turn.input.contact,
    turn.directory,
    matches
  );

  if (resolution.kind === "preferred") {
    const selected = await selectClub(turn, resolution.club.id, "recurring");
    if (selected) {
      await presentClub(turn, selected.club, selected.player.firstName, COPY.recurring(selected.club, selected.player.firstName));
    }
    return;
  }
  if (resolution.kind === "single_association") {
    const selected = await selectClub(turn, resolution.club.id, "single_association");
    if (!selected) return;
    offerOptions(turn, {
      state: "AWAITING_CLUB_CONFIRMATION",
      intro: COPY.singleAssociation(selected.club, selected.player.firstName),
      options: [
        { id: "continue", label: COPY.continueHere },
        { id: "change", label: COPY.changeClubButton },
      ],
      outcome: "club_selected:single_association",
    });
    return;
  }
  if (resolution.kind === "multiple_associations") {
    offerOptions(turn, {
      state: "AWAITING_CLUB_SELECTION",
      intro: COPY.multipleAssociations(sharedFirstName(matches)),
      options: [...resolution.clubs.map(clubOption), { id: "search", label: COPY.searchOtherOption }],
      outcome: "multiple_associations",
    });
    return;
  }
  askLocation(turn, COPY.welcomeAskLocation, "welcome");
}

async function handleAwaitingLocation(turn: Turn, text: string) {
  const normalized = normalizeSearchText(text);
  if (!normalized || normalized.length < 2 || isGreeting(normalized)) {
    askLocation(turn, COPY.askLocationAgain, "awaiting_location");
    return;
  }
  if (await trySelectMentioned(turn, text)) return;
  await searchAndOffer(turn, text, false);
}

async function handleAwaitingChoice(turn: Turn, text: string) {
  if (await handleTypedChoice(turn, text)) return;
  await handleAwaitingLocation(turn, text);
}

async function handleAwaitingConfirmation(turn: Turn, text: string) {
  const normalized = normalizeSearchText(text);
  if (AFFIRMATIVE.has(normalized)) {
    await applyOption(turn, { id: "continue", label: COPY.continueHere });
    return;
  }
  if (NEGATIVE.has(normalized)) {
    await handleCommand(turn, "change_club");
    return;
  }
  if (await handleTypedChoice(turn, text)) return;
  await handleClubSelected(turn, text);
}

async function clubFirstName(turn: Turn, clubId: number): Promise<string | null> {
  return resolvePlayerInClub(await turn.players(), clubId).firstName;
}

async function presentClub(turn: Turn, club: ClubCard, firstName: string | null, fallback: string) {
  if (turn.deps.booking) {
    await showMainMenu(turn.asBooking(), turn.deps.booking, club.name, firstName);
    return;
  }
  turn.say(fallback);
}

async function handleClubSelected(turn: Turn, text: string) {
  const clubId = turn.context.activeClubId;
  if (clubId == null) {
    await handleInitial(turn, text);
    return;
  }
  const club = await turn.directory.getClub(clubId);
  if (!club) {
    askLocation(turn, COPY.clubNoLongerAvailable(null), "club_unavailable");
    return;
  }
  const normalized = normalizeSearchText(text);
  if (!isGreeting(normalized) && (await trySelectMentioned(turn, text, club.id))) return;

  if (turn.deps.booking) {
    if (await handleTypedChoice(turn, text)) return;
    if (await handleBookingText(turn.asBooking(), turn.deps.booking, text, club.name)) return;
    await showMainMenu(turn.asBooking(), turn.deps.booking, club.name, await clubFirstName(turn, club.id));
    return;
  }

  turn.setState("CLUB_SELECTED", { flow: {} });
  if (isGreeting(normalized)) {
    const player = resolvePlayerInClub(await turn.players(), club.id);
    turn.say(COPY.recurring(club, player.firstName));
    turn.outcome = "greeting";
    return;
  }
  turn.say(COPY.selectedIdle(club));
  turn.outcome = "idle";
}

async function handleBookingState(turn: Turn, text: string) {
  const clubId = turn.context.activeClubId;
  const club = clubId != null ? await turn.directory.getClub(clubId) : null;
  if (!club || !turn.deps.booking) {
    await handleClubSelected(turn, text);
    return;
  }
  if (await handleTypedChoice(turn, text)) return;
  if (await handleBookingText(turn.asBooking(), turn.deps.booking, text, club.name)) return;
  turn.say(COPY.invalidOption);
  turn.outcome = "invalid_booking_input";
}

const STATE_HANDLERS: Record<ConversationState, StateHandler> = {
  INITIAL: handleInitial,
  AWAITING_LOCATION: handleAwaitingLocation,
  AWAITING_LOCATION_CHOICE: handleAwaitingChoice,
  AWAITING_CLUB_SELECTION: handleAwaitingChoice,
  AWAITING_CLUB_CONFIRMATION: handleAwaitingConfirmation,
  CLUB_SELECTED: handleClubSelected,
  MAIN_MENU: handleBookingState,
  AWAITING_BOOKING_DATE: handleBookingState,
  AWAITING_CUSTOM_DATE: handleBookingState,
  AWAITING_DATE_CLARIFICATION: handleBookingState,
  VIEWING_AVAILABILITY: handleBookingState,
  AWAITING_TIME_SLOT: handleBookingState,
  AWAITING_PLAYER_NAME: handleBookingState,
  AWAITING_PLAYER_CONFIRMATION: handleBookingState,
  AWAITING_BOOKING_CONFIRMATION: handleBookingState,
  VIEWING_BOOKINGS: handleBookingState,
  VIEWING_BOOKING_DETAIL: handleBookingState,
  AWAITING_CANCELLATION_CONFIRMATION: handleBookingState,
};

/**
 * Procesa un mensaje entrante y devuelve el contexto nuevo, las respuestas y los
 * efectos sobre el contacto. No toca la base ni manda mensajes.
 *
 * Prioridad para resolver el complejo:
 * 1. comando de cambio de complejo, 2. código de link, 3. complejo nombrado,
 * 4. opción del menú vigente, 5. complejo activo de la conversación,
 * 6. favorito o último usado, 7. único complejo donde es jugador, 8. preguntar.
 */
export async function processConversationMessage(
  input: EngineInput,
  deps: EngineDeps
): Promise<EngineResult> {
  const from = input.context.state;
  const start = isConversationState(input.context.state) && !isContextExpired(input.context, input.now)
    ? input.context
    : resetTemporalContext(input.context);
  const turn = new Turn(input, deps, start);
  const { message } = input;

  if (message.kind === "unsupported") {
    turn.say(COPY.unsupportedMessage);
    if (turn.context.state === "INITIAL") askLocation(turn, COPY.askLocation, "unsupported");
    else turn.outcome = "unsupported";
  } else if (message.replyId) {
    await handleReply(turn, message.replyId, message.text);
  } else {
    const text = message.text ?? "";
    const command = detectGlobalCommand(text);
    const code = command ? null : extractClubCode(text);
    if (command) await handleCommand(turn, command);
    else if (code) await handleCode(turn, code);
    else await STATE_HANDLERS[turn.context.state](turn, text);
  }

  const now = input.now.getTime();
  turn.context = {
    ...turn.context,
    lastActivityAt: input.now.toISOString(),
    expiresAt: new Date(now + deps.contextTtlMinutes * 60_000).toISOString(),
  };

  return {
    context: turn.context,
    replies: turn.replies,
    preferences: turn.preferences,
    playerLink: turn.playerLink,
    transition: { from, to: turn.context.state },
    outcome: turn.outcome,
  };
}

/** Texto plano de una respuesta (para el historial y como alternativa). */
export function replyAsText(reply: OutboundReply): string {
  if (reply.kind === "text") return reply.body;
  if (reply.kind === "buttons") {
    return `${reply.body}\n\n${reply.buttons.map((button) => `[${button.title}]`).join(" ")}`;
  }
  return reply.body;
}
