import { SupabaseClient } from "@supabase/supabase-js";
import { BaseRepository } from "./base-repository";
import { syncPlayerPhoneNorm } from "@/lib/player-accounts/phone-sync";
import type {
  Player,
  PlayerStatus,
  CreatePlayerInput,
  FindPlayersOptions,
} from "@/models/db/player";

const PLAYER_SELECT =
  "id, first_name, last_name, phone, status, city, category_id, female_category_id, gender, created_at, category:categories!category_id(name), female_category:categories!female_category_id(name)";

type PlayerWithCategories = Player & { category: string | null; female_category: string | null };

function mapPlayerRows(data: unknown): PlayerWithCategories[] {
  type Row = {
    category?: { name: string } | { name: string }[] | null;
    female_category?: { name: string } | { name: string }[] | null;
    [key: string]: unknown;
  };
  const rows = (data ?? []) as unknown as Row[];
  const pickName = (v: Row["category"]): string | null =>
    v == null ? null : Array.isArray(v) ? (v[0]?.name ?? null) : v.name ?? null;
  return rows.map((row) => {
    const { category: _c, female_category: _f, ...rest } = row;
    return {
      ...rest,
      category: pickName(row.category),
      female_category: pickName(row.female_category),
    } as PlayerWithCategories;
  });
}

function sanitizePostgrestSearch(value: string): string {
  return value.replace(/[(),]/g, " ").trim();
}

export class PlayersRepository extends BaseRepository {
  private applyFilters<T extends { eq: Function; is: Function; or: Function; in: Function; not: Function }>(
    query: T,
    options: FindPlayersOptions
  ): T {
    let q = query;
    if (options.status) {
      if (options.status !== "all") {
        q = q.eq("status", options.status);
      }
    } else if (options.onlyActive) {
      q = q.eq("status", "active");
    }

    if (options.category === "none") {
      q = q.is("category_id", null).is("female_category_id", null);
    } else if (typeof options.category === "number" && Number.isInteger(options.category)) {
      q = q.or(`category_id.eq.${options.category},female_category_id.eq.${options.category}`);
    }

    if (options.includeIds) {
      q = q.in("id", options.includeIds);
    }
    if (options.excludeIds && options.excludeIds.length > 0) {
      q = q.not("id", "in", `(${options.excludeIds.join(",")})`);
    }

    if (options.search && options.search.trim() !== "") {
      const searchTerm = sanitizePostgrestSearch(options.search);
      if (searchTerm) {
        q = q.or(
          `first_name.ilike.%${searchTerm}%,last_name.ilike.%${searchTerm}%,phone.ilike.%${searchTerm}%,city.ilike.%${searchTerm}%`
        );
      }
    }
    return q;
  }

  /**
   * Get all players with optional filters
   */
  async findAll(options: FindPlayersOptions = {}): Promise<PlayerWithCategories[]> {
    if (options.includeIds && options.includeIds.length === 0) return [];
    const query = this.applyFilters(
      this.supabase.from("players").select(PLAYER_SELECT),
      options
    );
    const { data, error } = await query.order("created_at", { ascending: false }).order("id", { ascending: false });

    if (error) {
      throw new Error(`Failed to fetch players: ${error.message}`);
    }

    return mapPlayerRows(data);
  }

  /**
   * Get paginated players with optional filters
   */
  async findPaginated(options: FindPlayersOptions = {}): Promise<{
    players: PlayerWithCategories[];
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  }> {
    const limit = Math.min(100, Math.max(1, Math.trunc(options.limit ?? 25)));
    const page = Math.max(1, Math.trunc(options.page ?? 1));
    if (options.includeIds && options.includeIds.length === 0) {
      return { players: [], total: 0, page, limit, totalPages: 0 };
    }

    const from = (page - 1) * limit;
    const to = from + limit - 1;
    const query = this.applyFilters(
      this.supabase.from("players").select(PLAYER_SELECT, { count: "exact" }),
      options
    );

    const { data, error, count } = await query
      .order("created_at", { ascending: false })
      .order("id", { ascending: false })
      .range(from, to);

    if (error) {
      throw new Error(`Failed to fetch players: ${error.message}`);
    }

    const total = count ?? 0;
    const totalPages = total === 0 ? 0 : Math.ceil(total / limit);
    return {
      players: mapPlayerRows(data),
      total,
      page,
      limit,
      totalPages,
    };
  }

  /**
   * Get a single player by ID
   */
  async findById(playerId: number): Promise<(Player & { category: string | null; female_category: string | null }) | null> {
    const { data, error } = await this.supabase
      .from("players")
      .select("id, first_name, last_name, phone, status, city, category_id, female_category_id, gender, created_at, category:categories!category_id(name), female_category:categories!female_category_id(name)")
      .eq("id", playerId)
      .single();

    if (error) {
      if (error.code === "PGRST116") {
        return null; // Not found
      }
      throw new Error(`Failed to fetch player: ${error.message}`);
    }

    type Row = { category?: { name: string } | { name: string }[] | null; female_category?: { name: string } | { name: string }[] | null; [key: string]: unknown };
    const row = data as unknown as Row;
    const pickName = (v: Row["category"]): string | null => (v == null ? null : Array.isArray(v) ? (v[0]?.name ?? null) : v.name ?? null);
    const { category: _c, female_category: _f, ...rest } = row;
    return { ...rest, category: pickName(row.category), female_category: pickName(row.female_category) } as Player & { category: string | null; female_category: string | null };
  }

  /**
   * Create a new player
   */
  async create(input: CreatePlayerInput): Promise<Player> {
    const { data, error } = await this.supabase
      .from("players")
      .insert({
        user_uid: this.userId,
        first_name: input.first_name.trim(),
        last_name: input.last_name.trim(),
        phone: input.phone,
        status: input.status ?? "active",
        city: input.city ?? null,
        category_id: input.category_id ?? null,
        female_category_id: input.female_category_id ?? null,
        gender: input.gender ?? null,
      })
      .select("id, first_name, last_name, phone, status, city, category_id, female_category_id, gender, created_at, category:categories!category_id(name), female_category:categories!female_category_id(name)")
      .single();

    if (error) {
      throw new Error(`Failed to create player: ${error.message}`);
    }

    type Row = { category?: { name: string } | { name: string }[] | null; female_category?: { name: string } | { name: string }[] | null; [key: string]: unknown };
    const row = data as unknown as Row;
    const pickName = (v: Row["category"]): string | null => (v == null ? null : Array.isArray(v) ? (v[0]?.name ?? null) : v.name ?? null);
    const { category: _c, female_category: _f, ...rest } = row;
    const created = { ...rest, category: pickName(row.category), female_category: pickName(row.female_category) } as Player & { category: string | null; female_category: string | null };
    await syncPlayerPhoneNorm(created.id, created.phone);
    return created;
  }

  /**
   * Update a player
   */
  async update(playerId: number, updates: Partial<Pick<Player, "first_name" | "last_name" | "phone" | "status" | "city" | "category_id" | "female_category_id" | "gender">>): Promise<Player & { category: string | null; female_category: string | null }> {
    const { data, error } = await this.supabase
      .from("players")
      .update(updates)
      .eq("id", playerId)
      .select("id, first_name, last_name, phone, status, city, category_id, female_category_id, gender, created_at, category:categories!category_id(name), female_category:categories!female_category_id(name)")
      .single();

    if (error) {
      throw new Error(`Failed to update player: ${error.message}`);
    }

    type Row = { category?: { name: string } | { name: string }[] | null; female_category?: { name: string } | { name: string }[] | null; [key: string]: unknown };
    const row = data as unknown as Row;
    const pickName = (v: Row["category"]): string | null => (v == null ? null : Array.isArray(v) ? (v[0]?.name ?? null) : v.name ?? null);
    const { category: _c, female_category: _f, ...rest } = row;
    const updated = { ...rest, category: pickName(row.category), female_category: pickName(row.female_category) } as Player & { category: string | null; female_category: string | null };
    if (updates.phone !== undefined) await syncPlayerPhoneNorm(updated.id, updated.phone);
    return updated;
  }

  /**
   * Delete a player (soft delete by setting status to inactive)
   */
  async delete(playerId: number): Promise<void> {
    const { error } = await this.supabase
      .from("players")
      .update({ status: "inactive" })
      .eq("id", playerId);

    if (error) {
      throw new Error(`Failed to delete player: ${error.message}`);
    }
  }
}

