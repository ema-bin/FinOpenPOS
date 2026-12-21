import type { Metadata } from "next";
import dynamic from "next/dynamic";
import Link from "next/link";
import { Space_Grotesk } from "next/font/google";
import { ArrowRightIcon, ChevronDownIcon, MenuIcon, SendIcon } from "lucide-react";
import { BRAND, LOGIN_HREF, SITE_URL, signupTarget } from "./brand";
import { CUSTOMIZATION, JOURNEY, ORIGIN_PROBLEMS, faqFor, moduleById } from "./content";
import { ClubSettingsMockup, HeroComposition } from "./mockups";
import { OperationComparison } from "./operation-comparison";
import { BrandLogo, Container, CtaLink, Eyebrow, SectionHeading, SignupCta } from "./ui";
import "./landing.css";

const ComplexMap = dynamic(() => import("./complex-map").then((mod) => mod.ComplexMap));
const PotentialSimulator = dynamic(() => import("./potential-simulator").then((mod) => mod.PotentialSimulator));
const ModulesExplorer = dynamic(() => import("./modules-explorer").then((mod) => mod.ModulesExplorer));
const Ecosystem = dynamic(() => import("./interactive").then((mod) => mod.Ecosystem));
const AutomationFlows = dynamic(() => import("./automation-flows").then((mod) => mod.AutomationFlows));

const display = Space_Grotesk({ subsets: ["latin"], weight: ["500", "700"], variable: "--font-display" });

const TITLE = `${BRAND.name} · Gestión integral para complejos de pádel`;

export const metadata: Metadata = {
  metadataBase: SITE_URL ? new URL(SITE_URL) : undefined,
  title: TITLE,
  description: BRAND.description,
  keywords: ["software para clubes de pádel", "gestión de complejos de pádel", "turnos de pádel", "torneos de pádel", "sistema para canchas", "Argentina"],
  alternates: SITE_URL ? { canonical: "/home" } : undefined,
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

const SECTION_Y = "py-20 lg:py-24";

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
          <Link href="/jugar" className="hidden whitespace-nowrap text-sm font-semibold text-cc-lime transition hover:text-cc-text sm:inline">
            Quiero jugar
          </Link>
          <Link href={LOGIN_HREF} className="hidden text-sm font-semibold text-cc-text/80 transition hover:text-cc-text sm:block">
            Ingresar
          </Link>
          <SignupCta className="whitespace-nowrap px-4 py-2.5 text-xs max-sm:[&>svg]:hidden sm:px-5 sm:text-sm">Probalo gratis</SignupCta>
          <details className="group relative lg:hidden">
            <summary className="flex h-11 w-11 cursor-pointer list-none items-center justify-center rounded-full border border-white/15 text-cc-text [&::-webkit-details-marker]:hidden">
              <MenuIcon className="h-4 w-4" aria-hidden />
              <span className="sr-only">Abrir menú</span>
            </summary>
            <nav aria-label="Secciones" className="absolute right-0 top-12 w-56 rounded-2xl border border-white/10 bg-cc-surface p-2 shadow-2xl">
              {NAV_LINKS.map((link) => (
                <a key={link.href} href={link.href} className="block rounded-xl px-4 py-3 text-sm text-cc-text hover:bg-white/[0.05]">
                  {link.label}
                </a>
              ))}
              <Link href="/jugar" className="block rounded-xl px-4 py-3 text-sm text-cc-lime hover:bg-white/[0.05]">
                Quiero jugar
              </Link>
              <Link href={LOGIN_HREF} className="block rounded-xl px-4 py-3 text-sm text-cc-muted hover:bg-white/[0.05] sm:hidden">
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
      <div className="pointer-events-none absolute -right-40 top-40 h-[560px] w-[560px] rounded-full bg-cc-lime/10 blur-[140px]" />
      <Container className="relative pb-20 pt-14 sm:pt-20 lg:pb-24">
        <Eyebrow>La plataforma integral de gestión para complejos de pádel</Eyebrow>
        <h1 id="hero-title" className="font-display mt-6 text-[2.35rem] font-bold leading-[1.04] tracking-tight sm:text-[3.25rem] lg:text-[3.6rem] xl:text-[3.9rem]">
          <span className="block text-cc-text">Tu club es mucho más que una cancha.</span>
          <span className="block text-cc-lime">Tu sistema también debería serlo.</span>
        </h1>
        <div className="mt-8 grid gap-8 lg:grid-cols-[1fr_auto] lg:items-end lg:gap-16">
          <p className="max-w-2xl text-pretty text-lg leading-relaxed text-cc-muted sm:text-xl">
            Gestioná todo tu complejo desde una sola plataforma, sin herramientas sueltas. Aprovechá cada espacio y sumá actividades a medida que el club crece.
          </p>
          <div>
            <div className="flex flex-col gap-3 sm:flex-row">
              <SignupCta>Probalo gratis</SignupCta>
              <CtaLink href="/jugar" variant="outline-dark" arrow={false}>
                Quiero jugar
              </CtaLink>
              <CtaLink href="#complejo" variant="outline-dark" arrow={false}>
                Descubrí cómo funciona
                <ChevronDownIcon className="h-4 w-4" aria-hidden />
              </CtaLink>
            </div>
            <p className="mt-4 text-sm text-cc-muted">Acceso inicial gratuito para complejos de pádel de Argentina.</p>
          </div>
        </div>
        <div className="mt-12 lg:mt-16">
          <HeroComposition />
        </div>
      </Container>
      <div className="relative border-y border-white/[0.06] bg-cc-deep">
        <Container className="grid grid-cols-2 divide-white/[0.06] py-5 text-sm sm:grid-cols-4 sm:divide-x">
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

function Origin() {
  return (
    <section id="historia" aria-labelledby="historia-title" className={`relative overflow-hidden bg-cc-paper text-cc-ink ${SECTION_Y}`}>
      <div className="cc-grid-light pointer-events-none absolute inset-0 [mask-image:linear-gradient(to_bottom,black,transparent_70%)]" />
      <Container className="relative grid items-start gap-12 lg:grid-cols-2 lg:gap-16">
        <div>
          <SectionHeading id="historia-title" tone="light" eyebrow={`Nacido en ${BRAND.originClub}`} title="No lo imaginamos desde una oficina. Lo construimos desde una cancha." />
          <p className="font-display mt-8 text-2xl font-bold tracking-tight">Cada funcionalidad tiene una razón de existir.</p>
          <p className="mt-4 text-lg leading-relaxed text-cc-slate">
            {BRAND.name} no nació de imaginar cómo debería funcionar un club de pádel. Nació de gestionarlo todos los días en {BRAND.originPlace}. Y sigue evolucionando con cada nueva
            necesidad.
          </p>
          <figure className="mt-10 border-l-4 border-cc-lime pl-6">
            <blockquote className="font-display text-xl font-bold leading-snug tracking-tight sm:text-2xl">
              “No desarrollamos funcionalidades simplemente para tenerlas. Las desarrollamos porque las necesitábamos.”
            </blockquote>
          </figure>
        </div>

        <div className="relative rounded-[2rem] bg-cc-ink p-6 text-cc-text sm:p-8">
          <div className="cc-court-lines pointer-events-none absolute inset-0 rounded-[2rem] opacity-50" />
          <div className="relative hidden grid-cols-[1fr_1.5rem_1fr] gap-x-4 text-xs font-bold uppercase tracking-[0.18em] sm:grid">
            <span className="text-cc-muted">El problema en el club</span>
            <span />
            <span className="text-cc-lime">La solución</span>
          </div>
          <ol className="relative divide-y divide-white/[0.08] sm:mt-4">
            {ORIGIN_PROBLEMS.map((item) => (
              <li key={item.problem} className="grid gap-1.5 py-4 sm:grid-cols-[1fr_1.5rem_1fr] sm:items-center sm:gap-x-4">
                <p className="text-sm leading-snug text-cc-muted">{item.problem}</p>
                <ArrowRightIcon className="hidden h-4 w-4 text-cc-lime sm:block" aria-hidden />
                <p className="text-sm font-semibold leading-snug text-cc-text">
                  <span className="sr-only">Solución: </span>
                  {item.solution}
                </p>
              </li>
            ))}
          </ol>
          <p className="font-display relative mt-4 border-t border-white/10 pt-5 text-lg font-bold leading-snug">{BRAND.concept}</p>
        </div>
      </Container>
    </section>
  );
}

function Complex() {
  return (
    <section id="complejo" aria-labelledby="complejo-title" className={`relative overflow-hidden bg-cc-ink ${SECTION_Y}`}>
      <div className="cc-grid pointer-events-none absolute inset-0 opacity-50 [mask-image:radial-gradient(ellipse_at_center,black_20%,transparent_70%)]" />
      <Container wide className="relative">
        <SectionHeading
          id="complejo-title"
          eyebrow="El complejo"
          title="Cada espacio. Una oportunidad."
          lead="Recorré un complejo como el tuyo. Elegí un espacio y descubrí qué oportunidad tiene, qué problema resuelve y cómo se ve en la plataforma."
        />
        <div className="mt-10 sm:mt-14">
          <ComplexMap />
        </div>
        <div className="mt-14 flex flex-col items-start justify-between gap-6 rounded-[2rem] border border-cc-lime/25 bg-cc-surface/70 p-6 sm:flex-row sm:items-center sm:p-8">
          <div>
            <p className="font-display text-2xl font-bold text-cc-text">¿Cuántas de estas oportunidades tiene tu club?</p>
            <p className="mt-1 text-cc-muted">Empezá gratis y descubrilo en tu propio complejo.</p>
          </div>
          <SignupCta className="shrink-0">Probalo gratis</SignupCta>
        </div>
      </Container>
    </section>
  );
}

function Simulator() {
  return (
    <section id="simulador" aria-labelledby="simulador-title" className={`bg-cc-mist text-cc-ink ${SECTION_Y}`}>
      <Container>
        <SectionHeading
          id="simulador-title"
          tone="light"
          eyebrow="Simulador"
          title="¿Cuánto potencial tiene tu club?"
          lead="Un ejemplo conservador para empezar. Ajustalo a los turnos que hoy quedan libres y a los espacios que podés ofrecerles a tus sponsors."
        />
        <div className="mt-10 sm:mt-12">
          <PotentialSimulator />
        </div>
      </Container>
    </section>
  );
}

function Modules() {
  return (
    <section id="modulos" aria-labelledby="modulos-title" className={`bg-cc-ink ${SECTION_Y}`}>
      <Container>
        <SectionHeading
          id="modulos-title"
          eyebrow="Módulos"
          title="Todo lo que tu club necesita, en cuatro áreas."
          lead="Empezá con lo que usás hoy y sumá actividades cuando el club crezca, sin cambiar de plataforma."
        />
        <div className="mt-10 sm:mt-14">
          <ModulesExplorer />
        </div>
      </Container>
    </section>
  );
}

function Integration() {
  return (
    <section id="integracion" aria-labelledby="integracion-title" className={`bg-cc-paper text-cc-ink ${SECTION_Y}`}>
      <Container>
        <SectionHeading
          id="integracion-title"
          tone="light"
          eyebrow="Integración"
          title="Un mismo cliente. Un mismo sistema."
          lead="La ficha de cada cliente se actualiza sola en turnos, packs, torneos, clases y cantina, sin cargarla otra vez."
        />

        <div className="mt-12 flex items-center gap-3">
          <p className="font-display text-lg font-bold">Una semana de Martina, jugadora de 6ta</p>
          <span className="rounded-full bg-cc-mist px-3 py-1 text-xs font-semibold uppercase tracking-wider text-cc-slate">Ilustrativo</span>
        </div>
        <ol className="relative mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-5 lg:gap-4">
          <span className="absolute left-5 right-5 top-5 hidden h-px bg-cc-lime-deep/40 lg:block" aria-hidden />
          {JOURNEY.map((step) => {
            const entry = moduleById(step.id);
            return (
              <li key={step.id} className="relative flex gap-4 lg:flex-col lg:gap-0">
                <span className="relative z-10 flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-cc-ink text-cc-lime ring-4 ring-cc-paper">
                  <entry.icon className="h-4 w-4" aria-hidden />
                </span>
                <div className="lg:mt-4">
                  <p className="text-xs font-bold uppercase tracking-wider text-cc-lime-deep">
                    {step.moment} · {entry.name}
                  </p>
                  <p className="font-display mt-1 font-bold leading-snug">{step.title}</p>
                  <p className="mt-1 text-sm leading-relaxed text-cc-slate">{step.detail}</p>
                </div>
              </li>
            );
          })}
        </ol>

        <details className="group mt-12 rounded-[1.75rem] border border-cc-ink/10 bg-white">
          <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-4 rounded-[1.75rem] px-5 py-4 font-display text-lg font-bold focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-cc-lime-deep/30 sm:px-6 [&::-webkit-details-marker]:hidden">
            Ver cómo se conecta cada módulo
            <ChevronDownIcon className="h-5 w-5 shrink-0 text-cc-slate transition-transform group-open:rotate-180 motion-reduce:transition-none" aria-hidden />
          </summary>
          <div className="px-3 pb-6 sm:px-6">
            <Ecosystem />
          </div>
        </details>
      </Container>
    </section>
  );
}

function Automations() {
  return (
    <section id="automatizaciones" aria-labelledby="automatizaciones-title" className={`bg-cc-ink ${SECTION_Y}`}>
      <Container>
        <SectionHeading
          id="automatizaciones-title"
          eyebrow="Automatizaciones"
          title="Menos tiempo administrando. Más tiempo haciendo crecer tu club."
          lead="Así funcionan hoy. Elegí un proceso para ver qué hace el sistema solo y en qué momento decidís vos."
        />
        <div className="mt-10 sm:mt-14">
          <AutomationFlows />
        </div>
        <p className="mt-8 flex items-start gap-3 text-sm leading-relaxed text-cc-muted">
          <SendIcon className="mt-0.5 h-4 w-4 shrink-0 text-cc-lime" aria-hidden />
          Además, invitaciones a torneos, turnos libres, recordatorios de deuda y cuotas quedan redactados con el nombre y el detalle, listos para WhatsApp. El envío lo hacés vos.
        </p>
      </Container>
    </section>
  );
}

function Customization() {
  return (
    <section id="personalizacion" aria-labelledby="personalizacion-title" className={`bg-cc-paper text-cc-ink ${SECTION_Y}`}>
      <Container className="grid items-center gap-12 lg:grid-cols-2 lg:gap-16">
        <div>
          <SectionHeading
            id="personalizacion-title"
            tone="light"
            eyebrow="Personalización"
            title="Tu club. Tu forma de trabajar."
            lead="La plataforma se adapta a tus canchas, tus horarios, tu marca y tu equipo."
          />
          <ul className="mt-8 grid gap-x-8 gap-y-5 sm:grid-cols-2">
            {CUSTOMIZATION.map((item) => (
              <li key={item.title} className="border-t border-cc-ink/10 pt-4">
                <p className="font-display font-bold">{item.title}</p>
                <p className="mt-1 text-sm leading-relaxed text-cc-slate">{item.body}</p>
              </li>
            ))}
          </ul>
        </div>
        <div className="rounded-[2rem] bg-cc-ink p-3 sm:p-5">
          <ClubSettingsMockup />
        </div>
      </Container>
    </section>
  );
}

function Launch() {
  const target = signupTarget();
  return (
    <section id="empezar" aria-labelledby="empezar-title" className="bg-cc-ink py-16 sm:py-24">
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
    <section id="preguntas" aria-labelledby="preguntas-title" className={`bg-cc-paper text-cc-ink ${SECTION_Y}`}>
      <Container className="grid gap-12 lg:grid-cols-[0.8fr_1.2fr] lg:gap-20">
        <div className="lg:sticky lg:top-28 lg:self-start">
          <SectionHeading id="preguntas-title" tone="light" eyebrow="Preguntas frecuentes" title="Lo que conviene saber antes de empezar." />
        </div>
        <div className="divide-y divide-cc-ink/10 border-y border-cc-ink/10">
          {items.map((item) => (
            <details key={item.q} className="group py-1">
              <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-4 rounded-lg py-4 text-lg font-semibold focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-cc-lime-deep/30 [&::-webkit-details-marker]:hidden">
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
          <Link href="/privacidad" className="text-cc-muted transition hover:text-cc-text">
            Privacidad
          </Link>
          <Link href="/jugar" className="text-cc-muted transition hover:text-cc-text">
            Quiero jugar
          </Link>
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
  ...(SITE_URL ? { url: `${SITE_URL}/home` } : {}),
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
        <Origin />
        <OperationComparison />
        <Complex />
        <Simulator />
        <Modules />
        <Integration />
        <Automations />
        <Customization />
        <Launch />
        <Faq />
      </div>
      <SiteFooter />
    </div>
  );
}
