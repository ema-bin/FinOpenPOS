import type { ComponentType } from "react";
import { MercadoPagoTutorial } from "./MercadoPagoTutorial";

export type Tutorial = {
  slug: string;
  navLabel: string;
  title: string;
  description: string;
  Content: ComponentType;
};

/** Cada tutorial nuevo suma un componente acá y una entrada en esta lista. */
export const TUTORIALS: Tutorial[] = [
  {
    slug: "mercado-pago",
    navLabel: "Mercado Pago",
    title: "Configurar Mercado Pago para la conciliación automática",
    description:
      "Marcá el medio de pago como Mercado Pago, guardá el Access Token de producción y dejá que el sistema baje y cruce las liquidaciones todos los días.",
    Content: MercadoPagoTutorial,
  },
];

export function tutorialBySlug(slug: string): Tutorial | null {
  return TUTORIALS.find((tutorial) => tutorial.slug === slug) ?? null;
}
