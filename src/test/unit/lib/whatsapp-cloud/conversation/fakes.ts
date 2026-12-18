import type { ClaimInboundResult } from "@/lib/whatsapp-cloud/events";
import type { ConversationStore, StoredConversation } from "@/lib/whatsapp-cloud/conversation/pipeline";
import { normalizeSearchText } from "@/lib/whatsapp-cloud/conversation/text";
import {
  EMPTY_CONTEXT,
  type ClubCard,
  type ContactPreferencesPatch,
  type ContactSnapshot,
  type ConversationContext,
  type ConversationDirectory,
  type FlowLocality,
  type LocalityMatch,
  type PlayerLink,
  type PlayerMatch,
} from "@/lib/whatsapp-cloud/conversation/types";
import { phoneMatchKey } from "@/lib/whatsapp-cloud/phone";

export type FakeClub = {
  id: number;
  name: string;
  city: string | null;
  province: string | null;
  active?: boolean;
  enabled?: boolean;
  listed?: boolean;
  code?: string;
};

export type FakePlayer = {
  id: number;
  clubId: number;
  firstName: string;
  phone: string | null;
  status?: string;
};

function card(club: FakeClub): ClubCard {
  return {
    id: club.id,
    name: club.name,
    city: club.city,
    province: club.province,
    publiclyListed: club.listed ?? true,
  };
}

/** Mismas reglas que las funciones whatsapp_directory_* de la migración. */
export class FakeDirectory implements ConversationDirectory {
  constructor(
    public clubs: FakeClub[],
    public players: FakePlayer[] = []
  ) {}

  private usable(club: FakeClub) {
    return (club.active ?? true) && (club.enabled ?? true);
  }

  private publicClubs() {
    return this.clubs.filter((club) => this.usable(club) && (club.listed ?? true));
  }

  private sorted(clubs: FakeClub[]) {
    return [...clubs].sort(
      (a, b) => normalizeSearchText(a.name).localeCompare(normalizeSearchText(b.name)) || a.id - b.id
    );
  }

  update(id: number, patch: Partial<FakeClub>) {
    this.clubs = this.clubs.map((club) => (club.id === id ? { ...club, ...patch } : club));
  }

  async getClub(clubId: number) {
    const club = this.clubs.find((candidate) => candidate.id === clubId);
    return club && this.usable(club) ? card(club) : null;
  }

  async findClubByCode(code: string) {
    const club = this.clubs.find((candidate) => candidate.code === code.trim().toUpperCase());
    return club && this.usable(club) ? card(club) : null;
  }

  async searchLocalities(query: string, limit: number): Promise<LocalityMatch[]> {
    const key = normalizeSearchText(query);
    if (key.length < 2) return [];
    const groups = new Map<string, LocalityMatch>();
    for (const club of this.publicClubs()) {
      if (!club.city || !club.province) continue;
      const city = normalizeSearchText(club.city);
      if (!(city === key || city.startsWith(key) || city.includes(` ${key}`))) continue;
      const groupKey = `${city}|${normalizeSearchText(club.province)}`;
      const current = groups.get(groupKey);
      groups.set(groupKey, {
        city: current?.city ?? club.city,
        province: current?.province ?? club.province,
        clubCount: (current?.clubCount ?? 0) + 1,
        exact: (current?.exact ?? false) || city === key,
      });
    }
    return Array.from(groups.values())
      .sort((a, b) => Number(b.exact) - Number(a.exact) || b.clubCount - a.clubCount || a.city.localeCompare(b.city))
      .slice(0, limit);
  }

  async listClubsInLocality(locality: FlowLocality, page: { limit: number; offset: number }) {
    const matching = this.sorted(
      this.publicClubs().filter(
        (club) =>
          normalizeSearchText(club.city) === normalizeSearchText(locality.city) &&
          normalizeSearchText(club.province) === normalizeSearchText(locality.province)
      )
    );
    return {
      clubs: matching.slice(page.offset, page.offset + page.limit).map(card),
      total: matching.length,
    };
  }

  async searchClubsByName(query: string, limit: number) {
    const key = normalizeSearchText(query);
    if (key.length < 3) return [];
    return this.sorted(this.publicClubs().filter((club) => normalizeSearchText(club.name).includes(key)))
      .slice(0, limit)
      .map(card);
  }

  async findMentionedClubs(text: string, limit: number) {
    const padded = ` ${normalizeSearchText(text)} `;
    return this.publicClubs()
      .filter((club) => {
        const name = normalizeSearchText(club.name);
        return name.length >= 4 && padded.includes(` ${name} `);
      })
      .sort((a, b) => a.id - b.id)
      .slice(0, limit)
      .map(card);
  }

  async findPlayersByPhoneKey(phoneKey: string): Promise<PlayerMatch[]> {
    return this.players
      .filter((player) => phoneMatchKey(player.phone) === phoneKey)
      .map((player) => ({
        playerId: player.id,
        clubId: player.clubId,
        firstName: player.firstName,
        phone: player.phone,
        status: player.status ?? "active",
      }));
  }
}

type ContactRow = ContactSnapshot & { profileName: string | null };
type EventRow = {
  id: number;
  direction: "inbound" | "outbound";
  waMessageId: string | null;
  peerWaId: string;
  text: string | null;
  status: string;
  resultCode: string | null;
  contactId: number | null;
};

/** Persistencia en memoria con las mismas garantías que la base (único por wa_id / wa_message_id, versión). */
export class FakeStore implements ConversationStore {
  contacts = new Map<string, ContactRow>();
  conversations = new Map<number, StoredConversation>();
  links = new Map<string, PlayerLink & { contactId: number }>();
  events: EventRow[] = [];
  /** Simula que otro mensaje guarda en el medio: los primeros N saves fallan. */
  failSaves = 0;
  private nextId = 1;

  async claimInbound(input: {
    phoneNumberId: string;
    waMessageId: string;
    eventType: string;
    peerWaId: string;
    messageText: string | null;
  }): Promise<ClaimInboundResult> {
    if (this.events.some((event) => event.direction === "inbound" && event.waMessageId === input.waMessageId)) {
      return { kind: "duplicate" };
    }
    const id = this.nextId++;
    this.events.push({
      id,
      direction: "inbound",
      waMessageId: input.waMessageId,
      peerWaId: input.peerWaId,
      text: input.messageText,
      status: "accepted",
      resultCode: null,
      contactId: null,
    });
    return { kind: "claimed", eventId: id };
  }

  async touchContact(input: {
    waId: string;
    phoneE164: string | null;
    phoneKey: string | null;
    profileName: string | null;
    inboundAt: string;
  }): Promise<ContactSnapshot> {
    const current = this.contacts.get(input.waId);
    const lastInboundAt =
      current?.lastInboundAt && current.lastInboundAt > input.inboundAt ? current.lastInboundAt : input.inboundAt;
    const next: ContactRow = current
      ? {
          ...current,
          phoneKey: input.phoneKey ?? current.phoneKey,
          profileName: input.profileName ?? current.profileName,
          lastInboundAt,
        }
      : {
          id: this.nextId++,
          waId: input.waId,
          phoneKey: input.phoneKey,
          profileName: input.profileName,
          lastClubId: null,
          favoriteClubId: null,
          lastCity: null,
          lastProvince: null,
          lastInboundAt,
        };
    this.contacts.set(input.waId, next);
    return { ...next };
  }

  async loadConversation(contactId: number): Promise<StoredConversation> {
    const current = this.conversations.get(contactId);
    if (current) return structuredClone(current);
    const created = { id: contactId, version: 0, context: { ...EMPTY_CONTEXT } };
    this.conversations.set(contactId, created);
    return structuredClone(created);
  }

  async saveConversation(current: StoredConversation, next: ConversationContext): Promise<boolean> {
    if (this.failSaves > 0) {
      this.failSaves -= 1;
      const stored = this.conversations.get(current.id)!;
      this.conversations.set(current.id, { ...stored, version: stored.version + 1 });
      return false;
    }
    const stored = this.conversations.get(current.id);
    if (!stored || stored.version !== current.version) return false;
    this.conversations.set(current.id, { id: current.id, version: current.version + 1, context: structuredClone(next) });
    return true;
  }

  async updateContactPreferences(contactId: number, patch: ContactPreferencesPatch) {
    for (const [waId, contact] of this.contacts) {
      if (contact.id !== contactId) continue;
      this.contacts.set(waId, {
        ...contact,
        lastClubId: patch.lastClubId ?? contact.lastClubId,
        lastCity: patch.lastCity !== undefined ? patch.lastCity : contact.lastCity,
        lastProvince: patch.lastProvince !== undefined ? patch.lastProvince : contact.lastProvince,
      });
    }
  }

  async savePlayerLink(contactId: number, link: PlayerLink) {
    const key = `${contactId}:${link.clubId}`;
    if (link.playerId == null) this.links.delete(key);
    else this.links.set(key, { ...link, contactId });
  }

  async completeInbound(
    eventId: number,
    patch: { processingStatus: string; resultCode: string; contactId: number | null }
  ) {
    const event = this.events.find((candidate) => candidate.id === eventId);
    if (!event) return;
    event.status = patch.processingStatus;
    event.resultCode = patch.resultCode;
    event.contactId = patch.contactId;
  }

  async logOutbound(input: {
    waMessageId: string | null;
    peerWaId: string;
    contactId: number;
    messageText: string;
    ok: boolean;
    resultCode: string;
  }) {
    this.events.push({
      id: this.nextId++,
      direction: "outbound",
      waMessageId: input.waMessageId,
      peerWaId: input.peerWaId,
      text: input.messageText,
      status: input.ok ? "processed" : "failed",
      resultCode: input.resultCode,
      contactId: input.contactId,
    });
  }

  contact(waId: string) {
    return this.contacts.get(waId) ?? null;
  }

  context(waId: string) {
    const contact = this.contact(waId);
    return contact ? this.conversations.get(contact.id)?.context ?? null : null;
  }
}

export function sequentialNonce(prefix = "n") {
  let counter = 0;
  return () => `${prefix}${++counter}`;
}
