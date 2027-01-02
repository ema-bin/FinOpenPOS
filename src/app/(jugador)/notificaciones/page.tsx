"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { PublicShell } from "@/components/public-portal/PublicShell";
import { PushSettings } from "@/components/pwa/PushSettings";

type NotificationItem = {
  id: string;
  title: string;
  body: string;
  url: string;
  createdAt: string;
};

function whenLabel(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat("es-AR", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

export default function PlayerNotificationsPage() {
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    fetch("/api/player/notifications", { cache: "no-store" })
      .then(async (response) => {
        const body = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(body.error || "No pudimos leer tus notificaciones.");
        setItems(Array.isArray(body.notifications) ? body.notifications : []);
      })
      .catch((err: unknown) => setError(err instanceof Error ? err.message : "No pudimos leer tus notificaciones."))
      .finally(() => setLoading(false));
  }, []);

  return (
    <PublicShell>
      <div className="mx-auto max-w-3xl space-y-6 py-6">
        <header>
          <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">Notificaciones</h1>
          <p className="mt-1 text-sm text-slate-400">Avisos de tus turnos y estado de este dispositivo.</p>
        </header>

        <PushSettings />

        <section className="space-y-3">
          <h2 className="text-lg font-semibold">Qué te avisamos</h2>
          <ul className="space-y-2 text-sm text-slate-300">
            <li>Cuando se reserva o cancela un turno tuyo, también si lo carga el complejo.</li>
            <li>Cuando se da de alta o de baja un turno fijo.</li>
            <li>Un recordatorio cuando falta un rato para jugar.</li>
          </ul>
        </section>

        <section className="space-y-3">
          <h2 className="text-lg font-semibold">Recientes</h2>
          {loading ? <p className="text-sm text-slate-400">Cargando avisos...</p> : null}
          {error ? <p className="rounded-xl border border-rose-400/30 bg-rose-400/10 px-4 py-2.5 text-sm text-rose-200">{error}</p> : null}
          {!loading && !error && items.length === 0 ? (
            <p className="text-sm text-slate-400">Todavía no hay avisos en esta cuenta.</p>
          ) : null}
          <div className="space-y-2">
            {items.map((item) => (
              <Link
                key={item.id}
                href={item.url}
                className="block rounded-2xl border border-white/10 bg-[#111827] p-4 hover:bg-white/5"
              >
                <div className="flex items-start justify-between gap-3">
                  <p className="font-medium">{item.title}</p>
                  <p className="shrink-0 text-xs text-slate-400">{whenLabel(item.createdAt)}</p>
                </div>
                <p className="mt-1 text-sm text-slate-300">{item.body}</p>
              </Link>
            ))}
          </div>
        </section>
      </div>
    </PublicShell>
  );
}
