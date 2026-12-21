"use client";

import { useState } from "react";
import { toast } from "sonner";

export function ShareButton({ title, text, url }: { title: string; text: string; url: string }) {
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
      className="inline-flex min-h-10 items-center rounded-full border border-white/15 px-3 py-1.5 text-sm"
    >
      Compartir
    </button>
  );
}
