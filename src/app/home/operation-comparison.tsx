import {
  CalendarRangeIcon,
  ClockIcon,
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
import { TournamentPieces } from "./tournament-pieces";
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
  { label: "Menos suscripciones a sistemas independientes", icon: UnplugIcon },
  { label: "Menos horas trasladando y duplicando información", icon: ClockIcon },
  { label: "Menor esfuerzo para el contenido gráfico recurrente", icon: PenToolIcon },
  { label: "Más tiempo para desarrollar el negocio", icon: TrendingUpIcon },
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
    <div className="relative mx-auto h-72 w-full max-w-lg sm:h-80">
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
          className="absolute flex w-[4.5rem] -translate-x-1/2 -translate-y-5 flex-col items-center gap-1 text-center sm:w-24 sm:gap-1.5"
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
          </article>
        </div>

        <p className="font-display mt-5 text-balance rounded-[1.5rem] bg-cc-ink px-6 py-5 text-center text-xl font-bold leading-snug text-cc-lime sm:text-2xl">
          La integración la realiza el sistema, no las personas.
        </p>

        <p className="font-display mx-auto mt-8 max-w-3xl text-balance text-center text-xl font-bold leading-snug sm:text-2xl">
          El verdadero costo de gestionar un club no está solamente en las herramientas que contratás, sino también en el tiempo que dedicás a conectarlas.
        </p>

        <ul className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
          {BENEFITS.map((benefit) => (
            <li key={benefit.label} className="rounded-2xl border border-cc-ink/10 bg-white px-4 py-4">
              <benefit.icon className="h-5 w-5 text-cc-lime-deep" aria-hidden />
              <p className="font-display mt-3 font-bold leading-snug">{benefit.label}</p>
            </li>
          ))}
        </ul>

        <div className="mt-12 sm:mt-14">
          <div className="flex flex-wrap items-center gap-3">
            <h3 className="font-display text-2xl font-bold tracking-tight sm:text-3xl">Tu community manager tiene mucho más para aportar.</h3>
            <span className="rounded-full bg-white px-3 py-1 text-xs font-semibold uppercase tracking-wider text-cc-slate">Ilustrativo</span>
          </div>
          <div className="mt-6">
            <TournamentPieces />
          </div>
          <div className="mx-auto mt-6 max-w-3xl space-y-3 text-sm leading-relaxed text-cc-slate sm:text-base">
            <p>
              Flyers de torneos, cronogramas, resultados, rankings y piezas con publicidades. Contenido que tu club necesita generar constantemente y que muchas veces requiere repetir el
              mismo trabajo.
            </p>
            <p>{BRAND.name} reutiliza la información de tu operación para generar contenido gráfico listo para compartir.</p>
            <p>
              Así, tu community manager puede dedicar menos tiempo a las tareas repetitivas y más a crear contenido original, conectar con los jugadores, desarrollar campañas y potenciar la
              imagen de tu club.
            </p>
          </div>
        </div>

        <p className="font-display mt-8 text-balance text-center text-xl font-bold leading-snug sm:text-2xl">No reemplazamos la creatividad. Automatizamos lo repetitivo.</p>

        <figure className="mx-auto mt-6 max-w-3xl border-l-4 border-cc-lime-deep pl-6">
          <blockquote className="font-display text-lg font-bold leading-snug tracking-tight sm:text-xl">
            “No se trata de reemplazar a tu equipo. Se trata de liberar su tiempo para que pueda aportar más valor.”
          </blockquote>
        </figure>
      </Container>
    </section>
  );
}
