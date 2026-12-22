"use client";

import { useState } from "react";
import { Share2Icon } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";

export function ShareButton({
  title,
  text,
  url,
  label = "Compartir",
  iconOnly = false,
  className,
}: {
  title: string;
  text: string;
  url: string;
  label?: string;
  iconOnly?: boolean;
  className?: string;
}) {
  const [busy, setBusy] = useState(false);

  async function share() {
    setBusy(true);
    try {
      if (navigator.share) {
        await navigator.share({ title, text, url });
      } else {
        await navigator.clipboard.writeText(`${text}\n${url}`);
        toast.success("Enlace copiado");
      }
    } catch {
      try {
        await navigator.clipboard.writeText(url);
        toast.success("Enlace copiado");
      } catch {
        toast.error("No se pudo compartir");
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <button
      type="button"
      onClick={() => void share()}
      disabled={busy}
      aria-label={label}
      className={cn(
        "inline-flex min-h-11 items-center justify-center gap-2 rounded-xl text-sm text-slate-100 hover:bg-white/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lime-400",
        iconOnly ? "h-11 w-11" : "border border-white/10 px-3",
        className
      )}
    >
      <Share2Icon className="h-4 w-4" />
      {iconOnly ? null : label}
    </button>
  );
}
