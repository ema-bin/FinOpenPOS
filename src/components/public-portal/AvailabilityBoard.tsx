"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import {
  CalendarDaysIcon,
  BanknoteIcon,
  CalendarIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  ClockIcon,
  LayoutGridIcon,
  ListIcon,
  RefreshCwIcon,
  XIcon,
} from "lucide-react";
import { BOOKING_CONFIRMED_EVENT } from "@/lib/pwa/install";
import { ShareButton } from "@/components/public-portal/ShareButton";
import { WhatsAppIcon } from "@/components/public-portal/WhatsAppIcon";
import {
  addDaysIso,
  calendarDayHeading,
  dayNumber,
  formatPublicMoney,
  isUsablePublicDate,
  longDate,
  todayInZone,
  updatedAtLabel,
} from "@/lib/public-portal/dates";
import { emptyAvailabilityActionLabel, nextAvailabilityDate, shiftVisibleWindow } from "@/lib/public-portal/board";
import { clubNavQuery, type ClubNavState } from "@/lib/public-portal/nav";
import { writePlayerPrefs } from "@/lib/public-portal/prefs";
import { dayAvailabilityLabel, dayAvailabilityShortLabel, type PublicAvailabilityDaySummary } from "@/lib/public-portal/summary";
import type { PublicAvailabilityResult, PublicAvailabilitySlot, PublicClubProfile } from "@/lib/public-portal/types";
import { publicWhatsAppUrl, reservationRequestMessage } from "@/lib/public-portal/whatsapp";
import { cn } from "@/lib/utils";

function money(value: number): string {
  return formatPublicMoney(value);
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

async function fetchSummary(slug: string, start: string, end: string, courtId: number | null, preview?: boolean) {
  const params = new URLSearchParams({ desde: start, hasta: end });
  if (courtId) params.set("cancha", String(courtId));
  if (preview) params.set("preview", "1");
  const response = await fetch(`/api/public/clubs/${slug}/availability-summary?${params.toString()}`, { cache: "no-store" });
  const body = await response.json().catch(() => null);
  if (!response.ok) throw new Error(body?.error ?? "No pudimos consultar la disponibilidad de los próximos días.");
  return (body.days ?? []) as PublicAvailabilityDaySummary[];
}

function periodLabel(startTime: string): "Mañana" | "Tarde" | "Noche" {
  const hour = Number(startTime.slice(0, 2));
  if (hour < 12) return "Mañana";
  if (hour < 19) return "Tarde";
  return "Noche";
}

export function AvailabilityBoard({
  club,
  initialDate,
  initialCourt,
  initialVista,
  preview,
  onNavChange,
}: {
  club: PublicClubProfile;
  initialDate?: string | null;
  initialCourt?: number | null;
  initialVista?: "available" | "grid" | null;
  preview?: boolean;
  onNavChange?: (state: ClubNavState) => void;
}) {
  const today = todayInZone(club.timeZone);
  const [date, setDate] = useState(isUsablePublicDate(initialDate, today) ? initialDate : today);
  const [courtId, setCourtId] = useState<number | null>(
    initialCourt && club.courts.some((court) => court.id === initialCourt) ? initialCourt : null
  );
  const [viewMode, setViewMode] = useState<"available" | "grid">(initialVista ?? "available");
  const [selected, setSelected] = useState<PublicAvailabilitySlot | null>(null);
  const [bookingBusy, setBookingBusy] = useState(false);
  const [linkBusy, setLinkBusy] = useState(false);
  const [linkCandidate, setLinkCandidate] = useState<{
    playerId: number;
    firstName: string;
    lastName: string;
    category: string | null;
    femaleCategory: string | null;
    phoneLabel: string | null;
  } | null>(null);
  const [bookingMessage, setBookingMessage] = useState("");
  const [bookingDone, setBookingDone] = useState(false);
  const [confirmationKey, setConfirmationKey] = useState("");
  const [windowStart, setWindowStart] = useState(today);
  const [updatedTick, setUpdatedTick] = useState(0);
  const selectedDayRef = useRef<HTMLButtonElement | null>(null);
  const closeRef = useRef<HTMLButtonElement | null>(null);
  const dateInputRef = useRef<HTMLInputElement | null>(null);
  const onNavChangeRef = useRef(onNavChange);
  onNavChangeRef.current = onNavChange;

  useEffect(() => {
    const nextDate = isUsablePublicDate(initialDate, today) ? initialDate : today;
    setDate((current) => (current === nextDate ? current : nextDate));
    const nextCourt = initialCourt && club.courts.some((court) => court.id === initialCourt) ? initialCourt : null;
    setCourtId((current) => (current === nextCourt ? current : nextCourt));
    const nextVista = initialVista ?? "available";
    setViewMode((current) => (current === nextVista ? current : nextVista));
  }, [club.courts, initialCourt, initialDate, initialVista, today]);

  useEffect(() => {
    if (date < windowStart || date > addDaysIso(windowStart, 6)) {
      const nextStart = date < today ? today : date;
      setWindowStart((current) => (current === nextStart ? current : nextStart));
    }
  }, [date, today, windowStart]);

  useEffect(() => {
    selectedDayRef.current?.scrollIntoView({ inline: "center", block: "nearest", behavior: "smooth" });
  }, [date, windowStart]);

  useEffect(() => {
    if (!selected) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    closeRef.current?.focus();
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") setSelected(null);
    }
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = previous;
      window.removeEventListener("keydown", onKey);
    };
  }, [selected]);

  useEffect(() => {
    const timer = window.setInterval(() => setUpdatedTick((value) => value + 1), 30_000);
    return () => window.clearInterval(timer);
  }, []);

  const query = useQuery({
    queryKey: ["public-availability", club.slug, date, courtId, preview],
    queryFn: () => fetchAvailability(club.slug, date, courtId, preview),
    refetchOnWindowFocus: true,
    staleTime: 0,
  });
  const bookingStatus = useQuery({
    queryKey: ["player-booking-status", club.slug],
    queryFn: async () => {
      const response = await fetch(`/api/player/clubs/${club.slug}/booking-status`, { cache: "no-store" });
      const body = await response.json().catch(() => null);
      return {
        enabled: Boolean(body?.enabled),
        authenticated: Boolean(body?.authenticated),
        linked: Boolean(body?.linked),
      };
    },
    enabled: !preview,
    staleTime: 15_000,
  });

  const days = useMemo(() => Array.from({ length: 7 }, (_, index) => addDaysIso(windowStart, index)), [windowStart]);
  const summaryEnd = addDaysIso(days[0], 13);
  const summary = useQuery({
    queryKey: ["public-availability-summary", club.slug, days[0], summaryEnd, courtId, preview],
    queryFn: () => fetchSummary(club.slug, days[0], summaryEnd, courtId, preview),
    staleTime: 30_000,
    retry: 2,
  });
  const summaryByDate = useMemo(() => new Map((summary.data ?? []).map((item) => [item.date, item])), [summary.data]);
  const refetchAvailability = query.refetch;
  const refetchSummary = summary.refetch;

  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === "visible") {
        void refetchAvailability();
        void refetchSummary();
      }
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [refetchAvailability, refetchSummary]);

  const data = query.data?.date === date ? query.data : undefined;
  const loading = query.isLoading || (query.isFetching && !data);
  const available = (data?.slots ?? []).filter((slot) => slot.state === "available");
  const grouped = useMemo(() => {
    const map = new Map<string, PublicAvailabilitySlot[]>();
    for (const slot of available) {
      const key = `${slot.startTime}-${slot.endTime}`;
      map.set(key, [...(map.get(key) ?? []), slot]);
    }
    return Array.from(map.entries());
  }, [available]);
  const groupedByPeriod = useMemo(() => {
    if (grouped.length < 6) return [["", grouped] as const];
    const buckets = new Map<string, typeof grouped>();
    for (const entry of grouped) {
      const label = periodLabel(entry[1][0].startTime);
      buckets.set(label, [...(buckets.get(label) ?? []), entry]);
    }
    return Array.from(buckets.entries());
  }, [grouped]);

  const prices = available.map((slot) => slot.pricePerPlayer).filter((value): value is number => value != null);
  const samePrice = prices.length > 0 && prices.every((value) => value === prices[0]) ? prices[0] : null;
  const minPrice = prices.length > 0 ? Math.min(...prices) : null;
  const durations = Array.from(new Set(available.map((slot) => slot.durationMinutes)));
  const sameDuration = durations.length === 1 ? durations[0] : null;
  const visibleCourts = courtId ? club.courts.filter((court) => court.id === courtId) : club.courts;
  const nextAvailable = (summary.data ?? []).find((item) => item.date > date && item.availableSlots > 0)?.date ?? null;
  const shareHref =
    typeof window === "undefined"
      ? `/${club.slug}/turnos?fecha=${date}`
      : `${window.location.origin}/${club.slug}/turnos${clubNavQuery({ fecha: date, cancha: courtId, vista: viewMode })}`;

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

  function openSlot(slot: PublicAvailabilitySlot) {
    setSelected(slot);
    setBookingMessage("");
    setBookingDone(false);
    setLinkBusy(false);
    setLinkCandidate(null);
    setConfirmationKey(typeof crypto !== "undefined" && crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${slot.slotId ?? slot.courtId}`);
  }

  async function autoLinkPlayer() {
    setLinkBusy(true);
    setLinkCandidate(null);
    setBookingMessage("");
    const response = await fetch(`/api/player/clubs/${club.slug}/link-request`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({}),
    });
    const body = await response.json().catch(() => ({}));
    if (!response.ok) {
      setLinkBusy(false);
      if (response.status === 401) {
        window.location.href = `/ingresar?next=${encodeURIComponent(`/${club.slug}/turnos`)}`;
        return;
      }
      if (response.status === 400) {
        window.location.href = `/vincular/complejo/${club.slug}`;
        return;
      }
      setBookingMessage(body.error || "No pudimos vincular tu ficha.");
      return;
    }
    if (body.status === "CONFIRM_REQUIRED" && body.candidate) {
      setLinkCandidate(body.candidate);
      setBookingMessage("");
      setLinkBusy(false);
      return;
    }
    setBookingMessage(
      body.status === "LINKED"
        ? "Tu ficha quedó vinculada. Ya podés reservar este turno."
        : body.message || "Recibimos tu solicitud. El complejo la va a revisar."
    );
    await bookingStatus.refetch();
    setLinkBusy(false);
  }

  async function confirmLinkedPlayer() {
    if (!linkCandidate) return;
    setLinkBusy(true);
    setBookingMessage("");
    const response = await fetch(`/api/player/clubs/${club.slug}/link-request/confirm`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ playerId: linkCandidate.playerId }),
    });
    const body = await response.json().catch(() => ({}));
    setLinkCandidate(null);
    setLinkBusy(false);
    if (!response.ok) {
      setBookingMessage(body.error || "No pudimos vincular tu ficha.");
      return;
    }
    setBookingMessage("Tu ficha quedó vinculada. Ya podés reservar este turno.");
    await bookingStatus.refetch();
  }

  function declineLinkedPlayer() {
    setLinkCandidate(null);
    setBookingMessage("No vinculamos ninguna ficha. Si creés que es tu ficha, pedí ayuda al encargado para revisarla.");
  }

  async function confirmOnlineBooking(slot: PublicAvailabilitySlot) {
    if (!slot.slotId) {
      setBookingMessage("No pudimos identificar ese turno. Actualizá los horarios.");
      return;
    }
    setBookingBusy(true);
    setBookingMessage("");
    let response: Response;
    try {
      response = await fetch(`/api/player/clubs/${club.slug}/bookings`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          slotId: slot.slotId,
          startTime: slot.startTime,
          endTime: slot.endTime,
          pricePerPlayer: club.showPrices ? slot.pricePerPlayer ?? null : null,
          confirmationKey,
        }),
      });
    } catch {
      // Sin conexión no se reserva nada: el turno no queda confirmado a medias.
      setBookingBusy(false);
      setBookingMessage(
        navigator.onLine
          ? "No pudimos reservar el turno. Probá de nuevo en un momento."
          : "Sin conexión: no pudimos reservar el turno. Cuando vuelva la señal, probá de nuevo."
      );
      return;
    }
    const body = await response.json().catch(() => ({}));
    setBookingBusy(false);
    if (!response.ok) {
      setBookingMessage(body.error || "No pudimos reservar el turno.");
      await query.refetch();
      return;
    }
    window.dispatchEvent(new Event(BOOKING_CONFIRMED_EVENT));
    setBookingDone(true);
    setBookingMessage(body.message || "Tu turno quedó reservado.");
    await query.refetch();
    await summary.refetch();
  }

  function emitNav(next: ClubNavState) {
    onNavChangeRef.current?.(next);
  }

  function chooseDate(next: string) {
    if (!isUsablePublicDate(next, today)) return;
    setSelected(null);
    setDate((current) => (current === next ? current : next));
    emitNav({ fecha: next, cancha: courtId, vista: viewMode });
  }

  function chooseCourt(next: number | null) {
    setCourtId((current) => (current === next ? current : next));
    emitNav({ fecha: date, cancha: next, vista: viewMode });
  }

  function chooseView(next: "available" | "grid") {
    setViewMode((current) => (current === next ? current : next));
    writePlayerPrefs({ viewMode: next });
    emitNav({ fecha: date, cancha: courtId, vista: next });
  }

  function shiftWindow(direction: -1 | 1) {
    const next = shiftVisibleWindow({ windowStart, selectedDate: date, today, direction });
    setWindowStart(next.windowStart);
    if (next.selectedDate !== date) chooseDate(next.selectedDate);
  }

  return (
    <div className="min-w-0 max-w-full space-y-3">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-base font-semibold leading-tight tracking-tight sm:text-xl">{longDate(date)}</h2>
          <div className="mt-1 min-h-5">
            {data && data.status === "AVAILABLE" ? (
              <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-slate-300">
                <span className="inline-flex items-center gap-1.5 font-medium text-lime-300">
                  <span className="h-1.5 w-1.5 rounded-full bg-lime-400" aria-hidden="true" />
                  {available.length} {available.length === 1 ? "turno disponible" : "turnos disponibles"}
                </span>
                {grouped.length !== available.length ? <span className="text-slate-400">en {grouped.length} horarios</span> : null}
                {sameDuration ? (
                  <span className="inline-flex items-center gap-1 text-slate-400">
                    <ClockIcon className="h-3.5 w-3.5" />
                    {sameDuration} min
                  </span>
                ) : null}
                {club.showPrices && samePrice != null ? (
                  <span className="inline-flex items-center gap-1 text-slate-400">
                    <BanknoteIcon className="h-3.5 w-3.5" />
                    {money(samePrice)} por jugador
                  </span>
                ) : null}
                {club.showPrices && samePrice == null && minPrice != null ? (
                  <span className="inline-flex items-center gap-1 text-slate-400">
                    <BanknoteIcon className="h-3.5 w-3.5" />
                    Desde {money(minPrice)} por jugador
                  </span>
                ) : null}
              </p>
            ) : (
              <p className="text-sm text-slate-400">{summaryFallback(data?.status, loading)}</p>
            )}
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-1">
            <button
              type="button"
              aria-label="Actualizar horarios"
              title="Actualizar horarios"
              className="inline-flex h-11 w-11 items-center justify-center rounded-xl text-slate-200 hover:bg-white/10"
            onClick={() => {
              void query.refetch();
              void summary.refetch();
            }}
          >
            <RefreshCwIcon className={cn("h-4 w-4", query.isFetching && "animate-spin")} />
          </button>
          <ShareButton
            iconOnly
            title={club.name}
            text={`Consultá los turnos disponibles de ${club.name} para el ${longDate(date)}.`}
            url={shareHref}
            label="Compartir disponibilidad"
          />
        </div>
      </div>

      <div className="flex items-stretch gap-1.5 sm:gap-2">
        <button
          type="button"
          aria-label="Días anteriores"
          className="inline-flex min-h-[4.25rem] w-11 shrink-0 items-center justify-center rounded-2xl bg-white/5 text-lg disabled:opacity-40 sm:min-h-[4.5rem]"
          disabled={windowStart <= today}
          onClick={() => shiftWindow(-1)}
        >
          <ChevronLeftIcon className="h-5 w-5" />
        </button>
        <div className="flex min-w-0 flex-1 items-stretch gap-1.5 overflow-x-auto overscroll-x-contain pb-1 sm:gap-2 sm:overflow-visible sm:pb-0">
          {days.map((item) => {
            const selectedDay = item === date;
            const info = summaryByDate.get(item);
            const shortLabel = info ? dayAvailabilityShortLabel(info.level, info.availableSlots) : "";
            return (
              <button
                key={item}
                ref={selectedDay ? selectedDayRef : undefined}
                type="button"
                onClick={() => chooseDate(item)}
                aria-pressed={selectedDay}
                aria-label={`${calendarDayHeading(item, today)} ${dayNumber(item)}${shortLabel ? ` ${shortLabel}` : info ? `, ${dayAvailabilityLabel(info.level, info.availableSlots)}` : ""}`}
                className={cn(
                  "flex min-h-[4.25rem] min-w-[4.35rem] shrink-0 flex-col items-center justify-center rounded-2xl px-1 py-1.5 text-center transition sm:min-h-[4.5rem] sm:min-w-0 sm:flex-1 sm:py-2",
                  selectedDay
                    ? "border-2 border-lime-400 bg-lime-400/10 text-white"
                    : "border-2 border-transparent bg-white/5 text-slate-100 hover:bg-white/10"
                )}
              >
                <span className={cn("text-[11px] font-semibold tracking-wide", selectedDay ? "text-lime-300" : "text-slate-400")}>
                  {calendarDayHeading(item, today)}
                </span>
                <span className="text-lg font-semibold leading-none">{dayNumber(item)}</span>
                <span
                  className={cn(
                    "mt-1 max-w-full truncate text-[11px] font-medium",
                    !info && "text-slate-400",
                    info?.level === "available" && "text-lime-300",
                    info?.level === "low" && "text-amber-300",
                    info?.level === "full" && "text-rose-300",
                    info?.level === "pending" && "text-slate-400",
                    info?.level === "closed" && "text-slate-300"
                  )}
                >
                  {shortLabel || "\u00a0"}
                </span>
              </button>
            );
          })}
          {date !== today ? (
            <button
              type="button"
              className="inline-flex min-h-[4.25rem] min-w-[4.35rem] shrink-0 items-center justify-center rounded-2xl bg-white/5 px-3 text-sm text-slate-100 hover:bg-white/10 sm:hidden"
              onClick={() => chooseDate(today)}
            >
              Hoy
            </button>
          ) : null}
        </div>
        <label className="relative flex min-h-[4.25rem] w-11 shrink-0 cursor-pointer items-center justify-center rounded-2xl bg-white/5 sm:min-h-[4.5rem]">
          <CalendarIcon className="h-5 w-5" />
          <span className="sr-only">Elegir fecha</span>
          <input
            ref={dateInputRef}
            type="date"
            aria-label="Elegir fecha"
            min={today}
            value={date}
            onChange={(event) => chooseDate(event.target.value)}
            className="absolute inset-0 cursor-pointer opacity-0"
          />
        </label>
        <button
          type="button"
          aria-label="Días siguientes"
          className="inline-flex min-h-[4.25rem] w-11 shrink-0 items-center justify-center rounded-2xl bg-white/5 text-lg sm:min-h-[4.5rem]"
          onClick={() => shiftWindow(1)}
        >
          <ChevronRightIcon className="h-5 w-5" />
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-2 sm:justify-between sm:gap-3">
        {club.courts.length > 1 && club.courts.length <= 4 ? (
          <div className="flex min-w-0 max-w-full gap-1 overflow-x-auto rounded-xl bg-white/5 p-1">
            <button
              type="button"
                className={cn("min-h-11 shrink-0 rounded-lg px-2.5 text-sm sm:px-3", courtId == null ? "bg-white/15 text-white" : "text-slate-300")}
              onClick={() => chooseCourt(null)}
            >
              Todas
            </button>
            {club.courts.map((court) => (
              <button
                key={court.id}
                type="button"
                className={cn("min-h-11 shrink-0 rounded-lg px-2.5 text-sm sm:px-3", courtId === court.id ? "bg-white/15 text-white" : "text-slate-300")}
                onClick={() => chooseCourt(court.id)}
              >
                {court.name}
              </button>
            ))}
          </div>
        ) : null}
        {club.courts.length > 4 ? (
          <select
            value={courtId ?? ""}
            onChange={(event) => chooseCourt(event.target.value ? Number(event.target.value) : null)}
            className="h-11 w-full rounded-xl border border-white/10 bg-white/5 px-3 text-sm sm:w-auto"
            aria-label="Filtrar por cancha"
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
          <div className="ml-auto grid shrink-0 grid-cols-2 rounded-xl bg-white/5 p-1 text-sm sm:flex">
            <button
              type="button"
              className={cn("inline-flex min-h-11 items-center justify-center gap-1.5 rounded-lg px-2 sm:px-3", viewMode === "available" && "bg-white/15")}
              onClick={() => chooseView("available")}
            >
              <ListIcon className="hidden h-4 w-4 sm:block" />
              Disponibles
            </button>
            <button
              type="button"
              className={cn("inline-flex min-h-11 items-center justify-center gap-1.5 rounded-lg px-2 sm:px-3", viewMode === "grid" && "bg-white/15")}
              onClick={() => chooseView("grid")}
            >
              <LayoutGridIcon className="hidden h-4 w-4 sm:block" />
              Grilla
            </button>
          </div>
        ) : null}
      </div>

      {club.infoMessage ? <p className="text-sm text-slate-300">{club.infoMessage}</p> : null}

      {loading ? (
        <div className="space-y-3" aria-live="polite" aria-busy="true">
          <span className="sr-only">Cargando horarios</span>
          {Array.from({ length: 4 }).map((_, index) => (
            <div key={index} className="h-[4.5rem] animate-pulse rounded-2xl bg-white/5" />
          ))}
        </div>
      ) : null}

      {query.isError ? (
        <EmptyState
          icon={<CalendarDaysIcon className="h-8 w-8 text-rose-300" />}
          title="No pudimos consultar los horarios"
          description={query.error instanceof Error ? query.error.message : "Probá de nuevo en un momento."}
          actionLabel="Reintentar"
          onAction={() => void query.refetch()}
        />
      ) : null}

      {data && data.status !== "AVAILABLE" && !loading ? (
        <EmptyState
          icon={<CalendarDaysIcon className="h-8 w-8 text-slate-300" />}
          title={emptyTitle(data.status, date, today)}
          description={emptyDescription(data.status)}
          actionLabel={emptyAvailabilityActionLabel({ status: data.status, date, today, nextAvailable })}
          onAction={() => chooseDate(nextAvailabilityDate({ status: data.status, date, today, nextAvailable }))}
          secondaryLabel={
            data.status === "NO_ELIGIBLE_SLOTS" && date === today
              ? null
              : nextAvailable
                ? "Elegir otra fecha"
                : null
          }
          onSecondary={() => dateInputRef.current?.showPicker?.() ?? dateInputRef.current?.click()}
          secondaryHref={
            club.publicWhatsapp && data.status === "SCHEDULE_NOT_GENERATED"
              ? publicWhatsAppUrl({ phone: club.publicWhatsapp, message: `Hola, quisiera consultar turnos en ${club.name} para el ${longDate(date)}.` })
              : null
          }
        />
      ) : null}

      {data && data.status === "AVAILABLE" && viewMode === "available" && !loading ? (
        <div className="space-y-5">
          {groupedByPeriod.map(([period, entries]) => (
            <div key={period || "all"} className="space-y-2">
              {period ? <h3 className="text-sm font-medium text-slate-400">{period}</h3> : null}
              {entries.map(([key, slots]) => (
                <article key={key} className="flex flex-wrap items-center gap-3 rounded-2xl bg-white/[0.05] px-3 py-2">
                  <div className="flex min-w-[8.75rem] shrink-0 items-baseline gap-3">
                    <p className="text-lg font-semibold tracking-tight">
                      {slots[0].startTime}
                      <span className="font-medium text-slate-400"> – {slots[0].endTime}</span>
                    </p>
                    {sameDuration == null ? <span className="text-xs text-slate-400">{slots[0].durationMinutes} min</span> : null}
                    {club.showPrices && samePrice == null ? (
                      <span className="text-xs text-slate-300">
                        {(() => {
                          const groupPrices = slots
                            .map((slot) => slot.pricePerPlayer)
                            .filter((value): value is number => value != null);
                          if (groupPrices.length === 0) return null;
                          const groupSame = groupPrices.every((value) => value === groupPrices[0]);
                          return groupSame ? money(groupPrices[0]) : `Desde ${money(Math.min(...groupPrices))}`;
                        })()}
                      </span>
                    ) : null}
                  </div>
                  <div className="flex min-w-0 flex-1 flex-wrap justify-end gap-2 sm:justify-start">
                    {slots.map((slot) => (
                      <button
                        key={`${slot.courtId}-${slot.startTime}`}
                        type="button"
                        onClick={() => openSlot(slot)}
                        className="inline-flex min-h-11 items-center rounded-xl border border-lime-400/35 bg-lime-400/10 px-3 text-sm font-medium text-lime-200 transition hover:border-lime-400/60 hover:bg-lime-400/20 active:scale-[0.98] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lime-400"
                      >
                        {slot.courtName}
                        {club.showPrices && samePrice == null && slot.pricePerPlayer != null ? (
                          <span className="ml-2 text-xs text-lime-100/80">{money(slot.pricePerPlayer)}</span>
                        ) : null}
                      </button>
                    ))}
                  </div>
                </article>
              ))}
            </div>
          ))}
        </div>
      ) : null}

      {data && data.slots.length > 0 && viewMode === "grid" && club.showOccupied && !loading ? (
        <div className="max-w-full overflow-x-auto overscroll-x-contain rounded-2xl border border-white/10">
          <table className="min-w-full text-left text-sm">
            <thead>
              <tr className="border-b border-white/10 bg-white/[0.03]">
                <th className="sticky left-0 z-10 bg-[#0b1220] px-3 py-3 font-medium">Horario</th>
                {visibleCourts.map((court) => (
                  <th key={court.id} className="px-3 py-3 font-medium">
                    {court.name}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {Array.from(new Set(data.slots.map((slot) => `${slot.startTime}|${slot.endTime}`))).map((key) => {
                const [start, end] = key.split("|");
                return (
                  <tr key={key} className="border-b border-white/5">
                    <td className="sticky left-0 bg-[#0b1220] px-3 py-2 font-medium">
                      {start}
                      <span className="block text-xs font-normal text-slate-400">{end}</span>
                    </td>
                    {visibleCourts.map((court) => {
                      const slot = data.slots.find((item) => item.courtId === court.id && item.startTime === start);
                      if (!slot) {
                        return (
                          <td key={court.id} className="px-3 py-2 text-slate-600">
                            <span className="sr-only">Sin horario</span>
                            ·
                          </td>
                        );
                      }
                      if (slot.state === "available") {
                        return (
                          <td key={court.id} className="px-2 py-2">
                            <button
                              type="button"
                              className="inline-flex min-h-11 w-full items-center justify-center rounded-lg border border-lime-400/30 bg-lime-400/15 px-2 font-medium text-lime-200 hover:bg-lime-400/25"
                              onClick={() => openSlot(slot)}
                            >
                              Libre
                            </button>
                          </td>
                        );
                      }
                      return (
                        <td key={court.id} className={cn("px-3 py-2", slot.state === "occupied" ? "text-slate-300" : "text-slate-400")}>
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
        <p className="text-xs text-slate-400" data-tick={updatedTick}>
          {updatedAtLabel(data.updatedAt, club.timeZone)}
        </p>
      ) : null}

      {selected ? (
        <div className="fixed inset-0 z-50 flex items-end bg-black/50 sm:items-center sm:justify-center sm:p-4" onClick={() => setSelected(null)}>
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="public-slot-title"
            className="relative w-full max-w-md rounded-t-3xl bg-[#111827] p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:rounded-3xl sm:pb-5"
            onClick={(event) => event.stopPropagation()}
          >
            <button
              ref={closeRef}
              type="button"
              aria-label="Cerrar"
              className="absolute right-3 top-3 inline-flex h-11 w-11 items-center justify-center rounded-xl text-slate-300 hover:bg-white/10 hover:text-white"
              onClick={() => setSelected(null)}
            >
              <XIcon className="h-5 w-5" />
            </button>
            <h3 id="public-slot-title" className="pr-12 text-xl font-semibold">
              {selected.courtName}
            </h3>
            <p className="mt-1 text-sm text-slate-400">{club.name}</p>
            <p className="mt-4 text-3xl font-semibold tracking-tight">
              {selected.startTime}
              <span className="text-lg font-medium text-slate-400"> – {selected.endTime}</span>
            </p>
            <dl className="mt-4 space-y-2 text-sm text-slate-200">
              <div className="flex items-center gap-2">
                <CalendarDaysIcon className="h-4 w-4 text-lime-300" />
                <dd>{longDate(date)}</dd>
              </div>
              <div className="flex items-center gap-2">
                <ClockIcon className="h-4 w-4 text-lime-300" />
                <dd>{selected.durationMinutes} minutos</dd>
              </div>
              {club.showPrices && selected.pricePerPlayer != null ? (
                <div className="flex items-center gap-2 font-medium">
                  <BanknoteIcon className="h-4 w-4 text-lime-300" />
                  <dd>{money(selected.pricePerPlayer)} por jugador</dd>
                </div>
              ) : null}
            </dl>
            {bookingStatus.data?.enabled ? (
              <p className="mt-4 text-sm text-slate-400">
                {bookingDone ? "La reserva quedó confirmada en la agenda del complejo." : "Si tu ficha está vinculada, podés reservar este turno ahora."}
              </p>
            ) : (
              <p className="mt-4 text-sm text-slate-400">La reserva requiere confirmación del complejo.</p>
            )}
            {bookingMessage ? (
              <p className={cn("mt-3 text-sm", bookingDone ? "text-lime-200" : "text-rose-300")}>{bookingMessage}</p>
            ) : null}
            {linkCandidate ? (
              <div className="mt-4 space-y-3 rounded-xl border border-lime-400/40 bg-lime-400/10 p-3">
                <p className="text-sm font-semibold text-slate-100">¿Esta es tu ficha?</p>
                <dl className="space-y-1 text-sm text-slate-200">
                  <div>
                    <dt className="inline text-slate-400">Nombre y apellido: </dt>
                    <dd className="inline font-medium">
                      {linkCandidate.firstName} {linkCandidate.lastName}
                    </dd>
                  </div>
                  <div>
                    <dt className="inline text-slate-400">Categoría: </dt>
                    <dd className="inline font-medium">
                      {[linkCandidate.category, linkCandidate.femaleCategory].filter(Boolean).join(" · ") || "Sin categoría"}
                    </dd>
                  </div>
                  <div>
                    <dt className="inline text-slate-400">Celular: </dt>
                    <dd className="inline font-medium">{linkCandidate.phoneLabel ?? "Sin celular cargado"}</dd>
                  </div>
                </dl>
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={linkBusy}
                    onClick={() => void confirmLinkedPlayer()}
                    className="inline-flex min-h-11 flex-1 items-center justify-center rounded-xl bg-lime-400 px-4 text-sm font-semibold text-slate-950 disabled:opacity-60"
                  >
                    Sí, soy yo
                  </button>
                  <button
                    type="button"
                    disabled={linkBusy}
                    onClick={declineLinkedPlayer}
                    className="inline-flex min-h-11 flex-1 items-center justify-center rounded-xl border border-white/20 px-4 text-sm font-semibold text-slate-100 disabled:opacity-60"
                  >
                    No soy yo
                  </button>
                </div>
              </div>
            ) : null}
            <div className="mt-4 space-y-2">
              {bookingStatus.data?.enabled && !bookingDone ? (
                bookingStatus.data.linked ? (
                  <button
                    type="button"
                    disabled={bookingBusy}
                    className="inline-flex min-h-12 w-full items-center justify-center rounded-xl bg-lime-400 px-4 text-sm font-semibold text-slate-950 disabled:opacity-60"
                    onClick={() => void confirmOnlineBooking(selected)}
                  >
                    {bookingBusy ? "Reservando…" : "Reservar turno"}
                  </button>
                ) : bookingStatus.data.authenticated ? (
                  linkCandidate ? (
                    <p className="text-sm text-slate-300">Confirmá arriba si la ficha es la tuya.</p>
                  ) : (
                    <>
                      <button
                        type="button"
                        disabled={linkBusy}
                        onClick={() => void autoLinkPlayer()}
                        className="inline-flex min-h-12 w-full items-center justify-center rounded-xl bg-lime-400 px-4 text-sm font-semibold text-slate-950 disabled:opacity-60"
                      >
                        {linkBusy ? "Vinculando..." : "Vincular mi ficha para reservar"}
                      </button>
                    </>
                  )
                ) : (
                  <Link
                    href={`/ingresar?next=${encodeURIComponent(`/${club.slug}/turnos`)}`}
                    className="inline-flex min-h-12 w-full items-center justify-center rounded-xl bg-lime-400 px-4 text-sm font-semibold text-slate-950"
                  >
                    Ingresar para reservar
                  </Link>
                )
              ) : null}
              {bookingDone ? (
                <Link
                  href="/mis-turnos"
                  className="inline-flex min-h-12 w-full items-center justify-center rounded-xl bg-lime-400 px-4 text-sm font-semibold text-slate-950"
                >
                  Ver mis turnos
                </Link>
              ) : null}
              {club.publicWhatsapp ? (
                <button
                  type="button"
                  className={cn(
                    "inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl px-4 text-sm font-semibold",
                    bookingStatus.data?.enabled
                      ? "border border-white/15 text-slate-100"
                      : "bg-lime-400 text-slate-950"
                  )}
                  onClick={() => void openWhatsApp(selected)}
                >
                  <WhatsAppIcon className="h-5 w-5" />
                  Solicitar turno por WhatsApp
                </button>
              ) : bookingStatus.data?.enabled ? null : (
                <p className="text-sm text-slate-300">Este complejo todavía no publicó un WhatsApp para reservar.</p>
              )}
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

function summaryFallback(status: string | undefined, loading: boolean): string {
  if (loading || !status) return "Consultando horarios…";
  if (status === "FULLY_BOOKED") return "Completo";
  if (status === "SCHEDULE_NOT_GENERATED") return "Sin agenda";
  if (status === "CLOSED") return "Cerrado";
  if (status === "NO_ELIGIBLE_SLOTS") return "Sin turnos disponibles";
  return "Elegí un día para ver los horarios.";
}

function emptyTitle(status: string, date: string, today: string): string {
  if (status === "FULLY_BOOKED") return "No quedan turnos disponibles";
  if (status === "SCHEDULE_NOT_GENERATED") return "La agenda todavía no está habilitada";
  if (status === "CLOSED") return "El complejo permanecerá cerrado";
  if (status === "NO_ELIGIBLE_SLOTS" && date === today) return "Por hoy ya no quedan turnos disponibles";
  if (status === "NO_ELIGIBLE_SLOTS") return "No quedan horarios disponibles";
  return "No pudimos consultar los horarios";
}

function emptyDescription(status: string): string {
  if (status === "FULLY_BOOKED") return "Todos los horarios de este día están ocupados.";
  if (status === "SCHEDULE_NOT_GENERATED") return "Si querés consultar por esta fecha, comunicate directamente con el complejo.";
  if (status === "CLOSED") return "El complejo permanecerá cerrado durante esta fecha.";
  if (status === "NO_ELIGIBLE_SLOTS") return "Ya no hay horarios para reservar en esta fecha.";
  return "Probá de nuevo en un momento.";
}

function EmptyState({
  icon,
  title,
  description,
  actionLabel,
  onAction,
  secondaryLabel,
  onSecondary,
  secondaryHref,
}: {
  icon: React.ReactNode;
  title: string;
  description: string;
  actionLabel: string;
  onAction: () => void;
  secondaryLabel?: string | null;
  onSecondary?: () => void;
  secondaryHref?: string | null;
}) {
  return (
    <div className="space-y-3 rounded-3xl border border-white/10 bg-white/[0.04] px-4 py-8 text-center">
      <div className="flex justify-center">{icon}</div>
      <h3 className="text-lg font-semibold">{title}</h3>
      <p className="text-sm text-slate-300">{description}</p>
      <div className="flex flex-wrap justify-center gap-2">
        <button type="button" className="inline-flex min-h-11 items-center rounded-xl bg-lime-400 px-4 text-sm font-semibold text-slate-950" onClick={onAction}>
          {actionLabel}
        </button>
        {secondaryLabel && onSecondary ? (
          <button type="button" className="inline-flex min-h-11 items-center rounded-xl border border-white/10 px-4 text-sm" onClick={onSecondary}>
            {secondaryLabel}
          </button>
        ) : null}
        {secondaryHref ? (
          <a href={secondaryHref} className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-white/10 px-4 text-sm">
            <WhatsAppIcon className="h-4 w-4" />
            Consultar por WhatsApp
          </a>
        ) : null}
      </div>
    </div>
  );
}
