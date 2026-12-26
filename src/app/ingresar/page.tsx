"use client";

import { FormEvent, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { PublicShell } from "@/components/public-portal/PublicShell";

export default function PlayerLoginPage() {
  const params = useSearchParams();
  const next = params.get("next") || "/jugar";
  const error = params.get("error");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState(error ? "No pudimos completar el ingreso. Probá de nuevo." : "");
  const testAuth = process.env.NEXT_PUBLIC_PLAYER_ACCOUNTS_TEST_AUTH === "1";
  const [email, setEmail] = useState("jugador.prueba@example.com");

  const title = useMemo(() => "Ingresá a PadelCentral", []);

  async function continueWithGoogle() {
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch("/api/player/auth/google", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ next }),
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok || !body.url) throw new Error(body.error || "No pudimos iniciar el ingreso.");
      window.location.href = body.url;
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "No pudimos iniciar el ingreso.");
      setBusy(false);
    }
  }

  async function testLogin(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    const response = await fetch("/api/player/auth/test-login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, firstName: "Jugador", lastName: "Prueba" }),
    });
    if (response.ok) window.location.href = next;
    else {
      setMessage("No pudimos iniciar la sesión de prueba.");
      setBusy(false);
    }
  }

  return (
    <PublicShell>
      <div className="mx-auto w-full max-w-md space-y-5 py-8">
        <h1 className="text-2xl font-semibold">{title}</h1>
        <p className="text-sm leading-6 text-slate-300">
          Usá tu cuenta para vincular tu ficha en los complejos donde ya jugás. Podés seguir mirando turnos sin ingresar.
        </p>
        <button
          type="button"
          disabled={busy}
          onClick={continueWithGoogle}
          className="inline-flex min-h-12 w-full items-center justify-center rounded-2xl bg-lime-400 px-4 text-sm font-semibold text-slate-950 disabled:opacity-60"
        >
          {busy ? "Abriendo Google..." : "Continuar con Google"}
        </button>
        {testAuth ? (
          <form onSubmit={testLogin} className="space-y-3 rounded-2xl border border-white/10 p-4">
            <label className="block text-sm">
              Email de prueba
              <input
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                className="mt-1 min-h-11 w-full rounded-xl border border-white/10 bg-transparent px-3"
              />
            </label>
            <button type="submit" className="min-h-11 w-full rounded-xl border border-white/15 text-sm">
              Ingresar en modo prueba
            </button>
          </form>
        ) : null}
        {message ? <p className="text-sm text-rose-300">{message}</p> : null}
      </div>
    </PublicShell>
  );
}
