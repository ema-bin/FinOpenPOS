import type { LucideIcon } from "lucide-react";
import {
  ArmchairIcon,
  CarIcon,
  CoffeeIcon,
  DoorOpenIcon,
  DumbbellIcon,
  GraduationCapIcon,
  ShoppingBagIcon,
  ShowerHeadIcon,
  SunIcon,
  TvIcon,
  WarehouseIcon,
} from "lucide-react";
import type { PublicAmenityId } from "@/lib/public-portal/amenities";

export const AMENITY_ICONS: Record<PublicAmenityId, LucideIcon> = {
  techada: WarehouseIcon,
  descubierta: SunIcon,
  cantina: CoffeeIcon,
  estacionamiento: CarIcon,
  vestuarios: DoorOpenIcon,
  duchas: ShowerHeadIcon,
  espectadores: ArmchairIcon,
  paletas: ShoppingBagIcon,
  accesorios: ShoppingBagIcon,
  clases: GraduationCapIcon,
  streaming: TvIcon,
  maquina: DumbbellIcon,
};
