export const PUBLIC_AMENITIES = [
  { id: "techada", label: "Canchas techadas" },
  { id: "descubierta", label: "Canchas descubiertas" },
  { id: "cantina", label: "Cantina" },
  { id: "estacionamiento", label: "Estacionamiento" },
  { id: "vestuarios", label: "Vestuarios" },
  { id: "duchas", label: "Duchas" },
  { id: "espectadores", label: "Espacio para espectadores" },
  { id: "paletas", label: "Alquiler de paletas" },
  { id: "accesorios", label: "Venta de accesorios" },
  { id: "clases", label: "Clases de pádel" },
  { id: "torneos", label: "Organización de torneos" },
  { id: "streaming", label: "Streaming" },
  { id: "maquina", label: "Máquina de entrenamiento" },
] as const;

export function publicCourtCountLabel(count: number): string {
  return `${count} ${count === 1 ? "cancha" : "canchas"}`;
}

export function amenityGridClass(count: number): string {
  if (count <= 1) return "grid-cols-1";
  if (count === 2) return "grid-cols-2";
  if (count === 3) return "grid-cols-2 sm:grid-cols-3";
  if (count === 4) return "grid-cols-2 lg:grid-cols-4";
  if (count <= 6) return "grid-cols-2 sm:grid-cols-3";
  return "grid-cols-2 sm:grid-cols-3 xl:grid-cols-4";
}

export type PublicAmenityId = (typeof PUBLIC_AMENITIES)[number]["id"];

const AMENITY_IDS = new Set<string>(PUBLIC_AMENITIES.map((item) => item.id));

export function parseAmenities(value: unknown): PublicAmenityId[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<PublicAmenityId>();
  for (const item of value) {
    if (typeof item === "string" && AMENITY_IDS.has(item)) seen.add(item as PublicAmenityId);
  }
  return PUBLIC_AMENITIES.map((item) => item.id).filter((id) => seen.has(id));
}

export function amenityLabel(id: string): string {
  return PUBLIC_AMENITIES.find((item) => item.id === id)?.label ?? id;
}
