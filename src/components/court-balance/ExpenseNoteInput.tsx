"use client";

import { useEffect, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export function ExpenseNoteInput({
  rowId,
  initialValue,
  canWrite,
  invalidateKey,
}: {
  rowId: number;
  initialValue: string | null | undefined;
  canWrite: boolean;
  invalidateKey: unknown[];
}) {
  const queryClient = useQueryClient();
  const saved = initialValue ?? "";
  const [value, setValue] = useState(saved);

  useEffect(() => {
    setValue(saved);
  }, [saved]);

  const mutation = useMutation({
    mutationFn: async (description: string) => {
      const response = await fetch("/api/court-balance/expense-note", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rowId, description }),
      });
      const body = await response.json().catch(() => null);
      if (!response.ok) throw new Error(body?.error ?? "No se pudo guardar la descripción.");
      return body as { id: number; description: string | null };
    },
    onSuccess: async () => {
      toast.success("Descripción guardada");
      await queryClient.invalidateQueries({ queryKey: invalidateKey });
    },
    onError: (error) => toast.error(error instanceof Error ? error.message : "No se pudo guardar la descripción."),
  });

  if (!canWrite) {
    return <span className="text-xs text-muted-foreground">{saved || "—"}</span>;
  }

  const dirty = value.trim() !== saved.trim();

  return (
    <form
      className="flex items-center gap-1.5"
      onSubmit={(event) => {
        event.preventDefault();
        if (dirty) mutation.mutate(value.trim());
      }}
    >
      <Input
        value={value}
        onChange={(event) => setValue(event.target.value)}
        placeholder="Descripción del gasto…"
        maxLength={300}
        className="h-8 min-w-40 text-xs"
        disabled={mutation.isPending}
      />
      <Button type="submit" size="sm" variant="outline" className="h-8 px-2.5 text-xs" disabled={!dirty || mutation.isPending}>
        Guardar
      </Button>
    </form>
  );
}
