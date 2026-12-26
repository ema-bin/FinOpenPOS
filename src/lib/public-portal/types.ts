import type { ClubAvailabilityStatus } from "@/lib/club-availability";
import type { PublicAmenityId } from "@/lib/public-portal/amenities";

export type PublicPublicationState = "disabled" | "listed" | "unlisted";

export type PublicClubCard = {
  slug: string;
  name: string;
  city: string | null;
  province: string | null;
  courtCount: number;
  coverUrl: string | null;
  logoUrl: string | null;
  shortDescription: string | null;
  amenities: PublicAmenityId[];
};

export type PublicCoverPosition = "center" | "top" | "bottom";
export type PublicSponsorTone = "light" | "dark";

export type PublicGalleryImage = {
  id: number;
  imageUrl: string;
  caption: string | null;
};

export type PublicClubProfile = PublicClubCard & {
  description: string | null;
  address: string | null;
  mapsUrl: string | null;
  instagramUrl: string | null;
  facebookUrl: string | null;
  websiteUrl: string | null;
  publicWhatsapp: string | null;
  publicPhone: string | null;
  openingHours: string | null;
  availabilityEnabled: boolean;
  showPrices: boolean;
  showOccupied: boolean;
  whatsappRequestsEnabled: boolean;
  whatsappMessagePrefix: string | null;
  infoMessage: string | null;
  showAds: boolean;
  listed: boolean;
  timeZone: string;
  primaryColor: string | null;
  accentColor: string | null;
  coverPosition: PublicCoverPosition;
  gallery: PublicGalleryImage[];
  courts: Array<{ id: number; name: string }>;
  ads: Array<{ id: number; name: string; imageUrl: string; targetUrl: string | null; cardTone: PublicSponsorTone }>;
};

export type PublicSlotState = "available" | "occupied" | "unavailable";

export type PublicAvailabilitySlot = {
  slotId?: number;
  courtId: number;
  courtName: string;
  startTime: string;
  endTime: string;
  durationMinutes: number;
  state: PublicSlotState;
  pricePerPlayer?: number | null;
};

export type PublicAvailabilityResult = {
  status: ClubAvailabilityStatus;
  slug: string;
  clubName: string;
  date: string;
  timeZone: string;
  updatedAt: string;
  showPrices: boolean;
  showOccupied: boolean;
  whatsappRequestsEnabled: boolean;
  contactPhone: string | null;
  whatsappMessagePrefix: string | null;
  infoMessage: string | null;
  courts: Array<{ id: number; name: string }>;
  slots: PublicAvailabilitySlot[];
};
