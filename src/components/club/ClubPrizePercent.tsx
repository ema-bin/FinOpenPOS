"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

async function readPercent(response: Response): Promise<{ percent: number }> {
  const body = await response.json().catch(() => null);
  if (!response.ok) throw new Error(body?.error ?? "No se pudo leer el porcentaje a repartir");
  return body;
}

export function ClubPrizePercent({ disabled }: { disabled: boolean }) {
  const queryClient = useQueryClient();
  const [draft, setDraft] = useState<string | null>(null);
  const prize = useQuery({
    queryKey: ["club-tournament-prize"],
    queryFn: async () => readPercent(await fetch("/api/club/tournament-prize", { cache: "no-store" })),
  });
  const save = useMutation({
    mutationFn: async (percent: string) =>
      readPercent(
        await fetch("/api/club/tournament-prize", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ percent }),
        }),
      ),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["club-tournament-prize"] });
      setDraft(null);
      toast.success("Porcentaje guardado");
    },
    onError: (error) => toast.error(error instanceof Error ? error.message : "No se pudo guardar"),
  });

  return (
    <div className="max-w-xs space-y-1.5">
      <Label htmlFor="club-prize-percent">Inscripciones a repartir en efectivo (%)</Label>
      <div className="flex gap-2">
        <Input
          id="club-prize-percent"
          type="number"
          min={0}
          max={100}
          step="0.01"
          value={draft ?? prize.data?.percent ?? ""}
          disabled={disabled || !prize.data || save.isPending}
          onChange={(event) => setDraft(event.target.value)}
        />
        <Button
          type="button"
          variant="outline"
          disabled={disabled || !draft || save.isPending}
          onClick={() => { if (draft) save.mutate(draft); }}
        >
          Guardar
        </Button>
      </div>
      <p className="text-xs text-muted-foreground">Premios del torneo. Cada torneo puede usar otro desde su pestaña Pagos.</p>
      {prize.isError ? (
        <p className="text-sm text-destructive">{prize.error instanceof Error ? prize.error.message : "No se pudo leer"}</p>
      ) : null}
    </div>
  );
}
