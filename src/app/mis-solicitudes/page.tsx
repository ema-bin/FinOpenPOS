"use client";

import { useEffect, useState } from "react";
import { PublicShell } from "@/components/public-portal/PublicShell";

type RequestRow = {
  id: number;
  status: string;
  createdAt: string;
  message: string | null;
  clubName: string;
};

export default function MyRequestsPage() {
  const [requests, setRequests] = useState<RequestRow[]>([]);

  async function load() {
    const body = await fetch("/api/player/requests").then((res) => res.json());
    setRequests(body.requests ?? []);
  }

  useEffect(() => {
    load();
  }, []);

  return (
    <PublicShell>
      <div className="space-y-4 py-4">
        <h1 className="text-2xl font-semibold">Mis solicitudes</h1>
        {requests.length === 0 ? <p className="text-sm text-slate-400">No tenés solicitudes.</p> : null}
        {requests.map((request) => (
          <article key={request.id} className="rounded-2xl border border-white/10 p-4">
            <h2 className="font-medium">{request.clubName}</h2>
            <p className="text-sm text-slate-300">{request.message || request.status}</p>
            {request.status === "PENDING" ? (
              <button
                type="button"
                className="mt-3 min-h-11 text-sm text-rose-300"
                onClick={async () => {
                  await fetch(`/api/player/requests/${request.id}/cancel`, { method: "POST" });
                  await load();
                }}
              >
                Cancelar solicitud
              </button>
            ) : null}
          </article>
        ))}
      </div>
    </PublicShell>
  );
}
