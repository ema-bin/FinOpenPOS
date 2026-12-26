"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import { PublicShell } from "@/components/public-portal/PublicShell";

export default function LinkEntryPage() {
  const router = useRouter();
  const [value, setValue] = useState("");

  function submit(event: FormEvent) {
    event.preventDefault();
    const trimmed = value.trim();
    const token = trimmed.split("/").filter(Boolean).pop();
    if (!token) return;
    if (trimmed.includes("/qr/")) router.push(`/vincular/qr/${token}`);
    else router.push(`/vincular/${token}`);
  }

  return (
    <PublicShell>
      <form onSubmit={submit} className="mx-auto max-w-md space-y-4 py-8">
        <h1 className="text-2xl font-semibold">Tengo una invitación</h1>
        <p className="text-sm text-slate-300">Pegá el enlace que te compartió el complejo.</p>
        <input
          value={value}
          onChange={(event) => setValue(event.target.value)}
          className="min-h-12 w-full rounded-xl border border-white/10 bg-transparent px-3"
          placeholder="https://..."
        />
        <button type="submit" className="min-h-12 w-full rounded-2xl bg-lime-400 text-sm font-semibold text-slate-950">
          Continuar
        </button>
      </form>
    </PublicShell>
  );
}
