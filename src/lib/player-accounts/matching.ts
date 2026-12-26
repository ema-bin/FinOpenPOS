import { namesCompatible } from "./names";
import { normalizePhone, phoneMatchKey } from "./phones";

export type MatchCase = "A" | "B" | "C" | "D" | "E" | "F" | "G";
export type MatchConfidence = "high" | "review" | "blocked" | "none";

export type MatchPlayer = {
  id: number;
  clubId: number;
  firstName: string;
  lastName: string;
  phone: string | null;
  phoneE164: string | null;
  status: string;
  activeLinkUserId: string | null;
};

export type MatchResult = {
  case: MatchCase;
  confidence: MatchConfidence;
  candidateIds: number[];
  publicMessage: string;
};

const GENERIC_PENDING = "Recibimos tu solicitud. El complejo la va a revisar.";
const GENERIC_NONE = "Si ya jugaste en este complejo, el encargado puede ayudarte a vincular tu ficha.";
const GENERIC_BLOCKED = "No pudimos completar la vinculación. El complejo tiene que revisarla.";

export function matchPlayersForLink(input: {
  clubId: number;
  firstName: string;
  lastName: string;
  phone: string | null;
  phoneVerified: boolean;
  players: MatchPlayer[];
}): MatchResult {
  const clubPlayers = input.players.filter((player) => player.clubId === input.clubId && player.status !== "inactive");
  const phone = normalizePhone(input.phone);
  const phoneKey = phoneMatchKey(input.phone);
  const phoneMatches = phoneKey
    ? clubPlayers.filter((player) => phoneMatchKey(player.phoneE164 || player.phone) === phoneKey)
    : [];
  const nameMatches = clubPlayers.filter((player) =>
    namesCompatible(input.firstName, input.lastName, player.firstName, player.lastName)
  );

  if (phoneMatches.some((player) => player.activeLinkUserId)) {
    return { case: "F", confidence: "blocked", candidateIds: phoneMatches.map((player) => player.id), publicMessage: GENERIC_BLOCKED };
  }
  if (phoneMatches.length > 1) {
    return { case: "C", confidence: "review", candidateIds: phoneMatches.map((player) => player.id), publicMessage: GENERIC_PENDING };
  }
  if (phoneMatches.length === 1) {
    const only = phoneMatches[0];
    const compatible = namesCompatible(input.firstName, input.lastName, only.firstName, only.lastName);
    if (compatible && input.phoneVerified) {
      return { case: "A", confidence: "high", candidateIds: [only.id], publicMessage: GENERIC_PENDING };
    }
    return { case: "B", confidence: "review", candidateIds: [only.id], publicMessage: GENERIC_PENDING };
  }
  if (nameMatches.length > 0 && phone.e164) {
    return { case: "D", confidence: "review", candidateIds: nameMatches.map((player) => player.id), publicMessage: GENERIC_PENDING };
  }
  if (nameMatches.some((player) => !normalizePhone(player.phone).e164 && !player.phoneE164)) {
    return {
      case: "E",
      confidence: "review",
      candidateIds: nameMatches.filter((player) => !player.phoneE164 && !normalizePhone(player.phone).e164).map((player) => player.id),
      publicMessage: GENERIC_PENDING,
    };
  }
  return { case: "G", confidence: "none", candidateIds: [], publicMessage: GENERIC_NONE };
}
