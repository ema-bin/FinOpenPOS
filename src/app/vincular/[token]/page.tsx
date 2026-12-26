"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { PublicShell } from "@/components/public-portal/PublicShell";

export default function InvitationPage({ params }: { params: { token: string } }) {
  const [preview, setPreview] = useState<{ status?: string; clubName?: string; clubSlug?: string | null; error?: string } | null>(null);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    fetch(`/api/player/invitations/${params.token}`, { cache: "no-store" })
      .then(async (res) => {
        const body = await res.json().catch(() => ({}));
        if (!res.ok) setPreview({ error: body.error || "Ese enlace no es válido." });
        else setPreview(body);
      })
      .catch(() => setPreview({ error: "No pudimos leer la invitación." }));
  }, [params.token]);

  async function accept() {
    setBusy(true);
    const session = await fetch("/api/player/session").then((res) => res.json());
    if (!session.authenticated) {
      window.location.href = `/ingresar?next=${encodeURIComponent(`/vincular/${params.token}`)}`;
      return;
    }
    const response = await fetch(`/api/player/invitations/${params.token}/accept`, { method: "POST" });
    const body = await response.json().catch(() => ({}));
    setMessage(body.message || body.error || "Listo.");
    setBusy(false);
  }

  return (
    <PublicShell>
      <div className="mx-auto max-w-md space-y-4 py-8">
        <h1 className="text-2xl font-semibold">Invitación</h1>
        {preview?.error ? <p className="text-sm text-rose-300">{preview.error}</p> : null}
        {preview?.clubName ? (
          <>
            <p className="text-sm text-slate-300">
              {preview.clubName} te invita a vincular tu cuenta. Abrir este enlace no confirma la vinculación.
            </p>
            {preview.status !== "ACTIVE" ? <p className="text-sm text-amber-200">Esta invitación ya no está disponible.</p> : null}
            {preview.status === "ACTIVE" ? (
              <button
                type="button"
                disabled={busy}
                onClick={accept}
                className="min-h-12 w-full rounded-2xl bg-lime-400 text-sm font-semibold text-slate-950"
              >
                Quiero vincular mi cuenta
              </button>
            ) : null}
          </>
        ) : null}
        {message ? <p className="text-sm text-slate-200">{message}</p> : null}
        {preview?.clubSlug ? (
          <Link href={`/${preview.clubSlug}`} className="text-sm text-lime-300">
            Volver al complejo
          </Link>
        ) : null}
      </div>
    </PublicShell>
  );
}
