import type { ReactNode } from "react";
import { ArrowRightIcon } from "lucide-react";
import { BRAND, signupTarget } from "./brand";
import { cx } from "./mockups";

export function BrandMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={cx("h-8 w-8", className)} aria-hidden="true">
      <rect width="32" height="32" rx="9" fill="#B9F64A" />
      <rect x="7" y="7" width="18" height="18" rx="2.5" fill="none" stroke="#0B1018" strokeWidth="2" />
      <path d="M7 16h18M16 7v6M16 19v6" stroke="#0B1018" strokeWidth="2" />
      <circle cx="21.5" cy="11.5" r="2.4" fill="#0B1018" />
    </svg>
  );
}

export function BrandLogo({ tone = "dark" }: { tone?: "dark" | "light" }) {
  return (
    <span className={cx("font-display flex items-center gap-2.5 whitespace-nowrap text-lg font-bold tracking-tight", tone === "dark" ? "text-cc-text" : "text-cc-ink")}>
      <BrandMark />
      {BRAND.name}
    </span>
  );
}

export function Container({ children, className, wide = false }: { children: ReactNode; className?: string; wide?: boolean }) {
  return <div className={cx("mx-auto w-full px-5 sm:px-8", wide ? "max-w-[90rem]" : "max-w-7xl", className)}>{children}</div>;
}

export function Eyebrow({ children, tone = "dark" }: { children: ReactNode; tone?: "dark" | "light" }) {
  return (
    <p className={cx("flex items-center gap-2.5 text-xs font-bold uppercase tracking-[0.22em]", tone === "dark" ? "text-cc-lime" : "text-cc-lime-deep")}>
      <span className={cx("h-px w-6", tone === "dark" ? "bg-cc-lime" : "bg-cc-lime-deep")} aria-hidden />
      {children}
    </p>
  );
}

export function SectionHeading({
  eyebrow,
  title,
  lead,
  tone = "dark",
  align = "left",
  id,
}: {
  eyebrow: string;
  title: ReactNode;
  lead?: ReactNode;
  tone?: "dark" | "light";
  align?: "left" | "center";
  id?: string;
}) {
  return (
    <div className={cx("max-w-3xl", align === "center" && "mx-auto text-center [&>p:first-child]:justify-center")}>
      <Eyebrow tone={tone}>{eyebrow}</Eyebrow>
      <h2 id={id} className={cx("font-display mt-4 text-balance text-3xl font-bold leading-[1.08] tracking-tight sm:text-5xl", tone === "dark" ? "text-cc-text" : "text-cc-ink")}>
        {title}
      </h2>
      {lead && <p className={cx("mt-5 text-pretty text-lg leading-relaxed", tone === "dark" ? "text-cc-muted" : "text-cc-slate")}>{lead}</p>}
    </div>
  );
}

type CtaVariant = "primary" | "outline-dark" | "outline-light" | "ink";

const CTA_STYLES: Record<CtaVariant, string> = {
  primary: "bg-cc-lime text-cc-ink hover:bg-[#c8ff63] shadow-[0_10px_40px_-10px_rgba(185,246,74,0.6)] focus-visible:ring-cc-lime/50",
  ink: "bg-cc-ink text-cc-text hover:bg-cc-surface focus-visible:ring-cc-ink/30",
  "outline-dark": "border border-white/20 text-cc-text hover:border-white/40 hover:bg-white/[0.04] focus-visible:ring-cc-lime/50",
  "outline-light": "border border-cc-ink/20 text-cc-ink hover:border-cc-ink/40 hover:bg-cc-ink/[0.03] focus-visible:ring-cc-ink/30",
};

const CTA_BASE =
  "group inline-flex items-center justify-center gap-2 rounded-full px-6 py-3.5 text-sm font-bold transition focus-visible:outline-none focus-visible:ring-4";

export function CtaLink({ href, children, variant = "primary", className, arrow = true }: { href: string; children: ReactNode; variant?: CtaVariant; className?: string; arrow?: boolean }) {
  const external = /^https?:\/\//i.test(href);
  return (
    <a href={href} target={external ? "_blank" : undefined} rel={external ? "noopener noreferrer" : undefined} className={cx(CTA_BASE, CTA_STYLES[variant], className)}>
      {children}
      {arrow && <ArrowRightIcon className="h-4 w-4 transition-transform group-hover:translate-x-0.5 motion-reduce:transition-none" aria-hidden />}
    </a>
  );
}

/** CTA de alta: lleva al registro si existe, o al pedido de alta mientras no haya onboarding público. */
export function SignupCta({ children, variant = "primary", className }: { children: ReactNode; variant?: CtaVariant; className?: string }) {
  const target = signupTarget();
  return (
    <CtaLink href={target.href} variant={variant} className={className}>
      {children}
    </CtaLink>
  );
}
