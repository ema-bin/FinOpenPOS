"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { HeartIcon, SearchIcon } from "lucide-react";
import { PlayerAccountNav } from "@/components/player-accounts/PlayerAccountNav";

/** Landing comercial: vive en otro dominio, por eso los enlaces usan <a> y no next/link. */
const CLUBS_HREF = "/home";

export function PublicShell({
  children,
}: {
  children: ReactNode;
  clubName?: string | null;
}) {
  return (
    <div className="min-h-dvh w-full overflow-x-clip bg-[#0b1220] text-slate-50 [color-scheme:dark]">
      <header className="sticky top-0 z-40 border-b border-white/10 bg-[#0b1220] pt-[env(safe-area-inset-top)]">
        <div className="mx-auto flex h-12 w-full max-w-6xl items-center justify-between gap-3 px-4">
          <Link href="/jugar" className="flex min-h-11 min-w-0 items-center gap-2" aria-label="PadelCentral, buscar complejos">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/meta/padelcentral-app-icon.svg" alt="" className="h-7 w-7 rounded-lg" />
            <span className="truncate text-sm font-semibold tracking-wide">PadelCentral</span>
          </Link>
          <nav className="flex items-center gap-1">
            <Link
              href="/jugar"
              aria-label="Buscar complejo"
              className="inline-flex h-11 w-11 items-center justify-center rounded-xl text-slate-200 hover:bg-white/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lime-400 sm:w-auto sm:gap-2 sm:px-3"
            >
              <SearchIcon className="h-5 w-5" />
              <span className="hidden text-sm sm:inline">Buscar</span>
            </Link>
            <Link
              href="/jugar#favoritos"
              aria-label="Mis favoritos"
              onClick={(event) => {
                if (window.location.pathname !== "/jugar") return;
                event.preventDefault();
                document.getElementById("favoritos")?.scrollIntoView({ behavior: "smooth", block: "start" });
                window.history.replaceState(null, "", "/jugar#favoritos");
              }}
              className="inline-flex h-11 w-11 items-center justify-center rounded-xl text-slate-200 hover:bg-white/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lime-400 sm:w-auto sm:gap-2 sm:px-3"
            >
              <HeartIcon className="h-5 w-5" />
              <span className="hidden text-sm sm:inline">Favoritos</span>
            </Link>
            <a
              href={CLUBS_HREF}
              className="hidden h-11 items-center rounded-xl px-3 text-sm text-slate-300 hover:bg-white/10 hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lime-400 sm:inline-flex"
            >
              Para clubes
            </a>
            <PlayerAccountNav />
          </nav>
        </div>
      </header>
      <div className="mx-auto w-full min-w-0 max-w-6xl px-4 py-3 sm:py-5">{children}</div>
      <footer className="mx-auto flex w-full max-w-6xl flex-col gap-2 px-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-2 text-xs text-slate-400 sm:flex-row sm:items-center sm:justify-between">
        <a href={CLUBS_HREF} className="inline-flex min-h-11 items-center gap-2 hover:text-slate-200">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/meta/padelcentral-app-icon.svg" alt="" className="h-5 w-5 rounded-md" />
          Gestionado con PadelCentral
        </a>
        <div className="flex flex-wrap gap-x-4 gap-y-1">
          <Link href="/jugar" className="inline-flex min-h-11 items-center hover:text-slate-200">
            Buscar otros complejos
          </Link>
          <a href={CLUBS_HREF} className="inline-flex min-h-11 items-center hover:text-slate-200">
            ¿Tenés un complejo? Conocé PadelCentral
          </a>
        </div>
      </footer>
    </div>
  );
}
