import { describe, expect, it, vi } from "vitest";
import { COPY } from "@/lib/whatsapp-cloud/conversation/copy";
import { handleConversationalMessage } from "@/lib/whatsapp-cloud/conversation/pipeline";
import { serviceWindowStatus } from "@/lib/whatsapp-cloud/conversation/service-window";
import type { OutboundReply } from "@/lib/whatsapp-cloud/conversation/types";
import type { ParsedInboundMessage, SendTextResult } from "@/lib/whatsapp-cloud/types";
import { FakeDirectory, FakeStore, sequentialNonce, type FakeClub, type FakePlayer } from "./fakes";

const USER = "5492914140370";
const START = new Date("2026-12-18T15:00:00.000Z");

const PUAN_CENTER: FakeClub = { id: 1, name: "Padel Center Puan", city: "Puán", province: "Buenos Aires", code: "AB12CD" };
const PUAN_ATLETICO: FakeClub = { id: 2, name: "Club Atlético Puan", city: "Puan", province: "Buenos Aires", code: "CD34EF" };
const PIGUE: FakeClub = { id: 3, name: "Pigüé Pádel", city: "Pigüé", province: "Buenos Aires", code: "PG56HJ" };
const SAN_MARTIN_BA: FakeClub = { id: 4, name: "Paddle San Martín", city: "San Martín", province: "Buenos Aires", code: "SM78BA" };
const SAN_MARTIN_MZA: FakeClub = { id: 5, name: "Cuyo Padel", city: "San Martín", province: "Mendoza", code: "SM90MZ" };
const PRIVATE: FakeClub = { id: 6, name: "Club Privado Norte", city: "Bahía Blanca", province: "Buenos Aires", listed: false, code: "PRIV22" };
const DISABLED: FakeClub = { id: 7, name: "Padel Apagado", city: "Puan", province: "Buenos Aires", enabled: false, code: "OFF333" };
const INACTIVE: FakeClub = { id: 8, name: "Padel Cerrado", city: "Puan", province: "Buenos Aires", active: false, code: "CLS444" };

const ALL_CLUBS = [PUAN_CENTER, PUAN_ATLETICO, PIGUE, SAN_MARTIN_BA, SAN_MARTIN_MZA, PRIVATE, DISABLED, INACTIVE];

type Send = string | { replyId: string; title?: string };

let messageSeq = 0;

function setup(opts: { clubs?: FakeClub[]; players?: FakePlayer[]; ttl?: number; store?: FakeStore } = {}) {
  const store = opts.store ?? new FakeStore();
  const directory = new FakeDirectory(opts.clubs ?? ALL_CLUBS, opts.players ?? []);
  const sent: OutboundReply[] = [];
  const sendReply = vi.fn(async ({ reply }: { reply: OutboundReply }): Promise<SendTextResult> => {
    sent.push(reply);
    return { ok: true, waMessageId: `wamid.out.${sent.length}`, httpStatus: 200 };
  });
  let clock = START.getTime();
  const newNonce = sequentialNonce();

  const deps = () => ({
    store,
    directory,
    phoneNumberId: "central",
    accessToken: "token-de-prueba",
    contextTtlMinutes: opts.ttl ?? 30,
    now: () => new Date(clock),
    newNonce,
    sendReply,
  });

  function inbound(input: Send, patch: Partial<ParsedInboundMessage> = {}): ParsedInboundMessage {
    messageSeq += 1;
    const base: ParsedInboundMessage = {
      phoneNumberId: "central",
      displayPhoneNumber: "5492923423540",
      waMessageId: `wamid.in.${messageSeq}`,
      fromWaId: USER,
      type: "text",
      textBody: null,
      timestamp: String(Math.floor(clock / 1000)),
      contactName: "Ema",
    };
    if (typeof input === "string") return { ...base, textBody: input, ...patch };
    return { ...base, type: "interactive", textBody: input.title ?? null, replyId: input.replyId, ...patch };
  }

  async function say(input: Send, patch: Partial<ParsedInboundMessage> = {}) {
    const before = sent.length;
    const result = await handleConversationalMessage(inbound(input, patch), deps());
    return { result, replies: sent.slice(before) };
  }

  return {
    store,
    directory,
    sendReply,
    say,
    inbound,
    deps,
    advanceMinutes(minutes: number) {
      clock += minutes * 60_000;
    },
    context: () => store.context(USER)!,
    contact: () => store.contact(USER)!,
  };
}

function bodyOf(reply: OutboundReply): string {
  return reply.body;
}

function lastList(replies: OutboundReply[]) {
  const list = replies.find((reply) => reply.kind === "list");
  if (!list || list.kind !== "list") throw new Error("se esperaba una lista");
  return list;
}

function rowFor(replies: OutboundReply[], title: string, description?: string) {
  const row = lastList(replies).rows.find(
    (candidate) => candidate.title === title && (description == null || candidate.description === description)
  );
  if (!row) throw new Error(`no hay fila ${title}`);
  return row;
}

function rowLabels(replies: OutboundReply[]) {
  return lastList(replies)
    .rows.map((row) => (row.description ? `${row.title} · ${row.description}` : row.title))
    .sort();
}

const EMANUEL_IN_PUAN: FakePlayer = { id: 100, clubId: 1, firstName: "Emanuel", phone: "0291 15-414-0370" };

describe("Etapa 2 · criterios de aceptación", () => {
  it("1. usuario desconocido: saludo, localidad, complejo (Escenario A) sin crear jugadores", async () => {
    const t = setup();
    const hello = await t.say("Hola");
    expect(hello.replies.map(bodyOf)).toEqual([COPY.welcomeAskLocation]);
    expect(t.context().state).toBe("AWAITING_LOCATION");

    const city = await t.say("Puan");
    const list = lastList(city.replies);
    expect(list.body).toContain("Estos son los complejos disponibles en Puán.");
    expect(list.body).toContain("1. Club Atlético Puan\n2. Padel Center Puan");
    expect(list.body).toContain("¿Con cuál querés continuar?");

    const pick = await t.say("2");
    expect(pick.replies.map(bodyOf)).toEqual([
      '¡Perfecto! 🎾\n\nEstás en Padel Center Puan.\n\nPodés escribir "Cambiar complejo" cuando quieras.',
    ]);
    expect(t.context()).toMatchObject({ state: "CLUB_SELECTED", activeClubId: 1, activePlayerId: null });
    expect(t.contact().lastClubId).toBe(1);
    expect(t.directory.players).toHaveLength(0);
    expect(t.store.links.size).toBe(0);
  });

  it("2. registrado en un único complejo: saludo con nombre y botones (Escenario E)", async () => {
    const t = setup({ players: [EMANUEL_IN_PUAN] });
    const { replies } = await t.say("Hola");
    expect(replies).toHaveLength(1);
    const [reply] = replies;
    expect(reply.kind).toBe("buttons");
    expect(reply.body).toBe(
      "¡Hola, Emanuel! 👋\n\nEstás en Padel Center Puan.\n\n¿Querés continuar acá o cambiar de complejo?"
    );
    if (reply.kind !== "buttons") throw new Error();
    expect(reply.buttons.map((button) => button.title)).toEqual(["Continuar acá", "Cambiar complejo"]);
    expect(t.context()).toMatchObject({ state: "AWAITING_CLUB_CONFIRMATION", activeClubId: 1, activePlayerId: 100 });

    const confirm = await t.say({ replyId: reply.buttons[0].id, title: "Continuar acá" });
    expect(confirm.replies.map(bodyOf)).toEqual(["¡Genial! Seguimos en Padel Center Puan. 🎾"]);
    expect(t.context().state).toBe("CLUB_SELECTED");
    expect(t.store.links.get(`${t.contact().id}:1`)?.playerId).toBe(100);
  });

  it("3. registrado en varios complejos: lista de sus complejos + buscar otro (Escenario F)", async () => {
    const t = setup({
      players: [EMANUEL_IN_PUAN, { id: 300, clubId: 3, firstName: "Emanuel", phone: "+54 9 291 414-0370" }],
    });
    const { replies } = await t.say("Buenas");
    const list = lastList(replies);
    expect(list.body.startsWith("¡Hola, Emanuel! 👋\n\n¿Con qué complejo querés continuar?")).toBe(true);
    expect(list.rows.map((row) => row.title)).toEqual(["Padel Center Puan", "Pigüé Pádel", "Buscar otro complejo"]);

    await t.say({ replyId: rowFor(replies, "Pigüé Pádel").id });
    expect(t.context()).toMatchObject({ state: "CLUB_SELECTED", activeClubId: 3, activePlayerId: 300 });
  });

  it("4. teléfono guardado en otro formato (0 + 15) se asocia igual", async () => {
    for (const phone of ["0291 15-414-0370", "(0291) 414-0370", "2914140370", "+54 9 291 4140370", "54 9 291 414 0370"]) {
      const t = setup({ players: [{ ...EMANUEL_IN_PUAN, phone }] });
      await t.say("Hola");
      expect(t.context().activePlayerId, phone).toBe(100);
    }
  });

  it("5. coincidencias ambiguas o solo por últimos dígitos: no asocia", async () => {
    const t = setup({
      players: [
        EMANUEL_IN_PUAN,
        { id: 101, clubId: 1, firstName: "Emanuel", phone: "291 4140370" },
        { id: 102, clubId: 1, firstName: "Otro", phone: "0351 414-0370" },
        { id: 103, clubId: 1, firstName: "Inactivo", phone: "2914140370", status: "inactive" },
      ],
    });
    const { replies } = await t.say("Quiero jugar en Padel Center Puan");
    expect(replies[0].body).toContain("Estás en Padel Center Puan.");
    expect(t.context()).toMatchObject({ activeClubId: 1, activePlayerId: null });
    expect(t.store.links.size).toBe(0);
  });

  it("6. selección de localidad tolerante a acentos, mayúsculas y espacios", async () => {
    const t = setup();
    await t.say("Hola");
    const { replies } = await t.say("   PUÁN  ");
    expect(lastList(replies).rows.map((row) => row.title)).toEqual(["Club Atlético Puan", "Padel Center Puan"]);
    expect(t.context()).toMatchObject({ state: "AWAITING_CLUB_SELECTION", activeCity: "Puán" });
  });

  it("7. selección de complejo con la lista interactiva, por número o por nombre", async () => {
    const byList = setup();
    await byList.say("Hola");
    const shown = await byList.say("Puan");
    await byList.say({ replyId: rowFor(shown.replies, "Padel Center Puan").id });
    expect(byList.context()).toMatchObject({ state: "CLUB_SELECTED", activeClubId: 1 });

    const byName = setup();
    await byName.say("Hola");
    await byName.say("Puan");
    await byName.say("atletico");
    expect(byName.context()).toMatchObject({ state: "CLUB_SELECTED", activeClubId: 2 });

    const outOfRange = setup();
    await outOfRange.say("Hola");
    await outOfRange.say("Puan");
    const wrong = await outOfRange.say("7");
    expect(wrong.replies[0].body).toBe(COPY.invalidOption);
    expect(outOfRange.context().state).toBe("AWAITING_CLUB_SELECTION");
  });

  it("8. localidad con un único complejo: se selecciona sola (Escenario B)", async () => {
    const t = setup();
    await t.say("Hola");
    const { replies } = await t.say("pigue");
    expect(replies.map(bodyOf)).toEqual([COPY.onlyClubInLocality({ name: "Pigüé Pádel", city: "Pigüé" })]);
    expect(t.context()).toMatchObject({ state: "CLUB_SELECTED", activeClubId: 3 });
  });

  it("9. localidad sin complejos: avisa y permite seguir sin reiniciar (Escenario C)", async () => {
    const t = setup();
    await t.say("Hola");
    const none = await t.say("Tornquist");
    expect(none.replies.map(bodyOf)).toEqual([
      "Todavía no tenemos complejos disponibles en esa localidad.\n\n¿Querés buscar en otra?",
    ]);
    expect(t.context().state).toBe("AWAITING_LOCATION");
    await t.say("Pigüé");
    expect(t.context().activeClubId).toBe(3);
  });

  it("10. localidades homónimas: pide la provincia (Escenario D)", async () => {
    const t = setup();
    await t.say("Hola");
    const { replies } = await t.say("San Martin");
    const list = lastList(replies);
    expect(list.body).toContain(COPY.localityChoice);
    expect(list.body).toContain("San Martín (Buenos Aires)");
    expect(list.body).toContain("San Martín (Mendoza)");
    expect(rowLabels(replies)).toEqual(["San Martín · Buenos Aires", "San Martín · Mendoza"]);
    await t.say({ replyId: rowFor(replies, "San Martín", "Mendoza").id });
    expect(t.context()).toMatchObject({ state: "CLUB_SELECTED", activeClubId: 5 });

    const typed = setup();
    await typed.say("Hola");
    await typed.say("san martin");
    await typed.say("buenos aires");
    expect(typed.context()).toMatchObject({ state: "CLUB_SELECTED", activeClubId: 4 });
  });

  it("11. cambio de complejo en cualquier momento", async () => {
    const t = setup({ players: [EMANUEL_IN_PUAN] });
    await t.say("Quiero jugar en Padel Center Puan");
    expect(t.context().activePlayerId).toBe(100);

    const change = await t.say("quiero cambiar de complejo");
    expect(change.replies.map(bodyOf)).toEqual([COPY.changeClub]);
    expect(t.context()).toMatchObject({ state: "AWAITING_LOCATION", activeClubId: null, activePlayerId: null });

    await t.say("Pigüé");
    expect(t.context()).toMatchObject({ activeClubId: 3, activePlayerId: null });
    expect(t.contact().lastClubId).toBe(3);
  });

  it("12. usuario recurrente: recupera el último complejo válido (Escenario G)", async () => {
    const t = setup({ players: [EMANUEL_IN_PUAN] });
    await t.say("Quiero jugar en Padel Center Puan");
    t.advanceMinutes(60 * 24 * 3);
    const { replies } = await t.say("Hola");
    expect(replies.map(bodyOf)).toEqual([
      "¡Hola, Emanuel! 👋\n\nEstás en Padel Center Puan.\n\nPodés cambiar de complejo cuando quieras.",
    ]);
    expect(t.context()).toMatchObject({ state: "CLUB_SELECTED", activeClubId: 1, activePlayerId: 100 });
  });

  it("13. ingreso por link personalizado (incluso de un complejo no listado)", async () => {
    const t = setup({ players: [{ id: 600, clubId: 6, firstName: "Emanuel", phone: "2914140370" }] });
    const { replies } = await t.say("Hola, quiero jugar en Club Privado Norte. [PCP-PRIV22]");
    expect(replies.map(bodyOf)).toEqual([
      '¡Hola, Emanuel! 👋\n\nEstás en Club Privado Norte. 🎾\n\nPodés escribir "Cambiar complejo" cuando quieras.',
    ]);
    expect(t.context()).toMatchObject({ state: "CLUB_SELECTED", activeClubId: 6, activePlayerId: 600 });
  });

  it("14. identificador inválido: avisa y pregunta la localidad", async () => {
    const t = setup();
    const { replies } = await t.say("Hola, quiero jugar en X. [PCP-ZZZZ99]");
    expect(replies.map(bodyOf)).toEqual([COPY.clubUnavailable]);
    expect(t.context()).toMatchObject({ state: "AWAITING_LOCATION", activeClubId: null });
  });

  it("15. complejo deshabilitado o inactivo: no se puede usar por ningún camino", async () => {
    const t = setup();
    expect((await t.say("[PCP-OFF333]")).replies.map(bodyOf)).toEqual([COPY.clubUnavailable]);
    expect((await t.say("[PCP-CLS444]")).replies.map(bodyOf)).toEqual([COPY.clubUnavailable]);
    const search = await t.say("Puan");
    expect(lastList(search.replies).rows.map((row) => row.title)).not.toContain("Padel Apagado");
    expect((await t.say("Padel Apagado")).replies[0].body).not.toContain("Estás en Padel Apagado");

    const recurring = setup();
    await recurring.say("Quiero jugar en Padel Center Puan");
    recurring.directory.update(1, { enabled: false });
    const idle = await recurring.say("¿tienen turno mañana?");
    expect(idle.replies.map(bodyOf)).toEqual([COPY.clubNoLongerAvailable(null)]);
    expect(recurring.context()).toMatchObject({ state: "AWAITING_LOCATION", activeClubId: null });

    recurring.advanceMinutes(120);
    const later = await recurring.say("Hola");
    expect(later.replies.map(bodyOf)).toEqual([COPY.welcomeAskLocation]);
  });

  it("16. habilitado pero no visible: solo por link", async () => {
    const t = setup();
    await t.say("Hola");
    expect((await t.say("Bahía Blanca")).replies.map(bodyOf)).toEqual([COPY.noClubsInLocality]);
    expect((await t.say("Privado")).replies.map(bodyOf)).toEqual([COPY.noClubsInLocality]);
    expect((await t.say("Quiero jugar en Club Privado Norte")).replies.map(bodyOf)).toEqual([COPY.noClubsInLocality]);
    await t.say("PCP-PRIV22");
    expect(t.context().activeClubId).toBe(6);
  });

  it("17. expiración del contexto temporal (TTL configurable)", async () => {
    const t = setup({ ttl: 10 });
    await t.say("Hola");
    await t.say("Puan");
    expect(t.context().state).toBe("AWAITING_CLUB_SELECTION");
    expect(t.context().expiresAt).toBe(new Date(START.getTime() + 10 * 60_000).toISOString());

    t.advanceMinutes(11);
    const { replies } = await t.say("1");
    expect(replies.map(bodyOf)).toEqual([COPY.welcomeAskLocation]);
    expect(t.context()).toMatchObject({ state: "AWAITING_LOCATION", flow: {} });
  });

  it("18. persistencia después de reiniciar el servidor (nuevas dependencias, misma base)", async () => {
    const store = new FakeStore();
    const before = setup({ store });
    await before.say("Hola");
    await before.say("Puan");

    const after = setup({ store });
    const { replies } = await after.say("2");
    expect(replies[0].body).toContain("Estás en Padel Center Puan.");
    expect(after.context()).toMatchObject({ state: "CLUB_SELECTED", activeClubId: 1 });
  });

  it("19. mensajes duplicados: se procesa y responde una sola vez", async () => {
    const t = setup();
    const message = t.inbound("Hola");
    const first = await handleConversationalMessage(message, t.deps());
    const second = await handleConversationalMessage(message, t.deps());
    expect(first.status).toBe("processed");
    expect(second.status).toBe("duplicate");
    expect(t.sendReply).toHaveBeenCalledTimes(1);
    expect(t.store.contacts.size).toBe(1);
  });

  it("20. mensajes simultáneos: sin contactos duplicados ni actualizaciones perdidas", async () => {
    const t = setup();
    const results = await Promise.all([
      handleConversationalMessage(t.inbound("Hola"), t.deps()),
      handleConversationalMessage(t.inbound("Puan"), t.deps()),
    ]);
    expect(results.map((result) => result.status)).toEqual(["processed", "processed"]);
    expect(t.store.contacts.size).toBe(1);
    expect(t.store.conversations.get(t.contact().id)?.version).toBe(2);

    t.store.failSaves = 5;
    const conflicted = await t.say("Pigüé");
    expect(conflicted.result.status).toBe("failed");
    expect(conflicted.replies).toHaveLength(0);
    const inbound = t.store.events.filter((event) => event.direction === "inbound");
    expect(inbound[inbound.length - 1].resultCode).toBe("context_conflict");
  });

  it("21. respuestas interactivas antiguas: se rechazan y se repite el menú vigente", async () => {
    const t = setup();
    await t.say("Hola");
    const oldMenu = await t.say("Puan");
    const oldRow = rowFor(oldMenu.replies, "Padel Center Puan");
    await t.say("San Martin");

    const { replies } = await t.say({ replyId: oldRow.id, title: "Padel Center Puan" });
    expect(replies[0].body).toBe(COPY.staleOption);
    expect(rowLabels(replies)).toEqual(["San Martín · Buenos Aires", "San Martín · Mendoza"]);
    expect(t.context()).toMatchObject({ state: "AWAITING_LOCATION_CHOICE", activeClubId: null });

    const forged = await t.say({ replyId: `${t.context().flow.nonce}|club:6` });
    expect(forged.replies[0].body).toBe(COPY.staleOption);
    expect(t.context().activeClubId).toBeNull();
  });

  it("22. aislamiento entre complejos: el jugador de un complejo no se usa en otro", async () => {
    const t = setup({ players: [EMANUEL_IN_PUAN] });
    await t.say("Quiero jugar en Pigüé Pádel");
    expect(t.context()).toMatchObject({ activeClubId: 3, activePlayerId: null });
    const greeting = await t.say("Hola");
    expect(greeting.replies[0].body.startsWith("¡Hola! 👋")).toBe(true);

    await t.say("Quiero jugar en Padel Center Puan");
    expect(t.context()).toMatchObject({ activeClubId: 1, activePlayerId: 100 });
    await t.say("Quiero jugar en Pigüé Pádel");
    expect(t.context()).toMatchObject({ activeClubId: 3, activePlayerId: null });
    expect(t.store.links.get(`${t.contact().id}:3`)).toBeUndefined();
  });

  it("23. ventana de 24 h: la renuevan solo los mensajes entrantes", async () => {
    const t = setup();
    await t.say("Hola");
    const firstInbound = t.contact().lastInboundAt!;
    expect(firstInbound).toBe(START.toISOString());
    expect(serviceWindowStatus(firstInbound, new Date(START.getTime() + 23 * 3_600_000)).open).toBe(true);
    expect(serviceWindowStatus(firstInbound, new Date(START.getTime() + 25 * 3_600_000)).open).toBe(false);

    t.advanceMinutes(60);
    await t.say("Puan", { timestamp: String(Math.floor(START.getTime() / 1000) + 10 * 3600) });
    expect(t.contact().lastInboundAt).toBe(new Date(START.getTime() + 60 * 60_000).toISOString());

    await t.say("1", { timestamp: String(Math.floor(START.getTime() / 1000) - 3600) });
    expect(t.contact().lastInboundAt).toBe(new Date(START.getTime() + 60 * 60_000).toISOString());
  });

  it("24. reinicio manual: limpia el contexto y conserva identidad, preferencias e historial", async () => {
    const t = setup();
    await t.say("Quiero jugar en Padel Center Puan");
    const eventsBefore = t.store.events.length;
    const { replies } = await t.say("Reiniciar");
    expect(replies.map(bodyOf)).toEqual([COPY.restart]);
    expect(t.context()).toMatchObject({ state: "AWAITING_LOCATION", activeClubId: null, flow: {} });
    expect(t.contact().lastClubId).toBe(1);
    expect(t.store.events.length).toBeGreaterThan(eventsBefore);
  });

  it("25. mensaje precargado modificado: alcanza con el código o con el nombre", async () => {
    const edited = setup();
    await edited.say("buenas! mañana a las 20 tienen lugar?? pcp-ab12cd");
    expect(edited.context().activeClubId).toBe(1);

    const withoutCode = setup();
    await withoutCode.say("Hola, quiero jugar en Padel Center Puan.");
    expect(withoutCode.context().activeClubId).toBe(1);

    const brokenCode = setup();
    await brokenCode.say("Hola, quiero jugar en Padel Center Puan. [PCP AB12CD]");
    expect(brokenCode.context().activeClubId).toBe(1);
  });

  it("botón viejo \"Cambiar complejo\": ejecuta el comando aunque el menú ya no esté vigente", async () => {
    const t = setup({ players: [EMANUEL_IN_PUAN] });
    const pending = await t.say("Hola");
    const buttons = pending.replies[0];
    if (buttons.kind !== "buttons") throw new Error("se esperaban botones");

    await t.say({ replyId: buttons.buttons[0].id, title: "Continuar acá" });
    expect(t.context().state).toBe("CLUB_SELECTED");

    const staleChange = await t.say({ replyId: buttons.buttons[1].id, title: "Cambiar complejo" });
    expect(staleChange.replies.map(bodyOf)).toEqual([COPY.changeClub]);
    expect(t.context()).toMatchObject({ state: "AWAITING_LOCATION", activeClubId: null });
  });

  it("26. cambio de complejo con una interacción pendiente: descarta el menú anterior", async () => {
    const t = setup({ players: [EMANUEL_IN_PUAN] });
    const pending = await t.say("Hola");
    const buttons = pending.replies[0];
    if (buttons.kind !== "buttons") throw new Error("se esperaban botones");

    await t.say("Cambiar complejo");
    expect(t.context()).toMatchObject({ state: "AWAITING_LOCATION", activeClubId: null, flow: {} });

    const stale = await t.say({ replyId: buttons.buttons[0].id, title: "Continuar acá" });
    expect(stale.replies[0].body).toBe(COPY.staleOption);
    expect(t.context().activeClubId).toBeNull();

    await t.say("Pigüé");
    expect(t.context()).toMatchObject({ state: "CLUB_SELECTED", activeClubId: 3, activePlayerId: null });
  });
});

describe("Etapa 2 · otros casos del flujo", () => {
  it("comandos dónde estoy y ayuda", async () => {
    const t = setup();
    expect((await t.say("donde estoy?")).replies.map(bodyOf)).toEqual([COPY.noActiveClub]);
    await t.say("Pigüé");
    expect((await t.say("¿Dónde estoy?")).replies.map(bodyOf)).toEqual([
      'Estás en Pigüé Pádel (Pigüé, Buenos Aires).\n\nPodés escribir "Cambiar complejo" cuando quieras.',
    ]);
    expect((await t.say("ayuda")).replies.map(bodyOf)).toEqual([COPY.help(true)]);
  });

  it("paginación: más de 10 complejos muestra 9 + Ver más", async () => {
    const many: FakeClub[] = Array.from({ length: 12 }, (_, index) => ({
      id: 100 + index,
      name: `Club ${String(index + 1).padStart(2, "0")}`,
      city: "Bahía Blanca",
      province: "Buenos Aires",
    }));
    const t = setup({ clubs: many });
    await t.say("Hola");
    const first = await t.say("Bahia Blanca");
    const rows = lastList(first.replies).rows;
    expect(rows).toHaveLength(10);
    expect(rows[9].title).toBe("Ver más");

    const second = await t.say("ver más");
    expect(lastList(second.replies).rows.map((row) => row.title)).toEqual(["Club 10", "Club 11", "Club 12"]);
    await t.say("2");
    expect(t.context().activeClubId).toBe(110);
  });

  it("mensajes no soportados (audio, imagen) no rompen el flujo", async () => {
    const t = setup();
    const { replies, result } = await t.say("x", { type: "audio", textBody: null });
    expect(result.status).toBe("processed");
    expect(replies.map(bodyOf)).toEqual([COPY.unsupportedMessage, COPY.askLocation]);
  });

  it("si falla un envío, no sigue mandando y queda registrado", async () => {
    const t = setup();
    t.sendReply.mockResolvedValueOnce({ ok: false, error: "fuera de ventana", httpStatus: 400, code: "131047" });
    const { result } = await t.say("x", { type: "audio", textBody: null });
    expect(result).toEqual({ status: "failed", repliesSent: 0 });
    expect(t.sendReply).toHaveBeenCalledTimes(1);
    const inbound = t.store.events.find((event) => event.direction === "inbound");
    expect(inbound?.resultCode?.startsWith("send_failed:")).toBe(true);
    expect(t.store.events.filter((event) => event.direction === "outbound")[0].resultCode).toBe("131047");
  });

  it("los textos respetan los límites de WhatsApp", async () => {
    const longName: FakeClub = {
      id: 50,
      name: "Complejo de Pádel con un nombre larguísimo",
      city: "Coronel Suárez",
      province: "Buenos Aires",
    };
    const t = setup({ clubs: [longName, { ...longName, id: 51, name: "Otro complejo con nombre larguísimo" }] });
    await t.say("Hola");
    const list = lastList((await t.say("Coronel Suarez")).replies);
    for (const row of list.rows) expect(row.title.length).toBeLessThanOrEqual(24);
    expect(list.body.length).toBeLessThanOrEqual(1024);
  });
});
