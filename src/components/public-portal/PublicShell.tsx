import Link from "next/link";
import type { ReactNode } from "react";

export function PublicShell({
  children,
  clubName,
}: {
  children: ReactNode;
  clubName?: string | null;
}) {
  return (
    <div className="min-h-screen bg-[#0b1220] text-slate-50">
      <header className="sticky top-0 z-40 border-b border-white/10 bg-[#0b1220]/90 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-5xl items-center justify-between gap-3 px-4">
          <Link href="/jugar" className="text-sm font-semibold tracking-wide">
            PadelCentral
          </Link>
          <nav className="flex items-center gap-3 text-sm text-slate-300">
            {clubName ? <span className="hidden max-w-[10rem] truncate sm:inline">{clubName}</span> : null}
            <Link href="/jugar" className="hover:text-white">
              Buscar
            </Link>
            <Link href="/producto" className="hover:text-white">
              Clubes
            </Link>
          </nav>
        </div>
      </header>
      <div className="mx-auto max-w-5xl px-4 py-5">{children}</div>
      <footer className="mx-auto max-w-5xl px-4 pb-8 text-xs text-slate-400">
        Gestionado con PadelCentral
      </footer>
    </div>
  );
}
