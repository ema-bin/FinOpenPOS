import type { ComponentType } from "react";
import { MercadoPagoTutorial } from "./MercadoPagoTutorial";
import { PrimerosPasosTutorial } from "./PrimerosPasosTutorial";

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
    slug: "primeros-pasos",
    navLabel: "Primeros pasos",
    title: "Puesta en marcha: dejá tu complejo listo para operar",
    description:
      "La lista del día 1: ficha, horarios y grilla de canchas, módulos del plan, precios, medios de pago, usuarios y roles, catálogo de cantina y página pública.",
    Content: PrimerosPasosTutorial,
  },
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
