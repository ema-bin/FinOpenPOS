"use client";

import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { ArrowRightIcon, CheckIcon, ClipboardCheckIcon, Loader2Icon, UserIcon, ZapIcon } from "lucide-react";
import { cx } from "./mockups";

type FlowMode = "auto" | "confirm";
type Actor = "system" | "you";

type Flow = {
  id: string;
  title: string;
  mode: FlowMode;
  trigger: string;
  steps: Array<{ label: string; actor: Actor; visual: ReactNode }>;
};

const MODES: Record<FlowMode, { label: string; body: string; icon: typeof ZapIcon }> = {
  auto: { label: "Automático", body: "Corre solo, sin que nadie tenga que acordarse.", icon: ZapIcon },
  confirm: { label: "Con tu confirmación", body: "El sistema hace el trabajo pesado; la decisión es tuya.", icon: ClipboardCheckIcon },
};

function Rows({ rows }: { rows: Array<[string, string, string?]> }) {
  return (
    <ul className="w-full space-y-1">
      {rows.map(([left, right, tone]) => (
        <li key={left} className="flex items-center justify-between gap-2 rounded-md bg-white/[0.05] px-2 py-1 text-[11px]">
          <span className="truncate text-cc-text">{left}</span>
          <span className={cx("shrink-0 font-semibold tabular-nums", tone ?? "text-cc-muted")}>{right}</span>
        </li>
      ))}
    </ul>
  );
}

function Done({ title, detail }: { title: string; detail: string }) {
  return (
    <div className="flex flex-col items-center text-center">
      <span className="flex h-9 w-9 items-center justify-center rounded-full bg-cc-lime text-cc-ink">
        <CheckIcon className="h-5 w-5" aria-hidden />
      </span>
      <p className="mt-2 text-xs font-semibold text-cc-text">{title}</p>
      <p className="text-[11px] text-cc-muted">{detail}</p>
    </div>
  );
}

function Working({ label, value }: { label: string; value: number }) {
  return (
    <div className="w-full">
      <div className="flex items-center gap-2 text-[11px] text-cc-text">
        <Loader2Icon className="h-3.5 w-3.5 animate-spin text-cc-lime motion-reduce:animate-none" aria-hidden />
        {label}
        <span className="ml-auto font-semibold tabular-nums text-cc-lime">{value}%</span>
      </div>
      <div className="mt-2 h-1.5 rounded-full bg-white/[0.08]">
        <div className="h-full rounded-full bg-cc-lime" style={{ width: `${value}%` }} />
      </div>
    </div>
  );
}

function Action({ label, note }: { label: string; note?: string }) {
  return (
    <div className="flex flex-col items-center gap-2 text-center">
      <span className="rounded-lg bg-cc-lime px-3 py-1.5 text-xs font-bold text-cc-ink">{label}</span>
      {note && <span className="text-[11px] text-cc-muted">{note}</span>}
    </div>
  );
}

function FixedWeek() {
  const cells = ["f", "f", "", "f", "", "f", "", "f", "f", "", "", "f", "f", "", "f"];
  return (
    <div className="grid w-full grid-cols-5 gap-1">
      {cells.map((cell, index) => (
        <span key={index} className={cx("h-5 rounded text-center text-[9px] font-bold leading-5", cell ? "bg-cc-lime text-cc-ink" : "border border-dashed border-white/15")}>
          {cell ? "Fijo" : ""}
        </span>
      ))}
    </div>
  );
}

function Bars({ rows }: { rows: Array<[string, number]> }) {
  return (
    <div className="w-full space-y-1.5">
      {rows.map(([label, width]) => (
        <div key={label}>
          <p className="text-[11px] text-cc-muted">{label}</p>
          <div className="mt-0.5 h-1.5 rounded-full bg-white/[0.08]">
            <div className="h-full rounded-full bg-cc-lime" style={{ width: `${width}%` }} />
          </div>
        </div>
      ))}
    </div>
  );
}

function Screen({ title, badge }: { title: string; badge: string }) {
  return (
    <div className="w-full max-w-[11rem] rounded-lg border-[3px] border-[#1c2533] bg-black p-0.5">
      <div className="relative aspect-video rounded bg-[radial-gradient(circle_at_75%_50%,rgba(185,246,74,0.35),transparent_60%)] p-2">
        <span className="rounded bg-cc-lime px-1 py-0.5 text-[8px] font-bold text-cc-ink">{badge}</span>
        <p className="font-display mt-1 text-[11px] font-bold leading-tight text-cc-text">{title}</p>
      </div>
    </div>
  );
}

function Logos() {
  const tones = ["bg-amber-300", "bg-sky-400", "bg-rose-400", "bg-violet-300", "bg-cc-lime", "bg-teal-300", "bg-orange-200", "bg-slate-200"];
  return (
    <div className="w-24 rounded-lg border-[3px] border-[#1c2533] bg-cc-surface p-1.5">
      <div className="grid grid-cols-4 gap-0.5">
        {tones.slice(0, 4).map((tone) => (
          <span key={tone} className={cx("h-2 rounded-sm", tone)} />
        ))}
      </div>
      <div className="my-1.5 space-y-0.5">
        {[0, 1, 2].map((row) => (
          <span key={row} className="block h-2 rounded-sm bg-white/10" />
        ))}
      </div>
      <div className="grid grid-cols-4 gap-0.5">
        {tones.slice(4).map((tone) => (
          <span key={tone} className={cx("h-2 rounded-sm", tone)} />
        ))}
      </div>
    </div>
  );
}

const FLOWS: Flow[] = [
  {
    id: "fixed",
    title: "Turnos fijos de la semana",
    mode: "auto",
    trigger: "Cada sábado, si lo activás. También podés generarla con un clic.",
    steps: [
      { label: "Toma los turnos fijos y sus excepciones", actor: "system", visual: <Rows rows={[["Mar 19:30 · C2", "Fijo"], ["Jue 21:00 · C1", "Fijo"], ["Vie 18:30 · C3", "Excepción", "text-amber-200"]]} /> },
      { label: "Arma la semana siguiente en la grilla", actor: "system", visual: <FixedWeek /> },
      { label: "Los turnos quedan reservados", actor: "system", visual: <Done title="Semana generada" detail="Sin cargar nada a mano" /> },
    ],
  },
  {
    id: "closure",
    title: "Cierre de caja diario",
    mode: "auto",
    trigger: "Cada mañana, si activás el cierre automático. El mensual se genera con un clic.",
    steps: [
      { label: "Toma las ventas del día anterior", actor: "system", visual: <Rows rows={[["Turnos", "$ 288.000"], ["Cantina", "$ 101.300"], ["Packs", "$ 45.000"]]} /> },
      { label: "Calcula por medio de pago, producto y categoría", actor: "system", visual: <Bars rows={[["Efectivo", 72], ["Mercado Pago QR", 60], ["Transferencia", 40]]} /> },
      { label: "El cierre queda guardado", actor: "system", visual: <Done title="Cierre generado" detail="Listo para consultar" /> },
    ],
  },
  {
    id: "mercadopago",
    title: "Conciliación de Mercado Pago",
    mode: "confirm",
    trigger: "La liquidación se descarga sola todos los días; el cruce lo confirmás vos.",
    steps: [
      { label: "Descarga la liquidación de tu cuenta", actor: "system", visual: <Working label="Liquidación del día" value={100} /> },
      { label: "Propone con qué cobro coincide cada movimiento", actor: "system", visual: <Rows rows={[["$ 12.000 → Cancha 2", "Sugerido", "text-cc-lime"], ["$ 45.000 → Pack 10", "Sugerido", "text-cc-lime"], ["$ 12.000 → ¿?", "Revisar", "text-amber-200"]]} /> },
      { label: "Confirmás y revisás los casos dudosos", actor: "you", visual: <Action label="Confirmar" note="2 sugeridos · 1 a revisar" /> },
    ],
  },
  {
    id: "fixture",
    title: "Fixture del torneo",
    mode: "confirm",
    trigger: "Nada se publica hasta que lo revisás.",
    steps: [
      { label: "Cargás parejas, zonas y restricciones horarias", actor: "you", visual: <Rows rows={[["24 parejas", "6 zonas"], ["Ríos / Paz", "No antes de 19 h"], ["Sosa / Díaz", "Solo sábado"]]} /> },
      { label: "Calcula horarios respetando descansos y canchas libres", actor: "system", visual: <Working label="Buscando combinación" value={87} /> },
      { label: "Revisás la vista previa y publicás", actor: "you", visual: <Action label="Publicar fixture" note="Vista previa lista" /> },
    ],
  },
  {
    id: "fees",
    title: "Cuotas de alumnos",
    mode: "confirm",
    trigger: "Se generan cuando vos lo pedís, a partir de las inscripciones del mes.",
    steps: [
      { label: "Pedís generar las cuotas del mes", actor: "you", visual: <Action label="Generar cuotas" /> },
      { label: "Calcula cada cuota según frecuencia y tarifa del profesor", actor: "system", visual: <Rows rows={[["Lucía M. · 2 x semana", "Prof. Gómez"], ["Tomás A. · 1 x semana", "Prof. Ruiz"], ["Sofía P. · 3 x semana", "Prof. Gómez"]]} /> },
      { label: "Quedan listas, con el reparto calculado", actor: "system", visual: <Bars rows={[["Profesores", 60], ["Canchas", 30], ["Club", 10]]} /> },
    ],
  },
  {
    id: "signage",
    title: "Cartelería programada",
    mode: "auto",
    trigger: "La programás una vez; después cambia sola.",
    steps: [
      { label: "Programás cada pantalla por día y franja", actor: "you", visual: <Rows rows={[["08 – 12", "Cafetería"], ["12 – 19", "Clases y packs"], ["19 – 01", "Promos del bar", "text-cc-lime"]]} /> },
      { label: "A cada hora muestra lo que corresponde", actor: "system", visual: <Screen badge="AL AIRE" title="2x1 en bebidas después de las 22" /> },
      { label: "Si hace falta, ponés otra playlist al aire al instante", actor: "you", visual: <Screen badge="AL AIRE" title="Hoy cerramos a las 23" /> },
    ],
  },
  {
    id: "flyers",
    title: "Fliers con sponsors",
    mode: "confirm",
    trigger: "La pieza se arma sola; la publicás vos.",
    steps: [
      { label: "Elegís horarios, posiciones o un resultado", actor: "you", visual: <Rows rows={[["Horarios del sábado", "8 logos"], ["Posiciones de zona", "8 logos"], ["Resultado con foto", "12 logos"]]} /> },
      { label: "Genera la imagen con los logos de tus sponsors", actor: "system", visual: <Logos /> },
      { label: "La descargás y la publicás", actor: "you", visual: <Action label="Descargar imagen" note="Lista para redes" /> },
    ],
  },
];

function ActorTag({ actor }: { actor: Actor }) {
  return actor === "system" ? (
    <span className="inline-flex items-center gap-1 rounded-full bg-cc-lime/15 px-2 py-0.5 text-[11px] font-semibold text-cc-lime">
      <ZapIcon className="h-3 w-3" aria-hidden />
      Sistema
    </span>
  ) : (
    <span className="inline-flex items-center gap-1 rounded-full bg-white/10 px-2 py-0.5 text-[11px] font-semibold text-cc-text">
      <UserIcon className="h-3 w-3" aria-hidden />
      Vos
    </span>
  );
}

export function AutomationFlows() {
  const [flowId, setFlowId] = useState(FLOWS[0].id);
  const [activeStep, setActiveStep] = useState(0);
  const [animated, setAnimated] = useState(false);
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const baseId = useId();
  const flowIndex = FLOWS.findIndex((item) => item.id === flowId);
  const flow = FLOWS[flowIndex];
  const mode = MODES[flow.mode];

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    setAnimated(true);
    setActiveStep(0);
    const timer = window.setInterval(() => setActiveStep((current) => (current + 1) % 3), 1800);
    return () => window.clearInterval(timer);
  }, [flowId]);

  function select(index: number) {
    setFlowId(FLOWS[index].id);
  }

  function onTabKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
    const delta = event.key === "ArrowDown" || event.key === "ArrowRight" ? 1 : event.key === "ArrowUp" || event.key === "ArrowLeft" ? -1 : 0;
    if (event.key === "Home" || event.key === "End" || delta !== 0) {
      event.preventDefault();
      const index = event.key === "Home" ? 0 : event.key === "End" ? FLOWS.length - 1 : (flowIndex + delta + FLOWS.length) % FLOWS.length;
      select(index);
      tabRefs.current[index]?.focus();
    }
  }

  return (
    <div className="grid items-start gap-6 lg:grid-cols-[0.75fr_1.25fr] lg:gap-10">
      <div role="tablist" aria-label="Procesos" className="-mx-5 flex gap-2 overflow-x-auto px-5 pb-1 sm:mx-0 sm:grid sm:grid-cols-2 sm:overflow-visible sm:px-0 sm:pb-0 lg:grid-cols-1">
        {FLOWS.map((item, index) => {
          const active = item.id === flowId;
          const Icon = MODES[item.mode].icon;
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
              onClick={() => select(index)}
              onKeyDown={onTabKeyDown}
              className={cx(
                "flex min-h-11 shrink-0 items-center justify-between gap-3 rounded-xl border px-4 py-3 text-left transition focus-visible:outline-none focus-visible:ring-inset focus-visible:ring-4 focus-visible:ring-cc-lime/50",
                active ? "border-cc-lime/60 bg-cc-surface" : "border-white/[0.07] hover:border-white/20"
              )}
            >
              <span className="font-semibold text-cc-text">{item.title}</span>
              <span className={cx("flex shrink-0 items-center gap-1 text-[11px] font-semibold", item.mode === "auto" ? "text-cc-lime" : "text-cc-muted")}>
                <Icon className="h-3.5 w-3.5" aria-hidden />
                {MODES[item.mode].label}
              </span>
            </button>
          );
        })}
      </div>

      <div id={`${baseId}-panel`} role="tabpanel" aria-labelledby={`${baseId}-tab-${flow.id}`} className="rounded-[1.75rem] border border-white/[0.08] bg-cc-deep p-5 sm:p-7">
        <div className="flex flex-wrap items-center gap-3">
          <span className={cx("inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold", flow.mode === "auto" ? "bg-cc-lime text-cc-ink" : "bg-white/10 text-cc-text")}>
            <mode.icon className="h-3.5 w-3.5" aria-hidden />
            {mode.label}
          </span>
          <span className="text-sm text-cc-muted">{mode.body}</span>
        </div>
        <h3 className="font-display mt-4 text-2xl font-bold text-cc-text">{flow.title}</h3>
        <p className="mt-1 text-cc-muted">{flow.trigger}</p>
        <ol className="mt-6 grid gap-3 sm:grid-cols-3">
          {flow.steps.map((stepItem, index) => {
            const highlighted = !animated || index === activeStep;
            return (
              <li key={stepItem.label} className="relative">
                <div
                  className={cx(
                    "grid h-full grid-cols-[minmax(0,10rem)_1fr] items-center gap-3 rounded-2xl border p-3 transition duration-500 sm:flex sm:flex-col sm:items-stretch sm:gap-0",
                    animated && index === activeStep ? "border-cc-lime/60 bg-cc-surface" : "border-white/[0.06] bg-cc-ink"
                  )}
                >
                  <div className={cx("flex h-28 items-center justify-center rounded-xl bg-cc-deep p-2.5 transition-opacity duration-500 sm:h-32 sm:p-3", highlighted ? "opacity-100" : "opacity-60")}>
                    {stepItem.visual}
                  </div>
                  <div>
                    <div className="flex items-center justify-between gap-2 sm:mt-3">
                      <span className="font-display text-sm font-bold tabular-nums text-cc-muted">{`0${index + 1}`}</span>
                      <ActorTag actor={stepItem.actor} />
                    </div>
                    <p className="mt-1.5 text-sm font-semibold leading-snug text-cc-text">{stepItem.label}</p>
                  </div>
                </div>
                {index < 2 && (
                  <span className="absolute -right-3 top-16 z-10 hidden h-6 w-6 items-center justify-center rounded-full border border-white/10 bg-cc-deep text-cc-lime sm:flex" aria-hidden>
                    <ArrowRightIcon className="h-3.5 w-3.5" />
                  </span>
                )}
              </li>
            );
          })}
        </ol>
      </div>
    </div>
  );
}
