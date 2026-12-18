import type {
  ClubCard,
  ContactSnapshot,
  ConversationDirectory,
  PlayerMatch,
} from "@/lib/whatsapp-cloud/conversation/types";

export const MAX_ASSOCIATED_CLUBS = 9;

export type PlayerResolution = {
  playerId: number | null;
  firstName: string | null;
  /** Más de un jugador activo con ese teléfono en el complejo: no se asocia ninguno. */
  ambiguous: boolean;
};

function activeMatches(matches: PlayerMatch[]): PlayerMatch[] {
  return matches.filter((match) => match.status === "active");
}

/**
 * Jugador del contacto dentro de un complejo. Solo asocia si hay exactamente
 * un jugador activo con el mismo teléfono en ese complejo.
 */
export function resolvePlayerInClub(matches: PlayerMatch[], clubId: number): PlayerResolution {
  const inClub = activeMatches(matches).filter((match) => match.clubId === clubId);
  if (inClub.length === 1) {
    return { playerId: inClub[0].playerId, firstName: inClub[0].firstName || null, ambiguous: false };
  }
  return { playerId: null, firstName: null, ambiguous: inClub.length > 1 };
}

/** Nombre para saludar cuando todos los registros coinciden en el nombre. */
export function sharedFirstName(matches: PlayerMatch[]): string | null {
  const names = new Set(
    activeMatches(matches)
      .map((match) => match.firstName.trim())
      .filter(Boolean)
  );
  return names.size === 1 ? Array.from(names)[0] : null;
}

export type NewConversationResolution =
  | { kind: "preferred"; club: ClubCard; source: "favorite" | "last" }
  | { kind: "single_association"; club: ClubCard }
  | { kind: "multiple_associations"; clubs: ClubCard[] }
  | { kind: "none" };

/**
 * Complejo para una conversación que arranca sin pedido explícito.
 * Orden: favorito → último usado → único complejo habilitado donde es jugador →
 * varios complejos donde es jugador → ninguno (hay que preguntar).
 * Siempre revalida que el complejo siga activo y habilitado.
 */
export async function resolveClubForNewConversation(
  contact: ContactSnapshot,
  directory: ConversationDirectory,
  matches: PlayerMatch[]
): Promise<NewConversationResolution> {
  const preferred: Array<{ id: number | null; source: "favorite" | "last" }> = [
    { id: contact.favoriteClubId, source: "favorite" },
    { id: contact.lastClubId, source: "last" },
  ];
  for (const candidate of preferred) {
    if (candidate.id == null) continue;
    const club = await directory.getClub(candidate.id);
    if (club) return { kind: "preferred", club, source: candidate.source };
  }

  const clubIds = Array.from(new Set(activeMatches(matches).map((match) => match.clubId)));
  const clubs = (await Promise.all(clubIds.map((id) => directory.getClub(id)))).filter(
    (club): club is ClubCard => club != null
  );
  if (clubs.length === 1) return { kind: "single_association", club: clubs[0] };
  if (clubs.length > 1) {
    return {
      kind: "multiple_associations",
      clubs: clubs.sort((a, b) => a.name.localeCompare(b.name)).slice(0, MAX_ASSOCIATED_CLUBS),
    };
  }
  return { kind: "none" };
}
