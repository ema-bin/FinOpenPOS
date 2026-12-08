"use client";

import { useEffect, useState } from "react";
import { AmericanoBoardView } from "@/components/americano/board";
import type { AmericanoBoard } from "@/lib/americano/types";

export function AmericanoTv({ tournamentId }: { tournamentId: number }) {
  const [board, setBoard] = useState<AmericanoBoard | null>(null);
  const [missing, setMissing] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    let stopped = false;

    async function load() {
      try {
        const response = await fetch(`/api/tv/americano/${tournamentId}`, { cache: "no-store" });
        if (response.status === 404) {
          if (!stopped) setMissing(true);
          return;
        }
        if (!response.ok) {
          if (!stopped && !board) {
            const body = await response.json().catch(() => ({}));
            setMessage(body.error || "No se pudo cargar el tablero.");
          }
          return;
        }
        const body = (await response.json()) as AmericanoBoard;
        if (!stopped) {
          setBoard(body);
          setMissing(false);
          setMessage(null);
        }
      } catch {
        // Se queda con el último tablero y vuelve a intentar.
      }
    }

    void load();
    const timer = window.setInterval(load, 10_000);
    return () => {
      stopped = true;
      window.clearInterval(timer);
    };
  }, [tournamentId]);

  if (missing && !board) {
    return <div className="flex h-screen items-center justify-center bg-[#101010] text-white">Este torneo no está disponible</div>;
  }

  if (!board) {
    return (
      <div className="flex h-screen items-center justify-center bg-[#101010] px-8 text-center text-white">
        {message ?? ""}
      </div>
    );
  }

  return <AmericanoBoardView board={board} />;
}
