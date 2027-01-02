"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { CalendarDaysIcon, ClockIcon, InfoIcon, MapPinIcon, RepeatIcon, XCircleIcon } from "lucide-react";
import { PublicShell } from "@/components/public-portal/PublicShell";
import { WhatsAppIcon } from "@/components/public-portal/WhatsAppIcon";
import { WEEKDAY_LABELS } from "@/lib/class-time";
import { longDate } from "@/lib/public-portal/dates";
import { publicWhatsAppUrl } from "@/lib/public-portal/whatsapp";

type Booking = {
  slotId: number;
  clubId: number;
  date: string;
  startTime: string;
  endTime: string;
  courtName: string;
  clubName: string;
  clubSlug: string | null;
  clubWhatsapp?: string | null;
  channel: string | null;
  isFixed?: boolean;
  canCancel: boolean;
  canCancelNow?: boolean;
  minCancelNoticeMinutes?: number;
};

type FixedBooking = {
  id: number;
  clubId: number;
  clubName: string;
  clubSlug: string | null;
  clubWhatsapp: string | null;
  weekday: number;
  startTime: string;
  endTime: string;
  courtName: string;
  nextDate: string | null;
};

const SHORT_MONTHS = ["ENE", "FEB", "MAR", "ABR", "MAY", "JUN", "JUL", "AGO", "SEP", "OCT", "NOV", "DIC"];
const SHORT_DAYS = ["DOM", "LUN", "MAR", "MIÉ", "JUE", "VIE", "SÁB"];

function dateParts(ymd: string) {
  const [y, m, d] = ymd.split("-").map(Number);
  const dt = new Date(Date.UTC(y || 2026, (m || 1) - 1, d || 1, 12));
  return {
    weekday: SHORT_DAYS[dt.getUTCDay()] ?? "",
    day: String(d || "").padStart(2, "0"),
    month: SHORT_MONTHS[(m || 1) - 1] ?? "",
  };
}

function noticeHoursLabel(minutes?: number) {
  const hours = Math.max(24, Math.round((minutes ?? 1440) / 60));
  return `${hours} hs`;
}

export default function MyBookingsPage() {
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [fixedBookings, setFixedBookings] = useState<FixedBooking[]>([]);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [confirmId, setConfirmId] = useState<number | null>(null);

  async function load() {
    const response = await fetch("/api/player/bookings", { cache: "no-store" });
    const body = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(body.error || "No pudimos leer tus turnos.");
    setBookings(Array.isArray(body.bookings) ? body.bookings : []);
    setFixedBookings(Array.isArray(body.fixedBookings) ? body.fixedBookings : []);
  }

  useEffect(() => {
    load()
      .catch((err: unknown) => setError(err instanceof Error ? err.message : "No pudimos leer tus turnos."))
      .finally(() => setLoading(false));
  }, []);

  async function cancel(booking: Booking) {
    setBusyId(booking.slotId);
    setError("");
    setNotice("");
    const confirmationKey =
      typeof crypto !== "undefined" && crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${booking.slotId}-cancel`;
    const response = await fetch("/api/player/bookings/cancel", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ slotId: booking.slotId, clubId: booking.clubId, confirmationKey }),
    });
    const body = await response.json().catch(() => ({}));
    setBusyId(null);
    setConfirmId(null);
    if (!response.ok) {
      setError(body.error || "No pudimos cancelar el turno.");
      return;
    }
    setNotice(body.message || "Tu turno quedó cancelado.");
    await load();
  }

  const reservations = bookings;
  const hasAnything = reservations.length > 0 || fixedBookings.length > 0;

  return (
    <PublicShell>
      <div className="mx-auto max-w-3xl space-y-6 py-6">
        <header className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">Mis turnos</h1>
            <p className="mt-1 text-sm text-slate-400">
              {loading
                ? "Consultando tus próximas reservas…"
                : !hasAnything
                  ? "No tenés turnos próximos."
                  : [
                      reservations.length > 0
                        ? `${reservations.length} ${reservations.length === 1 ? "reserva" : "reservas"}`
                        : null,
                      fixedBookings.length > 0
                        ? `${fixedBookings.length} ${fixedBookings.length === 1 ? "turno fijo" : "turnos fijos"}`
                        : null,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
            </p>
          </div>
          <Link
            href="/jugar"
            className="inline-flex min-h-10 items-center rounded-xl border border-white/15 bg-white/5 px-3.5 text-sm font-medium text-slate-100 hover:bg-white/10"
          >
            Buscar complejos
          </Link>
        </header>

        <div className="flex items-start gap-2.5 rounded-2xl border border-white/10 bg-white/[0.04] px-4 py-3 text-xs text-slate-300 sm:text-sm">
          <InfoIcon className="mt-0.5 h-4 w-4 shrink-0 text-lime-300" />
          <p>
            Podés cancelar tus reservas desde la app con un mínimo de{" "}
            <span className="font-semibold text-white">24 horas de anticipación</span>. Si el turno fijo de esta
            semana o de la siguiente ya está cargado, podés liberar solo ese día. El turno fijo semanal no se
            cancela desde acá.
          </p>
        </div>

        {notice ? (
          <p className="rounded-xl border border-lime-400/30 bg-lime-400/10 px-4 py-2.5 text-sm text-lime-200">{notice}</p>
        ) : null}
        {error ? (
          <p className="rounded-xl border border-rose-400/30 bg-rose-400/10 px-4 py-2.5 text-sm text-rose-200">{error}</p>
        ) : null}

        {loading ? (
          <div className="space-y-3">
            {Array.from({ length: 3 }).map((_, idx) => (
              <div key={idx} className="h-28 animate-pulse rounded-2xl bg-white/5" />
            ))}
          </div>
        ) : null}

        {!loading && !error && !hasAnything ? (
          <div className="rounded-3xl border border-white/10 bg-white/[0.04] px-5 py-10 text-center">
            <CalendarDaysIcon className="mx-auto h-8 w-8 text-slate-400" />
            <h2 className="mt-3 text-base font-semibold">Todavía no tenés turnos reservados</h2>
            <p className="mt-1 text-sm text-slate-400">Buscá un complejo y reservá tu próximo partido.</p>
            <Link
              href="/jugar"
              className="mt-4 inline-flex min-h-11 items-center rounded-xl bg-lime-400 px-4 text-sm font-semibold text-slate-950"
            >
              Ver complejos
            </Link>
          </div>
        ) : null}

        {!loading && reservations.length > 0 ? (
          <section className="space-y-3">
            <h2 className="flex items-center gap-2 text-sm font-semibold uppercase tracking-wider text-slate-300">
              <CalendarDaysIcon className="h-4 w-4 text-lime-300" />
              Reservas
            </h2>
            <div className="space-y-3">
              {reservations.map((booking) => {
                const parts = dateParts(booking.date);
                const canCancelNow = Boolean(booking.canCancel && (booking.canCancelNow ?? true));
                const tooLateToCancel = Boolean(booking.canCancel && booking.canCancelNow === false);
                const confirming = confirmId === booking.slotId;
                const waHref = booking.clubWhatsapp
                  ? publicWhatsAppUrl({
                      phone: booking.clubWhatsapp,
                      message: `Hola, necesito avisar por mi turno de ${booking.courtName} el ${longDate(booking.date)} de ${booking.startTime} a ${booking.endTime}.`,
                    })
                  : null;

                return (
                  <article
                    key={`${booking.clubSlug ?? booking.clubId}-${booking.slotId}`}
                    className="flex flex-col gap-4 rounded-2xl border border-white/10 bg-white/[0.04] p-4 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="flex items-start gap-3.5">
                      <div className="flex w-16 shrink-0 flex-col items-center justify-center rounded-xl border border-lime-400/25 bg-lime-400/10 py-2 text-center">
                        <span className="text-[10px] font-semibold tracking-wider text-lime-300">{parts.weekday}</span>
                        <span className="text-xl font-bold leading-tight text-white">{parts.day}</span>
                        <span className="text-[10px] font-medium text-slate-300">{parts.month}</span>
                      </div>

                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-base font-semibold leading-tight text-white">{booking.clubName}</h3>
                          <span className="rounded-md border border-white/15 bg-white/5 px-2 py-0.5 text-xs font-medium text-slate-200">
                            {booking.courtName}
                          </span>
                          {booking.isFixed ? (
                            <span className="rounded-md border border-sky-400/30 bg-sky-400/10 px-2 py-0.5 text-xs font-medium text-sky-200">
                              Turno fijo
                            </span>
                          ) : null}
                        </div>
                        <p className="flex items-center gap-1.5 text-sm font-medium text-slate-200">
                          <ClockIcon className="h-3.5 w-3.5 text-lime-300" />
                          {booking.startTime} – {booking.endTime}
                          <span className="text-xs font-normal text-slate-400">· {longDate(booking.date)}</span>
                        </p>
                        {tooLateToCancel ? (
                          <p className="text-xs text-amber-300">
                            Faltan menos de {noticeHoursLabel(booking.minCancelNoticeMinutes)} para el turno. Para cancelar, avisale al complejo.
                          </p>
                        ) : !booking.canCancel ? (
                          <p className="text-xs text-slate-400">
                            {booking.isFixed
                              ? "Para liberar este día del turno fijo, avisale al complejo."
                              : "Para cancelar o modificar este turno, avisale al complejo."}
                          </p>
                        ) : booking.isFixed && canCancelNow ? (
                          <p className="text-xs text-slate-400">Se libera solo este día. El turno fijo sigue igual.</p>
                        ) : null}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 sm:shrink-0 sm:justify-end">
                      {booking.clubSlug ? (
                        <Link
                          href={`/${booking.clubSlug}/turnos`}
                          className="inline-flex min-h-9 items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3 text-xs font-medium text-slate-100 hover:bg-white/10"
                        >
                          <MapPinIcon className="h-3.5 w-3.5 text-lime-300" />
                          Ver complejo
                        </Link>
                      ) : null}

                      {canCancelNow ? (
                        confirming ? (
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={busyId === booking.slotId}
                              onClick={() => void cancel(booking)}
                              className="inline-flex min-h-9 items-center rounded-xl bg-rose-500 px-3 text-xs font-semibold text-white hover:bg-rose-600 disabled:opacity-60"
                            >
                              {busyId === booking.slotId
                                ? "Cancelando…"
                                : booking.isFixed
                                  ? "Sí, liberar este día"
                                  : "Sí, cancelar"}
                            </button>
                            <button
                              type="button"
                              disabled={busyId === booking.slotId}
                              onClick={() => setConfirmId(null)}
                              className="inline-flex min-h-9 items-center rounded-xl border border-white/15 px-2.5 text-xs text-slate-300 hover:bg-white/10"
                            >
                              No
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            disabled={busyId === booking.slotId}
                            onClick={() => setConfirmId(booking.slotId)}
                            className="inline-flex min-h-9 items-center gap-1.5 rounded-xl border border-rose-400/35 bg-rose-500/10 px-3 text-xs font-medium text-rose-200 hover:bg-rose-500/20 disabled:opacity-60"
                          >
                            <XCircleIcon className="h-3.5 w-3.5" />
                            {booking.isFixed ? "Liberar este día" : "Cancelar turno"}
                          </button>
                        )
                      ) : waHref ? (
                        <a
                          href={waHref}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex min-h-9 items-center gap-1.5 rounded-xl border border-lime-400/35 bg-lime-400/10 px-3 text-xs font-medium text-lime-200 hover:bg-lime-400/20"
                        >
                          <WhatsAppIcon className="h-3.5 w-3.5" />
                          Avisar al complejo
                        </a>
                      ) : null}
                    </div>
                  </article>
                );
              })}
            </div>
          </section>
        ) : null}

        {!loading && fixedBookings.length > 0 ? (
          <section className="space-y-3">
            <h2 className="flex items-center gap-2 text-sm font-semibold uppercase tracking-wider text-slate-300">
              <RepeatIcon className="h-4 w-4 text-lime-300" />
              Turnos fijos
            </h2>
            <div className="space-y-3">
              {fixedBookings.map((fixed) => {
                const weekdayName = WEEKDAY_LABELS[fixed.weekday] ?? "";
                const shortDay = SHORT_DAYS[fixed.weekday] ?? "";
                const waHref = fixed.clubWhatsapp
                  ? publicWhatsAppUrl({
                      phone: fixed.clubWhatsapp,
                      message: `Hola, necesito avisar por mi turno fijo de los ${weekdayName} de ${fixed.startTime} a ${fixed.endTime} en ${fixed.courtName}.`,
                    })
                  : null;

                return (
                  <article
                    key={`${fixed.clubId}-${fixed.id}`}
                    className="flex flex-col gap-4 rounded-2xl border border-white/10 bg-white/[0.04] p-4 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="flex items-start gap-3.5">
                      <div className="flex w-16 shrink-0 flex-col items-center justify-center rounded-xl border border-sky-400/25 bg-sky-400/10 py-2.5 text-center">
                        <RepeatIcon className="h-3.5 w-3.5 text-sky-300" />
                        <span className="mt-1 text-sm font-bold tracking-wider text-white">{shortDay}</span>
                      </div>

                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-base font-semibold leading-tight text-white">{fixed.clubName}</h3>
                          <span className="rounded-md border border-white/15 bg-white/5 px-2 py-0.5 text-xs font-medium text-slate-200">
                            {fixed.courtName}
                          </span>
                        </div>
                        <p className="flex items-center gap-1.5 text-sm font-medium text-slate-200">
                          <ClockIcon className="h-3.5 w-3.5 text-sky-300" />
                          {weekdayName} · {fixed.startTime} – {fixed.endTime}
                        </p>
                        <p className="text-xs text-slate-400">
                          {fixed.nextDate ? `Próximo: ${longDate(fixed.nextDate)} · ` : ""}
                          El turno fijo no se cancela. Si el día de esta semana o de la siguiente ya está en
                          Reservas, podés liberar solo esa fecha.
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 sm:shrink-0 sm:justify-end">
                      {fixed.clubSlug ? (
                        <Link
                          href={`/${fixed.clubSlug}/turnos`}
                          className="inline-flex min-h-9 items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3 text-xs font-medium text-slate-100 hover:bg-white/10"
                        >
                          <MapPinIcon className="h-3.5 w-3.5 text-lime-300" />
                          Ver complejo
                        </Link>
                      ) : null}

                      {waHref ? (
                        <a
                          href={waHref}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex min-h-9 items-center gap-1.5 rounded-xl border border-lime-400/35 bg-lime-400/10 px-3 text-xs font-medium text-lime-200 hover:bg-lime-400/20"
                        >
                          <WhatsAppIcon className="h-3.5 w-3.5" />
                          Avisar al complejo
                        </a>
                      ) : null}
                    </div>
                  </article>
                );
              })}
            </div>
          </section>
        ) : null}
      </div>
    </PublicShell>
  );
}
