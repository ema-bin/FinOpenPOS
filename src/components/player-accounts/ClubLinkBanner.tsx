"use client";

import { useEffect, useState } from "react";
import Link from "next/link";

type Status = {
  enabled?: boolean;
  authenticated?: boolean;
  linked?: boolean;
  pending?: boolean;
  pendingMessage?: string | null;
  clubName?: string;
  category?: string | null;
};

export function ClubLinkBanner({ slug }: { slug: string }) {
  const [status, setStatus] = useState<Status | null>(null);
  const [hidden, setHidden] = useState(false);

  useEffect(() => {
    if (typeof fetch !== "function") {
      setStatus({ enabled: false });
      return;
    }
    fetch(`/api/player/clubs/${slug}/status`, { cache: "no-store" })
      .then((res) => res.json())
      .then(setStatus)
      .catch(() => setStatus({ enabled: false }));
  }, [slug]);

  if (!status?.enabled || hidden) return null;

  if (!status.authenticated) return null;

  if (status.linked) {
    return (
      <div className="rounded-2xl border border-lime-400/20 bg-lime-400/10 px-4 py-3 text-sm text-lime-100">
        Ya estás vinculado a {status.clubName}.
        {status.category ? ` Categoría: ${status.category}.` : ""}{" "}
        <Link href="/perfil" className="underline">
          Ver mi perfil
        </Link>
      </div>
    );
  }

  if (status.pending) {
    return (
      <div className="rounded-2xl border border-white/10 bg-white/5 px-4 py-3 text-sm text-slate-200">
        {status.pendingMessage || "Tu solicitud está siendo revisada por el complejo."}{" "}
        <Link href="/mis-solicitudes" className="underline">
          Ver estado
        </Link>
      </div>
    );
  }

  return (
    <div className="rounded-2xl border border-white/10 bg-[#111827] px-4 py-4">
      <p className="text-sm font-medium">¿Ya jugaste en este complejo?</p>
      <p className="mt-1 text-sm text-slate-300">Vinculá tu cuenta para acceder a tu información como jugador.</p>
      <div className="mt-3 flex flex-wrap gap-2">
        <Link href={`/vincular/complejo/${slug}`} className="inline-flex min-h-11 items-center rounded-xl bg-lime-400 px-4 text-sm font-semibold text-slate-950">
          Vincular mi ficha
        </Link>
        <Link href="/vincular" className="inline-flex min-h-11 items-center rounded-xl border border-white/15 px-4 text-sm">
          Tengo una invitación
        </Link>
        <button type="button" className="inline-flex min-h-11 items-center rounded-xl px-3 text-sm text-slate-300" onClick={() => setHidden(true)}>
          Ahora no
        </button>
      </div>
    </div>
  );
}
