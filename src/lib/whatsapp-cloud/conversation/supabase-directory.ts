import type { SupabaseClient } from "@supabase/supabase-js";
import { phoneMatchKey, phoneSuffixForLookup } from "@/lib/whatsapp-cloud/phone";
import type {
  ClubCard,
  ConversationDirectory,
  LocalityMatch,
  PlayerMatch,
} from "@/lib/whatsapp-cloud/conversation/types";

type ClubRow = {
  club_id: number | string;
  name: string;
  city: string | null;
  province: string | null;
  publicly_listed: boolean;
};

function toClub(row: ClubRow): ClubCard {
  return {
    id: Number(row.club_id),
    name: String(row.name),
    city: row.city ?? null,
    province: row.province ?? null,
    publiclyListed: Boolean(row.publicly_listed),
  };
}

/** Directorio del bot sobre las funciones whatsapp_directory_* (solo service role). */
export function createSupabaseDirectory(supabase: SupabaseClient): ConversationDirectory {
  async function rows<T>(fn: string, args: Record<string, unknown>): Promise<T[]> {
    const { data, error } = await supabase.rpc(fn, args);
    if (error) throw new Error(`${fn}: ${error.message}`);
    return (Array.isArray(data) ? data : data ? [data] : []) as T[];
  }

  return {
    async getClub(clubId) {
      const found = await rows<ClubRow>("whatsapp_directory_club", { p_club_id: clubId });
      return found[0] ? toClub(found[0]) : null;
    },

    async findClubByCode(code) {
      const found = await rows<ClubRow>("whatsapp_directory_club_by_code", { p_code: code });
      return found[0] ? toClub(found[0]) : null;
    },

    async searchLocalities(query, limit) {
      const found = await rows<{ city: string; province: string; club_count: number; exact: boolean }>(
        "whatsapp_directory_localities",
        { p_query: query, p_limit: limit }
      );
      return found.map<LocalityMatch>((row) => ({
        city: row.city,
        province: row.province,
        clubCount: Number(row.club_count),
        exact: Boolean(row.exact),
      }));
    },

    async listClubsInLocality(locality, page) {
      const found = await rows<ClubRow & { total: number }>("whatsapp_directory_clubs_in_locality", {
        p_city: locality.city,
        p_province: locality.province,
        p_limit: page.limit,
        p_offset: page.offset,
      });
      return { clubs: found.map(toClub), total: found[0] ? Number(found[0].total) : 0 };
    },

    async searchClubsByName(query, limit) {
      const found = await rows<ClubRow>("whatsapp_directory_search_clubs", {
        p_query: query,
        p_limit: limit,
      });
      return found.map(toClub);
    },

    async findMentionedClubs(text, limit) {
      const found = await rows<ClubRow>("whatsapp_directory_mentioned_clubs", {
        p_text: text,
        p_limit: limit,
      });
      return found.map(toClub);
    },

    async findPlayersByPhoneKey(phoneKey) {
      const suffix = phoneSuffixForLookup(phoneKey);
      if (!suffix) return [];
      const found = await rows<{
        id: number;
        club_id: number;
        first_name: string | null;
        phone: string | null;
        status: string | null;
      }>("whatsapp_players_by_phone_suffix", { p_suffix: suffix });
      return found
        .filter((row) => phoneMatchKey(row.phone) === phoneKey)
        .map<PlayerMatch>((row) => ({
          playerId: Number(row.id),
          clubId: Number(row.club_id),
          firstName: (row.first_name ?? "").trim(),
          phone: row.phone,
          status: String(row.status ?? ""),
        }));
    },
  };
}
