"use client";

import { useEffect, useState } from "react";
import { PublicShell } from "@/components/public-portal/PublicShell";

export default function QrLinkPage({ params }: { params: { token: string } }) {
  const [preview, setPreview] = useState<{ status?: string; clubName?: string; error?: string; linked?: boolean } | null>(null);
  const [message, setMessage] = useState("");

  async function load() {
    const session = await fetch("/api/player/session").then((res) => res.json());
    if (!session.authenticated) {
      const publicPreview = await fetch(`/api/player/invitations/${params.token}`).then((res) => res.json());
      setPreview(publicPreview);
      return;
    }
    const body = await fetch(`/api/player/qr/${params.token}/status`).then((res) => res.json());
    setPreview(body);
  }

  useEffect(() => {
    load();
    const timer = window.setInterval(load, 2500);
    return () => window.clearInterval(timer);
  }, [params.token]);

  async function confirm() {
    const session = await fetch("/api/player/session").then((res) => res.json());
    if (!session.authenticated) {
      window.location.href = `/ingresar?next=${encodeURIComponent(`/vincular/qr/${params.token}`)}`;
      return;
    }
    const response = await fetch(`/api/player/qr/${params.token}/scan`, { method: "POST" });
    const body = await response.json().catch(() => ({}));
    setMessage(body.message || body.error || "");
    await load();
  }

  return (
    <PublicShell>
      <div className="mx-auto max-w-md space-y-4 py-8">
        <h1 className="text-2xl font-semibold">Vincular con QR</h1>
        {preview?.clubName ? <p className="text-sm text-slate-300">Complejo: {preview.clubName}</p> : null}
        {preview?.error ? <p className="text-sm text-rose-300">{preview.error}</p> : null}
        {preview?.linked ? <p className="text-sm text-lime-300">¡Ya estás vinculado a {preview.clubName}!</p> : null}
        {!preview?.linked && preview?.status && ["ACTIVE", "SCANNED"].includes(preview.status) ? (
          <button type="button" onClick={confirm} className="min-h-12 w-full rounded-2xl bg-lime-400 text-sm font-semibold text-slate-950">
            Confirmar que quiero vincular mi cuenta
          </button>
        ) : null}
        {preview?.status === "SCANNED" && !preview.linked ? (
          <p className="text-sm text-slate-300">Esperá a que el encargado confirme la vinculación.</p>
        ) : null}
        {message ? <p className="text-sm text-slate-200">{message}</p> : null}
      </div>
    </PublicShell>
  );
}
