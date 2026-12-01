"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { ArrowRightIcon } from "lucide-react";
import { MODULES, moduleById, type ModuleId } from "./content";
import { cx } from "./mockups";

export function Reveal({ children, className, delay = 0 }: { children: ReactNode; className?: string; delay?: number }) {
  const ref = useRef<HTMLDivElement>(null);
  // Visible por defecto: si el JS no corre, el contenido igual se ve.
  const [visible, setVisible] = useState(true);

  useEffect(() => {
    const node = ref.current;
    if (!node || node.getBoundingClientRect().top < window.innerHeight) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    setVisible(false);
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        setVisible(true);
        observer.disconnect();
      },
      { threshold: 0.12 }
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  return (
    <div
      ref={ref}
      style={{ transitionDelay: `${delay}ms` }}
      className={cx("transition-all duration-700 ease-out", visible ? "translate-y-0 opacity-100" : "translate-y-6 opacity-0", className)}
    >
      {children}
    </div>
  );
}

const RADIUS = 40;

function nodePosition(index: number, total: number) {
  const angle = (index / total) * Math.PI * 2 - Math.PI / 2;
  return { x: 50 + RADIUS * Math.cos(angle), y: 50 + RADIUS * Math.sin(angle) };
}

export function Ecosystem() {
  const [selectedId, setSelectedId] = useState<ModuleId>("players");
  const panelId = useId();
  const selected = moduleById(selectedId);
  const positions = new Map(MODULES.map((item, index) => [item.id, nodePosition(index, MODULES.length)]));
  const origin = positions.get(selectedId)!;

  return (
    <div className="grid items-center gap-8 lg:grid-cols-[1.1fr_0.9fr] lg:gap-12">
      <div className="relative mx-auto hidden aspect-square w-full max-w-[560px] md:block">
        <svg viewBox="0 0 100 100" className="absolute inset-0 h-full w-full" aria-hidden="true">
          <circle cx={50} cy={50} r={RADIUS} fill="none" stroke="rgba(11,16,24,0.08)" strokeWidth={0.25} />
          {selected.connectsTo.map((targetId) => {
            const target = positions.get(targetId)!;
            const controlX = ((origin.x + target.x) / 2 + 50) / 2;
            const controlY = ((origin.y + target.y) / 2 + 50) / 2;
            return (
              <g key={`${selectedId}-${targetId}`}>
                <path d={`M ${origin.x} ${origin.y} Q ${controlX} ${controlY} ${target.x} ${target.y}`} fill="none" stroke="#0B1018" strokeOpacity={0.18} strokeWidth={0.9} />
                <path
                  d={`M ${origin.x} ${origin.y} Q ${controlX} ${controlY} ${target.x} ${target.y}`}
                  fill="none"
                  stroke="#4F7A0E"
                  strokeWidth={0.5}
                  strokeLinecap="round"
                  strokeDasharray="2 1.5"
                  className="cc-dash"
                />
              </g>
            );
          })}
        </svg>

        <div className="absolute left-1/2 top-1/2 flex h-28 w-28 -translate-x-1/2 -translate-y-1/2 flex-col items-center justify-center rounded-full bg-cc-ink text-center shadow-[0_20px_60px_-20px_rgba(11,16,24,0.6)]">
          <span className="text-[10px] font-semibold uppercase tracking-[0.2em] text-cc-lime">Núcleo</span>
          <span className="mt-1 text-sm font-bold leading-tight text-cc-text">
            Un cliente
            <br />
            Una caja
          </span>
        </div>

        {MODULES.map((item) => {
          const point = positions.get(item.id)!;
          const isSelected = item.id === selectedId;
          const isLinked = selected.connectsTo.includes(item.id);
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setSelectedId(item.id)}
              aria-pressed={isSelected}
              aria-controls={panelId}
              style={{ left: `${point.x}%`, top: `${point.y}%` }}
              className="group absolute flex w-24 -translate-x-1/2 -translate-y-1/2 select-none flex-col items-center gap-1.5 rounded-xl text-center focus-visible:outline-none"
            >
              <span
                className={cx(
                  "flex h-12 w-12 items-center justify-center rounded-2xl border shadow-sm transition-all duration-300 group-focus-visible:ring-4 group-focus-visible:ring-cc-lime-deep/40",
                  isSelected
                    ? "scale-110 border-cc-ink bg-cc-ink text-cc-lime"
                    : isLinked
                      ? "border-cc-lime-deep/60 bg-cc-lime text-cc-ink"
                      : "border-cc-ink/10 bg-white text-cc-slate group-hover:border-cc-ink/40"
                )}
              >
                <item.icon className="h-5 w-5" aria-hidden />
              </span>
              <span className={cx("text-[11px] font-semibold leading-tight", isSelected || isLinked ? "text-cc-ink" : "text-cc-slate")}>{item.name}</span>
            </button>
          );
        })}
      </div>

      <div className="flex gap-2 overflow-x-auto pb-1 md:hidden" role="group" aria-label="Módulos">
        {MODULES.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setSelectedId(item.id)}
            aria-pressed={item.id === selectedId}
            aria-controls={panelId}
            className={cx(
              "shrink-0 rounded-full border px-3 py-2 text-xs font-semibold transition",
              item.id === selectedId ? "border-cc-ink bg-cc-ink text-cc-lime" : "border-cc-ink/15 bg-white text-cc-ink"
            )}
          >
            {item.name}
          </button>
        ))}
      </div>

      <div id={panelId} aria-live="polite" className="rounded-[1.75rem] border border-cc-ink/10 bg-white p-6 shadow-[0_30px_80px_-50px_rgba(11,16,24,0.5)] sm:p-8">
        <div className="flex items-center gap-3">
          <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-cc-ink text-cc-lime">
            <selected.icon className="h-5 w-5" aria-hidden />
          </span>
          <div>
            <p className="font-display text-lg font-bold text-cc-ink">{selected.name}</p>
            <p className="text-sm text-cc-slate">
              Comparte información con {selected.connectsTo.length} {selected.connectsTo.length === 1 ? "módulo" : "módulos"}
            </p>
          </div>
        </div>
        <ul className="mt-6 space-y-2.5">
          {selected.connectsTo.map((targetId) => (
            <li key={targetId} className="flex gap-3 rounded-xl bg-cc-paper p-3">
              <ArrowRightIcon className="mt-0.5 h-4 w-4 shrink-0 text-cc-lime-deep" aria-hidden />
              <p className="text-sm text-cc-slate">
                <span className="font-semibold text-cc-ink">{moduleById(targetId).name}: </span>
                {selected.links[targetId]}
              </p>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
