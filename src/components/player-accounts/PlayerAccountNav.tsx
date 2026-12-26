"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";

type SessionState = {
  enabled: boolean;
  authenticated: boolean;
  account: { firstName?: string | null; lastName?: string | null; avatarUrl?: string | null; email?: string | null } | null;
};

export function PlayerAccountNav() {
  const pathname = usePathname();
  const router = useRouter();
  const [session, setSession] = useState<SessionState | null>(null);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    let cancelled = false;
    if (typeof fetch !== "function") {
      setSession({ enabled: false, authenticated: false, account: null });
      return;
    }
    fetch("/api/player/session", { cache: "no-store" })
      .then((res) => res.json())
      .then((body) => {
        if (!cancelled) setSession(body);
      })
      .catch(() => {
        if (!cancelled) setSession({ enabled: false, authenticated: false, account: null });
      });
    return () => {
      cancelled = true;
    };
  }, [pathname]);

  if (!session?.enabled) return null;

  if (!session.authenticated) {
    const next = encodeURIComponent(pathname || "/jugar");
    return (
      <Link
        href={`/ingresar?next=${next}`}
        className="inline-flex h-11 items-center rounded-xl px-3 text-sm font-medium text-lime-300 hover:bg-white/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lime-400"
      >
        Ingresar
      </Link>
    );
  }

  const label = [session.account?.firstName, session.account?.lastName].filter(Boolean).join(" ") || "Mi cuenta";
  return (
    <div className="relative">
      <button
        type="button"
        aria-label="Menú de cuenta"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
        className="inline-flex h-11 w-11 items-center justify-center overflow-hidden rounded-full border border-white/15 bg-white/5"
      >
        {session.account?.avatarUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={session.account.avatarUrl} alt="" className="h-full w-full object-cover" />
        ) : (
          <span className="text-sm font-semibold text-lime-300">{label.slice(0, 1)}</span>
        )}
      </button>
      {open ? (
        <div className="absolute right-0 z-50 mt-2 w-52 rounded-2xl border border-white/10 bg-[#111827] p-2 shadow-xl">
          <p className="truncate px-3 py-2 text-xs text-slate-400">{label}</p>
          <Link href="/perfil" className="flex min-h-11 items-center rounded-xl px-3 text-sm hover:bg-white/10" onClick={() => setOpen(false)}>
            Mi perfil
          </Link>
          <Link href="/mis-complejos" className="flex min-h-11 items-center rounded-xl px-3 text-sm hover:bg-white/10" onClick={() => setOpen(false)}>
            Mis complejos
          </Link>
          <Link href="/mis-solicitudes" className="flex min-h-11 items-center rounded-xl px-3 text-sm hover:bg-white/10" onClick={() => setOpen(false)}>
            Mis solicitudes
          </Link>
          <Link href="/mis-turnos" className="flex min-h-11 items-center rounded-xl px-3 text-sm hover:bg-white/10" onClick={() => setOpen(false)}>
            Mis turnos
          </Link>
          <button
            type="button"
            className="flex min-h-11 w-full items-center rounded-xl px-3 text-left text-sm hover:bg-white/10"
            onClick={async () => {
              await fetch("/api/player/auth/logout", { method: "POST" });
              setOpen(false);
              router.push("/jugar");
              router.refresh();
            }}
          >
            Cerrar sesión
          </button>
        </div>
      ) : null}
    </div>
  );
}
