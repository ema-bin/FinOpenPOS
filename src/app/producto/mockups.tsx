import { CameraIcon, CheckIcon, Loader2Icon, SparklesIcon, TrophyIcon } from "lucide-react";
import type { ReactNode } from "react";

function cx(...classes: Array<string | false | null | undefined>) {
  return classes.filter(Boolean).join(" ");
}

export function BrowserFrame({ title, children, className }: { title: string; children: ReactNode; className?: string }) {
  return (
    <div className={cx("overflow-hidden rounded-2xl border border-white/10 bg-slate-900/90 shadow-2xl shadow-black/40 backdrop-blur", className)}>
      <div className="flex items-center gap-2 border-b border-white/10 px-4 py-2.5">
        <span className="h-2.5 w-2.5 rounded-full bg-rose-400/80" />
        <span className="h-2.5 w-2.5 rounded-full bg-amber-400/80" />
        <span className="h-2.5 w-2.5 rounded-full bg-emerald-400/80" />
        <span className="ml-3 truncate rounded-md bg-white/5 px-3 py-0.5 text-[11px] text-slate-400">{title}</span>
      </div>
      <div className="p-4 text-slate-200">{children}</div>
    </div>
  );
}

const SLOT_STYLES = {
  paid: "bg-emerald-500/80 text-emerald-950",
  pending: "bg-amber-400/80 text-amber-950",
  class: "bg-sky-500/80 text-sky-950",
  tournament: "bg-orange-500/80 text-orange-950",
  free: "border border-dashed border-white/15 text-slate-500",
} as const;

type Slot = keyof typeof SLOT_STYLES;

const GRID: Array<{ court: string; slots: Array<[Slot, string]> }> = [
  { court: "Cancha 1", slots: [["class", "Clase · Profe Juan"], ["paid", "4/4 pagos"], ["paid", "Fijo · Martes"], ["pending", "2/4 pagos"]] },
  { court: "Cancha 2", slots: [["free", "Libre"], ["paid", "Pack · 3 créditos"], ["tournament", "Torneo · 4ta"], ["tournament", "Torneo · 4ta"]] },
  { court: "Cancha 3", slots: [["paid", "4/4 pagos"], ["free", "Libre"], ["class", "Clase · Profe Sol"], ["paid", "QR Mercado Pago"]] },
];

export function CourtGridMockup() {
  return (
    <BrowserFrame title="Turnos · Sábado">
      <div className="mb-3 grid grid-cols-[72px_repeat(4,1fr)] gap-1.5 text-[10px] font-medium text-slate-400">
        <span />
        {["18:00", "19:30", "21:00", "22:30"].map((time) => (
          <span key={time} className="text-center">{time}</span>
        ))}
      </div>
      <div className="space-y-1.5">
        {GRID.map((row) => (
          <div key={row.court} className="grid grid-cols-[72px_repeat(4,1fr)] gap-1.5">
            <span className="self-center text-[11px] font-semibold text-slate-300">{row.court}</span>
            {row.slots.map(([kind, label], index) => (
              <span key={index} className={cx("truncate rounded-md px-1.5 py-2 text-center text-[10px] font-semibold", SLOT_STYLES[kind])}>
                {label}
              </span>
            ))}
          </div>
        ))}
      </div>
      <div className="mt-4 flex flex-wrap gap-3 text-[10px] text-slate-400">
        <Legend color="bg-emerald-500" label="Cobrado" />
        <Legend color="bg-amber-400" label="Pago parcial" />
        <Legend color="bg-sky-500" label="Clase" />
        <Legend color="bg-orange-500" label="Torneo" />
      </div>
    </BrowserFrame>
  );
}

function Legend({ color, label }: { color: string; label: string }) {
  return (
    <span className="flex items-center gap-1.5">
      <span className={cx("h-2 w-2 rounded-full", color)} />
      {label}
    </span>
  );
}

export function WhatsAppBubble({ lines, time = "18:42", media }: { lines: string[]; time?: string; media?: ReactNode }) {
  return (
    <div className="w-64 rounded-2xl rounded-tr-sm bg-[#005c4b] p-3 text-[12px] leading-relaxed text-emerald-50 shadow-xl shadow-black/30">
      {media && <div className="mb-2 overflow-hidden rounded-lg">{media}</div>}
      {lines.map((line, index) => (
        <p key={index} className={line === "" ? "h-2" : undefined}>
          {line.split(/(\*[^*]+\*)/).map((part, partIndex) =>
            part.startsWith("*") && part.endsWith("*") ? <strong key={partIndex}>{part.slice(1, -1)}</strong> : part
          )}
        </p>
      ))}
      <p className="mt-1 text-right text-[10px] text-emerald-200/70">{time} ✓✓</p>
    </div>
  );
}

export function DashboardMockup() {
  const bars = [38, 52, 44, 70, 58, 86, 74];
  return (
    <BrowserFrame title="Dashboard · Hoy">
      <div className="grid grid-cols-3 gap-2">
        {[
          { label: "Ventas de hoy", value: "$ 482.300", tone: "text-emerald-300" },
          { label: "Turnos jugados", value: "37", tone: "text-sky-300" },
          { label: "Por cobrar", value: "$ 21.000", tone: "text-amber-300" },
        ].map((kpi) => (
          <div key={kpi.label} className="rounded-xl bg-white/5 p-3">
            <p className="text-[10px] text-slate-400">{kpi.label}</p>
            <p className={cx("mt-1 text-base font-bold", kpi.tone)}>{kpi.value}</p>
          </div>
        ))}
      </div>
      <div className="mt-3 rounded-xl bg-white/5 p-3">
        <div className="mb-2 flex items-center justify-between text-[10px] text-slate-400">
          <span>Ingresos de la semana</span>
          <span className="rounded bg-emerald-500/20 px-1.5 py-0.5 text-emerald-300">+18%</span>
        </div>
        <div className="flex h-20 items-end gap-2">
          {bars.map((height, index) => (
            <div key={index} className="flex-1 rounded-t-md bg-gradient-to-t from-emerald-600 to-emerald-300" style={{ height: `${height}%` }} />
          ))}
        </div>
      </div>
    </BrowserFrame>
  );
}

export function SchedulerMockup() {
  return (
    <BrowserFrame title="Torneo Apertura · Generando horarios">
      <div className="rounded-xl bg-white/5 p-3">
        <div className="flex items-center gap-2 text-[11px] text-slate-300">
          <Loader2Icon className="h-3.5 w-3.5 animate-spin text-orange-300" />
          Evaluando combinaciones de horarios…
          <span className="ml-auto font-semibold text-orange-300">87%</span>
        </div>
        <div className="mt-2 h-2 overflow-hidden rounded-full bg-white/10">
          <div className="h-full w-[87%] rounded-full bg-gradient-to-r from-orange-500 to-amber-300" />
        </div>
        <ul className="mt-3 space-y-1 text-[10px] text-slate-400">
          {["48 parejas en 12 zonas", "Restricciones horarias respetadas: 100%", "Descanso mínimo entre partidos: OK", "Canchas libres usadas: 3 de 3"].map((item) => (
            <li key={item} className="flex items-center gap-1.5">
              <CheckIcon className="h-3 w-3 text-emerald-400" />
              {item}
            </li>
          ))}
        </ul>
      </div>
      <BracketMockup />
    </BrowserFrame>
  );
}

function BracketMatch({ a, b, winner, highlight }: { a: string; b: string; winner: 0 | 1; highlight?: boolean }) {
  return (
    <div className={cx("w-full rounded-lg border text-[10px]", highlight ? "border-orange-400/60 bg-orange-500/10" : "border-white/10 bg-white/5")}>
      {[a, b].map((team, index) => (
        <div key={team} className={cx("flex items-center justify-between px-2 py-1", index === 0 && "border-b border-white/10", winner === index ? "font-semibold text-white" : "text-slate-500")}>
          <span className="truncate">{team}</span>
          {winner === index && <span className="text-emerald-300">6-4 6-3</span>}
        </div>
      ))}
    </div>
  );
}

export function BracketMockup() {
  return (
    <div className="mt-3 grid grid-cols-3 items-center gap-2">
      <div className="space-y-2">
        <BracketMatch a="1A Pérez / Gómez" b="2B Ruiz / Díaz" winner={0} />
        <BracketMatch a="1B Sosa / Paz" b="2A Luna / Vera" winner={1} />
      </div>
      <BracketMatch a="Pérez / Gómez" b="Luna / Vera" winner={0} highlight />
      <div className="flex flex-col items-center gap-1 text-center">
        <TrophyIcon className="h-7 w-7 text-amber-300" />
        <span className="text-[10px] font-semibold text-amber-200">Campeones</span>
        <span className="text-[10px] text-slate-400">Pérez / Gómez</span>
      </div>
    </div>
  );
}

export function ClosureMockup() {
  const methods = [
    { name: "Efectivo", amount: "$ 184.500", width: "w-[72%]", color: "bg-emerald-400" },
    { name: "Mercado Pago QR", amount: "$ 151.200", width: "w-[60%]", color: "bg-sky-400" },
    { name: "Transferencia", amount: "$ 98.600", width: "w-[40%]", color: "bg-violet-400" },
    { name: "Créditos de pack", amount: "12 turnos", width: "w-[25%]", color: "bg-lime-400" },
  ];
  return (
    <BrowserFrame title="Cierre de caja · Automático 06:00">
      <div className="flex items-baseline justify-between">
        <p className="text-[11px] text-slate-400">Total del día</p>
        <p className="text-xl font-bold text-white">$ 434.300</p>
      </div>
      <div className="mt-3 space-y-2">
        {methods.map((method) => (
          <div key={method.name}>
            <div className="flex justify-between text-[10px] text-slate-300">
              <span>{method.name}</span>
              <span className="font-semibold">{method.amount}</span>
            </div>
            <div className="mt-1 h-1.5 rounded-full bg-white/10">
              <div className={cx("h-full rounded-full", method.width, method.color)} />
            </div>
          </div>
        ))}
      </div>
      <div className="mt-4 rounded-xl border border-sky-400/20 bg-sky-500/5 p-3">
        <p className="mb-2 text-[10px] font-semibold uppercase tracking-wide text-sky-300">Conciliación Mercado Pago</p>
        {[
          { mp: "$ 12.000 · 19:31", app: "Cancha 2 · García", ok: true },
          { mp: "$ 45.000 · 20:05", app: "Pack 10 turnos · Ríos", ok: true },
          { mp: "$ 12.000 · 21:14", app: "2 turnos posibles", ok: false },
        ].map((row) => (
          <div key={row.mp} className="flex items-center justify-between gap-2 py-1 text-[10px]">
            <span className="text-slate-300">{row.mp}</span>
            <span className="text-slate-500">→</span>
            <span className={cx("truncate", row.ok ? "text-emerald-300" : "text-amber-300")}>{row.app}</span>
            <span className={cx("rounded px-1.5 py-0.5 font-semibold", row.ok ? "bg-emerald-500/20 text-emerald-300" : "bg-amber-500/20 text-amber-300")}>
              {row.ok ? "OK" : "Revisar"}
            </span>
          </div>
        ))}
      </div>
    </BrowserFrame>
  );
}

export function TvMockup() {
  return (
    <div className="mx-auto w-full max-w-md">
      <div className="rounded-2xl border-[6px] border-slate-800 bg-slate-950 p-1 shadow-2xl shadow-fuchsia-900/30">
        <div className="relative aspect-video overflow-hidden rounded-lg bg-gradient-to-br from-fuchsia-600 via-rose-500 to-orange-400 p-5">
          <div className="absolute -right-8 -top-8 h-40 w-40 rounded-full bg-white/15 blur-2xl" />
          <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-white/80">Promo de la semana</p>
          <p className="mt-2 text-2xl font-black leading-tight text-white">2x1 en bebidas<br />después de las 22 hs</p>
          <p className="mt-3 inline-block rounded-full bg-black/25 px-3 py-1 text-[10px] font-semibold text-white">Válido hasta el domingo</p>
          <div className="absolute bottom-3 left-5 right-5 flex gap-1">
            {[true, false, false, false].map((active, index) => (
              <span key={index} className={cx("h-1 flex-1 rounded-full", active ? "bg-white" : "bg-white/30")} />
            ))}
          </div>
        </div>
      </div>
      <div className="mx-auto h-4 w-24 bg-slate-800" />
      <div className="mx-auto h-1.5 w-40 rounded-full bg-slate-800" />
    </div>
  );
}

export function StoryMockup() {
  const rows = [
    ["1", "Pérez / Gómez", "3", "6"],
    ["2", "Luna / Vera", "2", "4"],
    ["3", "Ruiz / Díaz", "1", "2"],
    ["4", "Sosa / Paz", "0", "0"],
  ];
  return (
    <div className="w-44 rounded-[2rem] border-[5px] border-slate-800 bg-slate-950 p-1 shadow-2xl shadow-black/50">
      <div className="flex aspect-[9/16] flex-col overflow-hidden rounded-[1.5rem] bg-gradient-to-b from-emerald-700 via-emerald-900 to-slate-950 p-3">
        <p className="text-center text-[8px] font-semibold uppercase tracking-[0.2em] text-emerald-200">Torneo Apertura</p>
        <p className="text-center text-sm font-black text-white">Zona A · 4ta</p>
        <div className="mt-3 space-y-1">
          {rows.map(([pos, team, won, points]) => (
            <div key={pos} className={cx("flex items-center gap-1.5 rounded-md px-1.5 py-1 text-[8px]", pos === "1" ? "bg-amber-400 text-amber-950" : "bg-white/10 text-white")}>
              <span className="font-bold">{pos}</span>
              <span className="flex-1 truncate">{team}</span>
              <span>{won}G</span>
              <span className="font-bold">{points}</span>
            </div>
          ))}
        </div>
        <div className="mt-auto rounded-lg bg-white/90 p-2 text-center">
          <p className="text-[7px] uppercase tracking-widest text-slate-500">Sponsor oficial</p>
          <p className="text-[11px] font-black text-slate-900">TU MARCA AQUÍ</p>
        </div>
      </div>
    </div>
  );
}

export function ClassesMockup() {
  const days = ["Lun", "Mar", "Mié", "Jue", "Vie"];
  const blocks: Record<string, Array<{ label: string; spots: string; full?: boolean }>> = {
    Lun: [{ label: "Inicial 18hs", spots: "1 lugar" }],
    Mar: [{ label: "Avanzado 19hs", spots: "Completa", full: true }, { label: "Kids 17hs", spots: "3 lugares" }],
    Mié: [{ label: "Inicial 18hs", spots: "2 lugares" }],
    Jue: [{ label: "Avanzado 19hs", spots: "Completa", full: true }],
    Vie: [{ label: "Mixto 20hs", spots: "1 lugar" }],
  };
  return (
    <BrowserFrame title="Clases · Semana">
      <div className="grid grid-cols-5 gap-1.5">
        {days.map((day) => (
          <div key={day} className="space-y-1.5">
            <p className="text-center text-[10px] font-semibold text-slate-400">{day}</p>
            {blocks[day].map((block) => (
              <div key={block.label} className={cx("rounded-md p-1.5 text-[9px]", block.full ? "bg-sky-500/30 text-sky-100" : "bg-sky-500/10 text-sky-200")}>
                <p className="font-semibold">{block.label}</p>
                <p className={block.full ? "text-sky-300" : "text-emerald-300"}>{block.spots}</p>
              </div>
            ))}
          </div>
        ))}
      </div>
      <div className="mt-4 rounded-xl bg-white/5 p-3">
        <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">Cuotas del mes · reparto automático</p>
        <div className="mt-2 flex h-3 overflow-hidden rounded-full">
          <div className="w-[60%] bg-sky-400" />
          <div className="w-[30%] bg-emerald-400" />
          <div className="w-[10%] bg-violet-400" />
        </div>
        <div className="mt-2 flex justify-between text-[10px] text-slate-300">
          <span>Profesores</span>
          <span>Canchas</span>
          <span>Club</span>
        </div>
      </div>
    </BrowserFrame>
  );
}

const CLUB_MODULES: Array<[string, boolean]> = [
  ["Reservas", true],
  ["Clases", true],
  ["Torneos", true],
  ["Packs de turnos", false],
  ["Cantina", true],
];

const CLUB_ROLES: Array<[string, string]> = [
  ["Dueño", "Acceso total"],
  ["Encargado", "Caja, turnos y torneos"],
  ["Cajero", "Ventas y turnos"],
  ["Profe", "Solo clases"],
];

function Toggle({ on }: { on: boolean }) {
  return (
    <span className={cx("flex h-4 w-7 items-center rounded-full p-0.5 transition", on ? "justify-end bg-emerald-400" : "justify-start bg-white/15")}>
      <span className="h-3 w-3 rounded-full bg-white shadow" />
    </span>
  );
}

export function ClubSettingsMockup() {
  return (
    <BrowserFrame title="Configuración del club">
      <div className="flex items-center gap-3 rounded-xl bg-white/5 p-3">
        <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-500 to-orange-500 text-sm font-black text-white">TC</span>
        <div className="flex-1">
          <p className="text-[12px] font-semibold text-white">Tu Club de Pádel</p>
          <p className="text-[10px] text-slate-400">America/Argentina/Buenos_Aires · día comercial desde las 06:00</p>
        </div>
        <div className="flex gap-1">
          {["bg-emerald-500", "bg-orange-500", "bg-white"].map((color) => (
            <span key={color} className={cx("h-5 w-5 rounded-full ring-2 ring-slate-900", color)} />
          ))}
        </div>
      </div>
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <div className="rounded-xl bg-white/5 p-3">
          <p className="mb-2 text-[10px] font-semibold uppercase tracking-wide text-slate-400">Módulos</p>
          <ul className="space-y-2">
            {CLUB_MODULES.map(([name, on]) => (
              <li key={name} className="flex items-center justify-between text-[11px]">
                <span className={on ? "text-white" : "text-slate-500"}>{name}</span>
                <Toggle on={on} />
              </li>
            ))}
          </ul>
        </div>
        <div className="rounded-xl bg-white/5 p-3">
          <p className="mb-2 text-[10px] font-semibold uppercase tracking-wide text-slate-400">Roles</p>
          <ul className="space-y-2">
            {CLUB_ROLES.map(([role, scope]) => (
              <li key={role} className="text-[11px]">
                <span className="font-semibold text-white">{role}</span>
                <span className="block text-[10px] text-slate-400">{scope}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </BrowserFrame>
  );
}

const SPONSORS = [
  { name: "Kiosco 24", tone: "bg-amber-400 text-amber-950" },
  { name: "Gym Pro", tone: "bg-sky-500 text-white" },
  { name: "Ferre Sur", tone: "bg-rose-500 text-white" },
  { name: "Café Set", tone: "bg-orange-300 text-orange-950" },
  { name: "Óptica Ver", tone: "bg-violet-500 text-white" },
  { name: "AgroMax", tone: "bg-lime-400 text-lime-950" },
  { name: "Seguros 1", tone: "bg-slate-200 text-slate-900" },
  { name: "Pizza Ya", tone: "bg-red-500 text-white" },
  { name: "Moto Sport", tone: "bg-teal-400 text-teal-950" },
  { name: "Inmo Pampa", tone: "bg-indigo-400 text-white" },
  { name: "Farma+", tone: "bg-emerald-400 text-emerald-950" },
  { name: "Bici Club", tone: "bg-yellow-300 text-yellow-950" },
];

function SponsorRow({ from, size = "sm" }: { from: number; size?: "xs" | "sm" }) {
  return (
    <div className="grid grid-cols-4 gap-1">
      {SPONSORS.slice(from, from + 4).map((sponsor) => (
        <span
          key={sponsor.name}
          className={cx(
            "flex items-center justify-center truncate rounded font-black uppercase tracking-tight",
            size === "xs" ? "h-4 px-0.5 text-[5px]" : "h-6 px-1 text-[7px]",
            sponsor.tone
          )}
        >
          {sponsor.name}
        </span>
      ))}
    </div>
  );
}

export function ScheduleFlyerMockup() {
  const matches = [
    ["18:00", "C1", "Pérez / Gómez", "Luna / Vera"],
    ["18:00", "C2", "Ruiz / Díaz", "Sosa / Paz"],
    ["19:30", "C1", "Pérez / Gómez", "Ruiz / Díaz"],
    ["19:30", "C2", "Luna / Vera", "Sosa / Paz"],
    ["21:00", "C1", "Pérez / Gómez", "Sosa / Paz"],
  ];
  return (
    <div className="w-56 rounded-[2rem] border-[5px] border-slate-800 bg-slate-950 p-1 shadow-2xl shadow-black/50">
      <div className="flex aspect-[9/16] flex-col gap-2 overflow-hidden rounded-[1.5rem] bg-gradient-to-b from-orange-600 via-orange-800 to-slate-950 p-2.5">
        <SponsorRow from={0} />
        <div className="text-center">
          <p className="text-[7px] font-semibold uppercase tracking-[0.2em] text-orange-100">Torneo Apertura · 4ta</p>
          <p className="text-[13px] font-black leading-tight text-white">Horarios del sábado</p>
        </div>
        <div className="flex-1 space-y-1">
          {matches.map(([time, court, a, b], index) => (
            <div key={index} className="rounded-md bg-black/25 px-1.5 py-1 text-[7px] text-white">
              <div className="flex justify-between font-bold text-orange-200">
                <span>{time}</span>
                <span>{court}</span>
              </div>
              <p className="truncate">{a} <span className="text-white/50">vs</span> {b}</p>
            </div>
          ))}
        </div>
        <SponsorRow from={4} />
      </div>
    </div>
  );
}

export function MatchResultMockup() {
  return (
    <div className="w-full max-w-md overflow-hidden rounded-2xl border border-white/10 shadow-2xl shadow-black/50">
      <div className="relative aspect-video bg-[radial-gradient(circle_at_30%_40%,#3b82f6_0%,#1e3a8a_45%,#0f172a_100%)] p-2.5">
        <div className="absolute inset-x-0 top-1/2 h-px bg-white/30" />
        <div className="absolute left-1/2 top-[20%] h-[60%] w-px bg-white/20" />
        <div className="absolute inset-0 flex items-center justify-center gap-1.5 text-[10px] font-semibold uppercase tracking-widest text-white/40">
          <CameraIcon className="h-4 w-4" />
          Foto del partido
        </div>
        <div className="relative space-y-1">
          <SponsorRow from={0} />
          <SponsorRow from={4} />
        </div>
        <div className="absolute inset-x-2.5 bottom-2.5 space-y-1">
          <SponsorRow from={8} />
          <div className="flex items-center justify-between rounded-lg bg-white/95 px-2 py-1.5 text-slate-900">
            <div className="text-[8px] leading-tight">
              <p className="font-black">Pérez / Gómez</p>
              <p className="text-slate-500">Luna / Vera</p>
            </div>
            <p className="text-[11px] font-black tabular-nums">6-4 · 6-3</p>
          </div>
        </div>
      </div>
    </div>
  );
}

const INVITES: Array<{ name: string; status: "pending" | "invited" }> = [
  { name: "Martín Ríos", status: "pending" },
  { name: "Lucas Ferreyra", status: "pending" },
  { name: "Tomás Acosta", status: "invited" },
  { name: "Nicolás Paz", status: "pending" },
  { name: "Franco Medina", status: "invited" },
];

export function InvitationsMockup() {
  return (
    <BrowserFrame title="Torneo Apertura · Invitaciones">
      <div className="grid grid-cols-3 gap-2 text-center">
        {[
          { value: "18", label: "Por invitar", tone: "text-amber-300" },
          { value: "9", label: "Invitados", tone: "text-sky-300" },
          { value: "24", label: "Ya inscriptos", tone: "text-emerald-300" },
        ].map((stat) => (
          <div key={stat.label} className="rounded-xl bg-white/5 p-2">
            <p className={cx("text-lg font-bold", stat.tone)}>{stat.value}</p>
            <p className="text-[10px] text-slate-400">{stat.label}</p>
          </div>
        ))}
      </div>
      <div className="mt-3 flex items-center justify-between text-[10px] text-slate-400">
        <span>Jugadores de <span className="font-semibold text-white">4ta</span> que todavía no se anotaron</span>
        <span className="flex items-center gap-1.5">
          Ocultar invitados
          <span className="flex h-3.5 w-6 items-center justify-end rounded-full bg-emerald-400 p-0.5">
            <span className="h-2.5 w-2.5 rounded-full bg-white" />
          </span>
        </span>
      </div>
      <ul className="mt-2 divide-y divide-white/5 rounded-xl bg-white/5">
        {INVITES.map((invite) => (
          <li key={invite.name} className="flex items-center gap-2 px-3 py-2 text-[11px]">
            <span className={cx("h-3.5 w-3.5 rounded border", invite.status === "invited" ? "border-emerald-400 bg-emerald-400" : "border-white/30")} />
            <span className={cx("flex-1", invite.status === "invited" ? "text-slate-500" : "text-white")}>{invite.name}</span>
            <span className="rounded bg-white/10 px-1.5 py-0.5 text-[9px] text-slate-300">4ta</span>
            {invite.status === "invited" ? (
              <span className="w-16 text-right text-[10px] text-emerald-300">Invitado ✓</span>
            ) : (
              <span className="w-16 rounded-md bg-[#25d366] py-1 text-center text-[10px] font-bold text-emerald-950">Enviar</span>
            )}
          </li>
        ))}
      </ul>
    </BrowserFrame>
  );
}

export function FlyerThumb() {
  return (
    <div className="flex aspect-video flex-col justify-between bg-gradient-to-br from-orange-500 via-rose-500 to-fuchsia-600 p-3 text-white">
      <p className="text-[9px] font-semibold uppercase tracking-[0.2em] text-white/80">Torneo Apertura</p>
      <div>
        <p className="text-lg font-black leading-none">4ta y 6ta</p>
        <p className="mt-1 text-[10px] font-semibold">Sábado 12 y domingo 13 · Cupos limitados</p>
      </div>
    </div>
  );
}

export function SignageScheduleMockup() {
  const rows = [
    { time: "08 – 12", name: "Desayunos y cafetería", active: false },
    { time: "12 – 19", name: "Clases y packs de turnos", active: false },
    { time: "19 – 00", name: "Promos de bebidas", active: true },
  ];
  return (
    <div className="mx-auto mt-6 w-full max-w-md rounded-2xl border border-white/10 bg-slate-900/80 p-3">
      <p className="mb-2 text-[10px] font-semibold uppercase tracking-wide text-slate-400">TV Bar · Programación de hoy</p>
      <ul className="space-y-1.5">
        {rows.map((row) => (
          <li key={row.time} className={cx("flex items-center gap-3 rounded-lg px-3 py-2 text-[11px]", row.active ? "bg-fuchsia-500/15 text-white" : "bg-white/5 text-slate-400")}>
            <span className="w-12 font-mono">{row.time}</span>
            <span className="flex-1">{row.name}</span>
            {row.active && <span className="rounded bg-fuchsia-500 px-1.5 py-0.5 text-[9px] font-bold text-white">EN VIVO</span>}
          </li>
        ))}
      </ul>
    </div>
  );
}

export function SparkBadge({ children }: { children: ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/30 bg-emerald-400/10 px-3 py-1 text-xs font-semibold text-emerald-300">
      <SparklesIcon className="h-3.5 w-3.5" />
      {children}
    </span>
  );
}
