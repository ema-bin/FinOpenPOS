"use client";

import { useQuery } from "@tanstack/react-query";
import { Loader2Icon } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import type { WhatsAppUsageSnapshot } from "@/lib/whatsapp-cloud/usage";
import { cn } from "@/lib/utils";

async function readJson<T>(response: Response, fallback: string): Promise<T> {
  const body = await response.json().catch(() => null);
  if (!response.ok) throw new Error(body?.error ?? fallback);
  return body as T;
}

function monthLabel(year: number, month: number): string {
  return new Date(Date.UTC(year, month - 1, 1)).toLocaleDateString("es-AR", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
}

function when(unix: number, timeZone: string): string {
  return new Date(unix * 1000).toLocaleString("es-AR", {
    dateStyle: "long",
    timeStyle: "short",
    timeZone,
  });
}

function money(value: number, currency: string | null): string {
  try {
    return new Intl.NumberFormat("es-AR", {
      style: "currency",
      currency: currency || "USD",
      maximumFractionDigits: 4,
    }).format(value);
  } catch {
    return `${value} ${currency ?? ""}`.trim();
  }
}

function limitLabel(value: string | null): string {
  if (!value) return "—";
  const tier = value.replace(/^TIER_/i, "");
  if (tier.toUpperCase() === "UNLIMITED") return "ilimitado";
  return tier.replace(/_/g, ".");
}

export function PlatformWhatsAppUsage() {
  const query = useQuery({
    queryKey: ["platform-whatsapp-usage"],
    queryFn: async () =>
      (
        await readJson<{ usage: WhatsAppUsageSnapshot }>(
          await fetch("/api/platform/whatsapp/usage", { cache: "no-store" }),
          "No se pudo leer el consumo de WhatsApp"
        )
      ).usage,
    refetchInterval: 60_000,
  });

  const usage = query.data;
  const usedRatio = usage ? Math.min(1, usage.freeUsed / usage.freeLimit) : 0;
  const warning = usage != null && usage.freeRemaining <= 100;
  const exhausted = usage != null && usage.freeRemaining === 0;

  return (
    <Card>
      <CardHeader>
        <CardTitle>Cuota gratis de WhatsApp</CardTitle>
        <CardDescription>
          Meta regala 1.000 mensajes de servicio por mes y por número. Las respuestas del bot entran en esa cuota.
          Lo que no se usa no pasa al mes siguiente.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {query.isLoading ? <Loader2Icon className="h-4 w-4 animate-spin" /> : null}
        {query.isError ? (
          <p className="text-sm text-destructive">
            {query.error instanceof Error ? query.error.message : "No se pudo leer el consumo"}
          </p>
        ) : null}
        {usage ? (
          <>
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <p className="text-3xl font-semibold tabular-nums">
                  {usage.freeUsed.toLocaleString("es-AR")}
                  <span className="text-lg font-normal text-muted-foreground">
                    {" "}/ {usage.freeLimit.toLocaleString("es-AR")}
                  </span>
                </p>
                <p className="text-sm text-muted-foreground">
                  Usados en {monthLabel(usage.year, usage.month)}
                </p>
              </div>
              <Badge variant={exhausted ? "destructive" : warning ? "secondary" : "outline"}>
                {exhausted
                  ? "Cuota agotada"
                  : `Quedan ${usage.freeRemaining.toLocaleString("es-AR")}`}
              </Badge>
            </div>

            <div className="h-2 overflow-hidden rounded-full bg-muted">
              <div
                className={cn(
                  "h-full rounded-full",
                  exhausted ? "bg-destructive" : warning ? "bg-amber-500" : "bg-primary"
                )}
                style={{ width: `${Math.round(usedRatio * 100)}%` }}
              />
            </div>

            <div className="grid gap-2 text-sm sm:grid-cols-2">
              <p>
                <span className="text-muted-foreground">Se reinicia: </span>
                {when(usage.resetAtUnix, usage.timeZone)}
              </p>
              <p>
                <span className="text-muted-foreground">Zona de la cuenta: </span>
                {usage.timeZone}
                {usage.timeZoneFallback ? " (aprox.)" : ""}
              </p>
              <p>
                <span className="text-muted-foreground">Servicio cobrado: </span>
                {usage.paidService.toLocaleString("es-AR")}
              </p>
              <p>
                <span className="text-muted-foreground">Otros cobrados: </span>
                {usage.paidOther.toLocaleString("es-AR")}
              </p>
              <p>
                <span className="text-muted-foreground">Costo aproximado: </span>
                {money(usage.cost, usage.currency)}
              </p>
              <p>
                <span className="text-muted-foreground">Límite de envíos: </span>
                {limitLabel(usage.messagingLimit)}
              </p>
            </div>

            {exhausted ? (
              <p className="text-sm text-destructive">
                Si no hay medio de pago en Meta, las respuestas del bot dejan de entregarse hasta el reinicio.
              </p>
            ) : warning ? (
              <p className="text-sm text-amber-700">
                Quedan pocos mensajes gratis. Conviene cuidar las respuestas del bot hasta el reinicio.
              </p>
            ) : null}

            <p className="text-xs text-muted-foreground">
              Los números salen de Meta y pueden demorar. Cuentan mensajes entregados, no los que mandó el jugador.
            </p>
          </>
        ) : null}
      </CardContent>
    </Card>
  );
}
