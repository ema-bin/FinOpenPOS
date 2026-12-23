"use client";

import { useEffect, useRef, useState } from "react";
import { ChevronLeftIcon, ChevronRightIcon, XIcon } from "lucide-react";
import type { PublicGalleryImage } from "@/lib/public-portal/types";
import { cn } from "@/lib/utils";

function GalleryPhoto({
  image,
  className,
  onClick,
  overlay,
}: {
  image: PublicGalleryImage;
  className?: string;
  onClick: () => void;
  overlay?: string | null;
}) {
  return (
    <button type="button" className={cn("relative overflow-hidden rounded-2xl", className)} onClick={onClick}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={image.imageUrl} alt={image.caption || "Foto del complejo"} className="absolute inset-0 h-full w-full object-cover" />
      {overlay ? (
        <span className="absolute inset-0 flex items-center justify-center bg-black/55 text-lg font-semibold text-white">{overlay}</span>
      ) : null}
    </button>
  );
}

export function ClubGallery({ images }: { images: PublicGalleryImage[] }) {
  const [active, setActive] = useState<number | null>(null);
  const [mobileIndex, setMobileIndex] = useState(0);
  const scrollerRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const openerRef = useRef<HTMLElement | null>(null);
  const touchStartX = useRef<number | null>(null);

  useEffect(() => {
    if (active == null) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    closeRef.current?.focus();
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") setActive(null);
      if (event.key === "ArrowRight") setActive((current) => (current == null ? current : (current + 1) % images.length));
      if (event.key === "ArrowLeft") setActive((current) => (current == null ? current : (current - 1 + images.length) % images.length));
    }
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", onKey);
      openerRef.current?.focus();
    };
  }, [active, images.length]);

  if (images.length === 0) return null;

  function openAt(index: number) {
    openerRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setActive(index);
  }

  const extraCount = Math.max(0, images.length - 5);
  const desktop = images.slice(0, 5);

  return (
    <section className="space-y-3">
      <div className="flex items-end justify-between gap-3">
        <h2 className="text-lg font-semibold">Galería</h2>
        <div className="flex items-center gap-3">
          <p className="text-xs text-slate-400">
            {images.length} {images.length === 1 ? "foto" : "fotos"}
          </p>
          {images.length > 1 ? (
            <button type="button" className="inline-flex min-h-11 items-center px-1 text-sm text-slate-300 underline-offset-4 hover:text-white hover:underline" onClick={() => openAt(0)}>
              Ver todas las fotos
            </button>
          ) : null}
        </div>
      </div>

      {images.length === 1 ? (
        <div className="hidden md:block">
          <GalleryPhoto image={images[0]} className="aspect-[16/7] w-full" onClick={() => openAt(0)} />
        </div>
      ) : null}

      {images.length === 2 ? (
        <div className="hidden gap-2 md:grid md:grid-cols-2">
          {images.map((image, index) => (
            <GalleryPhoto key={image.id} image={image} className="aspect-[4/3] w-full" onClick={() => openAt(index)} />
          ))}
        </div>
      ) : null}

      {images.length === 3 ? (
        <div className="hidden h-[22rem] gap-2 md:grid md:grid-cols-2">
          <GalleryPhoto image={images[0]} className="h-full" onClick={() => openAt(0)} />
          <div className="grid grid-rows-2 gap-2">
            <GalleryPhoto image={images[1]} className="h-full" onClick={() => openAt(1)} />
            <GalleryPhoto image={images[2]} className="h-full" onClick={() => openAt(2)} />
          </div>
        </div>
      ) : null}

      {images.length === 4 ? (
        <div className="hidden h-[22rem] grid-cols-2 grid-rows-2 gap-2 md:grid">
          {images.map((image, index) => (
            <GalleryPhoto key={image.id} image={image} className="h-full" onClick={() => openAt(index)} />
          ))}
        </div>
      ) : null}

      {images.length >= 5 ? (
        <div className="hidden h-[22rem] gap-2 md:grid md:grid-cols-2">
          <GalleryPhoto image={desktop[0]} className="h-full" onClick={() => openAt(0)} />
          <div className="grid grid-cols-2 grid-rows-2 gap-2">
            {desktop.slice(1).map((image, index) => {
              const lastVisible = index === 3 && extraCount > 0;
              return (
                <GalleryPhoto
                  key={image.id}
                  image={image}
                  className="h-full"
                  overlay={lastVisible ? `+${extraCount}` : null}
                  onClick={() => openAt(lastVisible ? 5 : index + 1)}
                />
              );
            })}
          </div>
        </div>
      ) : null}

      <div className="md:hidden">
        <div
          ref={scrollerRef}
          className="-mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-1"
          onScroll={(event) => {
            const node = event.currentTarget;
            const width = node.clientWidth * 0.78;
            setMobileIndex(Math.max(0, Math.min(images.length - 1, Math.round(node.scrollLeft / Math.max(width, 1)))));
          }}
        >
          {images.map((image, index) => (
            <button
              key={image.id}
              type="button"
              className="relative h-44 w-[78%] shrink-0 snap-center overflow-hidden rounded-2xl"
              onClick={() => openAt(index)}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={image.imageUrl}
                alt={image.caption || "Foto del complejo"}
                loading={index === 0 ? "eager" : "lazy"}
                className="absolute inset-0 h-full w-full object-cover"
              />
            </button>
          ))}
        </div>
        <p className="mt-2 text-center text-xs text-slate-400">
          {mobileIndex + 1} / {images.length}
        </p>
      </div>

      {active != null ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4"
          onClick={() => setActive(null)}
          onTouchStart={(event) => {
            touchStartX.current = event.changedTouches[0]?.clientX ?? null;
          }}
          onTouchEnd={(event) => {
            const start = touchStartX.current;
            const end = event.changedTouches[0]?.clientX;
            touchStartX.current = null;
            if (start == null || end == null || images.length < 2) return;
            const delta = end - start;
            if (Math.abs(delta) < 40) return;
            setActive((current) => {
              if (current == null) return current;
              return delta < 0 ? (current + 1) % images.length : (current - 1 + images.length) % images.length;
            });
          }}
        >
          <button
            ref={closeRef}
            type="button"
            aria-label="Cerrar"
            className="absolute right-3 top-3 inline-flex h-11 w-11 items-center justify-center rounded-xl bg-black/40"
            onClick={() => setActive(null)}
          >
            <XIcon className="h-5 w-5" />
          </button>
          {images.length > 1 ? (
            <>
              <button
                type="button"
                aria-label="Foto anterior"
                className="absolute left-3 inline-flex h-11 w-11 items-center justify-center rounded-xl bg-black/40"
                onClick={(event) => {
                  event.stopPropagation();
                  setActive((active - 1 + images.length) % images.length);
                }}
              >
                <ChevronLeftIcon className="h-5 w-5" />
              </button>
              <button
                type="button"
                aria-label="Foto siguiente"
                className="absolute right-3 top-1/2 inline-flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-xl bg-black/40"
                onClick={(event) => {
                  event.stopPropagation();
                  setActive((active + 1) % images.length);
                }}
              >
                <ChevronRightIcon className="h-5 w-5" />
              </button>
            </>
          ) : null}
          <figure className="max-w-full" onClick={(event) => event.stopPropagation()}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={images[active].imageUrl}
              alt={images[active].caption || "Foto del complejo"}
              className="max-h-[80dvh] max-w-full object-contain"
            />
            <figcaption className="mt-3 text-center text-sm text-slate-200">
              {active + 1} / {images.length}
              {images[active].caption ? ` · ${images[active].caption}` : ""}
            </figcaption>
          </figure>
        </div>
      ) : null}
    </section>
  );
}
