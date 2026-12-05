import { describe, expect, it } from "vitest";
import { isMissingSignageTable } from "@/lib/signage/guard";

describe("isMissingSignageTable", () => {
  it("no toma un choque de orden como tabla faltante", () => {
    expect(isMissingSignageTable({
      code: "23505",
      message: 'duplicate key value violates unique constraint "signage_playlist_items_playlist_id_position_key"',
    })).toBe(false);
  });

  it("sí reconoce que la tabla no está en la base", () => {
    expect(isMissingSignageTable({ code: "42P01", message: 'relation "signage_playlists" does not exist' })).toBe(true);
    expect(isMissingSignageTable({
      code: "PGRST205",
      message: "Could not find the table 'public.signage_playlists' in the schema cache",
    })).toBe(true);
  });
});
