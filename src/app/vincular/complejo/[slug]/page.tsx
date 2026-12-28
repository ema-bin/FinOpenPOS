"use client";

import { FormEvent, useEffect, useState } from "react";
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
  const [account, setAccount] = useState<{ firstName?: string | null; lastName?: string | null; phone?: string | null; phoneVerified?: boolean } | null>(null);
  const [challengeId, setChallengeId] = useState("");
  const [candidate, setCandidate] = useState<LinkCandidate | null>(null);
  const [linkPayload, setLinkPayload] = useState<Record<string, string>>({});
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    fetch("/api/player/me")
      .then((res) => res.json())
      .then((body) => setAccount(body.account ?? null));
  }, []);

  async function sendCode(phone: string) {
    setBusy(true);
    const response = await fetch("/api/player/otp/send", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ phone }),
    });
    const body = await response.json().catch(() => ({}));
    if (response.ok) {
      setChallengeId(body.challengeId);
      setMessage(body.mockCode ? `Código de prueba: ${body.mockCode}` : "Te enviamos un código por WhatsApp.");
    } else setMessage(body.error || "No pudimos enviar el código.");
    setBusy(false);
  }

  async function verify(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const response = await fetch("/api/player/otp/verify", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ challengeId, code: form.get("code") }),
    });
    const body = await response.json().catch(() => ({}));
    setMessage(response.ok ? "Teléfono verificado." : body.error || "El código no es correcto.");
    if (response.ok) setAccount((current) => ({ ...current, phoneVerified: true }));
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setCandidate(null);
    const form = new FormData(event.currentTarget);
    const payload = {
      firstName: String(form.get("firstName") ?? ""),
      lastName: String(form.get("lastName") ?? ""),
      phone: String(form.get("phone") ?? ""),
    };
    setLinkPayload(payload);
    const response = await fetch(`/api/player/clubs/${params.slug}/link-request`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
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

  async function linkAutomatically() {
    setBusy(true);
    setCandidate(null);
    setLinkPayload({});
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
      body: JSON.stringify({ ...linkPayload, playerId: candidate.playerId }),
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
    setMessage("No vinculamos ninguna ficha. Si es tu ficha, revisá tus datos abajo o pedí ayuda al encargado.");
  }

  return (
    <PublicShell>
      <div className="mx-auto max-w-md space-y-5 py-6">
        <h1 className="text-2xl font-semibold">Vincular mi ficha</h1>
        <p className="text-sm text-slate-300">
          Tocá <strong className="text-slate-100">Vincular mi ficha</strong> y, si encontramos una ficha que coincide con tu cuenta, te la mostramos para que confirmes{" "}
          <strong className="text-slate-100">“Sí, soy yo”</strong>. Si hay dudas, el complejo la revisa. No creamos una ficha nueva.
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
          Si no apareció tu ficha, podés completar o corregir tus datos acá abajo y enviar la solicitud para revisión.
        </p>
        <form onSubmit={submit} className="space-y-3">
          <input name="firstName" defaultValue={account?.firstName ?? ""} placeholder="Nombre" className="min-h-12 w-full rounded-xl border border-white/10 bg-transparent px-3" />
          <input name="lastName" defaultValue={account?.lastName ?? ""} placeholder="Apellido" className="min-h-12 w-full rounded-xl border border-white/10 bg-transparent px-3" />
          <input name="phone" defaultValue={account?.phone ?? ""} placeholder="Teléfono" inputMode="tel" className="min-h-12 w-full rounded-xl border border-white/10 bg-transparent px-3" />
          <button
            type="button"
            disabled={busy}
            className="min-h-11 text-sm text-lime-300"
            onClick={(event) => {
              const form = event.currentTarget.form;
              const phone = form ? String(new FormData(form).get("phone") ?? "") : "";
              sendCode(phone);
            }}
          >
            Verificar teléfono
          </button>
          <button type="submit" disabled={busy} className="min-h-12 w-full rounded-2xl bg-lime-400 text-sm font-semibold text-slate-950">
            Enviar solicitud
          </button>
        </form>
        {challengeId ? (
          <form onSubmit={verify} className="space-y-3">
            <input name="code" inputMode="numeric" autoComplete="one-time-code" placeholder="Código de 6 dígitos" className="min-h-12 w-full rounded-xl border border-white/10 bg-transparent px-3" />
            <button type="submit" className="min-h-11 w-full rounded-xl border border-white/15 text-sm">
              Confirmar código
            </button>
          </form>
        ) : null}
        {message ? <p className="text-sm text-slate-200">{message}</p> : null}
      </div>
    </PublicShell>
  );
}
