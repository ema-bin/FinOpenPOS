"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { ArrowRightIcon } from "lucide-react";
import { MODULES, type ModuleId } from "./content";

function cx(...classes: Array<string | false | null | undefined>) {
  return classes.filter(Boolean).join(" ");
}

export function Reveal({ children, className, delay = 0 }: { children: ReactNode; className?: string; delay?: number }) {
  const ref = useRef<HTMLDivElement>(null);
  // Visible por defecto: si el JS no corre, el contenido igual se ve.
  const [visible, setVisible] = useState(true);

  useEffect(() => {
    const node = ref.current;
    if (!node || node.getBoundingClientRect().top < window.innerHeight) return;
    setVisible(false);
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        setVisible(true);
        observer.disconnect();
      },
      { threshold: 0.15 }
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  return (
    <div
      ref={ref}
      style={{ transitionDelay: `${delay}ms` }}
      className={cx(
        "transition-all duration-700 ease-out motion-reduce:transition-none",
        visible ? "translate-y-0 opacity-100" : "translate-y-8 opacity-0 motion-reduce:translate-y-0 motion-reduce:opacity-100",
        className
      )}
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
  const [selectedId, setSelectedId] = useState<ModuleId>("cash");
  const selected = MODULES.find((module) => module.id === selectedId)!;
  const positions = new Map(MODULES.map((module, index) => [module.id, nodePosition(index, MODULES.length)]));
  const origin = positions.get(selectedId)!;

  return (
    <div className="grid items-center gap-10 lg:grid-cols-[1.1fr_0.9fr]">
      <div className="relative mx-auto hidden aspect-square w-full max-w-[560px] md:block">
        <svg viewBox="0 0 100 100" className="absolute inset-0 h-full w-full" aria-hidden>
          {MODULES.map((module) => {
            const point = positions.get(module.id)!;
            return <line key={`hub-${module.id}`} x1={50} y1={50} x2={point.x} y2={point.y} stroke="rgba(148,163,184,0.12)" strokeWidth={0.25} />;
          })}
          {selected.connectsTo.map((targetId) => {
            const target = positions.get(targetId)!;
            const controlX = ((origin.x + target.x) / 2 + 50) / 2;
            const controlY = ((origin.y + target.y) / 2 + 50) / 2;
            return (
              <path
                key={`${selectedId}-${targetId}`}
                d={`M ${origin.x} ${origin.y} Q ${controlX} ${controlY} ${target.x} ${target.y}`}
                fill="none"
                stroke="url(#link-gradient)"
                strokeWidth={0.6}
                strokeLinecap="round"
                strokeDasharray="2 1.2"
                className="animate-[dash_1.5s_linear_infinite]"
              />
            );
          })}
          <defs>
            <linearGradient id="link-gradient" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#34d399" />
              <stop offset="100%" stopColor="#fb923c" />
            </linearGradient>
          </defs>
        </svg>

        <div className="absolute left-1/2 top-1/2 flex h-32 w-32 -translate-x-1/2 -translate-y-1/2 flex-col items-center justify-center rounded-full border border-white/10 bg-gradient-to-br from-emerald-500/20 to-orange-500/20 text-center shadow-[0_0_80px_-10px_rgba(52,211,153,0.5)] backdrop-blur">
          <span className="text-[10px] font-semibold uppercase tracking-[0.2em] text-emerald-300">Núcleo</span>
          <span className="mt-1 text-sm font-bold leading-tight text-white">Un cliente<br />Una caja</span>
        </div>

        {MODULES.map((module) => {
          const point = positions.get(module.id)!;
          const isSelected = module.id === selectedId;
          const isLinked = selected.connectsTo.includes(module.id);
          const Icon = module.icon;
          return (
            <button
              key={module.id}
              type="button"
              onClick={() => setSelectedId(module.id)}
              onMouseEnter={() => setSelectedId(module.id)}
              style={{ left: `${point.x}%`, top: `${point.y}%` }}
              className={cx(
                "group absolute flex w-24 -translate-x-1/2 -translate-y-1/2 select-none flex-col items-center gap-1.5 text-center transition-all duration-300",
                !isSelected && !isLinked && "opacity-60 hover:opacity-100"
              )}
            >
              <span
                className={cx(
                  "flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br text-white shadow-lg transition-transform duration-300",
                  module.tone,
                  isSelected ? "scale-125 ring-4 ring-white/20" : "group-hover:scale-110"
                )}
              >
                <Icon className="h-5 w-5" />
              </span>
              <span className={cx("text-[11px] font-semibold leading-tight", isSelected ? "text-white" : "text-slate-300")}>{module.name}</span>
            </button>
          );
        })}
      </div>

      <div className="flex flex-wrap gap-2 md:hidden">
        {MODULES.map((module) => (
          <button
            key={module.id}
            type="button"
            onClick={() => setSelectedId(module.id)}
            className={cx(
              "rounded-full border px-3 py-1.5 text-xs font-semibold transition",
              module.id === selectedId ? "border-emerald-400 bg-emerald-400/15 text-white" : "border-white/10 text-slate-400"
            )}
          >
            {module.name}
          </button>
        ))}
      </div>

      <div className="rounded-3xl border border-white/10 bg-white/[0.03] p-6 sm:p-8">
        <div className="flex items-center gap-3">
          <span className={cx("flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br text-white", selected.tone)}>
            <selected.icon className="h-5 w-5" />
          </span>
          <div>
            <p className="text-lg font-bold text-white">{selected.name}</p>
            <p className="text-sm text-slate-400">
              Se conecta con {selected.connectsTo.length}{" "}
              {selected.connectsTo.length === 1 ? "módulo" : "módulos"}
            </p>
          </div>
        </div>
        <ul className="mt-6 space-y-3">
          {selected.connectsTo.map((targetId) => {
            const target = MODULES.find((module) => module.id === targetId)!;
            return (
              <li key={targetId} className="flex gap-3 rounded-xl bg-white/[0.04] p-3">
                <ArrowRightIcon className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
                <p className="text-sm text-slate-300">
                  <span className="font-semibold text-white">{target.name}: </span>
                  {selected.links[targetId]}
                </p>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}
