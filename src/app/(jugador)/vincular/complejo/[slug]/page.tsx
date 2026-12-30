"use client";

import { useState } from "react";
import { PublicShell } from "@/components/public-portal/PublicShell";

type LinkCandidate = {
  playerId: number;
  firstName: string;
  lastName: string;
  category: string | null;
  femaleCategory: string | null;
  phoneLabel: string | null;
};

export default function SelfLinkPage({ params }: { params: { slug: string } }) {
  const [candidate, setCandidate] = useState<LinkCandidate | null>(null);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  async function linkAutomatically() {
    setBusy(true);
    setCandidate(null);
    setMessage("");
    const response = await fetch(`/api/player/clubs/${params.slug}/link-request`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({}),
    });
    const body = await response.json().catch(() => ({}));
    if (response.ok && body.status === "CONFIRM_REQUIRED" && body.candidate) {
      setCandidate(body.candidate);
      setMessage("");
      setBusy(false);
      return;
    }
    if (response.ok && body.status === "LINKED") {
      window.location.href = `/${params.slug}/turnos`;
      return;
    }
    setMessage(body.message || body.error || "");
    setBusy(false);
  }

  async function confirmCandidate() {
    if (!candidate) return;
    setBusy(true);
    setMessage("");
    const response = await fetch(`/api/player/clubs/${params.slug}/link-request/confirm`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ playerId: candidate.playerId }),
    });
    const body = await response.json().catch(() => ({}));
    if (response.ok && body.status === "LINKED") {
      window.location.href = `/${params.slug}/turnos`;
      return;
    }
    setCandidate(null);
    setMessage(body.error || body.message || "No pudimos vincular tu ficha.");
    setBusy(false);
  }

  function declineCandidate() {
    setCandidate(null);
    setMessage("No vinculamos ninguna ficha. Si creés que es tu ficha, pedí ayuda al encargado para revisarla.");
  }

  return (
    <PublicShell>
      <div className="mx-auto max-w-md space-y-5 py-6">
        <h1 className="text-2xl font-semibold">Vincular mi ficha</h1>
        <p className="text-sm text-slate-300">
          Usamos el nombre y apellido de tu cuenta de Google o Facebook, así que no tenés que escribir tus datos acá. Tocá{" "}
          <strong className="text-slate-100">Vincular mi ficha</strong> y, si encontramos una ficha que coincide con tu cuenta, te la
          mostramos para que confirmes <strong className="text-slate-100">“Sí, soy yo”</strong>. Si hay dudas, el complejo la revisa. No
          creamos una ficha nueva.
        </p>
        <button
          type="button"
          disabled={busy}
          onClick={() => void linkAutomatically()}
          className="inline-flex min-h-12 w-full items-center justify-center rounded-2xl bg-lime-400 px-4 text-sm font-semibold text-slate-950 disabled:opacity-60"
        >
          {busy ? "Vinculando..." : "Vincular mi ficha"}
        </button>
        {candidate ? (
          <div className="space-y-3 rounded-2xl border border-lime-400/40 bg-lime-400/10 p-4">
            <p className="font-semibold text-slate-100">¿Esta es tu ficha?</p>
            <dl className="space-y-1 text-sm text-slate-200">
              <div>
                <dt className="inline text-slate-400">Nombre y apellido: </dt>
                <dd className="inline font-medium">
                  {candidate.firstName} {candidate.lastName}
                </dd>
              </div>
              <div>
                <dt className="inline text-slate-400">Categoría: </dt>
                <dd className="inline font-medium">
                  {[candidate.category, candidate.femaleCategory].filter(Boolean).join(" · ") || "Sin categoría"}
                </dd>
              </div>
              <div>
                <dt className="inline text-slate-400">Celular: </dt>
                <dd className="inline font-medium">{candidate.phoneLabel ?? "Sin celular cargado"}</dd>
              </div>
            </dl>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={() => void confirmCandidate()}
                className="inline-flex min-h-11 flex-1 items-center justify-center rounded-xl bg-lime-400 px-4 text-sm font-semibold text-slate-950 disabled:opacity-60"
              >
                Sí, soy yo
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={declineCandidate}
                className="inline-flex min-h-11 flex-1 items-center justify-center rounded-xl border border-white/20 px-4 text-sm font-semibold text-slate-100 disabled:opacity-60"
              >
                No soy yo
              </button>
            </div>
          </div>
        ) : null}
        <p className="text-xs text-slate-400">
          Si no encontramos una coincidencia segura, el encargado puede revisar tu solicitud o vincularte con una invitación o QR.
        </p>
        {message ? <p className="text-sm text-slate-200">{message}</p> : null}
      </div>
    </PublicShell>
  );
}
