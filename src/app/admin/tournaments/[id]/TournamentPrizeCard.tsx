"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

type Prize = { percent: number | null; clubPercent: number };

export function TournamentPrizeCard({ tournamentId, totalPaid }: { tournamentId: number; totalPaid: number }) {
  const queryClient = useQueryClient();
  const [draft, setDraft] = useState<string | null>(null);
  const url = `/api/tournaments/${tournamentId}/prize`;
  const prize = useQuery({
    queryKey: ["tournament-prize", tournamentId],
    queryFn: async (): Promise<Prize> => {
      const response = await fetch(url, { cache: "no-store" });
      const body = await response.json().catch(() => null);
      if (!response.ok) throw new Error(body?.error ?? "No se pudo leer el porcentaje a repartir");
      return body;
    },
  });
  const save = useMutation({
    mutationFn: async (percent: string | null) => {
      const response = await fetch(url, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ percent }),
      });
      const body = await response.json().catch(() => null);
      if (!response.ok) throw new Error(body?.error ?? "No se pudo guardar");
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["tournament-prize", tournamentId] });
      setDraft(null);
      toast.success("Porcentaje guardado");
    },
    onError: (error) => toast.error(error instanceof Error ? error.message : "No se pudo guardar"),
  });

  if (prize.isError) {
    return (
      <p className="text-sm text-destructive">
        {prize.error instanceof Error ? prize.error.message : "No se pudo leer el porcentaje a repartir"}
      </p>
    );
  }
  if (!prize.data) return null;

  const percent = prize.data.percent ?? prize.data.clubPercent;
  return (
    <div className="flex flex-col gap-4 rounded-lg border bg-muted p-4 md:flex-row md:items-end md:justify-between">
      <div>
        <p className="text-sm text-muted-foreground">Premios a repartir en efectivo</p>
        <p className="text-2xl font-bold">${((totalPaid * percent) / 100).toFixed(2)}</p>
        <p className="text-xs text-muted-foreground">
          {percent}% de lo recaudado
          {prize.data.percent == null ? " · porcentaje general del complejo" : " · propio de este torneo"}
        </p>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="tournament-prize-percent">Porcentaje de este torneo</Label>
        <div className="flex flex-wrap gap-2">
          <Input
            id="tournament-prize-percent"
            type="number"
            min={0}
            max={100}
            step="0.01"
            className="w-28 bg-background"
            value={draft ?? percent}
            disabled={save.isPending}
            onChange={(event) => setDraft(event.target.value)}
          />
          <Button type="button" disabled={!draft || save.isPending} onClick={() => save.mutate(draft)}>
            Guardar
          </Button>
          {prize.data.percent != null ? (
            <Button type="button" variant="outline" disabled={save.isPending} onClick={() => save.mutate(null)}>
              Usar el general ({prize.data.clubPercent}%)
            </Button>
          ) : null}
        </div>
      </div>
    </div>
  );
}
