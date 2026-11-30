import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { Space_Grotesk } from "next/font/google";
import type { ReactNode } from "react";
import {
  ArrowRightIcon,
  CalendarRangeIcon,
  CheckCircle2Icon,
  ChevronDownIcon,
  GraduationCapIcon,
  LandmarkIcon,
  MessageCircleIcon,
  MonitorPlayIcon,
  PackageIcon,
  ReceiptIcon,
  ShoppingCartIcon,
  TicketIcon,
  TrophyIcon,
  XCircleIcon,
} from "lucide-react";
import {
  ACHIEVEMENTS,
  ENGINEERING_STATS,
  FAQ,
  HERO_STATS,
  MODULES,
  CUSTOM_POINTS,
  PAINS,
  PRODUCT_NAME,
  SALES_CONTACT,
  demoHref,
} from "./content";
import {
  ClassesMockup,
  ClosureMockup,
  ClubSettingsMockup,
  CourtGridMockup,
  DashboardMockup,
  FlyerThumb,
  InvitationsMockup,
  MatchResultMockup,
  ScheduleFlyerMockup,
  SchedulerMockup,
  SignageScheduleMockup,
  SparkBadge,
  StoryMockup,
  TvMockup,
  WhatsAppBubble,
} from "./mockups";
import { Ecosystem, Reveal } from "./interactive";
import "./landing.css";
import clubFront from "../../../public/PCP-cartel-frente.jpeg";
import clubLogo from "../../../public/PCP-logo.png";

const display = Space_Grotesk({ subsets: ["latin"], weight: ["500", "700"], variable: "--font-display" });

export const metadata: Metadata = {
  title: `${PRODUCT_NAME} · El sistema de gestión para clubes de pádel`,
  description:
    "Turnos, reservas, torneos, clases, cantina, caja, conciliación con Mercado Pago y cartelería digital. Todo conectado en una sola plataforma.",
  openGraph: {
    title: `${PRODUCT_NAME} · Todo tu club de pádel en una sola plataforma`,
    description: "Turnos, torneos, clases, cantina y caja conectados entre sí, en una sola plataforma.",
    type: "website",
  },
};

const NAV_LINKS = [
  { href: "#modulos", label: "Módulos" },
  { href: "#conexiones", label: "Cómo se conecta" },
  { href: "#logros", label: "Logros" },
  { href: "#a-medida", label: "A tu medida" },
  { href: "#faq", label: "Preguntas" },
];

const MONEY_SOURCES = [
  { icon: CalendarRangeIcon, label: "Turnos" },
  { icon: TicketIcon, label: "Packs" },
  { icon: TrophyIcon, label: "Torneos" },
  { icon: GraduationCapIcon, label: "Clases" },
  { icon: ShoppingCartIcon, label: "Cantina" },
];

const MONEY_STEPS = [
  { icon: ReceiptIcon, title: "Transacción", body: "Con medio de pago y cliente" },
  { icon: PackageIcon, title: "Cierre de caja", body: "Automático, todos los días" },
  { icon: LandmarkIcon, title: "Conciliación", body: "Contra Mercado Pago" },
  { icon: CheckCircle2Icon, title: "Balance", body: "Ganancia real del mes" },
];

function Heading({ eyebrow, title, subtitle, center = true }: { eyebrow: string; title: ReactNode; subtitle?: string; center?: boolean }) {
  return (
    <div className={center ? "mx-auto max-w-3xl text-center" : "max-w-2xl"}>
      <p className="text-sm font-semibold uppercase tracking-[0.2em] text-emerald-400">{eyebrow}</p>
      <h2 className="font-display mt-3 text-3xl font-bold tracking-tight text-white sm:text-5xl">{title}</h2>
      {subtitle && <p className="mt-5 text-lg leading-relaxed text-slate-400">{subtitle}</p>}
    </div>
  );
}

function CtaButton({ children }: { children: ReactNode }) {
  const href = demoHref();
  const external = href.startsWith("http");
  return (
    <a
      href={href}
      target={external ? "_blank" : undefined}
      rel={external ? "noopener noreferrer" : undefined}
      className="group inline-flex items-center justify-center gap-2 rounded-full bg-gradient-to-r from-emerald-400 to-lime-300 px-6 py-3 text-sm font-bold text-slate-950 shadow-lg shadow-emerald-500/25 transition-all hover:-translate-y-0.5 hover:shadow-emerald-400/40"
    >
      {children}
      <ArrowRightIcon className="h-4 w-4 transition-transform group-hover:translate-x-1" />
    </a>
  );
}

function Spotlight({
  eyebrow,
  title,
  body,
  bullets,
  visual,
  reverse,
  accent,
}: {
  eyebrow: string;
  title: string;
  body: string;
  bullets: string[];
  visual: ReactNode;
  reverse?: boolean;
  accent: string;
}) {
  return (
    <div className="grid items-center gap-12 lg:grid-cols-2 lg:gap-20">
      <Reveal className={reverse ? "lg:order-2" : undefined}>
        <p className={`text-sm font-semibold uppercase tracking-[0.2em] ${accent}`}>{eyebrow}</p>
        <h3 className="font-display mt-3 text-3xl font-bold tracking-tight text-white sm:text-4xl">{title}</h3>
        <p className="mt-5 text-lg leading-relaxed text-slate-400">{body}</p>
        <ul className="mt-8 space-y-3">
          {bullets.map((bullet) => (
            <li key={bullet} className="flex gap-3 text-slate-300">
              <CheckCircle2Icon className={`mt-0.5 h-5 w-5 shrink-0 ${accent}`} />
              {bullet}
            </li>
          ))}
        </ul>
      </Reveal>
      <Reveal delay={150} className={reverse ? "lg:order-1" : undefined}>
        {visual}
      </Reveal>
    </div>
  );
}

export default function ProductPage() {
  return (
    <div className={`${display.variable} min-h-screen overflow-x-hidden bg-slate-950 text-slate-200 antialiased`}>
      <header className="sticky top-0 z-50 border-b border-white/5 bg-slate-950/70 backdrop-blur-xl">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-6">
          <a href="#inicio" className="font-display flex items-center gap-2 text-lg font-bold text-white">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-emerald-400 to-orange-400 text-sm font-black text-slate-950">
              {PRODUCT_NAME.charAt(0)}
            </span>
            {PRODUCT_NAME}
          </a>
          <nav className="hidden items-center gap-8 text-sm text-slate-400 lg:flex">
            {NAV_LINKS.map((link) => (
              <a key={link.href} href={link.href} className="transition hover:text-white">
                {link.label}
              </a>
            ))}
          </nav>
          <div className="flex items-center gap-3">
            <Link href="/login" className="hidden text-sm font-semibold text-slate-300 transition hover:text-white sm:block">
              Ingresar
            </Link>
            <a href={demoHref()} className="rounded-full bg-white px-4 py-2 text-sm font-bold text-slate-950 transition hover:bg-emerald-300">
              Pedí una demo
            </a>
          </div>
        </div>
      </header>

      {/* Hero */}
      <section id="inicio" className="landing-grid-bg relative">
        <div className="pointer-events-none absolute -top-40 left-1/2 h-[600px] w-[900px] -translate-x-1/2 rounded-full bg-emerald-500/20 blur-[120px]" />
        <div className="pointer-events-none absolute right-0 top-40 h-[400px] w-[400px] rounded-full bg-orange-500/15 blur-[120px]" />
        <div className="relative mx-auto grid max-w-7xl items-center gap-16 px-6 pb-24 pt-20 lg:grid-cols-[1.05fr_0.95fr] lg:pt-28">
          <div className="animate-in fade-in slide-in-from-bottom-6 duration-700">
            <SparkBadge>Hecho en un club real, para clubes reales</SparkBadge>
            <h1 className="font-display mt-6 text-5xl font-bold leading-[1.05] tracking-tight text-white sm:text-6xl lg:text-7xl">
              Todo tu club de pádel,{" "}
              <span className="bg-gradient-to-r from-emerald-300 via-lime-200 to-orange-300 bg-clip-text text-transparent">en una sola pantalla.</span>
            </h1>
            <p className="mt-6 max-w-xl text-lg leading-relaxed text-slate-400 sm:text-xl">
              Turnos, reservas, torneos, clases, cantina, caja, Mercado Pago y las TVs del club. Doce módulos que hablan entre sí, para que vos te ocupes del club y no de las planillas.
            </p>
            <div className="mt-10 flex flex-col gap-3 sm:flex-row">
              <CtaButton>Quiero verlo en mi club</CtaButton>
              <a href="#modulos" className="inline-flex items-center justify-center gap-2 rounded-full border border-white/15 px-6 py-3 text-sm font-bold text-white transition hover:bg-white/5">
                Ver los módulos
                <ChevronDownIcon className="h-4 w-4" />
              </a>
            </div>
            <dl className="mt-14 grid grid-cols-2 gap-6 sm:grid-cols-4">
              {HERO_STATS.map((stat) => (
                <div key={stat.label}>
                  <dt className="font-display text-3xl font-bold text-white">{stat.value}</dt>
                  <dd className="mt-1 text-sm text-slate-500">{stat.label}</dd>
                </div>
              ))}
            </dl>
          </div>

          <div className="relative animate-in fade-in zoom-in-95 duration-1000">
            <DashboardMockup />
            <div className="landing-float absolute -bottom-12 -left-6 hidden sm:block">
              <WhatsAppBubble
                lines={["Hola Lucía!", "", "Te escribimos para recordarte que tenés una cuenta abierta con un saldo pendiente de *$ 15.500*.", "", "2 Gatorade · $ 6.000", "1 Tubo de pelotas · $ 9.500", "", "Muchas gracias!"]}
              />
            </div>
            <div className="landing-float absolute -right-4 -top-10 hidden sm:block [animation-delay:1.5s]">
              <div className="rotate-6 scale-75 origin-top-right">
                <StoryMockup />
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Marquesina de módulos */}
      <div className="relative overflow-hidden border-y border-white/5 bg-white/[0.02] py-5">
        <div className="landing-marquee flex w-max gap-10">
          {[...MODULES, ...MODULES].map((module, index) => (
            <span key={index} className="flex items-center gap-2 whitespace-nowrap text-sm font-semibold text-slate-500">
              <module.icon className="h-4 w-4 text-emerald-500/70" />
              {module.name}
            </span>
          ))}
        </div>
      </div>

      {/* Antes / ahora */}
      <section className="mx-auto max-w-7xl px-6 py-28">
        <Heading
          eyebrow="El problema"
          title="Un club no debería manejarse con un cuaderno, tres Excel y diez grupos de WhatsApp."
          subtitle="Cada tarea que antes te llevaba horas, ahora la resuelve el sistema solo o en un clic."
        />
        <div className="mt-16 grid gap-4 md:grid-cols-2 lg:grid-cols-4">
          {PAINS.map((pain, index) => (
            <Reveal key={pain.before} delay={index * 60}>
              <div className="h-full rounded-2xl border border-white/10 bg-white/[0.03] p-6">
                <p className="flex gap-2 text-sm text-slate-500 line-through decoration-rose-500/60">
                  <XCircleIcon className="h-4 w-4 shrink-0 text-rose-400/70" />
                  {pain.before}
                </p>
                <p className="mt-4 flex gap-2 font-semibold text-white">
                  <CheckCircle2Icon className="h-5 w-5 shrink-0 text-emerald-400" />
                  {pain.after}
                </p>
              </div>
            </Reveal>
          ))}
        </div>
      </section>

      {/* Módulos */}
      <section id="modulos" className="relative scroll-mt-16 border-t border-white/5 bg-gradient-to-b from-slate-900/50 to-slate-950 py-28">
        <div className="mx-auto max-w-7xl px-6">
          <Heading
            eyebrow="Módulos"
            title="Doce piezas. Un solo sistema."
            subtitle="Activá solo lo que tu club necesita hoy y sumá el resto cuando quieras. Todo comparte los mismos clientes, la misma caja y la misma grilla."
          />
          <div className="mt-16 grid gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {MODULES.map((module, index) => (
              <Reveal key={module.id} delay={(index % 4) * 80}>
                <article className="group relative h-full overflow-hidden rounded-2xl border border-white/10 bg-slate-900/60 p-6 transition-all duration-300 hover:-translate-y-1 hover:border-white/20 hover:bg-slate-900">
                  <div className={`pointer-events-none absolute -right-10 -top-10 h-32 w-32 rounded-full bg-gradient-to-br opacity-10 blur-2xl transition-opacity group-hover:opacity-30 ${module.tone}`} />
                  <span className={`flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br text-white shadow-lg ${module.tone}`}>
                    <module.icon className="h-5 w-5" />
                  </span>
                  <h3 className="font-display mt-5 text-lg font-bold text-white">{module.name}</h3>
                  <p className="mt-1 text-sm text-slate-400">{module.tagline}</p>
                  <ul className="mt-5 space-y-2">
                    {module.features.map((feature) => (
                      <li key={feature} className="flex gap-2 text-[13px] leading-snug text-slate-300">
                        <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-emerald-400" />
                        {feature}
                      </li>
                    ))}
                  </ul>
                </article>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {/* Destacados */}
      <section className="mx-auto max-w-7xl space-y-32 px-6 py-28">
        <Spotlight
          eyebrow="Torneos"
          accent="text-orange-400"
          title="El fixture que antes te llevaba un domingo, ahora tarda segundos."
          body="Cargás las parejas y sus horarios imposibles. El sistema reparte las zonas, busca entre miles de combinaciones y arma un cronograma que respeta a todos, con descanso entre partidos y las canchas que tenés libres."
          bullets={[
            "Progreso en vivo mientras se calculan los horarios",
            "Revisión antes de publicar y playoffs previsualizados",
            "Zonas, cuadros y formato Master con cruces automáticos",
            "Ranking por puntos al cerrar cada torneo",
          ]}
          visual={<SchedulerMockup />}
        />

        <Spotlight
          reverse
          eyebrow="Invitaciones por categoría"
          accent="text-amber-400"
          title="Tu torneo se llena antes de que termines el mate."
          body="Abrís la inscripción y el sistema te arma la lista de jugadores de esa categoría que todavía no se anotaron. Un clic abre WhatsApp con el mensaje personalizado y el flier listo para pegar; el que se inscribe sale solo de la lista."
          bullets={[
            "Lista automática por categoría, también para torneos de damas",
            "Mensaje con el nombre y la categoría de cada jugador",
            "Flier del torneo listo para pegar en el chat",
            "Seguimiento de invitados y pendientes para mandar el recordatorio a quien falta",
            "Variantes del mensaje que rotan para que no parezca spam",
          ]}
          visual={
            <div>
              <InvitationsMockup />
              <div className="relative -mt-6 ml-auto mr-6 hidden w-fit sm:block">
                <WhatsAppBubble
                  time="10:02"
                  media={<FlyerThumb />}
                  lines={["Hola Martín! Ya está abierta la inscripción al *torneo de 4ta*. Cupos limitados. Te anotás?"]}
                />
              </div>
            </div>
          }
        />

        <Spotlight
          eyebrow="Sponsors y publicidades"
          accent="text-yellow-300"
          title="Cada flier que publicás, también vende."
          body="Cargás los logos de tus sponsors una sola vez. Desde ahí aparecen solos en cada pieza del torneo que el club comparte en redes, rotando al azar para que todos tengan su exposición. Los sponsors pasan a ser una entrada más del club."
          bullets={[
            "8 sponsors en cada flier de horarios y de posiciones de zona",
            "12 sponsors en cada resultado con la foto del partido",
            "Combinación distinta para cada día del torneo",
            "Activás o pausás un sponsor y el cambio se ve en el próximo flier",
          ]}
          visual={
            <div className="flex flex-col items-center gap-8 sm:flex-row sm:items-end sm:justify-center">
              <figure className="flex flex-col items-center gap-3">
                <ScheduleFlyerMockup />
                <figcaption className="text-xs text-slate-400">Horarios de zona · 8 sponsors</figcaption>
              </figure>
              <figure className="flex w-full flex-col items-center gap-3">
                <MatchResultMockup />
                <figcaption className="text-xs text-slate-400">Resultado con foto · 12 sponsors</figcaption>
              </figure>
            </div>
          }
        />

        <Spotlight
          reverse
          eyebrow="Turnos y reservas"
          accent="text-emerald-400"
          title="La grilla del club, con cada peso en su lugar."
          body="Cada cancha, cada franja, cada jugador y cómo pagó. Los turnos fijos se generan solos cada semana, las clases y los torneos reservan su lugar y los packs descuentan créditos sin que nadie haga cuentas."
          bullets={[
            "Cobro por jugador con efectivo, QR, transferencia o pack",
            "Turnos fijos con excepciones y semana generada automáticamente",
            "Tarifas por franja con historial: cambiar precios no rompe el pasado",
            "Mensaje de turnos libres listo para mandar por WhatsApp",
          ]}
          visual={
            <div className="relative">
              <CourtGridMockup />
              <div className="absolute -bottom-28 -right-4 hidden sm:block">
                <WhatsAppBubble time="09:15" lines={["🎾 Turnos libres hoy", "", "Cancha 2 · 18:00", "Cancha 3 · 19:30", "", "¡Reservá respondiendo este mensaje!"]} />
              </div>
            </div>
          }
        />

        <Spotlight
          eyebrow="Caja, balance y Mercado Pago"
          accent="text-sky-400"
          title="La caja cierra sola. Y cierra bien."
          body="Turnos, packs, inscripciones, cuotas y cantina terminan en el mismo lugar. Todos los días se genera el cierre por medio de pago, y cada mañana se descarga la liquidación de Mercado Pago para cruzarla con lo cobrado."
          bullets={[
            "Cierre diario y mensual sin contar billetes a mano",
            "Cruce sugerido de cada cobro de Mercado Pago con su turno o pack",
            "Retiros de socios, egresos y ajustes en el mismo balance",
            "Ganancia y margen por categoría de producto",
          ]}
          visual={<ClosureMockup />}
        />

        <Spotlight
          reverse
          eyebrow="Clases y academia"
          accent="text-cyan-400"
          title="Las cuotas se calculan solas. El reparto también."
          body="Cargás profes, horarios y alumnos. A fin de mes el sistema genera cada cuota según las clases de cada alumno, la cobra con el medio que elijas y reparte lo recaudado entre profesor, canchas y club."
          bullets={[
            "Cupos y lugares libres a la vista en el calendario",
            "Tarifas por profesor según la frecuencia semanal",
            "Recordatorio de cuota personalizado para WhatsApp",
            "La clase bloquea su cancha y se puede liberar con un clic",
          ]}
          visual={<ClassesMockup />}
        />

        <Spotlight
          eyebrow="Cartelería digital"
          accent="text-fuchsia-400"
          title="Las TVs del club, en piloto automático."
          body="Programá qué se ve en cada pantalla según el día y la hora, sin instalar nada. A la mañana la cafetería, a la tarde las clases, a la noche las promos del bar."
          bullets={[
            "Cada pantalla es un link: abrilo en cualquier Smart TV",
            "Playlists por franja horaria, incluso las que pasan la medianoche",
            "Promociones con precio y fecha de vencimiento",
            "Mensaje urgente que pisa la programación en un clic",
          ]}
          visual={
            <div>
              <TvMockup />
              <SignageScheduleMockup />
            </div>
          }
        />
      </section>

      {/* Conexiones */}
      <section id="conexiones" className="relative scroll-mt-16 overflow-hidden border-y border-white/5 bg-gradient-to-b from-slate-900/60 via-slate-950 to-slate-950 py-28">
        <div className="pointer-events-none absolute left-1/2 top-1/3 h-[500px] w-[700px] -translate-x-1/2 rounded-full bg-emerald-500/10 blur-[140px]" />
        <div className="relative mx-auto max-w-7xl px-6">
          <Heading
            eyebrow="Cómo se conecta"
            title="No son doce sistemas pegados. Es uno solo."
            subtitle="Tocá cualquier módulo y mirá con quién habla. El mismo cliente juega, toma clases, se anota en torneos y consume en la cantina; y cada peso que entra termina en la misma caja."
          />

          <Reveal className="mt-16">
            <Ecosystem />
          </Reveal>

          <Reveal className="mt-24">
            <div className="rounded-3xl border border-white/10 bg-white/[0.03] p-8 sm:p-10">
              <p className="font-display text-center text-2xl font-bold text-white">Un cobro, un solo camino</p>
              <p className="mx-auto mt-2 max-w-xl text-center text-slate-400">No importa dónde se cobre: el recorrido del dinero es siempre el mismo y siempre auditable.</p>
              <div className="mt-10 grid items-center gap-6 lg:grid-cols-[auto_auto_1fr]">
                <div className="flex flex-wrap justify-center gap-2 lg:flex-col">
                  {MONEY_SOURCES.map((source) => (
                    <span key={source.label} className="flex items-center gap-2 rounded-full border border-white/10 bg-slate-900 px-4 py-2 text-sm font-semibold text-slate-200">
                      <source.icon className="h-4 w-4 text-emerald-400" />
                      {source.label}
                    </span>
                  ))}
                </div>
                <ArrowRightIcon className="mx-auto h-8 w-8 rotate-90 text-emerald-400 lg:rotate-0" />
                <ol className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  {MONEY_STEPS.map((step, index) => (
                    <li key={step.title} className="relative rounded-2xl border border-white/10 bg-gradient-to-b from-slate-900 to-slate-950 p-5">
                      <span className="absolute right-4 top-4 text-xs font-bold text-slate-600">0{index + 1}</span>
                      <step.icon className="h-6 w-6 text-emerald-400" />
                      <p className="mt-3 font-bold text-white">{step.title}</p>
                      <p className="text-sm text-slate-400">{step.body}</p>
                    </li>
                  ))}
                </ol>
              </div>
            </div>
          </Reveal>
        </div>
      </section>

      {/* Logros */}
      <section id="logros" className="mx-auto max-w-7xl scroll-mt-16 px-6 py-28">
        <Heading
          eyebrow="Lo que logramos"
          title={
            <>
              Ingeniería seria, <span className="text-emerald-300">al servicio de tu club.</span>
            </>
          }
          subtitle="Detrás de cada botón hay problemas difíciles resueltos de verdad. Estos son algunos de los que más nos enorgullecen."
        />

        <div className="mt-16 grid grid-cols-2 gap-4 lg:grid-cols-4">
          {ENGINEERING_STATS.map((stat, index) => (
            <Reveal key={stat.label} delay={index * 80}>
              <div className="rounded-2xl border border-emerald-400/20 bg-gradient-to-br from-emerald-500/10 to-transparent p-6 text-center">
                <p className="font-display bg-gradient-to-br from-white to-emerald-200 bg-clip-text text-5xl font-bold text-transparent">{stat.value}</p>
                <p className="mt-2 text-sm text-slate-400">{stat.label}</p>
              </div>
            </Reveal>
          ))}
        </div>

        <div className="mt-8 grid gap-5 md:grid-cols-2">
          {ACHIEVEMENTS.map((item, index) => (
            <Reveal key={item.title} delay={(index % 2) * 100}>
              <article className="group h-full rounded-2xl border border-white/10 bg-white/[0.03] p-7 transition hover:border-emerald-400/30 hover:bg-white/[0.05]">
                <div className="flex items-start justify-between gap-4">
                  <h3 className="font-display text-xl font-bold text-white">{item.title}</h3>
                  <span className="shrink-0 rounded-full bg-white/5 px-3 py-1 text-[11px] font-semibold text-slate-400">{item.tag}</span>
                </div>
                <p className="mt-3 leading-relaxed text-slate-400">{item.body}</p>
              </article>
            </Reveal>
          ))}
        </div>
      </section>

      {/* A tu medida */}
      <section id="a-medida" className="scroll-mt-16 border-t border-white/5 bg-gradient-to-b from-slate-900/50 to-slate-950 py-28">
        <div className="mx-auto grid max-w-7xl items-center gap-16 px-6 lg:grid-cols-2">
          <Reveal>
            <Heading
              center={false}
              eyebrow="A tu medida"
              title="Se adapta a tu club, no al revés."
              subtitle="Prendé solo lo que usás, ponele tu marca y definí qué puede hacer cada persona de tu equipo."
            />
            <div className="mt-10 grid gap-5 sm:grid-cols-2">
              {CUSTOM_POINTS.map((point) => (
                <div key={point.title} className="rounded-2xl border border-white/10 bg-white/[0.03] p-5">
                  <p className="font-bold text-white">{point.title}</p>
                  <p className="mt-1 text-sm leading-relaxed text-slate-400">{point.body}</p>
                </div>
              ))}
            </div>
          </Reveal>
          <Reveal delay={150}>
            <ClubSettingsMockup />
          </Reveal>
        </div>
      </section>

      {/* Caso real */}
      <section className="mx-auto max-w-7xl px-6 py-28">
        <Reveal>
          <div className="relative grid overflow-hidden rounded-3xl border border-white/10 bg-gradient-to-br from-emerald-900/40 via-slate-900 to-orange-900/30 lg:grid-cols-[0.8fr_1.2fr]">
            <div className="relative h-72 lg:h-full">
              <Image src={clubFront} alt="Frente de Padel Center Puan" fill sizes="(min-width: 1024px) 40vw, 100vw" className="object-cover" />
            </div>
            <div className="p-8 sm:p-12">
              <p className="text-sm font-semibold uppercase tracking-[0.2em] text-orange-300">Nacido en la cancha</p>
              <h2 className="font-display mt-3 text-3xl font-bold text-white sm:text-4xl">Probado todos los días en un club real.</h2>
              <p className="mt-5 text-lg leading-relaxed text-slate-300">
                {PRODUCT_NAME} nació en <span className="font-semibold text-white">Padel Center Puan</span>. Cada módulo se construyó resolviendo un problema concreto del día a día: la grilla del sábado a la noche, el torneo con cuarenta parejas, la caja que no cerraba, la cuota que nadie cobraba.
              </p>
              <p className="mt-4 text-lg leading-relaxed text-slate-300">Hoy esa misma experiencia está lista para tu club.</p>
              <Image src={clubLogo} alt="Padel Center Puan" className="mt-8 h-16 w-auto rounded-lg bg-white p-2" />
            </div>
          </div>
        </Reveal>
      </section>

      {/* FAQ */}
      <section id="faq" className="mx-auto max-w-3xl scroll-mt-16 px-6 pb-28">
        <Heading eyebrow="Preguntas frecuentes" title="Lo que todos nos preguntan" />
        <div className="mt-12 space-y-3">
          {FAQ.map((item) => (
            <details key={item.q} className="group rounded-2xl border border-white/10 bg-white/[0.03] p-5 open:bg-white/[0.05]">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-semibold text-white">
                {item.q}
                <ChevronDownIcon className="h-5 w-5 shrink-0 text-slate-400 transition-transform group-open:rotate-180" />
              </summary>
              <p className="mt-3 leading-relaxed text-slate-400">{item.a}</p>
            </details>
          ))}
        </div>
      </section>

      {/* CTA final */}
      <section id="contacto" className="relative scroll-mt-16 overflow-hidden px-6 pb-28">
        <div className="relative mx-auto max-w-5xl overflow-hidden rounded-[2.5rem] bg-gradient-to-br from-emerald-500 via-emerald-600 to-teal-700 p-10 text-center shadow-2xl shadow-emerald-900/40 sm:p-16">
          <div className="pointer-events-none absolute -left-20 -top-20 h-72 w-72 rounded-full bg-lime-300/30 blur-3xl" />
          <div className="pointer-events-none absolute -bottom-24 -right-10 h-80 w-80 rounded-full bg-orange-400/30 blur-3xl" />
          <div className="relative">
            <h2 className="font-display text-4xl font-bold tracking-tight text-white sm:text-5xl">Llevá tu club al siguiente nivel.</h2>
            <p className="mx-auto mt-5 max-w-2xl text-lg text-emerald-50/90">
              Te mostramos {PRODUCT_NAME} funcionando con datos de un club real y armamos juntos qué módulos necesitás.
            </p>
            <div className="mt-10 flex flex-col items-center justify-center gap-3 sm:flex-row">
              {SALES_CONTACT.whatsapp && (
                <a
                  href={demoHref()}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 rounded-full bg-white px-7 py-3.5 text-sm font-bold text-emerald-700 shadow-lg transition hover:-translate-y-0.5"
                >
                  <MessageCircleIcon className="h-5 w-5" />
                  Escribinos por WhatsApp
                </a>
              )}
              {SALES_CONTACT.email && (
                <a
                  href={`mailto:${SALES_CONTACT.email}`}
                  className="inline-flex items-center gap-2 rounded-full border border-white/40 px-7 py-3.5 text-sm font-bold text-white transition hover:bg-white/10"
                >
                  {SALES_CONTACT.email}
                </a>
              )}
              {!SALES_CONTACT.whatsapp && !SALES_CONTACT.email && (
                <Link href="/login" className="inline-flex items-center gap-2 rounded-full bg-white px-7 py-3.5 text-sm font-bold text-emerald-700 shadow-lg transition hover:-translate-y-0.5">
                  Ingresar a la plataforma
                  <ArrowRightIcon className="h-4 w-4" />
                </Link>
              )}
            </div>
          </div>
        </div>
      </section>

      <footer className="border-t border-white/5 py-10">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-4 px-6 text-sm text-slate-500 sm:flex-row">
          <p>
            © {new Date().getFullYear()} {PRODUCT_NAME}. Gestión integral para clubes de pádel.
          </p>
          <div className="flex items-center gap-6">
            <a href="#modulos" className="hover:text-white">Módulos</a>
            <a href="#faq" className="hover:text-white">Preguntas</a>
            <Link href="/login" className="hover:text-white">Ingresar</Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
