import type { SupabaseClient } from "@supabase/supabase-js";
import { parseAmenities } from "@/lib/public-portal/amenities";
import { publicSlugError, normalizePublicSlug, suggestPublicSlug } from "@/lib/public-portal/slug";
import type { PublicClubCard, PublicClubProfile, PublicPublicationState } from "@/lib/public-portal/types";
import { normalizeInstagramUrl, normalizeMapsUrl, normalizeWebsiteUrl } from "@/lib/public-portal/links";
import { configuredPublicWhatsapp } from "@/lib/public-portal/whatsapp";
import { normalizeSearchText } from "@/lib/whatsapp-cloud/conversation/text";

export type ClubPublicPageRow = {
  club_id: number;
  enabled: boolean;
  listed: boolean;
  slug: string | null;
  public_name: string | null;
  short_description: string | null;
  description: string | null;
  cover_url: string | null;
  address: string | null;
  maps_url: string | null;
  instagram_url: string | null;
  website_url: string | null;
  public_whatsapp: string | null;
  public_phone: string | null;
  opening_hours: string | null;
  amenities: string[] | null;
  availability_enabled: boolean;
  show_prices: boolean;
  show_occupied: boolean;
  whatsapp_requests_enabled: boolean;
  whatsapp_message_prefix: string | null;
  info_message: string | null;
  show_ads: boolean;
};

export type ClubPublicAdminView = ClubPublicPageRow & {
  clubName: string;
  city: string | null;
  province: string | null;
  logoUrl: string | null;
  shareBackgroundUrl: string | null;
  courtIds: number[];
  closedDates: string[];
  courts: Array<{ id: number; name: string; isActive: boolean }>;
  ads: Array<{ id: number; name: string; isActive: boolean; showOnPublicPage: boolean }>;
  suggestedSlug: string;
  publication: PublicPublicationState;
};

function missingRelation(error: { code?: string; message?: string } | null): boolean {
  if (!error) return false;
  return error.code === "42P01" || error.code === "PGRST205" || /does not exist|schema cache/i.test(error.message ?? "");
}

function clockless(value: unknown): string | null {
  const text = String(value ?? "").trim();
  return text || null;
}

export function publicationState(row: Pick<ClubPublicPageRow, "enabled" | "listed">): PublicPublicationState {
  if (!row.enabled) return "disabled";
  return row.listed ? "listed" : "unlisted";
}

export function defaultPublicPage(clubId: number): ClubPublicPageRow {
  return {
    club_id: clubId,
    enabled: false,
    listed: false,
    slug: null,
    public_name: null,
    short_description: null,
    description: null,
    cover_url: null,
    address: null,
    maps_url: null,
    instagram_url: null,
    website_url: null,
    public_whatsapp: null,
    public_phone: null,
    opening_hours: null,
    amenities: [],
    availability_enabled: true,
    show_prices: false,
    show_occupied: true,
    whatsapp_requests_enabled: false,
    whatsapp_message_prefix: null,
    info_message: null,
    show_ads: false,
  };
}

const PAGE_SELECT =
  "club_id, enabled, listed, slug, public_name, short_description, description, cover_url, address, maps_url, instagram_url, website_url, public_whatsapp, public_phone, opening_hours, amenities, availability_enabled, show_prices, show_occupied, whatsapp_requests_enabled, whatsapp_message_prefix, info_message, show_ads";

export async function loadPublicPageRow(
  service: SupabaseClient,
  clubId: number
): Promise<ClubPublicPageRow> {
  const { data, error } = await service.from("club_public_pages").select(PAGE_SELECT).eq("club_id", clubId).maybeSingle();
  if (error) {
    if (missingRelation(error)) return defaultPublicPage(clubId);
    throw new Error(error.message);
  }
  return (data as ClubPublicPageRow | null) ?? defaultPublicPage(clubId);
}

async function loadClubBasics(service: SupabaseClient, clubId: number) {
  const columns =
    "id, name, city, province, logo_url, share_background_url, reservation_contact, is_active, timezone, primary_color, accent_color, open_time, close_time, overnight_slot, occupancy_start_time, occupancy_end_time";
  const first = await service.from("clubs").select(columns).eq("id", clubId).maybeSingle();
  if (!first.error) return first.data;
  if (first.error.code !== "42703" && !/reservation_contact/i.test(first.error.message ?? "")) {
    throw new Error(first.error.message);
  }
  const fallback = await service
    .from("clubs")
    .select("id, name, city, province, logo_url, share_background_url, is_active, timezone, primary_color, accent_color, open_time, close_time, overnight_slot, occupancy_start_time, occupancy_end_time")
    .eq("id", clubId)
    .maybeSingle();
  if (fallback.error) throw new Error(fallback.error.message);
  return fallback.data ? { ...fallback.data, reservation_contact: null } : null;
}

async function loadAdminWhatsapp(service: SupabaseClient, clubId: number): Promise<string | null> {
  const { data, error } = await service
    .from("club_whatsapp_settings")
    .select("admin_whatsapp_phone")
    .eq("club_id", clubId)
    .maybeSingle();
  if (error) {
    if (missingRelation(error) || error.code === "42703") return null;
    throw new Error(error.message);
  }
  return clockless(data?.admin_whatsapp_phone);
}

export async function resolvePublicClub(
  service: SupabaseClient,
  slug: string,
  options?: { previewClubId?: number | null }
): Promise<{ clubId: number; redirectTo: string | null; preview: boolean } | null> {
  const normalized = normalizePublicSlug(slug);
  if (!normalized || publicSlugError(normalized)) return null;

  const current = await service
    .from("club_public_pages")
    .select("club_id, enabled, slug")
    .eq("slug", normalized)
    .maybeSingle();
  if (current.error && !missingRelation(current.error)) throw new Error(current.error.message);
  if (current.data) {
    const club = await loadClubBasics(service, Number(current.data.club_id));
    if (!club || club.is_active === false) return null;
    if (current.data.enabled) return { clubId: Number(current.data.club_id), redirectTo: null, preview: false };
    if (options?.previewClubId === Number(current.data.club_id)) {
      return { clubId: Number(current.data.club_id), redirectTo: null, preview: true };
    }
    return null;
  }

  const redirect = await service
    .from("club_public_slug_redirects")
    .select("club_id")
    .eq("slug", normalized)
    .maybeSingle();
  if (redirect.error && !missingRelation(redirect.error)) throw new Error(redirect.error.message);
  if (!redirect.data) return null;
  const page = await loadPublicPageRow(service, Number(redirect.data.club_id));
  if (!page.enabled || !page.slug) return null;
  return { clubId: Number(redirect.data.club_id), redirectTo: page.slug, preview: false };
}

async function publicCourts(service: SupabaseClient, clubId: number) {
  const courts = await service
    .from("courts")
    .select("id, name, is_active")
    .eq("club_id", clubId)
    .eq("is_active", true)
    .order("id", { ascending: true });
  if (courts.error) throw new Error(courts.error.message);
  const selected = await service.from("club_public_courts").select("court_id").eq("club_id", clubId);
  if (selected.error && !missingRelation(selected.error)) throw new Error(selected.error.message);
  const selectedIds = new Set((selected.data ?? []).map((row) => Number(row.court_id)));
  const active = (courts.data ?? []).map((row) => ({
    id: Number(row.id),
    name: String(row.name),
    isActive: Boolean(row.is_active),
  }));
  if (selectedIds.size === 0) return active;
  return active.filter((court) => selectedIds.has(court.id));
}

async function publicCourtCounts(service: SupabaseClient, clubIds: number[]): Promise<Map<number, number>> {
  const counts = new Map<number, number>();
  if (clubIds.length === 0) return counts;
  const courts = await service
    .from("courts")
    .select("id, club_id, is_active")
    .in("club_id", clubIds)
    .eq("is_active", true);
  if (courts.error) throw new Error(courts.error.message);
  const selected = await service.from("club_public_courts").select("club_id, court_id").in("club_id", clubIds);
  if (selected.error && !missingRelation(selected.error)) throw new Error(selected.error.message);
  const selectedByClub = new Map<number, Set<number>>();
  for (const row of selected.data ?? []) {
    const clubId = Number(row.club_id);
    const set = selectedByClub.get(clubId) ?? new Set<number>();
    set.add(Number(row.court_id));
    selectedByClub.set(clubId, set);
  }
  for (const row of courts.data ?? []) {
    const clubId = Number(row.club_id);
    const selectedIds = selectedByClub.get(clubId);
    if (selectedIds && selectedIds.size > 0 && !selectedIds.has(Number(row.id))) continue;
    counts.set(clubId, (counts.get(clubId) ?? 0) + 1);
  }
  return counts;
}

async function publicAds(service: SupabaseClient, clubId: number, showAds: boolean) {
  if (!showAds) return [];
  const { data, error } = await service
    .from("advertisements")
    .select("id, name, image_url, target_url, is_active, ordering, show_on_public_page")
    .eq("club_id", clubId)
    .eq("is_active", true)
    .eq("show_on_public_page", true)
    .order("ordering", { ascending: true });
  if (error) {
    if (missingRelation(error) || error.code === "42703" || error.code === "PGRST204") return [];
    throw new Error(error.message);
  }
  return (data ?? []).map((row) => ({
    id: Number(row.id),
    name: String(row.name),
    imageUrl: String(row.image_url),
    targetUrl: row.target_url ? String(row.target_url) : null,
  }));
}

export async function loadPublicClubProfile(
  service: SupabaseClient,
  clubId: number
): Promise<PublicClubProfile | null> {
  const [club, page, courts] = await Promise.all([
    loadClubBasics(service, clubId),
    loadPublicPageRow(service, clubId),
    publicCourts(service, clubId),
  ]);
  if (!club || club.is_active === false || !page.slug) return null;
  const ads = await publicAds(service, clubId, page.show_ads);
  const adminWhatsapp = await loadAdminWhatsapp(service, clubId);
  return {
    slug: page.slug,
    name: clockless(page.public_name) || String(club.name),
    city: clockless(club.city),
    province: clockless(club.province),
    courtCount: courts.length,
    coverUrl: clockless(club.share_background_url),
    logoUrl: clockless(club.logo_url),
    shortDescription: clockless(page.short_description),
    amenities: parseAmenities(page.amenities),
    description: clockless(page.description),
    address: clockless(page.address),
    mapsUrl: clockless(page.maps_url),
    instagramUrl: clockless(page.instagram_url),
    websiteUrl: clockless(page.website_url),
    publicWhatsapp: configuredPublicWhatsapp(page.public_whatsapp, adminWhatsapp, club.reservation_contact),
    publicPhone: clockless(page.public_phone),
    openingHours: clockless(page.opening_hours),
    availabilityEnabled: page.availability_enabled,
    showPrices: page.show_prices,
    showOccupied: page.show_occupied,
    whatsappRequestsEnabled: Boolean(configuredPublicWhatsapp(page.public_whatsapp, adminWhatsapp, club.reservation_contact)),
    whatsappMessagePrefix: clockless(page.whatsapp_message_prefix),
    infoMessage: clockless(page.info_message),
    showAds: page.show_ads,
    listed: page.listed,
    timeZone: String(club.timezone || "America/Argentina/Buenos_Aires"),
    primaryColor: clockless(club.primary_color),
    accentColor: clockless(club.accent_color),
    courts: courts.map((court) => ({ id: court.id, name: court.name })),
    ads,
  };
}

export async function searchListedClubs(
  service: SupabaseClient,
  input: {
    q?: string;
    province?: string;
    city?: string;
    amenity?: string;
    offset?: number;
    limit?: number;
  }
): Promise<{ clubs: PublicClubCard[]; nextOffset: number | null }> {
  const limit = Math.min(Math.max(input.limit ?? 12, 1), 24);
  const offset = Math.max(input.offset ?? 0, 0);
  const pages = await service
    .from("club_public_pages")
    .select(PAGE_SELECT)
    .eq("enabled", true)
    .eq("listed", true)
    .not("slug", "is", null);
  if (pages.error) {
    if (missingRelation(pages.error)) return { clubs: [], nextOffset: null };
    throw new Error(pages.error.message);
  }

  const rows = (pages.data ?? []) as ClubPublicPageRow[];
  const clubIds = rows.map((row) => row.club_id);
  if (clubIds.length === 0) return { clubs: [], nextOffset: null };

  const clubs = await service
    .from("clubs")
    .select("id, name, city, province, logo_url, share_background_url, is_active")
    .in("id", clubIds)
    .eq("is_active", true);
  if (clubs.error) throw new Error(clubs.error.message);
  const clubById = new Map((clubs.data ?? []).map((row) => [Number(row.id), row]));
  const courtCountByClub = await publicCourtCounts(service, clubIds);

  const q = normalizeSearchText(input.q);
  const province = normalizeSearchText(input.province);
  const city = normalizeSearchText(input.city);
  const amenity = (input.amenity ?? "").trim();

  const cards: PublicClubCard[] = [];
  for (const page of rows) {
    const club = clubById.get(page.club_id);
    if (!club || !page.slug) continue;
    const name = clockless(page.public_name) || String(club.name);
    const clubCity = clockless(club.city);
    const clubProvince = clockless(club.province);
    const amenities = parseAmenities(page.amenities);
    if (province && normalizeSearchText(clubProvince) !== province) continue;
    if (city && !normalizeSearchText(clubCity).includes(city)) continue;
    if (amenity && !amenities.includes(amenity as never)) continue;
    if (q) {
      const haystack = normalizeSearchText([name, clubCity, clubProvince].filter(Boolean).join(" "));
      if (!haystack.includes(q) && !q.split(" ").every((part) => haystack.includes(part))) continue;
    }
    const courts = courtCountByClub.get(page.club_id) ?? 0;
    cards.push({
      slug: page.slug,
      name,
      city: clubCity,
      province: clubProvince,
      courtCount: courts,
      coverUrl: clockless(club.share_background_url),
      logoUrl: clockless(club.logo_url),
      shortDescription: clockless(page.short_description),
      amenities,
    });
  }

  cards.sort((a, b) => a.name.localeCompare(b.name, "es"));
  const slice = cards.slice(offset, offset + limit);
  return { clubs: slice, nextOffset: offset + limit < cards.length ? offset + limit : null };
}

export async function listPublicClubsBySlugs(
  service: SupabaseClient,
  slugs: string[]
): Promise<PublicClubCard[]> {
  const wanted = Array.from(new Set(slugs.map((slug) => normalizePublicSlug(slug)).filter(Boolean))).slice(0, 20);
  if (wanted.length === 0) return [];
  const pages = await service
    .from("club_public_pages")
    .select(PAGE_SELECT)
    .eq("enabled", true)
    .in("slug", wanted);
  if (pages.error) {
    if (missingRelation(pages.error)) return [];
    throw new Error(pages.error.message);
  }
  const cards: PublicClubCard[] = [];
  for (const page of (pages.data ?? []) as ClubPublicPageRow[]) {
    if (!page.slug) continue;
    const profile = await loadPublicClubProfile(service, page.club_id);
    if (!profile) continue;
    cards.push({
      slug: profile.slug,
      name: profile.name,
      city: profile.city,
      province: profile.province,
      courtCount: profile.courtCount,
      coverUrl: profile.coverUrl,
      logoUrl: profile.logoUrl,
      shortDescription: profile.shortDescription,
      amenities: profile.amenities,
    });
  }
  return cards;
}

export async function loadPublicAdminView(
  service: SupabaseClient,
  clubId: number
): Promise<ClubPublicAdminView> {
  const [club, page, courts, selected, ads] = await Promise.all([
    loadClubBasics(service, clubId),
    loadPublicPageRow(service, clubId),
    service.from("courts").select("id, name, is_active").eq("club_id", clubId).order("id", { ascending: true }),
    service.from("club_public_courts").select("court_id").eq("club_id", clubId),
    service
      .from("advertisements")
      .select("id, name, is_active, show_on_public_page")
      .eq("club_id", clubId)
      .order("ordering", { ascending: true }),
  ]);
  if (!club) throw new Error("No se encontró el complejo");
  if (courts.error) throw new Error(courts.error.message);
  if (selected.error && !missingRelation(selected.error)) throw new Error(selected.error.message);
  const adsMissing =
    ads.error &&
    (missingRelation(ads.error) || ads.error.code === "42703" || ads.error.code === "PGRST204");
  if (ads.error && !adsMissing) throw new Error(ads.error.message);
  return {
    ...page,
    clubName: String(club.name),
    city: clockless(club.city),
    province: clockless(club.province),
    logoUrl: clockless(club.logo_url),
    shareBackgroundUrl: clockless(club.share_background_url),
    courtIds: (selected.data ?? []).map((row) => Number(row.court_id)),
    closedDates: [],
    courts: (courts.data ?? []).map((row) => ({
      id: Number(row.id),
      name: String(row.name),
      isActive: Boolean(row.is_active),
    })),
    ads: adsMissing
      ? []
      : (ads.data ?? []).map((row) => ({
          id: Number(row.id),
          name: String(row.name),
          isActive: Boolean(row.is_active),
          showOnPublicPage: Boolean(row.show_on_public_page),
        })),
    suggestedSlug: suggestPublicSlug(String(club.name ?? "")),
    publication: publicationState(page),
  };
}

function cleanUrl(value: unknown): string | null {
  const text = String(value ?? "").trim();
  if (!text) return null;
  if (text.startsWith("/")) return text.slice(0, 300);
  if (!/^https?:\/\//i.test(text)) return null;
  return text.slice(0, 500);
}

function cleanText(value: unknown, max: number): string | null {
  const text = String(value ?? "").trim();
  return text ? text.slice(0, max) : null;
}

export async function savePublicAdminView(
  service: SupabaseClient,
  clubId: number,
  input: Record<string, unknown>
): Promise<ClubPublicAdminView> {
  const current = await loadPublicPageRow(service, clubId);
  const slug = normalizePublicSlug(String(input.slug ?? current.slug ?? ""));
  const slugError = slug ? publicSlugError(slug) : current.enabled ? "Indicá un slug para publicar." : null;
  if (slugError) throw new Error(slugError);

  if (slug) {
    const taken = await service.from("club_public_pages").select("club_id").eq("slug", slug).maybeSingle();
    if (taken.error && !missingRelation(taken.error)) throw new Error(taken.error.message);
    if (taken.data && Number(taken.data.club_id) !== clubId) throw new Error("Ese slug ya está en uso.");
    const redirectTaken = await service.from("club_public_slug_redirects").select("club_id").eq("slug", slug).maybeSingle();
    if (redirectTaken.error && !missingRelation(redirectTaken.error)) throw new Error(redirectTaken.error.message);
    if (redirectTaken.data && Number(redirectTaken.data.club_id) !== clubId) {
      throw new Error("Ese slug ya está en uso.");
    }
  }

  const enabled = Boolean(input.enabled);
  const listed = enabled && Boolean(input.listed);
  if (enabled && !slug) throw new Error("Indicá un slug para publicar.");

  const row = {
    club_id: clubId,
    enabled,
    listed,
    slug: slug || null,
    public_name: cleanText(input.public_name, 80),
    short_description: cleanText(input.short_description, 160),
    description: cleanText(input.description, 2000),
    cover_url: cleanUrl(input.cover_url) || cleanText(input.cover_url, 500),
    address: cleanText(input.address, 160),
    maps_url: normalizeMapsUrl(input.maps_url),
    instagram_url: normalizeInstagramUrl(input.instagram_url),
    website_url: normalizeWebsiteUrl(input.website_url),
    public_whatsapp: cleanText(input.public_whatsapp, 40),
    public_phone: cleanText(input.public_phone, 40),
    opening_hours: cleanText(input.opening_hours, 240),
    amenities: parseAmenities(input.amenities),
    availability_enabled: input.availability_enabled !== false,
    show_prices: Boolean(input.show_prices),
    show_occupied: input.show_occupied !== false,
    whatsapp_requests_enabled: Boolean(input.whatsapp_requests_enabled),
    whatsapp_message_prefix: cleanText(input.whatsapp_message_prefix, 120),
    info_message: cleanText(input.info_message, 240),
    show_ads: Boolean(input.show_ads),
    updated_at: new Date().toISOString(),
  };

  const saved = await service.from("club_public_pages").upsert(row, { onConflict: "club_id" });
  if (saved.error) throw new Error(saved.error.message);

  if (current.slug && slug && current.slug !== slug) {
    await service.from("club_public_slug_redirects").upsert(
      { slug: current.slug, club_id: clubId },
      { onConflict: "slug" }
    );
    await service.from("club_public_slug_redirects").delete().eq("slug", slug).eq("club_id", clubId);
  }

  const courtIds = Array.isArray(input.courtIds)
    ? input.courtIds.map((id) => Number(id)).filter((id) => Number.isInteger(id) && id > 0)
    : [];
  await service.from("club_public_courts").delete().eq("club_id", clubId);
  if (courtIds.length > 0) {
    const inserted = await service.from("club_public_courts").insert(courtIds.map((court_id) => ({ club_id: clubId, court_id })));
    if (inserted.error) throw new Error(inserted.error.message);
  }

  if (Array.isArray(input.ads)) {
    for (const ad of input.ads) {
      if (!ad || typeof ad !== "object") continue;
      const id = Number((ad as { id?: unknown }).id);
      if (!Number.isInteger(id) || id <= 0) continue;
      const updated = await service
        .from("advertisements")
        .update({ show_on_public_page: Boolean((ad as { showOnPublicPage?: unknown }).showOnPublicPage) })
        .eq("id", id)
        .eq("club_id", clubId);
      if (updated.error) throw new Error(updated.error.message);
    }
  }

  if (typeof input.city === "string" || typeof input.province === "string") {
    const patch: Record<string, string | null> = {};
    if (typeof input.city === "string") patch.city = cleanText(input.city, 80);
    if (typeof input.province === "string") patch.province = cleanText(input.province, 80);
    const updated = await service.from("clubs").update(patch).eq("id", clubId);
    if (updated.error) throw new Error(updated.error.message);
  }

  return loadPublicAdminView(service, clubId);
}

export async function slugAvailable(
  service: SupabaseClient,
  clubId: number,
  slug: string
): Promise<{ available: boolean; error: string | null }> {
  const normalized = normalizePublicSlug(slug);
  const error = publicSlugError(normalized);
  if (error) return { available: false, error };
  const taken = await service.from("club_public_pages").select("club_id").eq("slug", normalized).maybeSingle();
  if (taken.error && !missingRelation(taken.error)) throw new Error(taken.error.message);
  if (taken.data && Number(taken.data.club_id) !== clubId) return { available: false, error: "Ese slug ya está en uso." };
  const redirect = await service.from("club_public_slug_redirects").select("club_id").eq("slug", normalized).maybeSingle();
  if (redirect.error && !missingRelation(redirect.error)) throw new Error(redirect.error.message);
  if (redirect.data && Number(redirect.data.club_id) !== clubId) {
    return { available: false, error: "Ese slug ya está en uso." };
  }
  return { available: true, error: null };
}
