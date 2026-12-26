"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { PublicShell } from "@/components/public-portal/PublicShell";
import { readPlayerPrefs } from "@/lib/public-portal/prefs";

type Club = {
  slug: string | null;
  name: string;
  city: string | null;
  category: string | null;
  femaleCategory: string | null;
  linkStatus: string;
};

export default function MyClubsPage() {
  const [clubs, setClubs] = useState<Club[]>([]);
  const [favorites, setFavorites] = useState<string[]>([]);
  const [recent, setRecent] = useState<string[]>([]);

  useEffect(() => {
    fetch("/api/player/clubs")
      .then((res) => res.json())
      .then((body) => setClubs(body.clubs ?? []));
    const prefs = readPlayerPrefs();
    setFavorites(prefs.favorites);
    setRecent(prefs.recent);
  }, []);

  return (
    <PublicShell>
      <div className="space-y-6 py-4">
        <h1 className="text-2xl font-semibold">Mis complejos</h1>
        <section className="space-y-3">
          <h2 className="text-lg font-medium">Fichas vinculadas</h2>
          {clubs.length === 0 ? <p className="text-sm text-slate-400">Todavía no tenés una ficha vinculada.</p> : null}
          {clubs.map((club) => (
            <article key={`${club.slug}-${club.name}`} className="rounded-2xl border border-white/10 bg-[#111827] p-4">
              <h3 className="font-medium">{club.name}</h3>
              <p className="text-sm text-slate-300">
                {club.city || "Sin localidad"} · {[club.category, club.femaleCategory].filter(Boolean).join(" · ") || "Sin categoría"}
              </p>
              <p className="text-xs text-slate-400">{club.linkStatus === "ACTIVE" ? "Vinculada" : "Suspendida"}</p>
              {club.slug ? (
                <div className="mt-3 flex gap-3 text-sm">
                  <Link href={`/${club.slug}/turnos`} className="text-lime-300">
                    Ver turnos
                  </Link>
                  <Link href={`/${club.slug}`} className="text-lime-300">
                    Ver complejo
                  </Link>
                </div>
              ) : null}
            </article>
          ))}
        </section>
        <section className="space-y-2">
          <h2 className="text-lg font-medium">Favoritos</h2>
          <p className="text-sm text-slate-400">Un favorito no implica que tengas una ficha vinculada.</p>
          {favorites.map((slug) => (
            <Link key={slug} href={`/${slug}`} className="block text-sm text-lime-300">
              {slug}
            </Link>
          ))}
        </section>
        <section className="space-y-2">
          <h2 className="text-lg font-medium">Visitados recientemente</h2>
          {recent.map((slug) => (
            <Link key={slug} href={`/${slug}`} className="block text-sm text-lime-300">
              {slug}
            </Link>
          ))}
        </section>
        <Link href="/jugar" className="inline-flex min-h-11 items-center text-sm text-lime-300">
          Buscar otro complejo
        </Link>
      </div>
    </PublicShell>
  );
}
