import {
  CalendarRangeIcon,
  ClockIcon,
  FilesIcon,
  MegaphoneIcon,
  MessageCircleIcon,
  MonitorPlayIcon,
  PenToolIcon,
  ReceiptIcon,
  TableIcon,
  TrophyIcon,
  TrendingUpIcon,
  UnplugIcon,
  UsersIcon,
  type LucideIcon,
} from "lucide-react";
import { BRAND } from "./brand";
import { Container, SectionHeading } from "./ui";

const TOOLS: Array<{ label: string; icon: LucideIcon }> = [
  { label: "Sistema de reservas", icon: CalendarRangeIcon },
  { label: "Sistema de torneos", icon: TrophyIcon },
  { label: "Planillas de rankings", icon: TableIcon },
  { label: "Herramientas de diseño gráfico", icon: PenToolIcon },
  { label: "Administración y caja", icon: ReceiptIcon },
  { label: "Comunicación", icon: MessageCircleIcon },
  { label: "Publicidades y sponsors", icon: MegaphoneIcon },
  { label: "Cartelería digital", icon: MonitorPlayIcon },
];

/** El mismo dato, copiado a mano de una herramienta a la siguiente. */
const MANUAL_PATH = ["Reservas", "Planilla", "Diseño", "Mensaje"];

const PLATFORM: Array<{ label: string; icon: LucideIcon; x: number; y: number }> = [
  { label: "Turnos", icon: CalendarRangeIcon, x: 18, y: 22 },
  { label: "Torneos", icon: TrophyIcon, x: 50, y: 14 },
  { label: "Caja", icon: ReceiptIcon, x: 82, y: 22 },
  { label: "Sponsors", icon: MegaphoneIcon, x: 18, y: 78 },
  { label: "Cartelería", icon: MonitorPlayIcon, x: 50, y: 86 },
  { label: "Clientes", icon: UsersIcon, x: 82, y: 78 },
];

const BENEFITS: Array<{ label: string; icon: LucideIcon }> = [
  { label: "Menos herramientas contratadas", icon: UnplugIcon },
  { label: "Menos horas de trabajo operativo", icon: ClockIcon },
  { label: "Menos duplicación de información y errores", icon: FilesIcon },
  { label: "Más tiempo para desarrollar el negocio", icon: TrendingUpIcon },
];

/** Piezas que el sistema arma con los datos del torneo, sin volver a cargarlos. */
const PIECES: Array<{ label: string; detail: string }> = [
  { label: "Cronograma", detail: "Flier de horarios, con canchas y parejas." },
  { label: "Posiciones", detail: "Flier de la zona, con la tabla." },
  { label: "Resultado", detail: "Marcador del partido. Si hay foto, entra en la pieza." },
  { label: "Ranking", detail: "Imagen del ranking por puntos." },
];

function ToolChip({ label, icon: Icon }: { label: string; icon: LucideIcon }) {
  return (
    <li className="flex min-w-0 items-center gap-2 rounded-xl border border-dashed border-cc-ink/20 bg-cc-paper px-3 py-2.5">
      <Icon className="h-4 w-4 shrink-0 text-cc-slate" aria-hidden />
      <span className="text-sm font-semibold leading-tight text-cc-ink">{label}</span>
    </li>
  );
}

function IntegratedMap() {
  return (
    <div className="relative mx-auto hidden h-80 w-full max-w-lg md:block">
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 h-full w-full" aria-hidden="true">
        {PLATFORM.map((node) => (
          <g key={node.label}>
            <line x1="50" y1="50" x2={node.x} y2={node.y} stroke="rgba(185,246,74,0.28)" strokeWidth="0.5" />
            <line
              x1="50"
              y1="50"
              x2={node.x}
              y2={node.y}
              stroke="#B9F64A"
              strokeWidth="0.45"
              strokeLinecap="round"
              strokeDasharray="1.6 1.3"
              className="cc-flow"
            />
          </g>
        ))}
      </svg>
      <div className="absolute left-1/2 top-1/2 flex h-24 w-24 -translate-x-1/2 -translate-y-1/2 flex-col items-center justify-center rounded-full bg-cc-lime text-center text-cc-ink shadow-[0_16px_40px_-20px_rgba(185,246,74,0.8)]">
        <span className="font-display text-sm font-bold leading-tight">{BRAND.name}</span>
      </div>
      {PLATFORM.map((node) => (
        <div
          key={node.label}
          style={{ left: `${node.x}%`, top: `${node.y}%` }}
          className="absolute flex w-24 -translate-x-1/2 -translate-y-5 flex-col items-center gap-1.5 text-center"
        >
          <span className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/10 bg-cc-surface text-cc-lime">
            <node.icon className="h-4 w-4" aria-hidden />
          </span>
          <span className="text-xs font-semibold text-cc-text">{node.label}</span>
        </div>
      ))}
    </div>
  );
}

export function OperationComparison() {
  return (
    <section id="operacion" aria-labelledby="operacion-title" className="bg-cc-mist py-20 text-cc-ink lg:py-24">
      <Container>
        <SectionHeading
          id="operacion-title"
          tone="light"
          eyebrow="Una sola gestión"
          title={
            <>
              Tu club es uno solo.
              <span className="mt-1 block">¿Por qué gestionarlo con tantos sistemas?</span>
            </>
          }
          lead={`${BRAND.name} no se compara solo con el precio de un sistema de reservas. Se compara con el conjunto de herramientas y de tareas que hacen falta para gestionar el complejo.`}
        />

        <div className="mt-10 grid items-stretch gap-4 lg:mt-14 lg:grid-cols-2 lg:gap-5">
          <article className="rounded-[2rem] border border-cc-ink/10 bg-white p-5 sm:p-7">
            <h3 className="font-display text-2xl font-bold tracking-tight">Gestión fragmentada</h3>
            <p className="mt-2 text-sm leading-relaxed text-cc-slate">Cada tarea vive en una herramienta distinta. Las personas trasladan la información de una a la otra.</p>
            <ul className="mt-5 grid grid-cols-2 gap-2">
              {TOOLS.map((tool) => (
                <ToolChip key={tool.label} {...tool} />
              ))}
            </ul>
            <ol aria-label="Ejemplo: el horario de un partido copiado a mano" className="mt-5 flex flex-wrap items-center gap-x-2 gap-y-2">
              {MANUAL_PATH.map((step, index) => (
                <li key={step} className="flex items-center gap-2">
                  <span className="rounded-full border border-dashed border-cc-ink/30 px-3 py-1 text-xs font-semibold">{step}</span>
                  {index < MANUAL_PATH.length - 1 && <span className="text-xs font-bold uppercase tracking-wider text-cc-slate">a mano</span>}
                </li>
              ))}
            </ol>
            <p className="mt-4 text-xs leading-relaxed text-cc-slate">Ejemplo ilustrativo de herramientas que un club puede combinar. No todos usan las mismas.</p>
          </article>

          <article className="rounded-[2rem] bg-cc-ink p-5 text-cc-text sm:p-7">
            <h3 className="font-display text-2xl font-bold tracking-tight">Gestión integrada</h3>
            <p className="mt-2 text-sm leading-relaxed text-cc-muted">Turnos, torneos, caja, sponsors, cartelería y clientes comparten la información.</p>
            <IntegratedMap />
            <ul className="mt-5 grid grid-cols-2 gap-2 sm:grid-cols-3 md:hidden">
              {PLATFORM.map((node) => (
                <li key={node.label} className="flex items-center gap-2 rounded-xl border border-white/10 bg-cc-surface px-3 py-2.5">
                  <node.icon className="h-4 w-4 shrink-0 text-cc-lime" aria-hidden />
                  <span className="text-sm font-semibold">{node.label}</span>
                </li>
              ))}
            </ul>
          </article>
        </div>

        <p className="font-display mt-5 text-balance rounded-[1.5rem] bg-cc-ink px-6 py-5 text-center text-xl font-bold leading-snug text-cc-lime sm:text-2xl">
          La integración la realiza el sistema, no las personas.
        </p>

        <ul className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
          {BENEFITS.map((benefit) => (
            <li key={benefit.label} className="rounded-2xl border border-cc-ink/10 bg-white px-4 py-4">
              <benefit.icon className="h-5 w-5 text-cc-lime-deep" aria-hidden />
              <p className="font-display mt-3 font-bold leading-snug">{benefit.label}</p>
            </li>
          ))}
        </ul>

        <div className="mt-12 rounded-[2rem] border border-cc-ink/10 bg-white p-5 sm:mt-14 sm:p-8">
          <div className="flex flex-wrap items-center gap-3">
            <h3 className="font-display text-2xl font-bold tracking-tight">Un torneo, cargado una vez</h3>
            <span className="rounded-full bg-cc-mist px-3 py-1 text-xs font-semibold uppercase tracking-wider text-cc-slate">Ilustrativo</span>
          </div>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-cc-slate">
            Horarios, parejas, resultados y ranking salen de los mismos datos. Los logos de los sponsors se insertan en los fliers. Quien diseña, publica y habla con los jugadores sigue
            siendo tu equipo.
          </p>

          <div className="mt-6 grid items-stretch gap-4 lg:grid-cols-[0.75fr_1.25fr]">
            <div className="rounded-2xl bg-cc-ink p-5 text-cc-text">
              <p className="text-xs font-bold uppercase tracking-[0.18em] text-cc-lime">Datos del torneo</p>
              <p className="font-display mt-2 text-xl font-bold">Torneo Apertura · 6ta</p>
              <ul className="mt-3 space-y-1.5 text-sm text-cc-muted">
                <li>Sábado · 20:00 · Cancha 2</li>
                <li>Ríos / Paz vs Luna / Vera</li>
                <li>Resultado 6-4 · 6-3</li>
              </ul>
            </div>
            <ul className="grid grid-cols-2 gap-3">
              {PIECES.map((piece, index) => (
                <li key={piece.label} className="flex gap-3 rounded-2xl bg-cc-paper px-4 py-3">
                  <span className="font-display mt-0.5 text-sm font-bold text-cc-lime-deep" aria-hidden>
                    0{index + 1}
                  </span>
                  <p className="min-w-0">
                    <span className="font-display block font-bold leading-tight">{piece.label}</span>
                    <span className="mt-0.5 block text-sm leading-snug text-cc-slate">{piece.detail}</span>
                  </p>
                </li>
              ))}
            </ul>
          </div>

          <div className="mt-5 rounded-2xl bg-cc-ink px-4 py-3 text-sm leading-relaxed text-cc-text">
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-cc-lime">Invitación</p>
            <p className="mt-2">
              <span className="font-semibold text-cc-lime">Hola Martina!</span> Ya está abierta la inscripción al <span className="font-semibold">torneo de 6ta</span>. Cupos limitados. Te
              anotás?
            </p>
            <p className="mt-1 text-xs text-cc-muted">Sale con el nombre y la categoría. El envío lo hacés vos.</p>
          </div>
        </div>

        <figure className="mt-10 max-w-3xl border-l-4 border-cc-lime-deep pl-6">
          <blockquote className="font-display text-xl font-bold leading-snug tracking-tight sm:text-2xl">
            “No se trata de reemplazar a tu equipo. Se trata de liberar su tiempo para que pueda aportar más valor.”
          </blockquote>
        </figure>
      </Container>
    </section>
  );
}
