"use client";

import { useEffect, useState } from "react";
import type { PlaybackSlide } from "@/components/signage/types";

function money(value: number): string {
  return new Intl.NumberFormat("es-AR", { style: "currency", currency: "ARS", maximumFractionDigits: 0 }).format(value);
}

function titleSize(text: string): string {
  const length = text.trim().length;
  if (length <= 14) return "7.2cqw";
  if (length <= 26) return "5.6cqw";
  if (length <= 42) return "4.4cqw";
  return "3.4cqw";
}

function descriptionSize(text: string): string {
  const length = text.trim().length;
  if (length <= 70) return "2.6cqw";
  if (length <= 120) return "2.15cqw";
  return "1.8cqw";
}

function PromoCard({ slide }: { slide: PlaybackSlide }) {
  const title = slide.title.trim();
  const description = slide.description.trim();
  return (
    <div className="relative h-full w-full overflow-hidden bg-[#101010] text-white">
      <img
        src={slide.imageUrl}
        alt=""
        className="absolute right-[-4%] top-1/2 h-[108%] w-auto max-w-[64%] -translate-y-1/2 object-contain object-right [mask-image:linear-gradient(to_right,transparent,black_26%,black)] [-webkit-mask-image:linear-gradient(to_right,transparent,black_26%,black)]"
      />
      <div className="relative flex h-full w-1/2 items-center pl-[6cqw] pr-[1.5cqw]">
        <div className="grid justify-items-start gap-[2.3cqw]">
          {title ? (
            <div className="flex items-stretch gap-[1.5cqw]">
              <span className="w-[1.15cqw] shrink-0 rounded-full bg-[var(--signage-accent)]" />
              <p className="inline-block max-w-[36cqw] origin-left -skew-x-[11deg] font-extrabold uppercase leading-[0.9]" style={{ fontSize: titleSize(title) }}>{title}</p>
            </div>
          ) : null}
          {description ? (
            <p className="max-w-[36cqw] font-normal leading-snug text-white/90" style={{ fontSize: descriptionSize(description) }}>{description}</p>
          ) : null}
          {slide.price != null ? (
            <p className="w-fit rounded-[1.2cqw] border-[0.42cqw] border-[var(--signage-accent)] px-[2.4cqw] py-[0.55cqw] font-extrabold leading-none" style={{ fontSize: "6.4cqw" }}>
              <span className="inline-block origin-center -skew-x-[11deg]">{money(slide.price)}</span>
            </p>
          ) : null}
        </div>
      </div>
    </div>
  );
}

export function SignagePlayer({
  items,
  transition,
  fallback,
  mode,
}: {
  items: PlaybackSlide[];
  transition: "fade" | "cut";
  fallback: { name: string; logoUrl: string | null };
  mode: "tv" | "preview";
}) {
  const [index, setIndex] = useState(0);
  const current = items[index] ?? items[0] ?? null;

  useEffect(() => {
    if (!current || !items.some((item) => item.id === current.id)) setIndex(0);
  }, [items, current]);

  useEffect(() => {
    if (!current || items.length === 0) return;
    const timer = window.setTimeout(() => setIndex((value) => (value + 1) % items.length), current.durationSeconds * 1000);
    return () => window.clearTimeout(timer);
  }, [current, items.length]);

  useEffect(() => {
    const next = items[(index + 1) % items.length];
    if (!next?.imageUrl) return;
    const image = new window.Image();
    image.src = next.imageUrl;
  }, [index, items]);

  const frame = mode === "tv" ? "h-screen w-screen" : "aspect-video w-full";

  return (
    <div className={`${frame} overflow-hidden bg-black text-white`} style={{ containerType: "size" }}>
      {!current ? (
        <div className="flex h-full flex-col items-center justify-center gap-4 p-8">
          {fallback.logoUrl ? <img src={fallback.logoUrl} alt="" className="max-h-[40%] max-w-[60%] object-contain" /> : null}
          <p className="text-center text-3xl font-semibold">{fallback.name}</p>
        </div>
      ) : (
        <div key={`${current.id}-${current.imageUrl}`} className="relative h-full w-full" style={transition === "fade" ? { animation: "signage-fade 700ms ease" } : undefined}>
          {current.contentType === "promo_card" ? (
            <PromoCard slide={current} />
          ) : (
            <div className="relative h-full w-full">
              <img src={current.imageUrl} alt="" className="h-full w-full object-contain" />
              {current.title ? (
                <p className="absolute inset-x-0 bottom-0 bg-black/60 px-6 py-3 text-2xl">{current.title}</p>
              ) : null}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
