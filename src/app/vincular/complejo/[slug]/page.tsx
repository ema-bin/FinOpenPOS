"use client";

import { FormEvent, useEffect, useState } from "react";
import { PublicShell } from "@/components/public-portal/PublicShell";

export default function SelfLinkPage({ params }: { params: { slug: string } }) {
  const [account, setAccount] = useState<{ firstName?: string | null; lastName?: string | null; phone?: string | null; phoneVerified?: boolean } | null>(null);
  const [challengeId, setChallengeId] = useState("");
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
    const form = new FormData(event.currentTarget);
    const response = await fetch(`/api/player/clubs/${params.slug}/link-request`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        firstName: form.get("firstName"),
        lastName: form.get("lastName"),
        phone: form.get("phone"),
      }),
    });
    const body = await response.json().catch(() => ({}));
    if (response.ok && body.status === "LINKED") {
      window.location.href = `/${params.slug}/turnos`;
      return;
    }
    setMessage(body.message || body.error || "");
    setBusy(false);
  }

  async function linkAutomatically() {
    setBusy(true);
    setMessage("");
    const response = await fetch(`/api/player/clubs/${params.slug}/link-request`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({}),
    });
    const body = await response.json().catch(() => ({}));
    if (response.ok && body.status === "LINKED") {
      window.location.href = `/${params.slug}/turnos`;
      return;
    }
    setMessage(body.message || body.error || "");
    setBusy(false);
  }

  return (
    <PublicShell>
      <div className="mx-auto max-w-md space-y-5 py-6">
        <h1 className="text-2xl font-semibold">Vincular mi ficha</h1>
        <p className="text-sm text-slate-300">
          Tocá <strong className="text-slate-100">Vincular mi ficha</strong> y, si encontramos una ficha que coincide con tu cuenta, queda vinculada al instante. Si hay dudas, el complejo la revisa. No creamos una ficha nueva.
        </p>
        <button
          type="button"
          disabled={busy}
          onClick={() => void linkAutomatically()}
          className="inline-flex min-h-12 w-full items-center justify-center rounded-2xl bg-lime-400 px-4 text-sm font-semibold text-slate-950 disabled:opacity-60"
        >
          {busy ? "Vinculando..." : "Vincular mi ficha"}
        </button>
        <p className="text-xs text-slate-400">
          Si no se vinculó sola, podés completar o corregir tus datos acá abajo y enviar la solicitud para revisión.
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
