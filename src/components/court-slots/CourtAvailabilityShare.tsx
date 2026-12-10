"use client";

import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { flushSync } from "react-dom";
import { useQuery } from "@tanstack/react-query";
import { CopyIcon, Instagram, Loader2Icon } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Logo } from "@/components/Logo";
import { cn } from "@/lib/utils";
import { CopyImageError, copyPngBlobToClipboard } from "@/lib/copy-image-url";
import { courtAvailabilityCards, freeSlotsStart, type CourtAvailabilityCard, type FreeSlotInput } from "@/lib/free-slots-message";
import { parseLocalDate } from "@/lib/court-slots-utils";
import type { ClubSettings } from "@/lib/clubs/settings";

function localClock(now: Date, timeZone: string) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(now);
  const pick = (type: string) => parts.find((part) => part.type === type)?.value ?? "00";
  return {
    date: `${pick("year")}-${pick("month")}-${pick("day")}`,
    hour: Number(pick("hour")) % 24,
    minute: Number(pick("minute")),
  };
}
import {
  SHARE_EXPORT_PORTRAIT,
  captureShareElementToPng,
  drawImageCover,
  loadHtmlImage,
} from "@/lib/share-image-export";
import "@/components/share-portrait-capture.css";

type SlotRow = {
  court_id?: number;
  court?: { id: number; name: string } | null;
  start_time: string;
  end_time: string;
  was_played?: boolean;
  reservation_status?: "free" | "reserved";
  reservation_source?: "manual" | "fixed" | null;
  player1_id?: number | null;
  player2_id?: number | null;
  player3_id?: number | null;
  player4_id?: number | null;
  class_block?: { label: string } | null;
  tournament_block?: { label: string } | null;
};

type Hsl = { h: number; s: number; l: number };

type FlyerPalette = {
  accent: string;
  lift: string;
  ink: string;
  onAccent: string;
  onLift: string;
  veil: (alpha: number) => string;
};

function readHsl(value: string | undefined, fallback: Hsl): Hsl {
  const match = /^(\d+(?:\.\d+)?)\s+(\d+(?:\.\d+)?)%\s+(\d+(?:\.\d+)?)%$/.exec((value ?? "").trim());
  if (!match) return fallback;
  return { h: Number(match[1]), s: Number(match[2]), l: Number(match[3]) };
}

function cssHsl(color: Hsl, alpha?: number): string {
  const base = `${color.h} ${color.s}% ${color.l}%`;
  return alpha == null ? `hsl(${base})` : `hsl(${base} / ${alpha})`;
}

function paletteOf(club: ClubSettings | null | undefined): FlyerPalette {
  const primary = readHsl(club?.primary_color, { h: 142, s: 60, l: 35 });
  const accent = readHsl(club?.accent_color, { h: 20, s: 80, l: 50 });
  const ink = { h: primary.h, s: Math.min(42, primary.s), l: Math.max(7, Math.min(16, Math.round(primary.l * 0.34))) };
  const lift = { h: primary.h, s: Math.min(88, primary.s + 8), l: Math.min(70, primary.l + 28) };
  return {
    accent: cssHsl(accent),
    lift: cssHsl(lift),
    ink: cssHsl(ink),
    onAccent: accent.l > 68 ? cssHsl(ink) : "#fff",
    onLift: lift.l > 68 ? cssHsl(ink) : "#fff",
    veil: (alpha) => cssHsl(ink, alpha),
  };
}

/** Reparte los horarios en filas lo más parejas posible. Cinco horarios quedan 3 y 2, no 4 y 1. */
export function balancedTimeRows(count: number, maxPerRow: number): number[] {
  if (count <= 0) return [];
  const max = Math.max(1, Math.floor(maxPerRow));
  if (count <= max) return [count];
  const rows = Math.ceil(count / max);
  const base = Math.floor(count / rows);
  const extra = count % rows;
  return Array.from({ length: rows }, (_, index) => base + (index < extra ? 1 : 0));
}

function maxTimesPerRow(times: string[], fontSize: number): number {
  const available = FLYER_WIDTH - 44 - 28;
  const gap = 8;
  const separator = Math.max(12, fontSize * 0.72);
  const widthOf = (time: string) => {
    if (typeof document === "undefined") return time.length * fontSize * 0.62;
    const canvas = document.createElement("canvas");
    const context = canvas.getContext("2d");
    if (!context) return time.length * fontSize * 0.62;
    context.font = `900 ${fontSize}px Inter, sans-serif`;
    return context.measureText(time).width;
  };
  let used = 0;
  let fit = 0;
  for (const time of times) {
    const next = fit === 0 ? widthOf(time) : used + gap + separator + gap + widthOf(time);
    if (fit > 0 && next > available) break;
    used = next;
    fit += 1;
  }
  return Math.max(1, fit);
}

function toFreeSlot(row: SlotRow): FreeSlotInput | null {
  const courtId = row.court_id ?? row.court?.id;
  if (courtId == null) return null;
  const seated = [row.player1_id, row.player2_id, row.player3_id, row.player4_id].some((id) => id != null);
  return {
    court_id: courtId,
    start_time: row.start_time,
    end_time: row.end_time,
    was_played: Boolean(row.was_played),
    reservation_status: row.reservation_status === "reserved" || seated ? "reserved" : "free",
    reservation_source: row.reservation_source ?? null,
    class_block: row.class_block ?? null,
    tournament_block: row.tournament_block ?? null,
  };
}

async function loadDay(date: string): Promise<FreeSlotInput[]> {
  const reservations = await fetch(`/api/court-reservations?date=${date}`);
  if (reservations.ok) {
    const rows = (await reservations.json()) as SlotRow[];
    return rows.flatMap((row) => {
      const slot = toFreeSlot(row);
      return slot ? [slot] : [];
    });
  }
  if (reservations.status !== 404) {
    const body = await reservations.json().catch(() => ({}));
    throw new Error(typeof body.error === "string" ? body.error : "No se pudieron cargar los turnos");
  }
  const slots = await fetch(`/api/court-slots?date=${date}`);
  if (!slots.ok) throw new Error("No se pudieron cargar los turnos");
  const rows = (await slots.json()) as SlotRow[];
  return rows.flatMap((row) => {
    const slot = toFreeSlot(row);
    return slot ? [slot] : [];
  });
}

function dateLabel(date: string): string {
  return parseLocalDate(date).toLocaleDateString("es-AR", {
    weekday: "long",
    day: "numeric",
    month: "long",
  });
}

async function readDataUrl(response: Response): Promise<string | null> {
  if (!response.ok) return null;
  const blob = await response.blob();
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("No se pudo leer la imagen"));
    reader.readAsDataURL(blob);
  });
}

const FLYER_WIDTH = 405;
const FLYER_HEIGHT = 720;
const DEFAULT_COURT_PHOTO = "/PCP-cartel-frente.jpeg";

function densityFor(count: number, longest: number) {
  const lines = Math.max(1, Math.ceil(longest / 4));
  const crowded = count >= 6 || (count >= 4 && lines >= 2);
  const packed = count >= 5;
  return {
    title: crowded ? 32 : 42,
    time: crowded ? 15 : lines >= 3 ? 18 : lines >= 2 ? 22 : 30,
    name: crowded ? 13 : 18,
    cta: crowded ? 16 : 22,
    padX: packed ? 14 : 22,
    padTop: packed ? 12 : 16,
    padBottom: packed ? 10 : 14,
    cardGap: packed ? 10 : 16,
    cardPadY: packed ? 14 : 18,
    cardPadX: packed ? 10 : 14,
  };
}

/** Escala el flyer al ancho y alto disponibles del popup. La captura sigue en tamaño real. */
function FlyerPreviewShell({ children }: { children: ReactNode }) {
  const frameRef = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);

  useLayoutEffect(() => {
    const frame = frameRef.current;
    if (!frame) return;
    const update = () => {
      const width = frame.clientWidth;
      const height = frame.clientHeight;
      if (width <= 0 || height <= 0) return;
      setScale(Math.min(1, width / FLYER_WIDTH, height / FLYER_HEIGHT));
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(frame);
    return () => observer.disconnect();
  }, []);

  return (
    <div ref={frameRef} className="flex h-full min-h-0 w-full items-center justify-center overflow-hidden">
      <div style={{ width: FLYER_WIDTH * scale, height: FLYER_HEIGHT * scale, position: "relative" }}>
        <div
          style={{
            width: FLYER_WIDTH,
            height: FLYER_HEIGHT,
            transform: `scale(${scale})`,
            transformOrigin: "top left",
          }}
        >
          {children}
        </div>
      </div>
    </div>
  );
}

function TimeLines({ times, fontSize, separator }: { times: string[]; fontSize: number; separator: string }) {
  const counts = balancedTimeRows(times.length, maxTimesPerRow(times, fontSize));
  const rows: string[][] = [];
  let cursor = 0;
  for (const count of counts) {
    rows.push(times.slice(cursor, cursor + count));
    cursor += count;
  }
  return (
    <div style={{ display: "flex", width: "100%", flexDirection: "column", alignItems: "center", gap: 2 }}>
      {rows.map((row, rowIndex) => (
        <div key={rowIndex} style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 8 }}>
          {row.map((time, index) => (
            <span key={`${rowIndex}-${time}-${index}`} style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
              {index > 0 ? (
                <span style={{ color: separator, fontWeight: 800, fontSize: Math.max(12, fontSize * 0.72), lineHeight: 1 }}>|</span>
              ) : null}
              <span style={{ fontSize, fontWeight: 900, letterSpacing: "0.01em", lineHeight: 1.15 }}>{time}</span>
            </span>
          ))}
        </div>
      ))}
    </div>
  );
}

function AvailabilityFlyer({
  cards,
  date,
  colors,
  background,
  contact,
}: {
  cards: CourtAvailabilityCard[];
  date: string;
  colors: FlyerPalette;
  background: string | null;
  contact: string | null;
}) {
  const longest = Math.max(1, ...cards.map((card) => card.times.length));
  const density = densityFor(cards.length, longest);
  return (
    <article
      data-availability-flyer=""
      style={{
        position: "relative",
        display: "flex",
        flexDirection: "column",
        width: FLYER_WIDTH,
        height: FLYER_HEIGHT,
        overflow: "hidden",
        color: "#fff",
        background: colors.ink,
      }}
    >
      {background ? (
        <img
          data-flyer-photo=""
          src={background}
          alt=""
          style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover" }}
        />
      ) : null}
      <div
        style={{
          position: "absolute",
          inset: 0,
          background: `linear-gradient(180deg, ${colors.veil(0.86)} 0%, ${colors.veil(0.62)} 38%, ${colors.veil(0.78)} 100%)`,
        }}
      />
      <div
        style={{
          position: "absolute",
          inset: 0,
          backgroundImage: "repeating-linear-gradient(-22deg, transparent, transparent 14px, rgba(255,255,255,0.035) 14px, rgba(255,255,255,0.035) 15px)",
        }}
      />
      <svg aria-hidden viewBox="0 0 100 100" style={{ position: "absolute", left: 16, bottom: 36, width: 108, height: 108, opacity: 0.55 }}>
        <circle cx="50" cy="50" r="46" fill={colors.lift} />
        <path d="M16 40c20 12 48 12 68 0" fill="none" stroke="#fff" strokeWidth="3" />
        <path d="M16 62c20-12 48-12 68 0" fill="none" stroke="#fff" strokeWidth="3" />
      </svg>
      <svg aria-hidden viewBox="0 0 120 170" style={{ position: "absolute", right: -6, bottom: 8, width: 150, height: 210, opacity: 0.42, transform: "rotate(-14deg)" }}>
        <ellipse cx="60" cy="58" rx="44" ry="52" fill="none" stroke={colors.accent} strokeWidth="8" />
        <path d="M28 40c16 18 48 18 64 0M28 76c16-16 48-16 64 0" fill="none" stroke={colors.accent} strokeWidth="3" opacity="0.7" />
        <rect x="52" y="106" width="16" height="52" rx="8" fill={colors.accent} />
      </svg>

      <div
        style={{
          position: "relative",
          zIndex: 1,
          display: "flex",
          flex: 1,
          minHeight: 0,
          flexDirection: "column",
          padding: `${density.padTop}px ${density.padX}px ${density.padBottom}px`,
          boxSizing: "border-box",
          height: "100%",
        }}
      >
        <header style={{ flexShrink: 0 }}>
          <h2 style={{ margin: 0, fontSize: density.title, fontWeight: 900, fontStyle: "italic", lineHeight: 0.88, letterSpacing: "-0.04em", textTransform: "uppercase" }}>
            <span style={{ display: "block", whiteSpace: "nowrap" }}>Turnos</span>
            <span style={{ display: "block", whiteSpace: "nowrap", color: colors.accent }}>disponibles</span>
          </h2>
          <div style={{ width: 88, height: 5, marginTop: 6, background: colors.lift, transform: "skewX(-18deg)" }} />
          <p
            style={{
              margin: "8px 0 0",
              width: "fit-content",
              background: colors.lift,
              color: colors.onLift,
              padding: "4px 12px",
              fontSize: 12,
              fontWeight: 800,
              letterSpacing: "0.04em",
              textTransform: "uppercase",
              transform: "skewX(-10deg)",
            }}
          >
            <span style={{ display: "inline-block", transform: "skewX(10deg)" }}>{dateLabel(date)}</span>
          </p>
        </header>

        <div
          style={{
            display: "flex",
            flex: 1,
            minHeight: 0,
            flexDirection: "column",
            justifyContent: cards.length <= 3 ? "center" : "flex-start",
            gap: density.cardGap,
            marginTop: density.cardGap,
          }}
        >
          {cards.map((card) => (
            <section
              key={card.courtId}
              style={{
                position: "relative",
                flexShrink: 1,
                borderRadius: 14,
                border: `2px solid ${colors.accent}`,
                background: "rgba(0,0,0,0.62)",
                padding: `${density.cardPadY}px ${density.cardPadX}px 12px`,
              }}
            >
              <p
                style={{
                  position: "absolute",
                  top: 0,
                  left: "50%",
                  maxWidth: "90%",
                  minWidth: 92,
                  margin: 0,
                  overflow: "hidden",
                  transform: "translate(-50%, -50%)",
                  borderRadius: 999,
                  background: colors.accent,
                  color: colors.onAccent,
                  padding: "6px 18px",
                  fontSize: density.name,
                  fontWeight: 900,
                  fontStyle: "italic",
                  letterSpacing: "0.06em",
                  lineHeight: 1.15,
                  textAlign: "center",
                  textOverflow: "ellipsis",
                  textTransform: "uppercase",
                  whiteSpace: "nowrap",
                }}
              >
                {card.courtName}
              </p>
              <TimeLines times={card.times} fontSize={density.time} separator={colors.accent} />
            </section>
          ))}
        </div>

        <footer
          style={{
            display: "flex",
            flexShrink: 0,
            alignItems: "center",
            gap: 12,
            marginTop: "auto",
            borderRadius: 14,
            border: "1px solid rgba(255,255,255,0.22)",
            borderLeft: `4px solid ${colors.accent}`,
            background: "rgba(0,0,0,0.62)",
            padding: "8px 12px",
          }}
        >
          <Logo className="h-12 shrink-0" alt="" />
          <div style={{ minWidth: 0 }}>
            <p style={{ margin: 0, fontSize: density.cta, fontWeight: 900, fontStyle: "italic", lineHeight: 1 }}>¡Reservá tu turno!</p>
            {contact ? (
              <p style={{ margin: "4px 0 0", overflow: "hidden", color: colors.accent, fontSize: Math.max(13, density.cta - 6), fontWeight: 800, textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                {contact}
              </p>
            ) : null}
          </div>
        </footer>
      </div>
    </article>
  );
}

type FlyerMime = "image/png" | "image/jpeg";

export function CourtAvailabilityShare({ initialDate }: { initialDate: string }) {
  const [open, setOpen] = useState(false);
  const [date, setDate] = useState(initialDate);
  const [now, setNow] = useState(() => new Date());
  const [copying, setCopying] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [shareReady, setShareReady] = useState(false);
  const previewRef = useRef<HTMLDivElement>(null);
  const shareJpegRef = useRef<Blob | null>(null);
  const prefetchKeyRef = useRef("");
  const busy = copying || sharing;

  const club = useQuery({
    queryKey: ["club-settings"],
    queryFn: async () => {
      const response = await fetch("/api/club");
      if (!response.ok) return null;
      return response.json() as Promise<ClubSettings>;
    },
    enabled: open,
    staleTime: 60_000,
  });
  const background = useQuery({
    queryKey: ["club-share-background", club.data?.share_background_url ?? "court"],
    queryFn: async () => {
      if (club.data?.share_background_url) {
        const custom = await readDataUrl(await fetch("/api/club/share-background-image"));
        if (custom) return custom;
      }
      return readDataUrl(await fetch(DEFAULT_COURT_PHOTO));
    },
    enabled: open && club.isFetched,
  });
  const courts = useQuery({
    queryKey: ["courts", "active"],
    queryFn: async () => {
      const response = await fetch("/api/courts");
      if (!response.ok) throw new Error("No se pudieron cargar las canchas");
      return response.json() as Promise<Array<{ id: number; name: string }>>;
    },
    enabled: open,
  });
  const day = useQuery({
    queryKey: ["court-availability-card", date],
    queryFn: () => loadDay(date),
    enabled: open,
    staleTime: 0,
  });

  const openTime = club.data?.open_time ?? "10:00";
  const start = freeSlotsStart({
    ...localClock(now, club.data?.timezone ?? "America/Argentina/Buenos_Aires"),
    openTime,
    closeTime: club.data?.close_time ?? "01:00",
    overnight: club.data?.overnight_slot ?? true,
  });
  const cards = courtAvailabilityCards({
    slots: day.data ?? [],
    courts: courts.data ?? [],
    openTime,
    window: {
      start: club.data?.occupancy_start_time ?? openTime,
      end: club.data?.occupancy_end_time ?? club.data?.close_time ?? "01:00",
    },
    // Mismo corte que WhatsApp: el día en curso, solo desde ahora. Un día pasado no muestra libres.
    fromOrder: date === start.date ? start.fromOrder : date < start.date ? Number.POSITIVE_INFINITY : undefined,
  });
  const colors = paletteOf(club.data);
  const waiting = day.isLoading || courts.isLoading || club.isLoading || background.isLoading;
  const cardsKey = cards.map((card) => `${card.courtId}:${card.times.join(",")}`).join("|");
  const prefetchKey = `${date}|${cardsKey}|${background.data ? "bg" : "nobg"}|${colors.ink}`;

  function refreshClock(sync = false) {
    if (sync) flushSync(() => setNow(new Date()));
    else setNow(new Date());
  }

  function flyerNode(from?: HTMLElement | null): HTMLElement | null {
    const scoped = from?.closest("[data-flyer-actions]")?.parentElement?.querySelector("[data-availability-flyer]");
    if (scoped instanceof HTMLElement) return scoped;
    const preview = previewRef.current?.querySelector("[data-availability-flyer]");
    return preview instanceof HTMLElement ? preview : null;
  }

  async function flyerBlob(node: HTMLElement, mime: FlyerMime): Promise<Blob> {
    // html-to-image en el cel suele omitir la foto de fondo; la pintamos nosotros en el canvas.
    const previousBackground = node.style.background;
    node.style.background = "transparent";
    let overlayUrl: string;
    try {
      overlayUrl = await captureShareElementToPng(node, {
        backgroundColor: "rgba(0,0,0,0)",
        captureWidth: FLYER_WIDTH,
        captureHeight: FLYER_HEIGHT,
        excludeAttribute: "data-flyer-photo",
        pixelRatio: 2,
      });
    } finally {
      node.style.background = previousBackground;
    }

    const overlay = await loadHtmlImage(overlayUrl);
    const outW = SHARE_EXPORT_PORTRAIT.width;
    const outH = SHARE_EXPORT_PORTRAIT.height;
    const canvas = document.createElement("canvas");
    canvas.width = outW;
    canvas.height = outH;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("No se pudo armar la imagen");
    ctx.fillStyle = colors.ink;
    ctx.fillRect(0, 0, outW, outH);

    const photoSrc = background.data;
    if (photoSrc) {
      try {
        const photo = await loadHtmlImage(photoSrc);
        drawImageCover(ctx, photo, outW, outH, photo.naturalWidth, photo.naturalHeight);
      } catch {
        // Sin foto: queda el color del complejo.
      }
    }

    const scale = Math.min(outW / overlay.naturalWidth, outH / overlay.naturalHeight);
    const drawW = overlay.naturalWidth * scale;
    const drawH = overlay.naturalHeight * scale;
    ctx.drawImage(overlay, (outW - drawW) / 2, (outH - drawH) / 2, drawW, drawH);

    // Instagram Stories suele abrir vacío con PNG grandes; JPEG opaco funciona mejor.
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob((value) => resolve(value), mime, mime === "image/jpeg" ? 0.92 : undefined)
    );
    if (!blob) throw new Error("No se pudo armar la imagen");
    return blob;
  }

  useEffect(() => {
    if (!open || waiting || cards.length === 0) {
      shareJpegRef.current = null;
      prefetchKeyRef.current = "";
      setShareReady(false);
      return;
    }
    if (prefetchKeyRef.current === prefetchKey && shareJpegRef.current) {
      setShareReady(true);
      return;
    }

    let cancelled = false;
    shareJpegRef.current = null;
    setShareReady(false);
    const timer = window.setTimeout(() => {
      void (async () => {
        const node = flyerNode();
        if (!node || cancelled) return;
        try {
          const blob = await flyerBlob(node, "image/jpeg");
          if (cancelled) return;
          shareJpegRef.current = blob;
          prefetchKeyRef.current = prefetchKey;
          setShareReady(true);
        } catch {
          if (!cancelled) setShareReady(false);
        }
      })();
    }, 120);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
    // flyerBlob cierra sobre colors/background actuales; la clave cubre esos cambios.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, waiting, cards.length, prefetchKey]);

  async function copyFlyer(node: HTMLElement) {
    setCopying(true);
    try {
      await copyPngBlobToClipboard(await flyerBlob(node, "image/png"));
      toast.success("Imagen copiada");
    } catch (error) {
      toast.error(error instanceof CopyImageError ? error.message : "No se pudo copiar la imagen");
    } finally {
      setCopying(false);
    }
  }

  async function shareOnInstagram(node: HTMLElement) {
    setSharing(true);
    try {
      // Preferir JPEG precargado: el share sheet de IG en el cel pierde PNGs / archivos armados tarde.
      let blob =
        shareJpegRef.current && prefetchKeyRef.current === prefetchKey
          ? shareJpegRef.current
          : null;
      if (!blob) {
        blob = await flyerBlob(node, "image/jpeg");
        shareJpegRef.current = blob;
        prefetchKeyRef.current = prefetchKey;
        setShareReady(true);
      }
      const file = new File([blob], "turnos-disponibles.jpg", { type: "image/jpeg" });
      if (typeof navigator.share === "function" && navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], title: "Turnos disponibles" });
        return;
      }
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = "turnos-disponibles.jpg";
      link.click();
      URL.revokeObjectURL(url);
      toast.success("Se descargó la imagen. Subila a Instagram desde el teléfono o la compu.");
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return;
      toast.error(error instanceof Error ? error.message : "No se pudo compartir la imagen");
    } finally {
      setSharing(false);
    }
  }

  return (
    <>
      <Button
        type="button"
        size="sm"
        className={cn(
          "h-auto shrink-0 gap-2 border-0 px-3 py-2 text-sm font-semibold text-white shadow-sm",
          "bg-[linear-gradient(45deg,#f09433_0%,#e6683c_25%,#dc2743_50%,#cc2366_75%,#bc1888_100%)]",
          "hover:opacity-95 hover:text-white",
        )}
        onClick={() => {
          const stamp = new Date();
          setNow(stamp);
          setDate(initialDate);
          setOpen(true);
        }}
      >
        <Instagram className="h-4 w-4" />
        Instagram
        <span className="font-normal opacity-90">imagen</span>
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent
          className="flex h-[min(92dvh,40rem)] max-h-[92dvh] w-[calc(100vw-1.25rem)] max-w-lg flex-col gap-0 overflow-hidden p-0"
          onOpenAutoFocus={(event) => event.preventDefault()}
        >
          <div className="shrink-0 space-y-2 border-b px-4 pb-3 pt-4 pr-12">
            <DialogHeader className="space-y-1 text-left">
              <DialogTitle>Turnos para compartir</DialogTitle>
              <DialogDescription className="text-xs sm:text-sm">
                Hoy ya viene cargado. Misma disponibilidad que WhatsApp.
              </DialogDescription>
            </DialogHeader>
            <div className="flex flex-wrap items-end gap-2">
              <Label htmlFor="availability-date" className="text-sm font-normal">Fecha</Label>
              <Input
                id="availability-date"
                type="date"
                value={date}
                onChange={(event) => {
                  refreshClock();
                  setDate(event.target.value);
                }}
                className="w-40"
              />
              <Button type="button" variant="outline" size="sm" onClick={() => { refreshClock(); void day.refetch(); }}>
                Actualizar
              </Button>
            </div>
          </div>

          <div ref={previewRef} className="flex min-h-0 flex-1 flex-col overflow-hidden px-3 py-2">
            {waiting ? (
              <div className="flex flex-1 items-center justify-center py-8"><Loader2Icon className="h-5 w-5 animate-spin" /></div>
            ) : day.isError ? (
              <p className="self-center text-sm text-destructive">{day.error instanceof Error ? day.error.message : "No se pudieron cargar los turnos"}</p>
            ) : cards.length === 0 ? (
              <p className="self-center text-sm text-muted-foreground">No quedan turnos libres ese día.</p>
            ) : (
              <FlyerPreviewShell>
                <AvailabilityFlyer
                  cards={cards}
                  date={date}
                  colors={colors}
                  background={background.data ?? null}
                  contact={club.data?.reservation_contact ?? null}
                />
              </FlyerPreviewShell>
            )}
          </div>

          {cards.length > 0 && !waiting && !day.isError ? (
            <div data-flyer-actions="" className="flex shrink-0 flex-wrap justify-center gap-2 border-t bg-background px-4 py-3">
              <Button
                type="button"
                variant="outline"
                className="min-h-10 flex-1 sm:flex-none"
                disabled={busy}
                onClick={(event) => {
                  const node = flyerNode(event.currentTarget);
                  if (node) void copyFlyer(node);
                }}
              >
                {copying ? <Loader2Icon className="mr-2 h-4 w-4 animate-spin" /> : <CopyIcon className="mr-2 h-4 w-4" />}
                Copiar imagen
              </Button>
              <Button
                type="button"
                className="min-h-10 flex-1 sm:flex-none"
                disabled={busy || !shareReady}
                onClick={(event) => {
                  const node = flyerNode(event.currentTarget);
                  if (node) void shareOnInstagram(node);
                }}
              >
                {sharing || !shareReady ? (
                  <Loader2Icon className="mr-2 h-4 w-4 animate-spin" />
                ) : (
                  <Instagram className="mr-2 h-4 w-4" />
                )}
                {shareReady ? "Compartir story" : "Preparando…"}
              </Button>
            </div>
          ) : null}
        </DialogContent>
      </Dialog>
    </>
  );
}
