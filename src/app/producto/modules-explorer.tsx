"use client";

import { useId, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { ChevronDownIcon } from "lucide-react";
import { AREAS, moduleById, type AreaId, type ModuleId } from "./content";
import { ClosureMockup, CourtGridMockup, PlayersMockup, TournamentMockup, cx } from "./mockups";

const AREA_DEMOS: Record<AreaId, { visual: ReactNode; caption: string }> = {
  canchas: { visual: <CourtGridMockup />, caption: "Grilla por cancha y franja, con el estado de cobro de cada turno." },
  negocio: { visual: <ClosureMockup />, caption: "Cierre del día por medio de pago y cruce sugerido con Mercado Pago." },
  oportunidades: { visual: <TournamentMockup />, caption: "Fixture calculado con las restricciones de cada pareja, con vista previa." },
  gestion: { visual: <PlayersMockup />, caption: "Una ficha por cliente, con aviso de duplicados y toda su actividad." },
};

export function ModulesExplorer() {
  const [areaId, setAreaId] = useState<AreaId>(AREAS[0].id);
  const [openId, setOpenId] = useState<ModuleId | null>(AREAS[0].modules[0]);
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const baseId = useId();
  const area = AREAS.find((item) => item.id === areaId)!;
  const areaIndex = AREAS.indexOf(area);
  const demo = AREA_DEMOS[area.id];

  function selectArea(index: number) {
    const next = AREAS[index];
    setAreaId(next.id);
    setOpenId(next.modules[0]);
  }

  function onTabKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
    const delta = event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0;
    if (event.key === "Home" || event.key === "End" || delta !== 0) {
      event.preventDefault();
      const index = event.key === "Home" ? 0 : event.key === "End" ? AREAS.length - 1 : (areaIndex + delta + AREAS.length) % AREAS.length;
      selectArea(index);
      tabRefs.current[index]?.focus();
    }
  }

  return (
    <div>
      <div role="tablist" aria-label="Áreas del producto" className="grid grid-cols-2 gap-2 lg:grid-cols-4 lg:gap-3">
        {AREAS.map((item, index) => {
          const active = item.id === areaId;
          return (
            <button
              key={item.id}
              ref={(node) => {
                tabRefs.current[index] = node;
              }}
              id={`${baseId}-tab-${item.id}`}
              role="tab"
              type="button"
              aria-selected={active}
              aria-controls={`${baseId}-panel`}
              tabIndex={active ? 0 : -1}
              onClick={() => selectArea(index)}
              onKeyDown={onTabKeyDown}
              className={cx(
                "relative min-h-11 overflow-hidden rounded-2xl border p-4 text-left transition focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-cc-lime/50 sm:p-5",
                active ? "border-cc-lime/60 bg-cc-surface" : "border-white/[0.07] hover:border-white/20"
              )}
            >
              <span className={cx("font-display text-sm font-bold tabular-nums", active ? "text-cc-lime" : "text-cc-muted")}>{`0${index + 1}`}</span>
              <span className="font-display mt-1 block text-base font-bold leading-tight text-cc-text sm:text-xl">{item.title}</span>
              {active && <span className="absolute inset-x-5 bottom-0 h-1 rounded-t-full bg-cc-lime" aria-hidden />}
            </button>
          );
        })}
      </div>

      <div
        id={`${baseId}-panel`}
        role="tabpanel"
        aria-labelledby={`${baseId}-tab-${area.id}`}
        className="mt-8 grid items-start gap-8 lg:mt-10 lg:grid-cols-[0.85fr_1.15fr] lg:gap-12"
      >
        <div>
          <p className="font-display text-balance text-2xl font-bold leading-snug text-cc-text sm:text-3xl">{area.lead}</p>
          <div className="mt-6 divide-y divide-white/[0.07] border-y border-white/[0.07]">
            {area.modules.map((id) => {
              const entry = moduleById(id);
              const open = openId === id;
              const contentId = `${baseId}-${id}`;
              return (
                <div key={id}>
                  <h3>
                    <button
                      type="button"
                      aria-expanded={open}
                      aria-controls={contentId}
                      onClick={() => setOpenId(open ? null : id)}
                      className="flex w-full items-center gap-4 rounded-xl py-4 text-left focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-cc-lime/50"
                    >
                      <span className={cx("flex h-10 w-10 shrink-0 items-center justify-center rounded-xl transition", open ? "bg-cc-lime text-cc-ink" : "bg-white/[0.06] text-cc-lime")}>
                        <entry.icon className="h-5 w-5" aria-hidden />
                      </span>
                      <span className="flex-1">
                        <span className="block font-semibold text-cc-text">{entry.name}</span>
                        <span className="block text-sm leading-snug text-cc-muted">{entry.benefit}</span>
                      </span>
                      <ChevronDownIcon className={cx("h-5 w-5 shrink-0 text-cc-muted transition-transform", open && "rotate-180")} aria-hidden />
                    </button>
                  </h3>
                  <ul id={contentId} hidden={!open} className="space-y-2 pb-5 pl-14">
                    {entry.features.map((feature) => (
                      <li key={feature} className="flex gap-2.5 text-sm leading-snug text-cc-text/90">
                        <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-cc-lime" aria-hidden />
                        {feature}
                      </li>
                    ))}
                  </ul>
                </div>
              );
            })}
          </div>
        </div>

        <figure key={area.id} className="rounded-[1.75rem] border border-white/[0.07] bg-cc-deep p-3 sm:p-5">
          {demo.visual}
          <figcaption className="mt-4 px-1 text-sm text-cc-muted">{demo.caption}</figcaption>
        </figure>
      </div>
    </div>
  );
}
