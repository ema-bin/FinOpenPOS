"use client";

import { useId, useState } from "react";

const money = new Intl.NumberFormat("es-AR", { style: "currency", currency: "ARS", maximumFractionDigits: 0 });
const number = new Intl.NumberFormat("es-AR");

type FieldKey = "courts" | "extraSlots" | "slotPrice" | "days" | "sponsors" | "sponsorFee";

const FIELDS: Array<{ key: FieldKey; label: string; min: number; max: number; step: number; format: (value: number) => string }> = [
  { key: "courts", label: "Canchas", min: 1, max: 30, step: 1, format: (value) => number.format(value) },
  { key: "extraSlots", label: "Turnos adicionales por cancha y por día", min: 0, max: 4, step: 0.5, format: (value) => number.format(value) },
  { key: "slotPrice", label: "Precio por turno", min: 0, max: 100000, step: 1000, format: (value) => money.format(value) },
  { key: "days", label: "Días de actividad por mes", min: 1, max: 31, step: 1, format: (value) => number.format(value) },
  { key: "sponsors", label: "Espacios publicitarios comercializados", min: 0, max: 30, step: 1, format: (value) => number.format(value) },
  { key: "sponsorFee", label: "Abono mensual por sponsor", min: 0, max: 300000, step: 5000, format: (value) => money.format(value) },
];

/**
 * Punto de partida conservador e ilustrativo, no los números de ningún club:
 * 4 canchas, medio turno extra por cancha y por día, 20 días y 2 sponsors.
 * 4 × 0,5 × $15.000 × 20 = $600.000 en turnos; 2 × $20.000 = $40.000 en publicidad.
 */
const EXAMPLE: Record<FieldKey, number> = { courts: 4, extraSlots: 0.5, slotPrice: 15000, days: 20, sponsors: 2, sponsorFee: 20000 };

export function PotentialSimulator() {
  const [values, setValues] = useState(EXAMPLE);
  const baseId = useId();
  const slots = values.courts * values.extraSlots * values.slotPrice * values.days;
  const ads = values.sponsors * values.sponsorFee;
  const total = slots + ads;
  const slotsShare = total > 0 ? (slots / total) * 100 : 0;

  return (
    <div className="grid overflow-hidden rounded-[2rem] border border-cc-ink/10 bg-white shadow-[0_30px_80px_-50px_rgba(11,16,24,0.45)] lg:grid-cols-[1.1fr_1fr]">
      <form className="grid gap-x-8 gap-y-6 p-6 sm:grid-cols-2 sm:p-8" onSubmit={(event) => event.preventDefault()} aria-label="Valores de la simulación">
        {FIELDS.map((field) => {
          const id = `${baseId}-${field.key}`;
          const value = values[field.key];
          return (
            <div key={field.key}>
              <div className="flex items-baseline justify-between gap-3">
                <label htmlFor={id} className="min-w-0 text-sm font-semibold leading-snug text-cc-ink">
                  {field.label}
                </label>
                <output htmlFor={id} className="font-display shrink-0 text-lg font-bold tabular-nums text-cc-ink">
                  {field.format(value)}
                </output>
              </div>
              <input
                id={id}
                type="range"
                min={field.min}
                max={field.max}
                step={field.step}
                value={value}
                aria-valuetext={field.format(value)}
                onChange={(event) => setValues((current) => ({ ...current, [field.key]: Number(event.target.value) }))}
                className="mt-3 h-11 w-full cursor-pointer accent-[#4F7A0E]"
              />
            </div>
          );
        })}
        <button
          type="button"
          onClick={() => setValues(EXAMPLE)}
          className="justify-self-start rounded-full border border-cc-ink/15 px-4 py-2 text-sm font-semibold text-cc-slate transition hover:border-cc-ink/40 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-cc-lime-deep/30 sm:col-span-2"
        >
          Volver a los valores de ejemplo
        </button>
      </form>

      <div className="flex flex-col bg-cc-ink p-6 text-cc-text sm:p-8" aria-live="polite">
        <p className="text-xs font-bold uppercase tracking-[0.2em] text-cc-muted">Ingresos brutos potenciales por mes</p>
        <p className="font-display mt-2 text-4xl font-bold tabular-nums text-cc-lime sm:text-5xl">{money.format(total)}</p>

        <div className="mt-6 flex h-3 overflow-hidden rounded-full bg-white/10" aria-hidden>
          <div className="h-full bg-cc-lime transition-all duration-300 motion-reduce:transition-none" style={{ width: `${slotsShare}%` }} />
          <div className="h-full bg-sky-400 transition-all duration-300 motion-reduce:transition-none" style={{ width: `${total > 0 ? 100 - slotsShare : 0}%` }} />
        </div>

        <dl className="mt-6 space-y-5">
          <div>
            <dt className="flex items-center gap-2 text-sm font-semibold">
              <span className="h-2.5 w-2.5 rounded-full bg-cc-lime" aria-hidden />
              Turnos adicionales
            </dt>
            <dd className="mt-1">
              <span className="font-display text-2xl font-bold tabular-nums">{money.format(slots)}</span>
              <span className="mt-0.5 block text-xs text-cc-muted">
                {number.format(values.courts)} canchas × {number.format(values.extraSlots)} turnos × {money.format(values.slotPrice)} × {number.format(values.days)} días
              </span>
            </dd>
          </div>
          <div>
            <dt className="flex items-center gap-2 text-sm font-semibold">
              <span className="h-2.5 w-2.5 rounded-full bg-sky-400" aria-hidden />
              Publicidad
            </dt>
            <dd className="mt-1">
              <span className="font-display text-2xl font-bold tabular-nums">{money.format(ads)}</span>
              <span className="mt-0.5 block text-xs text-cc-muted">
                {number.format(values.sponsors)} espacios × {money.format(values.sponsorFee)} por mes
              </span>
            </dd>
          </div>
        </dl>

        <div className="mt-auto pt-6">
          <p className="border-t border-white/10 pt-5 text-xs leading-relaxed text-cc-muted">
            Simulación ilustrativa con los valores que cargás. No es una proyección garantizada ni una estimación de rentabilidad: no contempla costos,
            impuestos, comisiones ni la demanda real de tu zona.
          </p>
        </div>
      </div>
    </div>
  );
}
