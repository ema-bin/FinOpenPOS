"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2Icon } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { accessRequestStatusLabel } from "@/lib/clubs/access-request";

type PlanCapability = {
  key: string;
  kind: "limit" | "module";
  label: string;
  enabled: boolean;
  limit: number | null;
  usage: number | null;
};

type OpenRequest = {
  id: number;
  status: string;
  courtsRequested: number | null;
  limitsToExpand: string | null;
  features: string | null;
  comments: string | null;
  contact: string | null;
  capabilityKey: string | null;
  createdAt: string;
  requesterName: string;
  requesterEmail: string;
};

type PlanView = {
  clubName: string;
  assigned: boolean;
  plan: {
    name: string;
    status: string;
    startsAt: string;
    endsAt: string | null;
    daysRemaining: number | null;
  } | null;
  capabilities: PlanCapability[];
  canRequest: boolean;
  viewer: { name: string; email: string };
  request: OpenRequest | null;
};

const ACCESS_STATUS: Record<string, string> = {
  active: "Activo",
  read_only: "Solo lectura",
};

function formatDate(value: string | null): string | null {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return new Intl.DateTimeFormat("es-AR", { dateStyle: "medium" }).format(date);
}

async function loadPlan(): Promise<PlanView> {
  const response = await fetch("/api/club/plan");
  const data = await response.json().catch(() => null);
  if (!response.ok) throw new Error(data?.error ?? "No se pudo cargar el plan");
  return data;
}

function UsageBar({ usage, limit }: { usage: number; limit: number }) {
  const percent = limit <= 0 ? 100 : Math.min(100, Math.round((usage * 100) / limit));
  return (
    <div className="space-y-1">
      <div className="h-2 overflow-hidden rounded-full bg-muted">
        <div className="h-full rounded-full bg-primary" style={{ width: `${percent}%` }} />
      </div>
      <p className="text-xs text-muted-foreground">{usage} de {limit}</p>
    </div>
  );
}

export default function PlanPage() {
  const queryClient = useQueryClient();
  const { data, isLoading, error } = useQuery({ queryKey: ["club-plan"], queryFn: loadPlan });
  const [courtsRequested, setCourtsRequested] = useState("");
  const [limitsToExpand, setLimitsToExpand] = useState("");
  const [features, setFeatures] = useState("");
  const [comments, setComments] = useState("");
  const [contact, setContact] = useState("");

  const send = useMutation({
    mutationFn: async (capabilityKey?: string) => {
      const response = await fetch("/api/club/plan/request", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(capabilityKey
          ? { capabilityKey }
          : {
              courtsRequested: courtsRequested.trim() === "" ? null : Number(courtsRequested),
              limitsToExpand,
              features,
              comments,
              contact,
            }),
      });
      const body = await response.json().catch(() => null);
      if (!response.ok) throw new Error(body?.error ?? "No se pudo enviar la solicitud");
    },
    onSuccess: () => {
      toast.success("Solicitud enviada.");
      queryClient.invalidateQueries({ queryKey: ["club-plan"] });
    },
    onError: (reason: Error) => toast.error(reason.message),
  });

  const cancel = useMutation({
    mutationFn: async () => {
      const response = await fetch("/api/club/plan/request", { method: "DELETE" });
      const body = await response.json().catch(() => null);
      if (!response.ok) throw new Error(body?.error ?? "No se pudo cancelar la solicitud");
    },
    onSuccess: () => {
      toast.success("Solicitud cancelada.");
      queryClient.invalidateQueries({ queryKey: ["club-plan"] });
    },
    onError: (reason: Error) => toast.error(reason.message),
  });

  if (isLoading) return <Loader2Icon className="h-5 w-5 animate-spin" />;
  if (error || !data) return <p className="text-sm text-destructive">{error instanceof Error ? error.message : "No se pudo cargar el plan"}</p>;

  const limits = data.capabilities.filter((item) => item.kind === "limit");
  const modules = data.capabilities.filter((item) => item.kind === "module");
  const started = formatDate(data.plan?.startsAt ?? null);
  const ends = formatDate(data.plan?.endsAt ?? null);

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <Card>
        <CardHeader>
          <CardTitle>{data.plan?.name ?? "Sin plan"}</CardTitle>
          <CardDescription>{data.clubName}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-2 text-sm">
          {data.plan ? (
            <>
              <p>Acceso: {ACCESS_STATUS[data.plan.status] ?? data.plan.status}</p>
              {started ? <p>Inicio: {started}</p> : null}
              {ends ? <p>Vencimiento: {ends}</p> : null}
              {data.plan.daysRemaining != null ? <p>Días restantes: {data.plan.daysRemaining}</p> : null}
            </>
          ) : (
            <p>Este complejo no tiene un plan asignado.</p>
          )}
        </CardContent>
      </Card>

      {modules.length > 0 ? (
        <Card>
          <CardHeader>
            <CardTitle>Módulos</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            {modules.map((item) => (
              <p key={item.key}>{item.label}: {item.enabled ? "Incluido" : "No incluido"}</p>
            ))}
          </CardContent>
        </Card>
      ) : null}

      {limits.length > 0 ? (
        <Card>
          <CardHeader>
            <CardTitle>Límites</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            {limits.map((item) => (
              <div key={item.key} className="space-y-1">
                <p className="text-sm font-medium">{item.label}</p>
                {!item.enabled ? (
                  <p className="text-xs text-muted-foreground">No incluido</p>
                ) : item.limit == null ? (
                  <p className="text-xs text-muted-foreground">Sin límite{item.usage != null ? ` · ${item.usage} en uso` : ""}</p>
                ) : (
                  <UsageBar usage={item.usage ?? 0} limit={item.limit} />
                )}
                {data.canRequest && !data.request && item.enabled && item.limit != null && (item.usage ?? 0) >= item.limit ? (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={send.isPending}
                    onClick={() => send.mutate(item.key)}
                  >
                    Solicitar ampliación
                  </Button>
                ) : null}
              </div>
            ))}
          </CardContent>
        </Card>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle>Solicitar acceso completo</CardTitle>
          <CardDescription>
            {data.viewer.name} · {data.viewer.email}. Enviar la solicitud no cambia el plan.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {data.request ? (
            <div className="space-y-2 text-sm">
              <p>Estado: {accessRequestStatusLabel(data.request.status)}</p>
              <p className="text-muted-foreground">
                {data.request.requesterName} · {data.request.requesterEmail}
                {formatDate(data.request.createdAt) ? ` · ${formatDate(data.request.createdAt)}` : ""}
              </p>
              {data.request.courtsRequested != null ? <p>Canchas pedidas: {data.request.courtsRequested}</p> : null}
              {data.request.limitsToExpand ? <p>Límites: {data.request.limitsToExpand}</p> : null}
              {data.request.features ? <p>Funcionalidades: {data.request.features}</p> : null}
              {data.request.comments ? <p>Comentarios: {data.request.comments}</p> : null}
              {data.request.capabilityKey ? <p>Capacidad: {data.request.capabilityKey}</p> : null}
              {data.request.contact ? <p>Contacto: {data.request.contact}</p> : null}
              {data.canRequest && data.request.status === "pending" ? (
                <Button variant="outline" disabled={cancel.isPending} onClick={() => cancel.mutate()}>
                  Cancelar solicitud
                </Button>
              ) : null}
            </div>
          ) : data.canRequest ? (
            <form
              className="space-y-3"
              onSubmit={(event) => {
                event.preventDefault();
                send.mutate(undefined);
              }}
            >
              <div className="space-y-1.5">
                <Label htmlFor="plan-courts">Canchas requeridas</Label>
                <Input id="plan-courts" inputMode="numeric" value={courtsRequested} onChange={(event) => setCourtsRequested(event.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="plan-limits">Límites a ampliar</Label>
                <Input id="plan-limits" value={limitsToExpand} onChange={(event) => setLimitsToExpand(event.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="plan-features">Funcionalidades</Label>
                <Input id="plan-features" value={features} onChange={(event) => setFeatures(event.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="plan-comments">Comentarios</Label>
                <Textarea id="plan-comments" value={comments} onChange={(event) => setComments(event.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="plan-contact">Medio de contacto</Label>
                <Input id="plan-contact" value={contact} onChange={(event) => setContact(event.target.value)} />
              </div>
              <Button type="submit" disabled={send.isPending}>Solicitar acceso completo</Button>
            </form>
          ) : (
            <p className="text-sm text-muted-foreground">No tenés permiso para solicitar una ampliación.</p>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
