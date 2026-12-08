"use client";

import { useLayoutEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { CopyIcon, ImageIcon, Loader2Icon } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Logo } from "@/components/Logo";
import { CopyImageError, copyPngBlobToClipboard } from "@/lib/copy-image-url";
import { courtAvailabilityCards, type CourtAvailabilityCard, type FreeSlotInput } from "@/lib/free-slots-message";
import { parseLocalDate } from "@/lib/court-slots-utils";
import type { ClubSettings } from "@/lib/clubs/settings";
import {
  SHARE_PORTRAIT_CAPTURE_WIDTH,
  captureShareElementToPng,
  scaleCanvasToInstagramStory,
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
  glow: string;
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
    glow: cssHsl(accent, 0.55),
  };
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

function densityFor(count: number, longest: number) {
  if (count >= 8) return { title: 34, time: 15, gap: 5, pad: 16, name: 12, cta: 18 };
  if (count >= 6) return { title: 38, time: 17, gap: 6, pad: 18, name: 13, cta: 20 };
  if (count >= 4) return { title: 46, time: longest > 6 ? 18 : 22, gap: 8, pad: 20, name: 14, cta: 22 };
  return { title: 52, time: longest > 8 ? 18 : longest > 5 ? 22 : 28, gap: 10, pad: 22, name: 16, cta: 24 };
}

function TimeLines({ times, fontSize, separator }: { times: string[]; fontSize: number; separator: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const root = ref.current;
    if (!root) return;
    const items = Array.from(root.querySelectorAll<HTMLElement>("[data-time]"));
    const seps = Array.from(root.querySelectorAll<HTMLElement>("[data-sep]"));
    for (let pass = 0; pass < 4; pass += 1) {
      let changed = false;
      seps.forEach((sep, index) => {
        const previous = items[index];
        const next = items[index + 1];
        const sameLine = Boolean(previous && next && Math.abs(previous.offsetTop - next.offsetTop) < 3);
        const display = sameLine ? "inline-block" : "none";
        if (sep.style.display !== display) {
          sep.style.display = display;
          changed = true;
        }
      });
      if (!changed) break;
    }
  }, [times.join("|"), fontSize]);

  return (
    <div ref={ref} style={{ display: "flex", flexWrap: "wrap", justifyContent: "center", alignItems: "center", columnGap: 8, rowGap: 2 }}>
      {times.map((time, index) => (
        <span key={`${time}-${index}`} style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
          {index > 0 ? (
            <span data-sep="" style={{ color: separator, fontWeight: 800, fontSize: Math.max(12, fontSize * 0.72), lineHeight: 1 }}>|</span>
          ) : null}
          <span data-time="" style={{ fontSize, fontWeight: 900, letterSpacing: "0.01em", lineHeight: 1.15 }}>{time}</span>
        </span>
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
      style={{
        position: "relative",
        display: "flex",
        flexDirection: "column",
        width: 400,
        minHeight: 711,
        overflow: "hidden",
        color: "#fff",
        background: colors.ink,
      }}
    >
      {background ? (
        <img src={background} alt="" style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover" }} />
      ) : null}
      <div
        style={{
          position: "absolute",
          inset: 0,
          background: background
            ? `linear-gradient(180deg, ${colors.veil(0.84)} 0%, ${colors.veil(0.62)} 38%, ${colors.veil(0.88)} 100%)`
            : `radial-gradient(circle at 100% 0%, ${colors.glow}, transparent 42%), linear-gradient(180deg, ${colors.ink} 0%, ${colors.ink} 100%)`,
        }}
      />
      <div
        style={{
          position: "absolute",
          inset: 0,
          backgroundImage: "repeating-linear-gradient(-18deg, transparent, transparent 11px, rgba(255,255,255,0.045) 11px, rgba(255,255,255,0.045) 12px)",
        }}
      />
      <div style={{ position: "absolute", top: -70, right: -70, width: 120, height: 220, background: colors.accent, transform: "rotate(28deg)" }} />
      <div style={{ position: "absolute", top: -40, right: 8, width: 14, height: 180, background: colors.lift, transform: "rotate(28deg)" }} />

      <div style={{ position: "relative", display: "flex", minHeight: 0, flex: 1, flexDirection: "column", padding: density.pad }}>
        <header>
          <h2 style={{ margin: 0, maxWidth: "92%", fontSize: density.title, fontWeight: 900, fontStyle: "italic", lineHeight: 0.86, letterSpacing: "-0.03em", textTransform: "uppercase" }}>
            Turnos
            <span style={{ display: "block", color: colors.accent }}>disponibles</span>
          </h2>
          <p
            style={{
              margin: "14px 0 0",
              width: "fit-content",
              background: colors.lift,
              color: colors.onLift,
              padding: "7px 16px",
              fontSize: 13,
              fontWeight: 800,
              letterSpacing: "0.04em",
              textTransform: "uppercase",
              transform: "skewX(-12deg)",
            }}
          >
            <span style={{ display: "inline-block", transform: "skewX(12deg)" }}>{dateLabel(date)}</span>
          </p>
        </header>

        <div style={{ display: "flex", minHeight: 0, flex: 1, flexDirection: "column", justifyContent: "center", gap: density.gap, marginTop: 16 }}>
          {cards.map((card, index) => {
            const band = index % 2 === 0 ? colors.accent : colors.lift;
            const onBand = index % 2 === 0 ? colors.onAccent : colors.onLift;
            return (
              <section
                key={card.courtId}
                style={{
                  overflow: "hidden",
                  borderRadius: 16,
                  border: `2px solid ${band}`,
                  background: "rgba(0,0,0,0.5)",
                  boxShadow: "0 12px 28px rgba(0,0,0,0.35)",
                }}
              >
                <p style={{ margin: 0, background: band, color: onBand, padding: "5px 12px", textAlign: "center", fontSize: density.name, fontWeight: 900, fontStyle: "italic", letterSpacing: "0.06em", textTransform: "uppercase" }}>
                  {card.courtName}
                </p>
                <div style={{ padding: "8px 10px 10px" }}>
                  <TimeLines times={card.times} fontSize={density.time} separator={colors.accent} />
                </div>
              </section>
            );
          })}
        </div>

        <footer style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, marginTop: 14 }}>
          <div>
            <p style={{ margin: 0, fontSize: density.cta, fontWeight: 900, fontStyle: "italic", lineHeight: 1 }}>¡Reservá tu turno!</p>
            {contact ? <p style={{ margin: "6px 0 0", color: colors.accent, fontSize: Math.max(14, density.cta - 6), fontWeight: 800 }}>{contact}</p> : null}
          </div>
          <Logo className="h-14 shrink-0" alt="" />
        </footer>
      </div>
    </article>
  );
}

export function CourtAvailabilityShare({ initialDate }: { initialDate: string }) {
  const [open, setOpen] = useState(false);
  const [date, setDate] = useState(initialDate);
  const [copying, setCopying] = useState(false);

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
    queryKey: ["club-share-background", club.data?.share_background_url],
    queryFn: async () => readDataUrl(await fetch("/api/club/share-background-image")),
    enabled: open && Boolean(club.data?.share_background_url),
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
  });

  const openTime = club.data?.open_time ?? "10:00";
  const cards = courtAvailabilityCards({
    slots: day.data ?? [],
    courts: courts.data ?? [],
    openTime,
    window: {
      start: club.data?.occupancy_start_time ?? openTime,
      end: club.data?.occupancy_end_time ?? club.data?.close_time ?? "01:00",
    },
  });
  const colors = paletteOf(club.data);
  const waiting = day.isLoading || courts.isLoading || club.isLoading || (Boolean(club.data?.share_background_url) && background.isLoading);

  async function copyFlyer(node: HTMLElement) {
    setCopying(true);
    try {
      const dataUrl = await captureShareElementToPng(node, {
        backgroundColor: colors.ink,
        captureWidth: SHARE_PORTRAIT_CAPTURE_WIDTH,
      });
      const image = await new Promise<HTMLImageElement>((resolve, reject) => {
        const next = new Image();
        next.onload = () => resolve(next);
        next.onerror = () => reject(new Error("No se pudo armar la imagen"));
        next.src = dataUrl;
      });
      const raw = document.createElement("canvas");
      raw.width = image.width;
      raw.height = image.height;
      raw.getContext("2d")?.drawImage(image, 0, 0);
      const canvas = scaleCanvasToInstagramStory(raw, colors.ink);
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob((value) => resolve(value), "image/png", 1));
      if (!blob) throw new Error("No se pudo armar la imagen");
      await copyPngBlobToClipboard(blob);
      toast.success("Imagen copiada");
    } catch (error) {
      toast.error(error instanceof CopyImageError ? error.message : "No se pudo copiar la imagen");
    } finally {
      setCopying(false);
    }
  }

  return (
    <>
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={() => {
          setDate(initialDate);
          setOpen(true);
        }}
      >
        <ImageIcon className="mr-1.5 h-4 w-4" />
        Imagen del día
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[90vh] max-w-lg overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Turnos para compartir</DialogTitle>
            <DialogDescription>
              Un flier vertical con los horarios libres de cada cancha. Usa los colores del complejo y, si hay una, la imagen de fondo cargada en Configuración.
            </DialogDescription>
          </DialogHeader>
          <div className="flex items-end gap-2">
            <Label htmlFor="availability-date" className="text-sm font-normal">Fecha</Label>
            <Input id="availability-date" type="date" value={date} onChange={(event) => setDate(event.target.value)} className="w-40" />
          </div>
          {waiting ? (
            <div className="flex justify-center py-8"><Loader2Icon className="h-5 w-5 animate-spin" /></div>
          ) : day.isError ? (
            <p className="text-sm text-destructive">{day.error instanceof Error ? day.error.message : "No se pudieron cargar los turnos"}</p>
          ) : cards.length === 0 ? (
            <p className="text-sm text-muted-foreground">No quedan turnos libres ese día.</p>
          ) : (
            <div className="flex flex-col items-center gap-3">
              <AvailabilityFlyer
                cards={cards}
                date={date}
                colors={colors}
                background={background.data ?? null}
                contact={club.data?.reservation_contact ?? null}
              />
              <Button
                type="button"
                disabled={copying}
                onClick={(event) => {
                  const node = event.currentTarget.parentElement?.querySelector("article");
                  if (node instanceof HTMLElement) void copyFlyer(node);
                }}
              >
                {copying ? <Loader2Icon className="mr-2 h-4 w-4 animate-spin" /> : <CopyIcon className="mr-2 h-4 w-4" />}
                Copiar imagen
              </Button>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
