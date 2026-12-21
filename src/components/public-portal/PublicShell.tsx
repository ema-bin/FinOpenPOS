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
    <div className="min-h-dvh w-full overflow-x-clip bg-[#0b1220] text-slate-50">
      <header className="sticky top-0 z-40 border-b border-white/10 bg-[#0b1220]/90 pt-[env(safe-area-inset-top)] backdrop-blur">
        <div className="mx-auto flex h-14 w-full max-w-5xl items-center justify-between gap-3 px-4">
          <Link href="/jugar" className="shrink-0 text-sm font-semibold tracking-wide">
            PadelCentral
          </Link>
          <nav className="flex min-w-0 items-center gap-3 text-sm text-slate-300">
            {clubName ? <span className="hidden max-w-[10rem] truncate sm:inline">{clubName}</span> : null}
            <Link href="/jugar" className="hover:text-white">
              Buscar
            </Link>
            <Link href="/home" className="hover:text-white">
              Clubes
            </Link>
          </nav>
        </div>
      </header>
      <div className="mx-auto w-full min-w-0 max-w-5xl px-4 py-5">{children}</div>
      <footer className="mx-auto w-full max-w-5xl px-4 pb-[max(2rem,env(safe-area-inset-bottom))] text-xs text-slate-400">
        Gestionado con PadelCentral
      </footer>
    </div>
  );
}
