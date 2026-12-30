"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { RepeatIcon } from "lucide-react";
import { WEEKDAY_LABELS } from "@/lib/class-time";
import { longDate } from "@/lib/public-portal/dates";
import type { PlayerFixedBooking } from "@/lib/player-accounts/booking";

/** Solo aparece si el jugador ingresó, tiene ficha vinculada y tiene algún turno fijo. */
export function PlayerFixedBookings({ slug }: { slug: string }) {
  const [rows, setRows] = useState<PlayerFixedBooking[]>([]);

  useEffect(() => {
    if (typeof fetch !== "function") return;
    let cancelled = false;
    fetch(`/api/player/clubs/${slug}/fixed-bookings`, { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((body) => {
        if (!cancelled) setRows(Array.isArray(body?.fixedBookings) ? body.fixedBookings : []);
      })
      .catch(() => {
        if (!cancelled) setRows([]);
      });
    return () => {
      cancelled = true;
    };
  }, [slug]);

  if (rows.length === 0) return null;

  return (
    <section className="rounded-2xl border border-white/10 bg-[#111827] px-4 py-3">
      <div className="flex items-center justify-between gap-3">
        <h2 className="flex items-center gap-2 text-sm font-semibold">
          <RepeatIcon className="h-4 w-4 text-lime-300" />
          Mis turnos fijos
        </h2>
        <Link href="/mis-turnos" className="inline-flex min-h-11 items-center text-sm text-lime-300">
          Ver mis turnos
        </Link>
      </div>
      <ul className="divide-y divide-white/10">
        {rows.map((row) => (
          <li key={row.id} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 py-2 text-sm">
            <span className="font-medium text-slate-100">
              {WEEKDAY_LABELS[row.weekday]} {row.startTime} – {row.endTime} · {row.courtName}
            </span>
            <span className="text-xs text-slate-400">
              {row.nextDate ? `Próximo: ${longDate(row.nextDate)}` : "Sin próxima fecha cargada"}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
