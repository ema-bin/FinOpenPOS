"use client";

import { useId, useRef, useState, type KeyboardEvent } from "react";
import { ChevronDownIcon } from "lucide-react";
import { AREAS, moduleById, type AreaId, type ModuleId } from "./content";
import { cx } from "./mockups";

export function ModulesExplorer() {
  const [areaId, setAreaId] = useState<AreaId>(AREAS[0].id);
  const [openId, setOpenId] = useState<ModuleId | null>(AREAS[0].modules[0]);
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const baseId = useId();
  const area = AREAS.find((item) => item.id === areaId)!;
  const areaIndex = AREAS.indexOf(area);

  function selectArea(index: number) {
    const next = AREAS[index];
    setAreaId(next.id);
    setOpenId(next.modules[0]);
  }

  function onTabKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
    const delta = event.key === "ArrowRight" || event.key === "ArrowDown" ? 1 : event.key === "ArrowLeft" || event.key === "ArrowUp" ? -1 : 0;
    if (event.key === "Home" || event.key === "End" || delta !== 0) {
      event.preventDefault();
      const index = event.key === "Home" ? 0 : event.key === "End" ? AREAS.length - 1 : (areaIndex + delta + AREAS.length) % AREAS.length;
      selectArea(index);
      tabRefs.current[index]?.focus();
    }
  }

  return (
    <div className="grid gap-8 lg:grid-cols-[0.9fr_1.1fr] lg:gap-14">
      <div role="tablist" aria-label="Áreas del producto" aria-orientation="vertical" className="grid grid-cols-2 gap-2 lg:grid-cols-1 lg:gap-3">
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
                "group relative overflow-hidden rounded-2xl border p-4 text-left transition focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-cc-lime/50 sm:p-5",
                active ? "border-cc-lime/60 bg-cc-surface" : "border-white/[0.07] bg-transparent hover:border-white/20"
              )}
            >
              <span className={cx("font-display text-sm font-bold tabular-nums", active ? "text-cc-lime" : "text-cc-muted")}>0{index + 1}</span>
              <span className="font-display mt-1 block text-base font-bold leading-tight text-cc-text sm:text-xl">{item.title}</span>
              <span className="mt-2 hidden text-sm leading-relaxed text-cc-muted sm:block">{item.lead}</span>
              {active && <span className="absolute inset-y-4 left-0 w-1 rounded-r-full bg-cc-lime" aria-hidden />}
            </button>
          );
        })}
      </div>

      <div id={`${baseId}-panel`} role="tabpanel" aria-labelledby={`${baseId}-tab-${area.id}`} className="space-y-3">
        {area.modules.map((id) => {
          const entry = moduleById(id);
          const open = openId === id;
          const contentId = `${baseId}-${id}`;
          return (
            <div key={id} className={cx("rounded-2xl border transition", open ? "border-white/15 bg-cc-surface" : "border-white/[0.07] bg-cc-deep")}>
              <h3>
                <button
                  type="button"
                  aria-expanded={open}
                  aria-controls={contentId}
                  onClick={() => setOpenId(open ? null : id)}
                  className="flex w-full items-start gap-4 rounded-2xl p-5 text-left focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-cc-lime/50 sm:p-6"
                >
                  <span className={cx("flex h-11 w-11 shrink-0 items-center justify-center rounded-xl", open ? "bg-cc-lime text-cc-ink" : "bg-white/[0.06] text-cc-lime")}>
                    <entry.icon className="h-5 w-5" aria-hidden />
                  </span>
                  <span className="flex-1">
                    <span className="block text-xs font-semibold uppercase tracking-wider text-cc-muted">{entry.name}</span>
                    <span className="font-display mt-1 block text-lg font-bold leading-snug text-cc-text sm:text-xl">{entry.benefit}</span>
                  </span>
                  <ChevronDownIcon className={cx("mt-3 h-5 w-5 shrink-0 text-cc-muted transition-transform", open && "rotate-180")} aria-hidden />
                </button>
              </h3>
              <div id={contentId} hidden={!open} className="px-5 pb-6 sm:pl-[5.25rem] sm:pr-6">
                <p className="text-cc-muted">{entry.summary}</p>
                <ul className="mt-4 grid gap-2 sm:grid-cols-2">
                  {entry.features.map((feature) => (
                    <li key={feature} className="flex gap-2.5 text-sm leading-snug text-cc-text/90">
                      <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-cc-lime" aria-hidden />
                      {feature}
                    </li>
                  ))}
                </ul>
                <p className="mt-5 text-xs text-cc-muted">
                  Se conecta con{" "}
                  {entry.connectsTo.map((target, index) => (
                    <span key={target}>
                      <span className="font-semibold text-cc-text">{moduleById(target).name}</span>
                      {index < entry.connectsTo.length - 2 ? ", " : index === entry.connectsTo.length - 2 ? " y " : ""}
                    </span>
                  ))}
                  .
                </p>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
