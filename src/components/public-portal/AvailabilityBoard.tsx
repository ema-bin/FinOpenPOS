"use client";

import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Loader2Icon, XIcon } from "lucide-react";
import { ShareButton } from "@/components/public-portal/ShareButton";
import { readPlayerPrefs, writePlayerPrefs } from "@/lib/public-portal/prefs";
import type { PublicAvailabilityResult, PublicAvailabilitySlot, PublicClubProfile } from "@/lib/public-portal/types";
import { publicWhatsAppUrl, reservationRequestMessage } from "@/lib/public-portal/whatsapp";
import { cn } from "@/lib/utils";

function todayInZone(timeZone: string): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

function addDays(date: string, days: number): string {
  const value = new Date(`${date}T12:00:00Z`);
  value.setUTCDate(value.getUTCDate() + days);
  return value.toISOString().slice(0, 10);
}

function dayLabel(date: string, today: string): string {
  if (date === today) return "Hoy";
  if (date === addDays(today, 1)) return "Mañana";
  return new Date(`${date}T12:00:00Z`).toLocaleDateString("es-AR", { weekday: "short", day: "numeric" });
}

function longDate(date: string): string {
  return new Date(`${date}T12:00:00Z`).toLocaleDateString("es-AR", {
    weekday: "long",
    day: "numeric",
    month: "long",
  });
}

function money(value: number): string {
  return new Intl.NumberFormat("es-AR", { style: "currency", currency: "ARS", maximumFractionDigits: 0 }).format(value);
}

async function fetchAvailability(slug: string, date: string, courtId: number | null, preview?: boolean) {
  const params = new URLSearchParams({ fecha: date });
  if (courtId) params.set("cancha", String(courtId));
  if (preview) params.set("preview", "1");
  const response = await fetch(`/api/public/clubs/${slug}/availability?${params.toString()}`, { cache: "no-store" });
  const body = await response.json().catch(() => null);
  if (!response.ok) throw new Error(body?.error ?? "No pudimos consultar los horarios en este momento.");
  return body.availability as PublicAvailabilityResult;
}

const STATUS_COPY: Record<string, string> = {
  FULLY_BOOKED: "No quedan turnos disponibles para este día.",
  SCHEDULE_NOT_GENERATED:
    "Todavía no está habilitada la agenda para esta fecha. Si querés reservar con mayor anticipación, comunicate directamente con el complejo.",
  CLOSED: "El complejo permanecerá cerrado durante esta fecha.",
  NO_ELIGIBLE_SLOTS: "No quedan horarios disponibles para hoy.",
  ERROR: "No pudimos consultar los horarios en este momento.",
};

export function AvailabilityBoard({
  club,
  initialDate,
  preview,
}: {
  club: PublicClubProfile;
  initialDate?: string | null;
  preview?: boolean;
}) {
  const today = todayInZone(club.timeZone);
  const [date, setDate] = useState(initialDate && initialDate >= today ? initialDate : today);
  const [courtId, setCourtId] = useState<number | null>(null);
  const [viewMode, setViewMode] = useState<"available" | "grid">("available");
  const [selected, setSelected] = useState<PublicAvailabilitySlot | null>(null);
  const [windowStart, setWindowStart] = useState(today);

  useEffect(() => {
    setViewMode(readPlayerPrefs().viewMode);
  }, []);

  useEffect(() => {
    if (!selected) return;
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") setSelected(null);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [selected]);

  useEffect(() => {
    const url = new URL(window.location.href);
    url.searchParams.set("fecha", date);
    window.history.replaceState(null, "", url.toString());
  }, [date]);

  const query = useQuery({
    queryKey: ["public-availability", club.slug, date, courtId, preview],
    queryFn: () => fetchAvailability(club.slug, date, courtId, preview),
    refetchOnWindowFocus: true,
    staleTime: 0,
  });

  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === "visible") void query.refetch();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [query]);

  const days = useMemo(() => Array.from({ length: 7 }, (_, index) => addDays(windowStart, index)), [windowStart]);
  const data = query.data;
  const available = (data?.slots ?? []).filter((slot) => slot.state === "available");
  const grouped = useMemo(() => {
    const map = new Map<string, PublicAvailabilitySlot[]>();
    for (const slot of available) {
      const key = `${slot.startTime}-${slot.endTime}`;
      map.set(key, [...(map.get(key) ?? []), slot]);
    }
    return Array.from(map.entries());
  }, [available]);

  const prices = available.map((slot) => slot.pricePerPlayer).filter((value): value is number => value != null);
  const samePrice = prices.length > 0 && prices.every((value) => value === prices[0]) ? prices[0] : null;

  async function openWhatsApp(slot: PublicAvailabilitySlot) {
    const fresh = await fetchAvailability(club.slug, date, courtId, preview);
    const still = fresh.slots.find(
      (item) => item.courtId === slot.courtId && item.startTime === slot.startTime && item.state === "available"
    );
    if (!still) {
      setSelected(null);
      await query.refetch();
      return;
    }
    const href = publicWhatsAppUrl({
      phone: club.publicWhatsapp,
      message: reservationRequestMessage({
        courtName: slot.courtName,
        dateLabel: longDate(date),
        startTime: slot.startTime,
        endTime: slot.endTime,
        prefix: club.whatsappMessagePrefix,
      }),
    });
    if (href) window.open(href, "_blank", "noopener,noreferrer");
  }

  return (
    <div className="min-w-0 max-w-full space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <h2 className="text-xl font-semibold">Turnos</h2>
          <p className="break-words text-sm text-slate-300">{longDate(date)}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" className="inline-flex min-h-10 items-center rounded-full border border-white/15 px-3 py-1.5 text-sm" onClick={() => void query.refetch()}>
            Actualizar
          </button>
          <ShareButton
            title={club.name}
            text={`Consultá los turnos disponibles de ${club.name} para el ${longDate(date)}.`}
            url={typeof window === "undefined" ? `/${club.slug}/turnos?fecha=${date}` : window.location.href}
          />
        </div>
      </div>

      <div className="-mx-4 flex max-w-[100vw] gap-2 overflow-x-auto overscroll-x-contain px-4 pb-1 sm:mx-0 sm:max-w-full sm:px-0">
        <button
          type="button"
          aria-label="Semana anterior"
          className="min-h-11 min-w-11 shrink-0 rounded-2xl border border-white/10 bg-white/5 px-3 py-2 text-sm"
          onClick={() => setWindowStart((current) => {
            const next = addDays(current, -7);
            return next < today ? today : next;
          })}
        >
          ‹
        </button>
        {days.map((item) => (
          <button
            key={item}
            type="button"
            onClick={() => setDate(item)}
            className={cn(
              "min-h-11 min-w-[4.75rem] shrink-0 rounded-2xl border px-3 py-2 text-sm",
              item === date ? "border-lime-400 bg-lime-400 text-slate-950" : "border-white/10 bg-white/5"
            )}
          >
            {dayLabel(item, today)}
          </button>
        ))}
        <label className="relative flex min-h-11 min-w-[4.75rem] shrink-0 cursor-pointer items-center justify-center rounded-2xl border border-white/10 bg-white/5 px-3 py-2 text-sm">
          Fecha
          <input
            type="date"
            aria-label="Elegir fecha"
            min={today}
            value={date}
            onChange={(event) => {
              const next = event.target.value;
              setDate(next);
              if (next < windowStart || next > addDays(windowStart, 6)) setWindowStart(next < today ? today : next);
            }}
            className="absolute inset-0 cursor-pointer opacity-0"
          />
        </label>
        <button
          type="button"
          aria-label="Semana siguiente"
          className="min-h-11 min-w-11 shrink-0 rounded-2xl border border-white/10 bg-white/5 px-3 py-2 text-sm"
          onClick={() => setWindowStart((current) => addDays(current, 7))}
        >
          ›
        </button>
      </div>

      <div className="grid gap-2 sm:flex sm:flex-wrap">
        {club.courts.length > 1 ? (
          <select
            value={courtId ?? ""}
            onChange={(event) => setCourtId(event.target.value ? Number(event.target.value) : null)}
            className="h-11 w-full rounded-xl border border-white/10 bg-white/5 px-3 text-sm sm:w-auto"
          >
            <option value="">Todas las canchas</option>
            {club.courts.map((court) => (
              <option key={court.id} value={court.id}>
                {court.name}
              </option>
            ))}
          </select>
        ) : null}
        {club.showOccupied ? (
          <div className="grid w-full grid-cols-2 rounded-xl border border-white/10 p-1 text-sm sm:flex sm:w-auto">
            <button
              type="button"
              className={cn("min-h-10 rounded-lg px-3 py-1.5", viewMode === "available" && "bg-white/10")}
              onClick={() => {
                setViewMode("available");
                writePlayerPrefs({ viewMode: "available" });
              }}
            >
              Solo disponibles
            </button>
            <button
              type="button"
              className={cn("min-h-10 rounded-lg px-3 py-1.5", viewMode === "grid" && "bg-white/10")}
              onClick={() => {
                setViewMode("grid");
                writePlayerPrefs({ viewMode: "grid" });
              }}
            >
              Grilla completa
            </button>
          </div>
        ) : null}
      </div>

      {club.infoMessage ? <p className="text-sm text-slate-300">{club.infoMessage}</p> : null}
      {samePrice != null && club.showPrices ? (
        <p className="text-sm text-slate-300">{money(samePrice)} por jugador</p>
      ) : null}

      {query.isLoading ? <Loader2Icon className="h-5 w-5 animate-spin" /> : null}
      {query.isError ? (
        <div className="space-y-2">
          <p className="text-sm text-rose-300">{query.error instanceof Error ? query.error.message : STATUS_COPY.ERROR}</p>
          <button type="button" className="rounded-full border border-white/15 px-3 py-1.5 text-sm" onClick={() => void query.refetch()}>
            Reintentar
          </button>
        </div>
      ) : null}

      {data && data.status !== "AVAILABLE" ? (
        <div className="space-y-3 rounded-2xl border border-white/10 bg-white/[0.04] p-4">
          <p>{STATUS_COPY[data.status] ?? STATUS_COPY.ERROR}</p>
          <div className="flex flex-wrap gap-2">
            <button type="button" className="rounded-full bg-lime-400 px-3 py-1.5 text-sm font-semibold text-slate-950" onClick={() => setDate(addDays(today, 1))}>
              Ver mañana
            </button>
            {club.publicWhatsapp ? (
              <a
                href={publicWhatsAppUrl({ phone: club.publicWhatsapp, message: `Hola, quisiera consultar turnos en ${club.name}.` }) ?? "#"}
                className="rounded-full border border-white/15 px-3 py-1.5 text-sm"
              >
                Contactar al complejo
              </a>
            ) : null}
          </div>
        </div>
      ) : null}

      {data && data.slots.some((slot) => slot.state === "available") && viewMode === "available" ? (
        <div className="space-y-3">
          {grouped.map(([key, slots]: [string, PublicAvailabilitySlot[]]) => (
            <div key={key} className="rounded-2xl border border-white/10 bg-white/[0.04] p-3">
              <p className="mb-2 text-sm font-medium">
                {slots[0].startTime} a {slots[0].endTime}
              </p>
              <div className="flex flex-wrap gap-2">
                {slots.map((slot) => (
                  <button
                    key={`${slot.courtId}-${slot.startTime}`}
                    type="button"
                    onClick={() => setSelected(slot)}
                    className="inline-flex min-h-11 items-center rounded-full bg-lime-400 px-3 py-1.5 text-sm font-semibold text-slate-950"
                  >
                    {slot.courtName}
                    {club.showPrices && slot.pricePerPlayer != null && samePrice == null
                      ? ` · ${money(slot.pricePerPlayer)}`
                      : ""}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
      ) : null}

      {data && data.slots.length > 0 && viewMode === "grid" && club.showOccupied ? (
        <div className="max-w-full overflow-x-auto overscroll-x-contain rounded-2xl border border-white/10">
          <table className="min-w-full text-left text-sm">
            <thead>
              <tr className="border-b border-white/10">
                <th className="sticky left-0 bg-[#0b1220] px-3 py-2">Horario</th>
                {(courtId ? club.courts.filter((court) => court.id === courtId) : club.courts).map((court) => (
                  <th key={court.id} className="px-3 py-2">
                    {court.name}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {Array.from(new Set(data.slots.map((slot) => `${slot.startTime}-${slot.endTime}`))).map((key) => {
                const [start, end] = key.split("-");
                return (
                  <tr key={key} className="border-b border-white/5">
                    <td className="sticky left-0 bg-[#0b1220] px-3 py-2">
                      {start}–{end}
                    </td>
                    {(courtId ? club.courts.filter((court) => court.id === courtId) : club.courts).map((court) => {
                      const slot = data.slots.find((item) => item.courtId === court.id && item.startTime === start);
                      if (!slot) return <td key={court.id} className="px-3 py-2 text-slate-500">—</td>;
                      if (slot.state === "available") {
                        return (
                          <td key={court.id} className="px-3 py-2">
                            <button type="button" className="text-lime-300 underline" onClick={() => setSelected(slot)}>
                              Disponible
                            </button>
                          </td>
                        );
                      }
                      return (
                        <td key={court.id} className="px-3 py-2 text-slate-400">
                          {slot.state === "occupied" ? "Ocupado" : "No disponible"}
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : null}

      {data?.updatedAt ? (
        <p className="text-xs text-slate-500">
          Última consulta: {new Date(data.updatedAt).toLocaleTimeString("es-AR", { hour: "2-digit", minute: "2-digit" })}
        </p>
      ) : null}

      {selected ? (
        <div
          className="fixed inset-0 z-50 flex items-end bg-black/50 sm:items-center sm:justify-center sm:p-4"
          onClick={() => setSelected(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="public-slot-title"
            className="relative w-full max-w-md rounded-t-3xl bg-[#111827] p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:rounded-3xl sm:pb-5"
            onClick={(event) => event.stopPropagation()}
          >
            <button
              type="button"
              aria-label="Cerrar"
              className="absolute right-3 top-3 rounded-full p-2 text-slate-300 hover:bg-white/10 hover:text-white"
              onClick={() => setSelected(null)}
            >
              <XIcon className="h-5 w-5" />
            </button>
            <p className="pr-10 text-sm text-slate-400">{club.name}</p>
            <h3 id="public-slot-title" className="pr-10 text-xl font-semibold">{selected.courtName}</h3>
            <p className="mt-2 text-sm text-slate-300">
              {longDate(date)}
              <br />
              {selected.startTime} a {selected.endTime}
              <br />
              Duración: {selected.durationMinutes} minutos
            </p>
            {club.showPrices && selected.pricePerPlayer != null ? (
              <p className="mt-2 font-medium">{money(selected.pricePerPlayer)} por jugador</p>
            ) : null}
            <p className="mt-3 text-xs text-slate-400">
              El contacto por WhatsApp no confirma la reserva. El complejo tiene que aceptarla.
            </p>
            <div className="mt-4 flex flex-col gap-2">
              {club.publicWhatsapp ? (
                <button
                  type="button"
                  className="inline-flex min-h-11 items-center justify-center rounded-full bg-lime-400 px-4 py-2 text-sm font-semibold text-slate-950"
                  onClick={() => void openWhatsApp(selected)}
                >
                  Reservar por WhatsApp
                </button>
              ) : (
                <p className="text-sm text-slate-300">Este complejo todavía no publicó un WhatsApp para reservar.</p>
              )}
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
