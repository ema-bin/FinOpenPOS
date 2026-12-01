import { AlertTriangleIcon, CameraIcon, CheckIcon, Loader2Icon, SearchIcon, TrophyIcon } from "lucide-react";
import type { ReactNode } from "react";

export function cx(...classes: Array<string | false | null | undefined>) {
  return classes.filter(Boolean).join(" ");
}

export function IllustrativeTag({ className }: { className?: string }) {
  return (
    <span className={cx("rounded-full border border-white/10 bg-white/[0.04] px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-cc-muted", className)}>
      Datos ilustrativos
    </span>
  );
}

/** Ventana de la app. Para lectores de pantalla es una sola imagen con su descripción. */
export function AppFrame({ title, label, children, className }: { title: string; label?: string; children: ReactNode; className?: string }) {
  return (
    <div
      role={label ? "img" : undefined}
      aria-label={label}
      className={cx("overflow-hidden rounded-2xl border border-white/[0.08] bg-cc-deep text-cc-text shadow-[0_30px_80px_-30px_rgba(0,0,0,0.7)]", className)}
    >
      <div className="flex items-center gap-2 border-b border-white/[0.06] bg-cc-surface/60 px-4 py-2.5">
        <span className="h-2 w-2 rounded-full bg-white/15" />
        <span className="h-2 w-2 rounded-full bg-white/15" />
        <span className="h-2 w-2 rounded-full bg-white/15" />
        <span className="ml-2 truncate text-[11px] font-medium text-cc-muted">{title}</span>
        <IllustrativeTag className="ml-auto hidden sm:inline" />
      </div>
      <div className="p-4">{children}</div>
    </div>
  );
}

function Panel({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cx("rounded-xl border border-white/[0.06] bg-cc-surface p-3", className)}>{children}</div>;
}

function PanelTitle({ children, aside }: { children: ReactNode; aside?: ReactNode }) {
  return (
    <div className="mb-2 flex items-center justify-between gap-2">
      <p className="text-[11px] font-semibold uppercase tracking-wider text-cc-muted">{children}</p>
      {aside}
    </div>
  );
}

/* ---------- Grilla de turnos ---------- */

const SLOT_STYLES = {
  paid: "bg-cc-lime text-cc-ink",
  partial: "bg-amber-300 text-amber-950",
  class: "bg-sky-400/90 text-sky-950",
  tournament: "bg-violet-300 text-violet-950",
  free: "border border-dashed border-white/15 text-cc-muted",
} as const;

type SlotKind = keyof typeof SLOT_STYLES;

const GRID: Array<{ court: string; slots: Array<[SlotKind, string]> }> = [
  { court: "Cancha 1", slots: [["class", "Clase"], ["paid", "4/4"], ["paid", "Fijo"], ["partial", "2/4"], ["paid", "4/4"]] },
  { court: "Cancha 2", slots: [["free", "Libre"], ["paid", "Pack"], ["tournament", "Torneo"], ["tournament", "Torneo"], ["paid", "QR"]] },
  { court: "Cancha 3", slots: [["paid", "4/4"], ["free", "Libre"], ["class", "Clase"], ["paid", "Fijo"], ["partial", "3/4"]] },
  { court: "Cancha 4", slots: [["paid", "Fijo"], ["paid", "4/4"], ["free", "Libre"], ["paid", "Pack"], ["paid", "4/4"]] },
];

const GRID_TIMES = ["17:00", "18:30", "20:00", "21:30", "23:00"];

const GRID_SLOTS = GRID.flatMap((row) => row.slots);
const OCCUPIED = GRID_SLOTS.filter(([kind]) => kind !== "free").length;
const PARTIAL = GRID_SLOTS.filter(([kind]) => kind === "partial").length;

export function CourtGrid({ rows = GRID.length, legend = true, size = "md" }: { rows?: number; legend?: boolean; size?: "md" | "lg" }) {
  const large = size === "lg";
  const columns = large ? "grid-cols-[64px_repeat(5,1fr)] sm:grid-cols-[84px_repeat(5,1fr)]" : "grid-cols-[58px_repeat(5,1fr)]";
  return (
    <div>
      <div className={cx("mb-1.5 grid gap-1 font-medium text-cc-muted", columns, large ? "text-[11px] sm:text-xs" : "text-[11px]")}>
        <span />
        {GRID_TIMES.map((time) => (
          <span key={time} className="text-center tabular-nums">{time}</span>
        ))}
      </div>
      <div className={large ? "space-y-1.5" : "space-y-1"}>
        {GRID.slice(0, rows).map((row) => (
          <div key={row.court} className={cx("grid gap-1", large && "sm:gap-1.5", columns)}>
            <span className={cx("self-center font-semibold text-cc-text/85", large ? "text-xs sm:text-sm" : "text-[11px]")}>{row.court}</span>
            {row.slots.map(([kind, text], index) => (
              <span
                key={index}
                className={cx("truncate rounded-md px-1 text-center font-semibold", large ? "py-2 text-[11px] sm:py-2.5 sm:text-xs lg:py-[0.85rem]" : "py-1.5 text-[11px]", SLOT_STYLES[kind])}
              >
                {text}
              </span>
            ))}
          </div>
        ))}
      </div>
      {legend && (
        <div className="mt-3 flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-cc-muted">
          <Legend className="bg-cc-lime" text="Cobrado" />
          <Legend className="bg-amber-300" text="Pago parcial" />
          <Legend className="bg-sky-400" text="Clase" />
          <Legend className="bg-violet-300" text="Torneo" />
        </div>
      )}
    </div>
  );
}

function Legend({ className, text }: { className: string; text: string }) {
  return (
    <span className="flex items-center gap-1.5">
      <span className={cx("h-1.5 w-1.5 rounded-full", className)} />
      {text}
    </span>
  );
}

export function CourtGridMockup() {
  return (
    <AppFrame title="Turnos · Sábado" label="Grilla de turnos ilustrativa con cuatro canchas, turnos cobrados, pagos parciales, clases y partidos de torneo.">
      <CourtGrid />
    </AppFrame>
  );
}

/* ---------- Hero ---------- */

const SALES_BY_METHOD = [
  { name: "Efectivo", amount: "$ 184.500", width: "72%" },
  { name: "Mercado Pago QR", amount: "$ 151.200", width: "60%" },
  { name: "Transferencia", amount: "$ 98.600", width: "40%" },
];

function HeroLabel({ children, aside }: { children: ReactNode; aside?: ReactNode }) {
  return (
    <div className="mb-3 flex items-center justify-between gap-2">
      <p className="text-[11px] font-semibold uppercase tracking-wider text-cc-muted sm:text-xs">{children}</p>
      {aside}
    </div>
  );
}

function SalesCard() {
  return (
    <Panel className="p-4">
      <HeroLabel>Ventas de hoy</HeroLabel>
      <p className="font-display text-2xl font-bold tabular-nums text-cc-text sm:text-3xl">$ 434.300</p>
      <div className="mt-3 space-y-2.5">
        {SALES_BY_METHOD.map((method) => (
          <div key={method.name}>
            <div className="flex justify-between text-xs text-cc-muted">
              <span>{method.name}</span>
              <span className="tabular-nums text-cc-text">{method.amount}</span>
            </div>
            <div className="mt-1 h-1.5 rounded-full bg-white/[0.07]">
              <div className="h-full rounded-full bg-cc-lime" style={{ width: method.width }} />
            </div>
          </div>
        ))}
      </div>
    </Panel>
  );
}

function TournamentCard() {
  return (
    <Panel className="p-4">
      <HeroLabel aside={<span className="rounded bg-violet-300/15 px-1.5 py-0.5 text-[11px] font-semibold text-violet-200">Zonas</span>}>Torneo activo</HeroLabel>
      <p className="text-sm font-semibold text-cc-text">Torneo Apertura · 6ta</p>
      <p className="text-xs text-cc-muted">24 parejas · 6 zonas</p>
      <div className="mt-3 space-y-1.5">
        {[
          ["20:00", "C2", "Ríos / Paz", "Luna / Vera"],
          ["21:30", "C2", "Sosa / Díaz", "Gómez / Ruiz"],
        ].map(([time, court, a, b]) => (
          <div key={time} className="flex items-center gap-2 rounded-md bg-white/[0.04] px-2 py-1.5 text-[11px]">
            <span className="font-semibold tabular-nums text-violet-200">{time}</span>
            <span className="text-cc-muted">{court}</span>
            <span className="truncate text-cc-text">{a} vs {b}</span>
          </div>
        ))}
      </div>
    </Panel>
  );
}

function PendingCard() {
  return (
    <Panel className="p-4 max-sm:hidden">
      <HeroLabel>Pendiente de cobro</HeroLabel>
      <ul className="space-y-1.5 text-[11px]">
        <li className="flex items-center gap-2 rounded-md bg-amber-300/10 px-2 py-1.5 text-amber-100">
          <AlertTriangleIcon className="h-3.5 w-3.5 shrink-0 text-amber-300" />
          {PARTIAL} turnos con pago parcial
        </li>
        <li className="flex items-center justify-between rounded-md bg-white/[0.04] px-2 py-1.5 text-cc-text">
          <span>6 cuentas abiertas</span>
          <span className="tabular-nums text-cc-muted">$ 48.200</span>
        </li>
      </ul>
    </Panel>
  );
}

export function HeroComposition() {
  return (
    <div
      role="img"
      aria-label={`Composición ilustrativa del sistema: grilla de canchas con ${OCCUPIED} de ${GRID_SLOTS.length} turnos ocupados, ventas del día por medio de pago, un torneo activo y los cobros pendientes.`}
      className="relative"
    >
      <div className="overflow-hidden rounded-2xl border border-white/[0.08] bg-cc-deep shadow-[0_40px_120px_-40px_rgba(185,246,74,0.3)] sm:rounded-3xl">
        <div className="flex items-center gap-2 border-b border-white/[0.06] bg-cc-surface/60 px-4 py-3">
          <span className="h-2.5 w-2.5 rounded-full bg-white/15" />
          <span className="h-2.5 w-2.5 rounded-full bg-white/15" />
          <span className="h-2.5 w-2.5 rounded-full bg-white/15" />
          <span className="ml-2 text-xs font-medium text-cc-muted">Tu club · Hoy</span>
          <IllustrativeTag className="ml-auto" />
        </div>
        <div className="grid gap-3 p-3 sm:p-5 lg:grid-cols-[1.6fr_1fr] lg:gap-4">
          <Panel className="flex flex-col justify-between p-4 sm:p-5">
            <HeroLabel
              aside={
                <span className="flex items-center gap-1.5 text-[11px] font-semibold text-cc-lime sm:text-xs">
                  <span className="h-1.5 w-1.5 rounded-full bg-cc-lime" />
                  {OCCUPIED} de {GRID_SLOTS.length} turnos ocupados
                </span>
              }
            >
              Ocupación de canchas
            </HeroLabel>
            <CourtGrid size="lg" />
          </Panel>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-1 lg:gap-4">
            <SalesCard />
            <div className="grid gap-3 sm:max-lg:contents lg:grid-cols-2 lg:gap-4">
              <TournamentCard />
              <PendingCard />
            </div>
          </div>
        </div>
      </div>
      <div className="cc-float absolute -bottom-6 right-6 hidden items-center gap-2.5 rounded-xl border border-white/10 bg-cc-surface px-4 py-3 shadow-2xl md:flex">
        <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-cc-lime text-cc-ink">
          <CheckIcon className="h-4 w-4" />
        </span>
        <span className="text-xs leading-tight">
          <span className="block font-semibold text-cc-text">Cierre de caja del día generado</span>
          <span className="text-cc-muted">Automático, por medio de pago</span>
        </span>
      </div>
    </div>
  );
}

/** Grilla con los turnos libres resaltados y el mensaje que se comparte por WhatsApp. */
export function FreeSlotsMockup() {
  const free = GRID_TIMES.flatMap((time, index) =>
    GRID.filter((row) => row.slots[index][0] === "free").map((row) => `-${time} hs ${row.court}`)
  );
  return (
    <div role="img" aria-label="Grilla ilustrativa con los turnos libres del día y el mensaje con esos turnos listo para compartir por WhatsApp." className="flex flex-col">
      <AppFrame title={`Turnos · Sábado · ${free.length} libres`}>
        <div className="pb-8 sm:pb-10">
          <CourtGrid legend={false} />
        </div>
      </AppFrame>
      <WhatsAppBubble className="relative -mt-6 mr-2 self-end sm:-mt-10" time="16:05" lines={["*TURNOS LIBRES SÁBADO:*", ...free]} />
    </div>
  );
}

/* ---------- WhatsApp ---------- */

export function WhatsAppBubble({ lines, time = "18:42", media, className }: { lines: string[]; time?: string; media?: ReactNode; className?: string }) {
  return (
    <div className={cx("w-64 max-w-full rounded-2xl rounded-tr-sm bg-[#005c4b] p-3 text-[12px] leading-relaxed text-emerald-50 shadow-xl shadow-black/30", className)}>
      {media && <div className="mb-2 overflow-hidden rounded-lg">{media}</div>}
      {lines.map((line, index) => (
        <p key={index} className={line === "" ? "h-2" : undefined}>
          {line.split(/(\*[^*]+\*)/).map((part, partIndex) =>
            part.startsWith("*") && part.endsWith("*") ? <strong key={partIndex}>{part.slice(1, -1)}</strong> : part
          )}
        </p>
      ))}
      <p className="mt-1 text-right text-[11px] text-emerald-200/70">{time} ✓✓</p>
    </div>
  );
}

/* ---------- Torneos ---------- */

function BracketMatch({ a, b, winner, highlight }: { a: string; b: string; winner: 0 | 1; highlight?: boolean }) {
  return (
    <div className={cx("w-full rounded-lg border text-[10px]", highlight ? "border-cc-lime/50 bg-cc-lime/10" : "border-white/[0.07] bg-white/[0.03]")}>
      {[a, b].map((team, index) => (
        <div key={team} className={cx("flex items-center justify-between px-2 py-1", index === 0 && "border-b border-white/[0.07]", winner === index ? "font-semibold text-cc-text" : "text-cc-muted")}>
          <span className="truncate">{team}</span>
          {winner === index && <span className="tabular-nums text-cc-lime">6-4 6-3</span>}
        </div>
      ))}
    </div>
  );
}

export function Bracket() {
  return (
    <div className="grid grid-cols-3 items-center gap-2">
      <div className="space-y-2">
        <BracketMatch a="1A Ríos / Paz" b="2B Sosa / Díaz" winner={0} />
        <BracketMatch a="1B Luna / Vera" b="2A Gómez / Ruiz" winner={0} />
      </div>
      <BracketMatch a="Ríos / Paz" b="Luna / Vera" winner={0} highlight />
      <div className="flex flex-col items-center gap-1 text-center">
        <TrophyIcon className="h-6 w-6 text-cc-lime" />
        <span className="text-[10px] font-semibold text-cc-text">Campeones</span>
        <span className="text-[10px] text-cc-muted">Ríos / Paz</span>
      </div>
    </div>
  );
}

export function TournamentMockup() {
  return (
    <AppFrame title="Torneo Apertura · Horarios" label="Generación ilustrativa del fixture de un torneo con progreso, restricciones respetadas y cuadro de playoffs.">
      <Panel>
        <div className="flex items-center gap-2 text-[11px] text-cc-text/90">
          <Loader2Icon className="h-3.5 w-3.5 animate-spin text-cc-lime motion-reduce:animate-none" />
          Buscando la mejor combinación de horarios
          <span className="ml-auto font-semibold tabular-nums text-cc-lime">87%</span>
        </div>
        <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/[0.07]">
          <div className="h-full w-[87%] rounded-full bg-cc-lime" />
        </div>
        <ul className="mt-3 grid gap-1 text-[10px] text-cc-muted sm:grid-cols-2">
          {["24 parejas en 6 zonas", "Franjas prohibidas respetadas", "Descanso entre partidos", "Solo canchas libres"].map((item) => (
            <li key={item} className="flex items-center gap-1.5">
              <CheckIcon className="h-3 w-3 text-cc-lime" />
              {item}
            </li>
          ))}
        </ul>
      </Panel>
      <div className="mt-3">
        <Bracket />
      </div>
      <p className="mt-3 rounded-lg border border-white/[0.06] px-2.5 py-1.5 text-[10px] text-cc-muted">
        Vista previa: el fixture se publica cuando lo confirmás.
      </p>
    </AppFrame>
  );
}

const INVITES: Array<{ name: string; invited: boolean }> = [
  { name: "Martín Ríos", invited: false },
  { name: "Lucas Ferreyra", invited: false },
  { name: "Tomás Acosta", invited: true },
  { name: "Nicolás Paz", invited: false },
];

export function InvitationsMockup() {
  return (
    <AppFrame title="Torneo Apertura · Invitaciones" label="Lista ilustrativa de jugadores de una categoría que todavía no se inscribieron, con botón para enviar la invitación por WhatsApp.">
      <div className="grid grid-cols-3 gap-2 text-center">
        {[
          ["18", "Por invitar"],
          ["9", "Invitados"],
          ["24", "Inscriptos"],
        ].map(([value, text]) => (
          <Panel key={text} className="p-2">
            <p className="font-display text-base font-bold tabular-nums text-cc-text">{value}</p>
            <p className="text-[10px] text-cc-muted">{text}</p>
          </Panel>
        ))}
      </div>
      <p className="mt-3 text-[11px] text-cc-muted">
        Jugadores de <span className="font-semibold text-cc-text">6ta</span> que todavía no se anotaron
      </p>
      <ul className="mt-2 divide-y divide-white/[0.05] rounded-xl bg-cc-surface">
        {INVITES.map((invite) => (
          <li key={invite.name} className="flex items-center gap-2 px-3 py-2 text-[11px]">
            <span className={cx("flex-1", invite.invited ? "text-cc-muted" : "text-cc-text")}>{invite.name}</span>
            {invite.invited ? (
              <span className="text-cc-lime">Invitado ✓</span>
            ) : (
              <span className="rounded-md bg-[#25d366] px-2 py-0.5 font-bold text-emerald-950">Enviar</span>
            )}
          </li>
        ))}
      </ul>
    </AppFrame>
  );
}

/* ---------- Clases ---------- */

export function ClassesMockup() {
  const days = ["Lun", "Mar", "Mié", "Jue", "Vie"];
  const blocks: Record<string, Array<{ name: string; spots: string; full?: boolean }>> = {
    Lun: [{ name: "Inicial 18h", spots: "1 lugar" }],
    Mar: [{ name: "Avanzado 19h", spots: "Completa", full: true }, { name: "Menores 17h", spots: "3 lugares" }],
    Mié: [{ name: "Inicial 18h", spots: "2 lugares" }],
    Jue: [{ name: "Avanzado 19h", spots: "Completa", full: true }],
    Vie: [{ name: "Mixto 20h", spots: "1 lugar" }],
  };
  return (
    <AppFrame title="Clases · Semana" label="Calendario ilustrativo de clases con cupos libres y el reparto de las cuotas del mes entre profesores, canchas y club.">
      <div className="grid grid-cols-5 gap-1">
        {days.map((day) => (
          <div key={day} className="space-y-1">
            <p className="text-center text-[10px] font-semibold text-cc-muted">{day}</p>
            {blocks[day].map((block) => (
              <div key={block.name} className={cx("rounded-md p-1.5 text-[9px]", block.full ? "bg-sky-400/25 text-sky-100" : "bg-sky-400/10 text-sky-100")}>
                <p className="font-semibold">{block.name}</p>
                <p className={block.full ? "text-sky-300" : "text-cc-lime"}>{block.spots}</p>
              </div>
            ))}
          </div>
        ))}
      </div>
      <Panel className="mt-3">
        <PanelTitle>Cuotas del mes · reparto</PanelTitle>
        <div className="flex h-2 overflow-hidden rounded-full">
          <div className="w-[60%] bg-sky-400" />
          <div className="w-[30%] bg-cc-lime" />
          <div className="w-[10%] bg-violet-300" />
        </div>
        <div className="mt-1.5 flex justify-between text-[10px] text-cc-muted">
          <span>Profesores</span>
          <span>Canchas</span>
          <span>Club</span>
        </div>
      </Panel>
    </AppFrame>
  );
}

/* ---------- Cantina ---------- */

export function QuickSaleMockup() {
  const products = [
    ["Agua 500 ml", "$ 1.800"],
    ["Bebida isotónica", "$ 3.000"],
    ["Tubo de pelotas", "$ 9.500"],
    ["Café", "$ 2.200"],
  ];
  return (
    <AppFrame title="Venta rápida" label="Pantalla ilustrativa de venta rápida de la cantina con productos, total y cuenta abierta a nombre de un cliente.">
      <div className="grid gap-3 sm:grid-cols-[1.2fr_1fr]">
        <div className="grid grid-cols-2 gap-1.5">
          {products.map(([name, price]) => (
            <div key={name} className="rounded-lg border border-white/[0.06] bg-cc-surface p-2">
              <p className="text-[11px] font-semibold text-cc-text">{name}</p>
              <p className="text-[10px] tabular-nums text-cc-muted">{price}</p>
            </div>
          ))}
        </div>
        <Panel>
          <PanelTitle>Cuenta · Lucía M.</PanelTitle>
          {[
            ["2 × Bebida isotónica", "$ 6.000"],
            ["1 × Tubo de pelotas", "$ 9.500"],
          ].map(([item, amount]) => (
            <div key={item} className="flex justify-between py-0.5 text-[10px] text-cc-text/90">
              <span>{item}</span>
              <span className="tabular-nums">{amount}</span>
            </div>
          ))}
          <div className="mt-2 flex justify-between border-t border-white/[0.07] pt-2 text-[11px] font-bold text-cc-text">
            <span>Total</span>
            <span className="tabular-nums">$ 15.500</span>
          </div>
          <div className="mt-2 grid grid-cols-2 gap-1 text-center text-[10px] font-bold">
            <span className="rounded-md bg-cc-lime py-1 text-cc-ink">Cobrar</span>
            <span className="rounded-md border border-white/15 py-1 text-cc-text">Dejar abierta</span>
          </div>
        </Panel>
      </div>
    </AppFrame>
  );
}

/* ---------- Cartelería ---------- */

export function TvScreen() {
  return (
    <div className="mx-auto w-full max-w-sm">
      <div className="rounded-xl border-[5px] border-[#1c2533] bg-black p-0.5">
        <div className="relative aspect-video overflow-hidden rounded-md bg-cc-ink p-4">
          <div className="absolute inset-y-0 right-0 w-1/2 bg-[radial-gradient(circle_at_70%_50%,rgba(185,246,74,0.35),transparent_65%)]" />
          <p className="relative text-[10px] font-semibold uppercase tracking-[0.2em] text-cc-lime">Promo de la semana</p>
          <p className="font-display relative mt-1.5 text-xl font-bold leading-tight text-cc-text">2x1 en bebidas<br />después de las 22</p>
          <p className="relative mt-2 inline-block rounded-full bg-white/10 px-2.5 py-0.5 text-[10px] font-semibold text-cc-text">Válido hasta el domingo</p>
          <div className="absolute bottom-2.5 left-4 right-4 flex gap-1">
            {[true, false, false, false].map((active, index) => (
              <span key={index} className={cx("h-0.5 flex-1 rounded-full", active ? "bg-cc-lime" : "bg-white/25")} />
            ))}
          </div>
        </div>
      </div>
      <div className="mx-auto h-3 w-16 bg-[#1c2533]" />
      <div className="mx-auto h-1 w-28 rounded-full bg-[#1c2533]" />
    </div>
  );
}

export function SignageMockup() {
  const rows = [
    { time: "08 – 12", name: "Cafetería y desayunos", live: false },
    { time: "12 – 19", name: "Clases y packs de turnos", live: false },
    { time: "19 – 01", name: "Promos del bar", live: true },
  ];
  return (
    <div role="img" aria-label="Pantalla ilustrativa con una promoción y la programación del día por franja horaria." className="space-y-4">
      <TvScreen />
      <div className="rounded-2xl border border-white/[0.08] bg-cc-deep p-3">
        <div className="mb-2 flex items-center justify-between">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-cc-muted">Pantalla del bar · Hoy</p>
          <IllustrativeTag />
        </div>
        <ul className="space-y-1">
          {rows.map((row) => (
            <li key={row.time} className={cx("flex items-center gap-3 rounded-lg px-3 py-1.5 text-[11px]", row.live ? "bg-cc-lime/10 text-cc-text" : "bg-white/[0.03] text-cc-muted")}>
              <span className="w-12 font-mono">{row.time}</span>
              <span className="flex-1">{row.name}</span>
              {row.live && <span className="rounded bg-cc-lime px-1.5 py-0.5 text-[9px] font-bold text-cc-ink">AL AIRE</span>}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

/* ---------- Publicidades ---------- */

const SPONSORS = [
  { name: "Kiosco 24", tone: "bg-amber-300 text-amber-950" },
  { name: "Gym Pro", tone: "bg-sky-400 text-sky-950" },
  { name: "Ferre Sur", tone: "bg-rose-400 text-rose-950" },
  { name: "Café Set", tone: "bg-orange-200 text-orange-950" },
  { name: "Óptica Ver", tone: "bg-violet-300 text-violet-950" },
  { name: "AgroMax", tone: "bg-cc-lime text-cc-ink" },
  { name: "Seguros 1", tone: "bg-slate-200 text-slate-900" },
  { name: "Pizza Ya", tone: "bg-red-400 text-red-950" },
  { name: "Moto Sport", tone: "bg-teal-300 text-teal-950" },
  { name: "Inmo Pampa", tone: "bg-indigo-300 text-indigo-950" },
  { name: "Farma+", tone: "bg-emerald-300 text-emerald-950" },
  { name: "Bici Club", tone: "bg-yellow-200 text-yellow-950" },
];

function SponsorRow({ from, size = "sm" }: { from: number; size?: "xs" | "sm" }) {
  return (
    <div className="grid grid-cols-4 gap-1">
      {SPONSORS.slice(from, from + 4).map((sponsor) => (
        <span
          key={sponsor.name}
          className={cx(
            "flex items-center justify-center truncate rounded font-black uppercase tracking-tight",
            size === "xs" ? "h-4 px-0.5 text-[5px]" : "h-5 px-1 text-[6px]",
            sponsor.tone
          )}
        >
          {sponsor.name}
        </span>
      ))}
    </div>
  );
}

export function ScheduleFlyer({ className }: { className?: string }) {
  const matches = [
    ["18:00", "C1", "Ríos / Paz", "Luna / Vera"],
    ["18:00", "C2", "Sosa / Díaz", "Gómez / Ruiz"],
    ["19:30", "C1", "Ríos / Paz", "Sosa / Díaz"],
    ["19:30", "C2", "Luna / Vera", "Gómez / Ruiz"],
    ["21:00", "C1", "Ríos / Paz", "Gómez / Ruiz"],
  ];
  return (
    <div className={cx("w-48 rounded-[1.6rem] border-[4px] border-[#1c2533] bg-black p-0.5", className)}>
      <div className="flex aspect-[9/16] flex-col gap-2 overflow-hidden rounded-[1.3rem] bg-[linear-gradient(180deg,#1F2E41_0%,#0B1018_100%)] p-2.5">
        <SponsorRow from={0} />
        <div className="text-center">
          <p className="text-[7px] font-semibold uppercase tracking-[0.2em] text-cc-lime">Torneo Apertura · 6ta</p>
          <p className="font-display text-[12px] font-bold leading-tight text-cc-text">Horarios del sábado</p>
        </div>
        <div className="flex-1 space-y-1">
          {matches.map(([time, court, a, b], index) => (
            <div key={index} className="rounded-md bg-white/[0.06] px-1.5 py-1 text-[7px] text-cc-text">
              <div className="flex justify-between font-bold text-cc-lime">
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

export function MatchResult({ className }: { className?: string }) {
  return (
    <div className={cx("w-full overflow-hidden rounded-xl border border-white/[0.08]", className)}>
      <div className="relative aspect-video bg-[radial-gradient(circle_at_30%_40%,#2b4a6b_0%,#172332_50%,#0B1018_100%)] p-2">
        <div className="absolute inset-0 flex items-center justify-center gap-1.5 text-[10px] font-semibold uppercase tracking-widest text-white/35">
          <CameraIcon className="h-4 w-4" />
          Foto del partido
        </div>
        <div className="relative space-y-1">
          <SponsorRow from={0} size="xs" />
          <SponsorRow from={4} size="xs" />
        </div>
        <div className="absolute inset-x-2 bottom-2 space-y-1">
          <SponsorRow from={8} size="xs" />
          <div className="flex items-center justify-between rounded-md bg-cc-paper px-2 py-1 text-cc-ink">
            <div className="text-[7px] leading-tight">
              <p className="font-black">Ríos / Paz</p>
              <p className="text-cc-slate">Luna / Vera</p>
            </div>
            <p className="text-[11px] font-black tabular-nums">6-4 · 6-3</p>
          </div>
        </div>
      </div>
    </div>
  );
}

export function SponsorsLibrary() {
  return (
    <Panel>
      <PanelTitle aside={<span className="text-[10px] text-cc-muted">12 activos</span>}>Publicidades</PanelTitle>
      <div className="grid grid-cols-4 gap-1">
        {SPONSORS.slice(0, 8).map((sponsor, index) => (
          <div key={sponsor.name} className="relative">
            <span className={cx("flex h-7 items-center justify-center truncate rounded px-1 text-[7px] font-black uppercase", sponsor.tone, index === 6 && "opacity-40")}>
              {sponsor.name}
            </span>
          </div>
        ))}
      </div>
      <p className="mt-2 text-[10px] text-cc-muted">Activás o pausás cada sponsor; el cambio se ve en el próximo flier.</p>
    </Panel>
  );
}

export function SponsorsMockup() {
  return (
    <div role="img" aria-label="Ejemplos ilustrativos: un flier de horarios con 8 logos de sponsors y un resultado con foto con 12 logos." className="grid items-end gap-4 sm:grid-cols-[auto_1fr]">
      <div className="flex flex-col items-center gap-2">
        <ScheduleFlyer />
        <p className="text-[11px] text-cc-muted">Horarios · 8 sponsors</p>
      </div>
      <div className="space-y-3">
        <SponsorsLibrary />
        <MatchResult />
        <p className="text-center text-[11px] text-cc-muted">Resultado con foto · 12 sponsors</p>
      </div>
    </div>
  );
}

/* ---------- Packs ---------- */

export function PacksMockup() {
  return (
    <AppFrame title="Packs de turnos" label="Pantalla ilustrativa de packs de turnos con definiciones, saldo de créditos de un cliente y sus movimientos.">
      <div className="grid grid-cols-2 gap-2">
        {[
          ["Pack 5 turnos", "5 créditos"],
          ["Pack 10 turnos", "10 créditos"],
        ].map(([name, credits]) => (
          <Panel key={name} className="p-2.5">
            <p className="text-[11px] font-semibold text-cc-text">{name}</p>
            <p className="text-[10px] text-cc-muted">{credits}</p>
            <span className="mt-2 inline-block rounded-md bg-cc-lime px-2 py-0.5 text-[10px] font-bold text-cc-ink">Vender</span>
          </Panel>
        ))}
      </div>
      <Panel className="mt-2">
        <PanelTitle aside={<span className="font-display text-sm font-bold text-cc-lime">7 créditos</span>}>Saldo · Martina G.</PanelTitle>
        {[
          ["Compra · Pack 10 turnos", "+10"],
          ["Cancha 2 · Martes 19:30", "−1"],
          ["Cancha 1 · Jueves 21:00", "−1"],
          ["Cancha 3 · Sábado 18:30", "−1"],
        ].map(([text, delta]) => (
          <div key={text} className="flex justify-between py-0.5 text-[10px]">
            <span className="text-cc-text/85">{text}</span>
            <span className={cx("font-semibold tabular-nums", delta.startsWith("+") ? "text-cc-lime" : "text-cc-muted")}>{delta}</span>
          </div>
        ))}
      </Panel>
    </AppFrame>
  );
}

/* ---------- Caja y conciliación ---------- */

export function ClosureMockup() {
  const methods = [
    { name: "Efectivo", amount: "$ 184.500", width: "72%" },
    { name: "Mercado Pago QR", amount: "$ 151.200", width: "60%" },
    { name: "Transferencia", amount: "$ 98.600", width: "40%" },
    { name: "Créditos de pack", amount: "12 turnos", width: "25%" },
  ];
  return (
    <AppFrame title="Cierre de caja · generado automáticamente" label="Cierre de caja ilustrativo por medio de pago y conciliación de movimientos de Mercado Pago con turnos y packs.">
      <div className="flex items-baseline justify-between">
        <p className="text-[11px] text-cc-muted">Total del día</p>
        <p className="font-display text-xl font-bold tabular-nums text-cc-text">$ 434.300</p>
      </div>
      <div className="mt-2 space-y-2">
        {methods.map((method) => (
          <div key={method.name}>
            <div className="flex justify-between text-[10px] text-cc-text/85">
              <span>{method.name}</span>
              <span className="font-semibold tabular-nums">{method.amount}</span>
            </div>
            <div className="mt-1 h-1 rounded-full bg-white/[0.07]">
              <div className="h-full rounded-full bg-cc-lime" style={{ width: method.width }} />
            </div>
          </div>
        ))}
      </div>
      <Panel className="mt-3">
        <PanelTitle>Conciliación Mercado Pago</PanelTitle>
        {[
          { mp: "$ 12.000 · 19:31", app: "Cancha 2 · García", ok: true },
          { mp: "$ 45.000 · 20:05", app: "Pack 10 turnos · Ríos", ok: true },
          { mp: "$ 12.000 · 21:14", app: "2 turnos posibles", ok: false },
        ].map((row) => (
          <div key={row.mp} className="flex items-center gap-2 py-1 text-[10px]">
            <span className="tabular-nums text-cc-text/85">{row.mp}</span>
            <span className="text-cc-muted">→</span>
            <span className={cx("flex-1 truncate", row.ok ? "text-cc-text" : "text-amber-200")}>{row.app}</span>
            <span className={cx("rounded px-1.5 py-0.5 font-semibold", row.ok ? "bg-cc-lime/15 text-cc-lime" : "bg-amber-300/15 text-amber-200")}>
              {row.ok ? "Sugerido" : "Revisar"}
            </span>
          </div>
        ))}
      </Panel>
    </AppFrame>
  );
}

/* ---------- Clientes ---------- */

export function PlayersMockup() {
  return (
    <AppFrame title="Clientes" label="Pantalla ilustrativa de clientes con búsqueda, aviso de posible duplicado y la ficha de un cliente con su actividad en el club.">
      <div className="flex items-center gap-2 rounded-lg border border-white/[0.07] bg-cc-surface px-2.5 py-1.5 text-[11px] text-cc-muted">
        <SearchIcon className="h-3 w-3" />
        Martina Gonz
      </div>
      <p className="mt-2 flex items-center gap-1.5 rounded-md bg-amber-300/10 px-2 py-1 text-[10px] font-medium text-amber-200">
        <AlertTriangleIcon className="h-3 w-3" />
        Ya existe un cliente parecido: Martina González
      </p>
      <Panel className="mt-2">
        <div className="flex items-center gap-2.5">
          <span className="flex h-8 w-8 items-center justify-center rounded-full bg-cc-lime text-[11px] font-black text-cc-ink">MG</span>
          <div className="flex-1">
            <p className="text-[11px] font-semibold text-cc-text">Martina González</p>
            <p className="text-[10px] text-cc-muted">Categoría 6ta · Femenino</p>
          </div>
          <span className="rounded-md bg-[#25d366] px-2 py-0.5 text-[10px] font-bold text-emerald-950">WhatsApp</span>
        </div>
        <div className="mt-2.5 grid grid-cols-2 gap-1.5 text-[10px]">
          {[
            ["Créditos de pack", "7"],
            ["Torneos jugados", "4"],
            ["Clases", "Martes 19h"],
            ["Cuenta abierta", "$ 15.500"],
          ].map(([key, value]) => (
            <div key={key} className="rounded-md bg-white/[0.04] px-2 py-1.5">
              <p className="text-cc-muted">{key}</p>
              <p className="font-semibold text-cc-text">{value}</p>
            </div>
          ))}
        </div>
      </Panel>
    </AppFrame>
  );
}

/* ---------- Dashboard ---------- */

export function DashboardMockup() {
  return (
    <AppFrame title="Dashboard · Hoy" label="Dashboard ilustrativo con ventas del día, cuentas abiertas, turnos jugados y torneos activos.">
      <div className="grid grid-cols-3 gap-2">
        {[
          ["Ventas de hoy", "$ 434.300"],
          ["Cuentas abiertas", "6"],
          ["Turnos jugados", "18"],
        ].map(([key, value]) => (
          <Panel key={key} className="p-2.5">
            <p className="text-[10px] text-cc-muted">{key}</p>
            <p className="font-display mt-0.5 text-sm font-bold tabular-nums text-cc-text">{value}</p>
          </Panel>
        ))}
      </div>
      <div className="mt-2 grid gap-2 sm:grid-cols-2">
        <Panel>
          <PanelTitle>Ventas por medio</PanelTitle>
          {SALES_BY_METHOD.map((method) => (
            <div key={method.name} className="flex justify-between py-0.5 text-[10px]">
              <span className="text-cc-muted">{method.name}</span>
              <span className="tabular-nums text-cc-text">{method.amount}</span>
            </div>
          ))}
        </Panel>
        <Panel>
          <PanelTitle>Torneos activos</PanelTitle>
          <p className="text-[11px] font-semibold text-cc-text">Torneo Apertura · 6ta</p>
          <p className="text-[10px] text-cc-muted">Zonas · 24 parejas</p>
          <p className="mt-1.5 text-[11px] font-semibold text-cc-text">Copa Primavera · 4ta</p>
          <p className="text-[10px] text-cc-muted">Inscripción · 16 parejas</p>
        </Panel>
      </div>
    </AppFrame>
  );
}

/* ---------- Configuración ---------- */

const CLUB_MODULES: Array<[string, boolean]> = [
  ["Reservas", true],
  ["Clases", true],
  ["Torneos", true],
  ["Packs de turnos", false],
  ["Cantina", true],
];

const CLUB_ROLES: Array<[string, string]> = [
  ["Administrador", "Acceso total"],
  ["Encargado", "Caja, turnos y torneos"],
  ["Cajero", "Ventas y turnos"],
  ["Profesor", "Solo clases"],
];

function Toggle({ on }: { on: boolean }) {
  return (
    <span className={cx("flex h-4 w-7 items-center rounded-full p-0.5", on ? "justify-end bg-cc-lime" : "justify-start bg-white/15")}>
      <span className={cx("h-3 w-3 rounded-full shadow", on ? "bg-cc-ink" : "bg-white")} />
    </span>
  );
}

export function ClubSettingsMockup() {
  return (
    <AppFrame title="Configuración del club" label="Configuración ilustrativa de un club con identidad visual, horarios, módulos activos y roles del equipo.">
      <Panel className="flex items-center gap-3">
        <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#2563eb] text-sm font-black text-white">TC</span>
        <div className="flex-1">
          <p className="text-[12px] font-semibold text-cc-text">Tu Club de Pádel</p>
          <p className="text-[10px] text-cc-muted">Turnos de 90 min · 10:00 a 01:00</p>
        </div>
        <div className="flex gap-1">
          {["bg-[#2563eb]", "bg-[#f97316]", "bg-white"].map((color) => (
            <span key={color} className={cx("h-4 w-4 rounded-full ring-2 ring-cc-surface", color)} />
          ))}
        </div>
      </Panel>
      <div className="mt-2 grid gap-2 sm:grid-cols-2">
        <Panel>
          <PanelTitle>Módulos</PanelTitle>
          <ul className="space-y-1.5">
            {CLUB_MODULES.map(([name, on]) => (
              <li key={name} className="flex items-center justify-between text-[11px]">
                <span className={on ? "text-cc-text" : "text-cc-muted"}>{name}</span>
                <Toggle on={on} />
              </li>
            ))}
          </ul>
        </Panel>
        <Panel>
          <PanelTitle>Roles</PanelTitle>
          <ul className="space-y-1.5">
            {CLUB_ROLES.map(([role, scope]) => (
              <li key={role} className="text-[11px]">
                <span className="font-semibold text-cc-text">{role}</span>
                <span className="block text-[10px] text-cc-muted">{scope}</span>
              </li>
            ))}
          </ul>
        </Panel>
      </div>
    </AppFrame>
  );
}
