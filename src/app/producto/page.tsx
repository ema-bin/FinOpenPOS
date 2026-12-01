import type { Metadata } from "next";
import dynamic from "next/dynamic";
import Link from "next/link";
import { Space_Grotesk } from "next/font/google";
import type { ReactNode } from "react";
import { ChevronDownIcon, ClipboardCheckIcon, MenuIcon, SendIcon, ZapIcon } from "lucide-react";
import { BRAND, LOGIN_HREF, SITE_URL, signupTarget } from "./brand";
import {
  AUTOMATIONS,
  AUTOMATION_MODES,
  CUSTOMIZATION,
  JOURNEY,
  JOURNEY_TARGETS,
  ORIGIN_STEPS,
  PAINS,
  faqFor,
  moduleById,
  type AutomationMode,
} from "./content";
import {
  ClosureMockup,
  ClubSettingsMockup,
  CourtGridMockup,
  HeroComposition,
  PlayersMockup,
  SignageMockup,
  SponsorsMockup,
  TournamentMockup,
  WhatsAppBubble,
  cx,
} from "./mockups";
import { Reveal } from "./interactive";
import { BrandLogo, Container, CtaLink, Eyebrow, SectionHeading, SignupCta } from "./ui";
import "./landing.css";

const ComplexMap = dynamic(() => import("./complex-map").then((mod) => mod.ComplexMap));
const ModulesExplorer = dynamic(() => import("./modules-explorer").then((mod) => mod.ModulesExplorer));
const Ecosystem = dynamic(() => import("./interactive").then((mod) => mod.Ecosystem));

const display = Space_Grotesk({ subsets: ["latin"], weight: ["500", "700"], variable: "--font-display" });

const TITLE = `${BRAND.name} · Gestión integral para complejos de pádel`;

export const metadata: Metadata = {
  metadataBase: SITE_URL ? new URL(SITE_URL) : undefined,
  title: TITLE,
  description: BRAND.description,
  keywords: ["software para clubes de pádel", "gestión de complejos de pádel", "turnos de pádel", "torneos de pádel", "sistema para canchas", "Argentina"],
  alternates: SITE_URL ? { canonical: "/producto" } : undefined,
  openGraph: {
    title: TITLE,
    description: "Turnos, packs, clases, torneos, cantina, caja, Mercado Pago, publicidades y cartelería digital en una sola plataforma.",
    type: "website",
    locale: "es_AR",
    siteName: BRAND.name,
  },
  twitter: { card: "summary_large_image", title: TITLE, description: BRAND.description },
  robots: { index: true, follow: true },
};

const NAV_LINKS = [
  { href: "#historia", label: "Historia" },
  { href: "#complejo", label: "El complejo" },
  { href: "#modulos", label: "Módulos" },
  { href: "#automatizaciones", label: "Automatizaciones" },
  { href: "#preguntas", label: "Preguntas" },
];

const MODE_ICONS: Record<AutomationMode, typeof ZapIcon> = {
  auto: ZapIcon,
  assisted: ClipboardCheckIcon,
  send: SendIcon,
};

const DEMO_TILES: Array<{ title: string; body: string; visual: ReactNode }> = [
  {
    title: "Grilla de ocupación",
    body: "Cada cancha y cada franja con su estado: cobrado, pago parcial, clase, torneo o libre.",
    visual: <CourtGridMockup />,
  },
  {
    title: "Organización de torneos",
    body: "Zonas y horarios calculados con las restricciones de cada pareja, y playoffs con vista previa.",
    visual: <TournamentMockup />,
  },
  {
    title: "Gestión de sponsors",
    body: "Logos que se ubican solos en los fliers de horarios, posiciones y resultados.",
    visual: <SponsorsMockup />,
  },
  {
    title: "Cartelería digital",
    body: "Pantallas que cambian de contenido según el día y la franja horaria.",
    visual: <SignageMockup />,
  },
  {
    title: "Caja y conciliación",
    body: "Cierre por medio de pago y cruce sugerido con la liquidación de Mercado Pago.",
    visual: <ClosureMockup />,
  },
  {
    title: "Administración de clientes",
    body: "Una ficha por persona, con aviso de duplicados y toda su actividad en el club.",
    visual: <PlayersMockup />,
  },
];

function SiteHeader() {
  return (
    <header className="sticky top-0 z-50 border-b border-white/[0.06] bg-cc-ink/80 backdrop-blur-xl">
      <Container className="flex h-16 items-center justify-between gap-4">
        <a href="#inicio" className="rounded-lg focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-cc-lime/50" aria-label={`${BRAND.name}, ir al inicio`}>
          <BrandLogo />
        </a>
        <nav aria-label="Secciones" className="hidden items-center gap-7 text-sm text-cc-muted lg:flex">
          {NAV_LINKS.map((link) => (
            <a key={link.href} href={link.href} className="transition hover:text-cc-text">
              {link.label}
            </a>
          ))}
        </nav>
        <div className="flex items-center gap-2 sm:gap-4">
          <Link href={LOGIN_HREF} className="hidden text-sm font-semibold text-cc-text/80 transition hover:text-cc-text sm:block">
            Ingresar
          </Link>
          <SignupCta className="whitespace-nowrap px-4 py-2.5 text-xs max-sm:[&>svg]:hidden sm:px-5 sm:text-sm">Probalo gratis</SignupCta>
          <details className="group relative lg:hidden">
            <summary className="flex h-10 w-10 cursor-pointer list-none items-center justify-center rounded-full border border-white/15 text-cc-text [&::-webkit-details-marker]:hidden">
              <MenuIcon className="h-4 w-4" aria-hidden />
              <span className="sr-only">Abrir menú</span>
            </summary>
            <nav aria-label="Secciones" className="absolute right-0 top-12 w-56 rounded-2xl border border-white/10 bg-cc-surface p-2 shadow-2xl">
              {NAV_LINKS.map((link) => (
                <a key={link.href} href={link.href} className="block rounded-xl px-4 py-2.5 text-sm text-cc-text hover:bg-white/[0.05]">
                  {link.label}
                </a>
              ))}
              <Link href={LOGIN_HREF} className="block rounded-xl px-4 py-2.5 text-sm text-cc-muted hover:bg-white/[0.05] sm:hidden">
                Ingresar
              </Link>
            </nav>
          </details>
        </div>
      </Container>
    </header>
  );
}

function Hero() {
  return (
    <section id="inicio" aria-labelledby="hero-title" className="relative overflow-hidden bg-cc-ink">
      <div className="cc-grid pointer-events-none absolute inset-0 [mask-image:radial-gradient(ellipse_at_top,black_30%,transparent_75%)]" />
      <div className="pointer-events-none absolute -right-40 top-10 h-[520px] w-[520px] rounded-full bg-cc-lime/10 blur-[140px]" />
      <Container className="relative grid items-center gap-14 pb-24 pt-14 sm:pt-20 lg:grid-cols-[1fr_1.1fr] lg:gap-12 lg:pb-32 lg:pt-20">
        <div>
          <Eyebrow>Creado desde adentro del pádel</Eyebrow>
          <h1 id="hero-title" className="font-display mt-6 text-balance text-[2.5rem] font-bold leading-[1.04] tracking-tight text-cc-text sm:text-[3.4rem] xl:text-[3.9rem]">
            Tu club es mucho más que una cancha.{" "}
            <span className="text-cc-muted">
              Tu sistema <span className="text-cc-lime">también</span> debería serlo.
            </span>
          </h1>
          <p className="mt-7 max-w-xl text-pretty text-lg leading-relaxed text-cc-muted sm:text-xl">
            Gestioná todo tu complejo desde una sola plataforma. Simplificá la operación, aprovechá cada espacio y descubrí nuevas oportunidades para hacer crecer tu club.
          </p>
          <div className="mt-10 flex flex-col gap-3 sm:flex-row">
            <SignupCta>Probalo gratis</SignupCta>
            <CtaLink href="#complejo" variant="outline-dark" arrow={false}>
              Descubrí cómo funciona
              <ChevronDownIcon className="h-4 w-4" aria-hidden />
            </CtaLink>
          </div>
          <p className="mt-5 text-sm text-cc-muted">Acceso inicial gratuito para complejos de pádel de Argentina.</p>
        </div>
        <div className="relative lg:pl-6">
          <HeroComposition />
        </div>
      </Container>
      <div className="relative border-y border-white/[0.06] bg-cc-deep">
        <Container className="grid grid-cols-2 divide-white/[0.06] py-6 text-sm sm:grid-cols-4 sm:divide-x">
          {[
            ["12 módulos", "integrados entre sí"],
            ["Una ficha", "por cliente en todo el club"],
            ["Sin instalar", "computadora, tablet o celular"],
            ["Nacido en", BRAND.originClub],
          ].map(([strong, text]) => (
            <p key={strong} className="px-0 py-2 sm:px-6 sm:first:pl-0">
              <span className="font-display block font-bold text-cc-text">{strong}</span>
              <span className="text-cc-muted">{text}</span>
            </p>
          ))}
        </Container>
      </div>
    </section>
  );
}

function Story() {
  return (
    <section id="historia" aria-labelledby="historia-title" className="relative overflow-hidden bg-cc-paper py-24 text-cc-ink sm:py-32">
      <div className="cc-grid-light pointer-events-none absolute inset-0 [mask-image:linear-gradient(to_bottom,black,transparent_70%)]" />
      <Container className="relative grid gap-16 lg:grid-cols-[1.05fr_0.95fr] lg:gap-20">
        <div>
          <SectionHeading id="historia-title" tone="light" eyebrow="Nuestra historia" title="No lo imaginamos desde una oficina. Lo construimos desde una cancha." />
          <div className="mt-8 space-y-5 text-lg leading-relaxed text-cc-slate">
            <p>
              {BRAND.name} nació dentro de <strong className="font-semibold text-cc-ink">{BRAND.originClub}</strong>, un complejo de pádel de {BRAND.originPlace}. No empezó como un producto: empezó como la respuesta a lo que el club necesitaba resolver cada día.
            </p>
            <p>
              Primero fue la grilla de turnos. Después, el torneo que había que organizar, la caja que había que cerrar, los cobros por Mercado Pago, los sponsors y las pantallas del bar. Cada necesidad se convirtió en un módulo, y cada módulo se conectó con los anteriores.
            </p>
          </div>
          <figure className="mt-12 border-l-4 border-cc-lime pl-6">
            <blockquote className="font-display text-2xl font-bold leading-snug tracking-tight text-cc-ink sm:text-3xl">
              “No desarrollamos funcionalidades simplemente para tenerlas. Las desarrollamos porque las necesitábamos.”
            </blockquote>
          </figure>
        </div>

        <Reveal>
          <div className="relative rounded-[2rem] bg-cc-ink p-6 text-cc-text sm:p-10">
            <div className="cc-court-lines pointer-events-none absolute inset-0 rounded-[2rem] opacity-60" />
            <div className="relative grid grid-cols-[1fr_auto_1fr] gap-x-4 text-[11px] font-bold uppercase tracking-[0.2em] text-cc-muted">
              <span>La necesidad</span>
              <span />
              <span className="text-right">La solución</span>
            </div>
            <ol className="relative mt-6 space-y-5">
              {ORIGIN_STEPS.map((step, index) => (
                <li key={step.need} className="grid grid-cols-[1fr_auto_1fr] items-center gap-x-4">
                  <p className="text-sm leading-snug text-cc-muted">{step.need}</p>
                  <span className="flex h-8 w-8 items-center justify-center rounded-full border border-cc-lime/40 bg-cc-ink text-xs font-bold tabular-nums text-cc-lime">
                    {index + 1}
                  </span>
                  <p className="text-right text-sm font-semibold leading-snug text-cc-text">{step.answer}</p>
                </li>
              ))}
            </ol>
            <p className="font-display relative mt-10 border-t border-white/10 pt-6 text-lg font-bold leading-snug text-cc-text">
              {BRAND.concept}
            </p>
          </div>
        </Reveal>
      </Container>
    </section>
  );
}

function Pains() {
  return (
    <section id="problemas" aria-labelledby="problemas-title" className="bg-cc-ink py-24 sm:py-32">
      <Container>
        <div className="grid gap-12 lg:grid-cols-[0.8fr_1.2fr] lg:gap-20">
          <div className="lg:sticky lg:top-28 lg:self-start">
            <SectionHeading
              id="problemas-title"
              eyebrow="El día a día"
              title="Un complejo tiene muchas partes en movimiento."
              lead="Si gestionás un club, conocés esta lista. No es falta de orden: cada área suele funcionar con su propia herramienta, y unirlas lleva tiempo."
            />
          </div>
          <ol className="divide-y divide-white/[0.07] border-y border-white/[0.07]">
            {PAINS.map((pain, index) => (
              <li key={pain.title} className="grid gap-2 py-7 sm:grid-cols-[4rem_1fr] sm:gap-6">
                <span className="font-display text-sm font-bold tabular-nums text-cc-lime">{String(index + 1).padStart(2, "0")}</span>
                <div>
                  <h3 className="font-display text-xl font-bold text-cc-text sm:text-2xl">{pain.title}</h3>
                  <p className="mt-2 max-w-xl leading-relaxed text-cc-muted">{pain.body}</p>
                </div>
              </li>
            ))}
          </ol>
        </div>
        <p className="font-display mx-auto mt-16 max-w-3xl text-center text-2xl font-bold leading-snug text-cc-text sm:text-3xl">
          {BRAND.name} reúne todas esas partes en un mismo sistema, <span className="text-cc-lime">para que tu equipo trabaje sobre la misma información.</span>
        </p>
      </Container>
    </section>
  );
}

function Complex() {
  return (
    <section id="complejo" aria-labelledby="complejo-title" className="bg-cc-mist py-24 sm:py-32">
      <Container>
        <SectionHeading
          id="complejo-title"
          tone="light"
          eyebrow="El complejo"
          title="Cada espacio. Una oportunidad."
          lead="Recorré un complejo y elegí cada área para ver qué podés hacer desde la plataforma y cómo ayuda a aprovecharla mejor."
        />
        <div className="mt-12 sm:mt-16">
          <ComplexMap />
        </div>
      </Container>
    </section>
  );
}

function Modules() {
  return (
    <section id="modulos" aria-labelledby="modulos-title" className="bg-cc-ink py-24 sm:py-32">
      <Container>
        <SectionHeading
          id="modulos-title"
          eyebrow="Módulos"
          title="Todo lo que tu club necesita, en cuatro áreas."
          lead="Activá solo lo que usás hoy y sumá el resto cuando lo necesites. Todos los módulos comparten los mismos clientes, la misma grilla y la misma caja."
        />
        <div className="mt-12 sm:mt-16">
          <ModulesExplorer />
        </div>
      </Container>
    </section>
  );
}

function Integration() {
  return (
    <section id="integracion" aria-labelledby="integracion-title" className="bg-cc-paper py-24 text-cc-ink sm:py-32">
      <Container>
        <SectionHeading
          id="integracion-title"
          tone="light"
          eyebrow="Integración"
          title="Un mismo cliente. Un mismo sistema."
          lead="Seguí una semana de una jugadora en el club. Cada cosa que hace queda registrada una sola vez y llega sola adonde tiene que llegar."
        />

        <div className="mt-14 rounded-[2rem] border border-cc-ink/10 bg-white p-6 sm:p-10">
          <div className="flex items-center justify-between gap-4">
            <p className="font-display text-lg font-bold">Martina, jugadora de 6ta</p>
            <span className="rounded-full bg-cc-mist px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-cc-slate">Recorrido ilustrativo</span>
          </div>
          <ol className="relative mt-8 grid gap-6 lg:grid-cols-5 lg:gap-4">
            <span className="absolute left-5 top-5 hidden h-[calc(100%-2.5rem)] w-px bg-cc-ink/10 max-lg:block" aria-hidden />
            <span className="absolute left-5 right-5 top-5 hidden h-px bg-gradient-to-r from-cc-lime-deep/60 via-cc-lime-deep/30 to-cc-lime-deep/60 lg:block" aria-hidden />
            {JOURNEY.map((step) => {
              const entry = moduleById(step.id);
              return (
                <li key={step.id} className="relative flex gap-4 lg:flex-col lg:gap-0">
                  <span className="relative z-10 flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-cc-ink text-cc-lime ring-4 ring-white">
                    <entry.icon className="h-4 w-4" aria-hidden />
                  </span>
                  <div className="lg:mt-5">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-cc-lime-deep">{step.moment}</p>
                    <p className="font-display mt-1 font-bold leading-snug">{step.title}</p>
                    <p className="mt-1.5 text-sm leading-relaxed text-cc-slate">{step.detail}</p>
                    <p className="mt-2 text-xs font-semibold text-cc-ink/70">{entry.name}</p>
                  </div>
                </li>
              );
            })}
          </ol>
          <div className="mt-10 flex items-center gap-3 text-xs font-bold uppercase tracking-[0.2em] text-cc-slate" aria-hidden>
            <span className="h-px flex-1 bg-cc-ink/10" />
            Todo converge en
            <span className="h-px flex-1 bg-cc-ink/10" />
          </div>
          <ul className="mt-6 grid gap-3 md:grid-cols-3">
            {JOURNEY_TARGETS.map((target) => (
              <li key={target.title} className="rounded-2xl bg-cc-ink p-5 text-cc-text">
                <p className="font-display font-bold text-cc-lime">{target.title}</p>
                <p className="mt-1.5 text-sm leading-relaxed text-cc-muted">{target.body}</p>
              </li>
            ))}
          </ul>
        </div>

        <div className="mt-20">
          <h3 className="font-display text-2xl font-bold tracking-tight sm:text-3xl">Explorá cómo se relacionan los módulos</h3>
          <p className="mt-2 max-w-2xl text-cc-slate">Elegí un módulo para ver con cuáles comparte información y para qué.</p>
          <div className="mt-10">
            <Ecosystem />
          </div>
        </div>
      </Container>
    </section>
  );
}

function Automations() {
  const modes = Object.keys(AUTOMATION_MODES) as AutomationMode[];
  return (
    <section id="automatizaciones" aria-labelledby="automatizaciones-title" className="bg-cc-ink py-24 sm:py-32">
      <Container>
        <SectionHeading
          id="automatizaciones-title"
          eyebrow="Automatizaciones"
          title="Que tu equipo se ocupe del club. Que el sistema se ocupe de las tareas repetitivas."
          lead="Estas son las tareas que la plataforma resuelve hoy. Te mostramos con claridad cuáles corren solas y cuáles te esperan para que las revises o las envíes."
        />
        <div className="mt-14 grid gap-5 lg:grid-cols-3">
          {modes.map((mode) => {
            const Icon = MODE_ICONS[mode];
            const items = AUTOMATIONS.filter((item) => item.mode === mode);
            return (
              <div key={mode} className={cx("flex flex-col rounded-[1.75rem] border p-6 sm:p-7", mode === "auto" ? "border-cc-lime/40 bg-cc-surface" : "border-white/[0.08] bg-cc-deep")}>
                <div className="flex items-center gap-3">
                  <span className={cx("flex h-10 w-10 items-center justify-center rounded-xl", mode === "auto" ? "bg-cc-lime text-cc-ink" : "bg-white/[0.07] text-cc-lime")}>
                    <Icon className="h-5 w-5" aria-hidden />
                  </span>
                  <div>
                    <h3 className="font-display text-lg font-bold text-cc-text">{AUTOMATION_MODES[mode].label}</h3>
                    <p className="text-sm text-cc-muted">{AUTOMATION_MODES[mode].body}</p>
                  </div>
                </div>
                <ul className="mt-6 space-y-5">
                  {items.map((item) => (
                    <li key={item.title} className="border-t border-white/[0.07] pt-5">
                      <p className="font-semibold text-cc-text">{item.title}</p>
                      <p className="mt-1.5 text-sm leading-relaxed text-cc-muted">{item.body}</p>
                    </li>
                  ))}
                </ul>
                {mode === "send" && (
                  <div className="mt-auto flex justify-end pt-8" role="img" aria-label="Ejemplo ilustrativo de invitación a un torneo lista para enviar por WhatsApp.">
                    <WhatsAppBubble time="10:02" lines={["Hola Martina! Ya está abierta la inscripción al *torneo de 6ta*. Cupos limitados. Te anotás?"]} />
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </Container>
    </section>
  );
}

function ProductTour() {
  return (
    <section id="producto" aria-labelledby="producto-title" className="bg-cc-paper py-24 text-cc-ink sm:py-32">
      <Container>
        <SectionHeading
          id="producto-title"
          tone="light"
          eyebrow="El producto"
          title="Así se ve por dentro."
          lead="Pantallas representativas de funciones disponibles hoy en la plataforma. Los nombres y las cifras son ilustrativos."
        />
        <div className="mt-14 grid gap-5 lg:grid-cols-2">
          {DEMO_TILES.map((tile, index) => (
            <Reveal key={tile.title} delay={(index % 2) * 100}>
              <article className="flex h-full flex-col rounded-[1.75rem] border border-cc-ink/10 bg-white p-4 sm:p-6">
                <div className="px-2 pt-1">
                  <h3 className="font-display text-xl font-bold">{tile.title}</h3>
                  <p className="mt-1 text-sm leading-relaxed text-cc-slate">{tile.body}</p>
                </div>
                <div className="mt-5 flex flex-1 items-center rounded-2xl bg-cc-ink p-3 sm:p-5">
                  <div className="w-full">{tile.visual}</div>
                </div>
              </article>
            </Reveal>
          ))}
        </div>
      </Container>
    </section>
  );
}

function Customization() {
  return (
    <section id="personalizacion" aria-labelledby="personalizacion-title" className="bg-cc-ink py-24 sm:py-32">
      <Container className="grid items-center gap-14 lg:grid-cols-2 lg:gap-20">
        <div>
          <SectionHeading
            id="personalizacion-title"
            eyebrow="Personalización"
            title="Tu club. Tu forma de trabajar."
            lead="Cada complejo funciona distinto. La plataforma se configura según tus canchas, tus horarios, tu marca y tu equipo."
          />
          <dl className="mt-10 divide-y divide-white/[0.07] border-y border-white/[0.07]">
            {CUSTOMIZATION.map((item) => (
              <div key={item.title} className="grid gap-1 py-5 sm:grid-cols-[10rem_1fr] sm:gap-6">
                <dt className="font-display font-bold text-cc-lime">{item.title}</dt>
                <dd className="leading-relaxed text-cc-muted">{item.body}</dd>
              </div>
            ))}
          </dl>
        </div>
        <Reveal>
          <ClubSettingsMockup />
        </Reveal>
      </Container>
    </section>
  );
}

function Launch() {
  const target = signupTarget();
  return (
    <section id="empezar" aria-labelledby="empezar-title" className="bg-cc-ink pb-24 sm:pb-32">
      <Container>
        <div className="relative overflow-hidden rounded-[2.5rem] bg-cc-lime px-6 py-16 text-cc-ink sm:px-14 sm:py-20">
          <div className="pointer-events-none absolute inset-0 opacity-[0.12] [background-image:linear-gradient(90deg,transparent_calc(50%-1px),rgba(11,16,24,0.35)_calc(50%-1px),rgba(11,16,24,0.35)_calc(50%+1px),transparent_calc(50%+1px)),linear-gradient(transparent_calc(50%-1px),rgba(11,16,24,0.35)_calc(50%-1px),rgba(11,16,24,0.35)_calc(50%+1px),transparent_calc(50%+1px))]" />
          <div className="relative mx-auto max-w-3xl text-center">
            <p className="text-xs font-bold uppercase tracking-[0.22em] text-cc-ink/70">Lanzamiento</p>
            <h2 id="empezar-title" className="font-display mt-4 text-balance text-4xl font-bold leading-[1.05] tracking-tight sm:text-6xl">
              El próximo club puede ser el tuyo.
            </h2>
            <p className="mx-auto mt-6 max-w-2xl text-pretty text-lg leading-relaxed text-cc-ink/80">
              Estamos abriendo {BRAND.name} a nuevos complejos de pádel de Argentina. Creá tu club, configurá tus canchas y descubrí todo lo que podés hacer desde una sola plataforma.
            </p>
            <div className="mt-10 flex flex-col items-center justify-center gap-3 sm:flex-row">
              {target.mode === "pending" ? (
                <span aria-disabled="true" className="inline-flex cursor-not-allowed items-center justify-center rounded-full bg-cc-ink/80 px-7 py-4 text-sm font-bold text-cc-text/70">
                  Crear mi club gratis
                </span>
              ) : (
                <SignupCta variant="ink" className="px-7 py-4">
                  Crear mi club gratis
                </SignupCta>
              )}
              <CtaLink href={LOGIN_HREF} variant="outline-light" arrow={false} className="px-7 py-4">
                Ya tengo cuenta
              </CtaLink>
            </div>
            {target.mode !== "signup" && (
              <p className="mx-auto mt-6 max-w-xl text-sm text-cc-ink/70">
                {target.mode === "contact"
                  ? "Mientras terminamos el alta autogestionada, habilitamos cada club a pedido: escribinos y te damos acceso."
                  : "El alta de nuevos clubes se habilita muy pronto desde esta página."}
              </p>
            )}
          </div>
        </div>
      </Container>
    </section>
  );
}

function Faq() {
  const items = faqFor(signupTarget().mode);
  return (
    <section id="preguntas" aria-labelledby="preguntas-title" className="bg-cc-paper py-24 text-cc-ink sm:py-32">
      <Container className="grid gap-12 lg:grid-cols-[0.8fr_1.2fr] lg:gap-20">
        <div className="lg:sticky lg:top-28 lg:self-start">
          <SectionHeading id="preguntas-title" tone="light" eyebrow="Preguntas frecuentes" title="Lo que conviene saber antes de empezar." />
          <div className="mt-8">
            <SignupCta variant="ink">Crear mi club gratis</SignupCta>
          </div>
        </div>
        <div className="divide-y divide-cc-ink/10 border-y border-cc-ink/10">
          {items.map((item) => (
            <details key={item.q} className="group py-1">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 rounded-lg py-5 text-lg font-semibold focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-cc-lime-deep/30 [&::-webkit-details-marker]:hidden">
                {item.q}
                <ChevronDownIcon className="h-5 w-5 shrink-0 text-cc-slate transition-transform group-open:rotate-180" aria-hidden />
              </summary>
              <p className="pb-6 pr-10 leading-relaxed text-cc-slate">{item.a}</p>
            </details>
          ))}
        </div>
      </Container>
    </section>
  );
}

function SiteFooter() {
  return (
    <footer className="bg-cc-ink py-14">
      <Container className="grid gap-10 md:grid-cols-[1.4fr_1fr]">
        <div>
          <BrandLogo />
          <p className="mt-4 max-w-md text-sm leading-relaxed text-cc-muted">{BRAND.concept}</p>
          <p className="mt-6 text-xs text-cc-muted">Las pantallas, nombres y cifras que se muestran en esta página son ilustrativos.</p>
        </div>
        <nav aria-label="Pie de página" className="grid grid-cols-2 gap-3 text-sm">
          {NAV_LINKS.map((link) => (
            <a key={link.href} href={link.href} className="text-cc-muted transition hover:text-cc-text">
              {link.label}
            </a>
          ))}
          <Link href={LOGIN_HREF} className="text-cc-muted transition hover:text-cc-text">
            Ingresar
          </Link>
        </nav>
      </Container>
      <Container className="mt-12 border-t border-white/[0.06] pt-6 text-xs text-cc-muted">
        © {new Date().getFullYear()} {BRAND.name}. Gestión integral para complejos de pádel.
      </Container>
    </footer>
  );
}

const STRUCTURED_DATA = {
  "@context": "https://schema.org",
  "@type": "SoftwareApplication",
  name: BRAND.name,
  applicationCategory: "BusinessApplication",
  operatingSystem: "Web",
  description: BRAND.description,
  inLanguage: "es-AR",
  ...(SITE_URL ? { url: `${SITE_URL}/producto` } : {}),
};

export default function ProductPage() {
  return (
    <div lang="es-AR" className={`${display.variable} cc-landing min-h-screen overflow-x-clip bg-cc-ink text-cc-text antialiased`}>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(STRUCTURED_DATA) }} />
      <a href="#contenido" className="sr-only z-[60] rounded-full bg-cc-lime px-4 py-2 font-semibold text-cc-ink focus:not-sr-only focus:fixed focus:left-4 focus:top-4">
        Saltar al contenido
      </a>
      <SiteHeader />
      <div id="contenido">
        <Hero />
        <Story />
        <Pains />
        <Complex />
        <Modules />
        <Integration />
        <Automations />
        <ProductTour />
        <Customization />
        <Launch />
        <Faq />
      </div>
      <SiteFooter />
    </div>
  );
}
