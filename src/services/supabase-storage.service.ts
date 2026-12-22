import { createClient as createSupabaseClient, SupabaseClient } from "@supabase/supabase-js";

const SIGNAGE_BUCKET = "digital_signage";

/** promotions/{clubId}/{archivo} dentro de digital_signage. Null si la URL no es de Storage. */
export function promotionStorageKey(storedUrl: string): string | null {
  const marker = "/storage/v1/object/public/";
  let pathname = storedUrl;
  try {
    pathname = new URL(storedUrl).pathname;
  } catch {
    return null;
  }
  const start = pathname.indexOf(marker);
  if (start === -1) return null;
  const parts = decodeURIComponent(pathname.slice(start + marker.length)).split("/").filter(Boolean);
  if (parts.length < 4 || !/^\d+$/.test(parts[2])) return null;
  return `promotions/${parts[2]}/${parts.slice(3).join("/")}`;
}

class SupabaseStorageService {
  private _client: SupabaseClient | null = null;

  private get client(): SupabaseClient {
    if (!this._client) {
      const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
      const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
      if (!url || !key) {
        throw new Error("Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY");
      }
      this._client = createSupabaseClient(url, key);
    }
    return this._client;
  }

  async uploadAdvertisementImage(file: File): Promise<string> {
    const ext = file.name.split(".").pop() ?? "png";
    const key = `${Date.now()}-${crypto.randomUUID()}.${ext}`;

    const { data, error } = await this.client.storage
      .from("advertisements")
      .upload(key, file, { cacheControl: "3600" });

    if (error || !data) {
      throw error ?? new Error("Upload failed");
    }

    const { data: publicData } = this.client.storage
      .from("advertisements")
      .getPublicUrl(data.path);

    return publicData.publicUrl;
  }

  async uploadSignageImage(file: File, clubId: number): Promise<string> {
    const rawExt = (file.name.split(".").pop() ?? "jpg").toLowerCase();
    const ext = ["png", "jpg", "jpeg", "webp"].includes(rawExt) ? rawExt : "jpg";
    const key = `promotions/${clubId}/${Date.now()}-${crypto.randomUUID()}.${ext}`;
    const { data, error } = await this.client.storage
      .from(SIGNAGE_BUCKET)
      .upload(key, file, { cacheControl: "86400" });
    if (error || !data) throw error ?? new Error("Upload failed");
    const { data: publicData } = this.client.storage.from(SIGNAGE_BUCKET).getPublicUrl(data.path);
    return publicData.publicUrl;
  }

  /** URL pública en digital_signage/promotions. Si no es un archivo de Storage, se deja igual. */
  promotionImageUrl(storedUrl: string): string {
    const key = promotionStorageKey(storedUrl);
    if (!key) return storedUrl;
    const { data } = this.client.storage.from(SIGNAGE_BUCKET).getPublicUrl(key);
    return data.publicUrl;
  }

  async uploadClubLogo(file: File): Promise<string> {
    const rawExt = (file.name.split(".").pop() ?? "png").toLowerCase();
    const ext = ["png", "jpg", "jpeg", "webp", "svg"].includes(rawExt) ? rawExt : "png";
    const key = `club-logos/${Date.now()}-${crypto.randomUUID()}.${ext}`;
    const { data, error } = await this.client.storage
      .from("advertisements")
      .upload(key, file, { cacheControl: "3600" });
    if (error || !data) throw error ?? new Error("Upload failed");
    const { data: publicData } = this.client.storage.from("advertisements").getPublicUrl(data.path);
    return publicData.publicUrl;
  }

  async uploadClubGalleryImage(file: File): Promise<string> {
    const rawExt = (file.name.split(".").pop() ?? "jpg").toLowerCase();
    const ext = ["png", "jpg", "jpeg", "webp"].includes(rawExt) ? rawExt : "jpg";
    const key = `club-gallery/${Date.now()}-${crypto.randomUUID()}.${ext}`;
    const { data, error } = await this.client.storage
      .from("advertisements")
      .upload(key, file, { cacheControl: "3600" });
    if (error || !data) throw error ?? new Error("Upload failed");
    const { data: publicData } = this.client.storage.from("advertisements").getPublicUrl(data.path);
    return publicData.publicUrl;
  }

  async uploadClubShareBackground(file: File): Promise<string> {
    const rawExt = (file.name.split(".").pop() ?? "jpg").toLowerCase();
    const ext = ["png", "jpg", "jpeg", "webp"].includes(rawExt) ? rawExt : "jpg";
    const key = `club-share-backgrounds/${Date.now()}-${crypto.randomUUID()}.${ext}`;
    const { data, error } = await this.client.storage
      .from("advertisements")
      .upload(key, file, { cacheControl: "3600" });
    if (error || !data) throw error ?? new Error("Upload failed");
    const { data: publicData } = this.client.storage.from("advertisements").getPublicUrl(data.path);
    return publicData.publicUrl;
  }

  /**
   * Sube una foto de partido al bucket tournament_matches dentro de la carpeta del torneo.
   * Ruta final: tournament_matches / {tournamentId} / {timestamp}-{uuid}.{ext}
   * La carpeta del torneo (tournamentId) se crea automáticamente al subir el primer archivo con ese path.
   */
  async uploadMatchPhoto(file: File, tournamentId: number): Promise<string> {
    const ext = file.name.split(".").pop() ?? "jpg";
    const filename = `${Date.now()}-${crypto.randomUUID()}.${ext}`;
    const path = `${tournamentId}/${filename}`;

    const { data, error } = await this.client.storage
      .from("tournament_matches")
      .upload(path, file, { cacheControl: "3600" });

    if (error || !data) {
      throw error ?? new Error("Upload failed");
    }

    const { data: publicData } = this.client.storage
      .from("tournament_matches")
      .getPublicUrl(data.path);

    return publicData.publicUrl;
  }

  /**
   * Flier de promoción del torneo. Ruta: tournament_promo_flyers / {tournamentId} / {timestamp}-{uuid}.{ext}
   * Archivo nuevo en cada subida (evita caché del navegador/CDN al reemplazar).
   */
  async uploadTournamentPromoFlyer(
    file: File,
    tournamentId: number
  ): Promise<string> {
    const rawExt = (file.name.split(".").pop() ?? "png").toLowerCase();
    const ext = ["png", "jpg", "jpeg", "webp"].includes(rawExt) ? rawExt : "png";
    const folder = String(tournamentId);

    const { data: existing } = await this.client.storage
      .from("tournament_promo_flyers")
      .list(folder);
    if (existing?.length) {
      const toRemove = existing.map((o) => `${folder}/${o.name}`);
      await this.client.storage.from("tournament_promo_flyers").remove(toRemove);
    }

    const filename = `${Date.now()}-${crypto.randomUUID()}.${ext}`;
    const path = `${folder}/${filename}`;

    const { data, error } = await this.client.storage
      .from("tournament_promo_flyers")
      .upload(path, file, { cacheControl: "300" });

    if (error || !data) {
      throw error ?? new Error("Upload failed");
    }

    const { data: publicData } = this.client.storage
      .from("tournament_promo_flyers")
      .getPublicUrl(data.path);

    return publicData.publicUrl;
  }

  /** Elimina todos los fliers guardados de un torneo. */
  async removeTournamentPromoFlyers(tournamentId: number): Promise<void> {
    const folder = String(tournamentId);
    const { data: existing } = await this.client.storage
      .from("tournament_promo_flyers")
      .list(folder);
    if (!existing?.length) return;
    const paths = existing.map((o) => `${folder}/${o.name}`);
    await this.client.storage.from("tournament_promo_flyers").remove(paths);
  }
}

export const supabaseStorageService = new SupabaseStorageService();
