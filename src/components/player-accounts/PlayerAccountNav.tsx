"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { DownloadIcon } from "lucide-react";
import { clearClubNavCache } from "@/lib/public-portal/nav";
import { clearPlayerPrefs } from "@/lib/public-portal/prefs";
import { SHOW_INSTALL_EVENT, isStandaloneDisplay } from "@/lib/pwa/install";

type SessionState = {
  enabled: boolean;
  authenticated: boolean;
  account: { firstName?: string | null; lastName?: string | null; avatarUrl?: string | null; email?: string | null } | null;
};

export function PlayerAccountNav() {
  const pathname = usePathname();
  const router = useRouter();
  const queryClient = useQueryClient();
  const [session, setSession] = useState<SessionState | null>(null);
  const [open, setOpen] = useState(false);
  const [standalone, setStandalone] = useState(false);

  useEffect(() => {
    const nav = navigator as Navigator & { standalone?: boolean };
    setStandalone(
      isStandaloneDisplay(window.matchMedia("(display-mode: standalone)").matches, nav.standalone)
    );
  }, []);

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
          <Link href="/mis-turnos" className="flex min-h-11 items-center rounded-xl px-3 text-sm hover:bg-white/10" onClick={() => setOpen(false)}>
            Mis turnos
          </Link>
          <Link href="/notificaciones" className="flex min-h-11 items-center rounded-xl px-3 text-sm hover:bg-white/10" onClick={() => setOpen(false)}>
            Notificaciones
          </Link>
          {!standalone ? (
            <button
              type="button"
              className="flex min-h-11 w-full items-center gap-2 rounded-xl px-3 text-left text-sm hover:bg-white/10"
              onClick={() => {
                setOpen(false);
                window.dispatchEvent(new Event(SHOW_INSTALL_EVENT));
              }}
            >
              <DownloadIcon className="h-4 w-4 shrink-0" />
              Instalar aplicación
            </button>
          ) : null}
          <button
            type="button"
            className="flex min-h-11 w-full items-center rounded-xl px-3 text-left text-sm hover:bg-white/10"
            onClick={async () => {
              try {
                const { getLocalPushSubscription } = await import("@/lib/push/browser");
                const local = await getLocalPushSubscription();
                await fetch("/api/player/auth/logout", {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({ endpoint: local?.endpoint ?? null }),
                });
                await local?.unsubscribe().catch(() => undefined);
              } catch {
                // Sin conexión el logout remoto puede fallar: se limpia igual.
              }
              // Nada de la sesión anterior queda en este dispositivo: ni la
              // caché de consultas ni favoritos/recientes guardados.
              queryClient.clear();
              clearPlayerPrefs();
              clearClubNavCache();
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
