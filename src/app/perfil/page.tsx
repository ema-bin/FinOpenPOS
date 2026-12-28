"use client";

import { FormEvent, useEffect, useState } from "react";
import Link from "next/link";
import { PublicShell } from "@/components/public-portal/PublicShell";
import { ClubSummaryBlocks } from "@/components/player-accounts/ClubSummaryBlocks";
import type { PlayerClubSummary } from "@/lib/player-accounts/club-summary-core";

type Account = {
  firstName: string | null;
  lastName: string | null;
  email: string | null;
  phone: string | null;
  phoneVerified: boolean;
  city: string | null;
  province: string | null;
  createdAt: string;
  avatarUrl: string | null;
};

type Club = {
  clubId: number;
  slug: string | null;
  name: string;
  city: string | null;
  category: string | null;
  femaleCategory: string | null;
  linkStatus: string;
  linkedAt: string | null;
};

export default function PlayerProfilePage() {
  const [account, setAccount] = useState<Account | null>(null);
  const [clubs, setClubs] = useState<Club[]>([]);
  const [clubsLoaded, setClubsLoaded] = useState(false);
  const [summaries, setSummaries] = useState<PlayerClubSummary[] | null>(null);
  const [summaryFailed, setSummaryFailed] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    Promise.all([
      fetch("/api/player/me").then((res) => res.json()),
      fetch("/api/player/clubs").then((res) => res.json()),
    ]).then(([me, linked]) => {
      setAccount(me.account ?? null);
      setClubs(linked.clubs ?? []);
      setClubsLoaded(true);
    });
    fetch("/api/player/club-summaries", { cache: "no-store" })
      .then(async (res) => {
        if (!res.ok) throw new Error();
        setSummaries((await res.json()).summaries ?? []);
      })
      .catch(() => setSummaryFailed(true));
  }, []);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const response = await fetch("/api/player/me", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        firstName: form.get("firstName"),
        lastName: form.get("lastName"),
        city: form.get("city"),
        province: form.get("province"),
      }),
    });
    const body = await response.json().catch(() => ({}));
    setMessage(response.ok ? "Guardamos tus datos." : body.error || "No pudimos guardar.");
    if (body.account) setAccount(body.account);
  }

  return (
    <PublicShell>
      <div className="space-y-6 py-4">
        <h1 className="text-2xl font-semibold">Mi perfil</h1>
        <section className="space-y-3">
          <h2 className="text-lg font-semibold">Tus complejos</h2>
          {clubsLoaded && clubs.length === 0 ? <p className="text-sm text-slate-400">Todavía no vinculaste ninguna ficha.</p> : null}
          {clubs.map((club) => (
            <article key={club.clubId} className="rounded-2xl border border-white/10 p-4">
              <h3 className="font-medium">{club.name}</h3>
              <p className="text-sm text-slate-300">
                {[club.category, club.femaleCategory].filter(Boolean).join(" · ") || "Sin categoría"} · {club.linkStatus === "ACTIVE" ? "Vinculada" : "Suspendida"}
              </p>
              {club.slug ? (
                <div className="mt-2 flex gap-3 text-sm">
                  <Link href={`/${club.slug}/turnos`} className="text-lime-300">
                    Ver turnos
                  </Link>
                  <Link href="/mis-turnos" className="text-lime-300">
                    Mis turnos
                  </Link>
                  <Link href={`/${club.slug}`} className="text-lime-300">
                    Ver complejo
                  </Link>
                </div>
              ) : null}
              {club.linkStatus === "ACTIVE" ? <ClubSummary summaries={summaries} failed={summaryFailed} clubId={club.clubId} /> : null}
            </article>
          ))}
        </section>

        {account ? (
          <form onSubmit={save} className="space-y-3 rounded-3xl border border-white/10 bg-[#111827] p-4">
            <h2 className="text-lg font-semibold">Tus datos</h2>
            <p className="text-sm text-slate-400">{account.email}</p>
            <label className="block text-sm">
              Nombre
              <input name="firstName" defaultValue={account.firstName ?? ""} className="mt-1 min-h-11 w-full rounded-xl border border-white/10 bg-transparent px-3" />
            </label>
            <label className="block text-sm">
              Apellido
              <input name="lastName" defaultValue={account.lastName ?? ""} className="mt-1 min-h-11 w-full rounded-xl border border-white/10 bg-transparent px-3" />
            </label>
            <p className="text-sm text-slate-300">
              Teléfono: {account.phone || "Sin cargar"} {account.phoneVerified ? "· verificado" : "· sin verificar"}
            </p>
            <label className="block text-sm">
              Localidad
              <input name="city" defaultValue={account.city ?? ""} className="mt-1 min-h-11 w-full rounded-xl border border-white/10 bg-transparent px-3" />
            </label>
            <label className="block text-sm">
              Provincia
              <input name="province" defaultValue={account.province ?? ""} className="mt-1 min-h-11 w-full rounded-xl border border-white/10 bg-transparent px-3" />
            </label>
            <button type="submit" className="min-h-11 rounded-xl bg-lime-400 px-4 text-sm font-semibold text-slate-950">
              Guardar
            </button>
            {message ? <p className="text-sm text-slate-300">{message}</p> : null}
          </form>
        ) : (
          <p className="text-sm text-slate-300">Cargando tu cuenta...</p>
        )}

      </div>
    </PublicShell>
  );
}

function ClubSummary({
  summaries,
  failed,
  clubId,
}: {
  summaries: PlayerClubSummary[] | null;
  failed: boolean;
  clubId: number;
}) {
  if (failed) return <p className="mt-3 text-sm text-amber-300">No pudimos cargar el detalle de este complejo.</p>;
  if (!summaries) return <p className="mt-3 text-sm text-slate-400">Cargando el detalle...</p>;
  const summary = summaries.find((item) => item.clubId === clubId);
  return summary ? <ClubSummaryBlocks summary={summary} /> : null;
}
