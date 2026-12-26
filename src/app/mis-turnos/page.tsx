"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { PublicShell } from "@/components/public-portal/PublicShell";
import { longDate } from "@/lib/public-portal/dates";

type Booking = {
  slotId: number;
  date: string;
  startTime: string;
  endTime: string;
  courtName: string;
  clubName: string;
  clubSlug: string | null;
  channel: string | null;
};

export default function MyBookingsPage() {
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch("/api/player/bookings", { cache: "no-store" })
      .then(async (response) => {
        const body = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(body.error || "No pudimos leer tus turnos.");
        setBookings(body.bookings ?? []);
      })
      .catch((err: unknown) => setError(err instanceof Error ? err.message : "No pudimos leer tus turnos."))
      .finally(() => setLoading(false));
  }, []);

  return (
    <PublicShell>
      <div className="space-y-4 py-4">
        <h1 className="text-2xl font-semibold">Mis turnos</h1>
        {loading ? <p className="text-sm text-slate-400">Cargando tus turnos…</p> : null}
        {error ? <p className="text-sm text-rose-300">{error}</p> : null}
        {!loading && !error && bookings.length === 0 ? (
          <p className="text-sm text-slate-400">No tenés turnos próximos.</p>
        ) : null}
        {bookings.map((booking) => (
          <article key={`${booking.clubSlug}-${booking.slotId}`} className="rounded-2xl border border-white/10 p-4">
            <h2 className="font-medium">{booking.clubName}</h2>
            <p className="mt-1 text-sm text-slate-300">
              {longDate(booking.date)} · {booking.startTime} – {booking.endTime}
            </p>
            <p className="text-sm text-slate-400">{booking.courtName}</p>
            {booking.clubSlug ? (
              <Link href={`/${booking.clubSlug}/turnos`} className="mt-2 inline-flex text-sm text-lime-300">
                Ver turnos del complejo
              </Link>
            ) : null}
          </article>
        ))}
      </div>
    </PublicShell>
  );
}
