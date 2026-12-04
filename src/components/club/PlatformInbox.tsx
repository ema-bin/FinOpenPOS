"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2Icon } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { accessRequestStatusLabel, PLATFORM_REQUEST_STATUSES } from "@/lib/clubs/access-request";

type RequestRow = {
  id: number;
  clubId: number;
  clubName: string;
  status: string;
  courtsRequested: number | null;
  limitsToExpand: string | null;
  features: string | null;
  comments: string | null;
  contact: string | null;
  createdAt: string;
};

type Capability = {
  key: string;
  kind: "limit" | "module";
  label: string;
  enabled: boolean;
  limit: number | null;
  source: string;
  usage: number | null;
};

type OverrideRow = {
  key: string;
  enabled: boolean;
  limit: number | null;
  reason: string;
  endsAt: string | null;
};

type AuditRow = {
  id: number;
  action: string;
  before: { status?: string; code?: string; endsAt?: string | null; key?: string; enabled?: boolean; limit?: number | null } | null;
  after: { status?: string; code?: string; endsAt?: string | null; key?: string; enabled?: boolean; limit?: number | null } | null;
  createdAt: string;
};

type RequestDetail = {
  request: RequestRow & { adminNotes: string | null; intent: string };
  club: { id: number; name: string };
  requester: { name: string; email: string };
  assigned: boolean;
  plan: {
    name: string;
    code: string;
    kind: string;
    status: string;
    startsAt: string;
    endsAt: string | null;
    daysRemaining: number | null;
  } | null;
  capabilities: Capability[];
  catalog: Array<{ key: string; kind: "limit" | "module"; label: string }>;
  overrides: OverrideRow[];
  auditReady: boolean;
  audit: AuditRow[];
};

type PlanOption = { code: string; name: string; kind: string };

const OPEN = new Set(["pending", "in_review", "contacted"]);
const FILTERS = [
  ["open", "Abiertas"],
  ["pending", "Pendientes"],
  ["in_review", "En revisión"],
  ["contacted", "Contactadas"],
  ["approved", "Aprobadas"],
  ["rejected", "Rechazadas"],
  ["all", "Todas"],
] as const;

const AUDIT_LABELS: Record<string, string> = {
  request_status: "Estado de la solicitud",
  plan_changed: "Cambio de plan",
  assignment_extended: "Vencimiento",
  capability_override: "Excepción",
  capability_override_cleared: "Excepción quitada",
};

const SELECT_CLASS = "flex h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm";
const ZONE = "America/Argentina/Buenos_Aires";

async function readJson<T>(response: Response, fallback: string): Promise<T> {
  const body = await response.json().catch(() => null);
  if (!response.ok) throw new Error(body?.error ?? fallback);
  return body as T;
}

function formatDate(value: string | null | undefined): string | null {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return new Intl.DateTimeFormat("es-AR", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: ZONE,
  }).format(date);
}

function argentinaInstant(value: string): string | null {
  if (!value) return null;
  const date = new Date(`${value}:00-03:00`);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

function toDatetimeLocal(value: string | null): string {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);
  const read = (type: string) => parts.find((part) => part.type === type)?.value ?? "";
  const hour = read("hour") === "24" ? "00" : read("hour");
  return `${read("year")}-${read("month")}-${read("day")}T${hour}:${read("minute")}`;
}

function auditText(row: AuditRow): string {
  if (row.action === "plan_changed") return `${row.before?.code ?? "sin plan"} → ${row.after?.code ?? ""}`;
  if (row.action === "request_status") {
    return `${accessRequestStatusLabel(row.before?.status ?? "")} → ${accessRequestStatusLabel(row.after?.status ?? "")}`;
  }
  if (row.action === "assignment_extended") {
    return `${formatDate(row.before?.endsAt) ?? "Sin vencimiento"} → ${formatDate(row.after?.endsAt) ?? "Sin vencimiento"}`;
  }
  if (row.action === "capability_override" && row.after) {
    const limit = row.after.limit == null ? "sin tope" : `tope ${row.after.limit}`;
    return `${row.after.key}: ${row.after.enabled ? "incluida" : "no incluida"} · ${limit}`;
  }
  if (row.action === "capability_override_cleared") return `${row.before?.key ?? "capacidad"} quitada`;
  return row.action;
}

export function PlatformInbox() {
  const queryClient = useQueryClient();
  const [filter, setFilter] = useState<(typeof FILTERS)[number][0]>("open");
  const [selectedId, setSelectedId] = useState<number | null>(null);

  const requests = useQuery({
    queryKey: ["platform-requests"],
    queryFn: async () => readJson<{ requests: RequestRow[]; truncated: boolean }>(
      await fetch("/api/platform/access-requests"),
      "No se pudieron leer las solicitudes",
    ),
  });

  const visible = (requests.data?.requests ?? []).filter((row) => {
    if (filter === "all") return true;
    if (filter === "open") return OPEN.has(row.status);
    return row.status === filter;
  });
  const activeId = selectedId ?? visible[0]?.id ?? null;

  if (requests.isLoading) return <Loader2Icon className="h-5 w-5 animate-spin" />;
  if (requests.isError) {
    return <p className="text-sm text-destructive">{requests.error instanceof Error ? requests.error.message : "No disponible"}</p>;
  }

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-lg font-semibold">Solicitudes</h2>
        <p className="text-sm text-muted-foreground">
          Aprobar deja constancia de la decisión. El plan, la excepción y el vencimiento se cambian aparte.
        </p>
      </div>
      <div className="flex flex-wrap gap-2">
        {FILTERS.map(([value, label]) => (
          <Button key={value} type="button" size="sm" variant={filter === value ? "default" : "outline"} onClick={() => setFilter(value)}>
            {label}
          </Button>
        ))}
      </div>
      {requests.data?.truncated ? (
        <p className="text-xs text-muted-foreground">Se muestran las 100 solicitudes más recientes.</p>
      ) : null}
      {visible.length === 0 ? <p className="text-sm text-muted-foreground">No hay solicitudes en esta vista.</p> : null}
      <div className="grid gap-4 lg:grid-cols-[16rem_minmax(0,1fr)]">
        <div className="space-y-2">
          {visible.map((row) => (
            <button
              key={row.id}
              type="button"
              onClick={() => setSelectedId(row.id)}
              className={`w-full rounded-md border px-3 py-2 text-left text-sm ${row.id === activeId ? "border-primary" : ""}`}
            >
              <span className="block font-medium">{row.clubName || `Complejo ${row.clubId}`}</span>
              <span className="text-muted-foreground">{accessRequestStatusLabel(row.status)}</span>
            </button>
          ))}
        </div>
        {activeId ? (
          <RequestDetailView
            key={activeId}
            requestId={activeId}
            onChanged={() => queryClient.invalidateQueries({ queryKey: ["platform-requests"] })}
          />
        ) : null}
      </div>
    </div>
  );
}

function RequestDetailView({ requestId, onChanged }: { requestId: number; onChanged: () => void }) {
  const queryClient = useQueryClient();
  const detail = useQuery({
    queryKey: ["platform-request", requestId],
    queryFn: async () => readJson<RequestDetail>(
      await fetch(`/api/platform/access-requests/${requestId}`),
      "No se pudo leer la solicitud",
    ),
  });
  const plans = useQuery({
    queryKey: ["platform-plans"],
    queryFn: async () => {
      const body = await readJson<{ plans: PlanOption[] }>(await fetch("/api/platform/plans"), "No se pudieron leer los planes");
      return body.plans;
    },
  });

  const refresh = async () => {
    await queryClient.invalidateQueries({ queryKey: ["platform-request", requestId] });
    onChanged();
  };

  if (detail.isLoading) return <Loader2Icon className="h-5 w-5 animate-spin" />;
  if (detail.isError || !detail.data) {
    return <p className="text-sm text-destructive">{detail.error instanceof Error ? detail.error.message : "No se pudo leer la solicitud"}</p>;
  }

  const data = detail.data;
  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle>{data.club.name}</CardTitle>
          <CardDescription>
            {data.requester.name} · {data.requester.email}
            {formatDate(data.request.createdAt) ? ` · ${formatDate(data.request.createdAt)}` : ""}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-1 text-sm">
          <p>Estado: {accessRequestStatusLabel(data.request.status)}</p>
          {data.request.courtsRequested != null ? <p>Canchas pedidas: {data.request.courtsRequested}</p> : null}
          {data.request.limitsToExpand ? <p>Límites: {data.request.limitsToExpand}</p> : null}
          {data.request.features ? <p>Funcionalidades: {data.request.features}</p> : null}
          {data.request.comments ? <p>Comentarios: {data.request.comments}</p> : null}
          {data.request.contact ? <p>Contacto: {data.request.contact}</p> : null}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{data.plan?.name ?? "Sin plan"}</CardTitle>
          <CardDescription>
            {data.plan
              ? `${data.plan.code} · ${data.plan.status === "read_only" ? "Solo lectura" : "Activo"}`
              : "Este complejo no tiene un plan asignado."}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-2 text-sm">
          {formatDate(data.plan?.startsAt ?? null) ? <p>Inicio: {formatDate(data.plan?.startsAt ?? null)}</p> : null}
          {data.plan?.endsAt ? <p>Vencimiento: {formatDate(data.plan.endsAt)}</p> : null}
          {data.plan?.daysRemaining != null ? <p>Días restantes: {data.plan.daysRemaining}</p> : null}
          {data.capabilities.map((item) => (
            <p key={item.key}>
              {item.label}: {item.kind === "module"
                ? (item.enabled ? "Incluido" : "No incluido")
                : !item.enabled
                  ? "No incluido"
                  : item.limit == null
                    ? `Sin límite${item.usage != null ? ` · ${item.usage} en uso` : ""}`
                    : `${item.usage ?? 0} de ${item.limit}`}
              {item.source === "override" ? " · excepción" : ""}
            </p>
          ))}
        </CardContent>
      </Card>

      <StatusForm detail={data} onSaved={refresh} />
      <PlanForm clubId={data.club.id} currentCode={data.plan?.code ?? ""} plans={plans.data ?? []} endsAt={data.plan?.endsAt ?? null} onSaved={refresh} />
      <OverrideForm clubId={data.club.id} catalog={data.catalog} overrides={data.overrides} onSaved={refresh} />

      <Card>
        <CardHeader>
          <CardTitle>Auditoría</CardTitle>
          <CardDescription>Lo que hizo la plataforma sobre este complejo.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-2 text-sm">
          {data.auditReady ? null : <p>Falta aplicar scripts/add-platform-audit.sql para guardar la auditoría.</p>}
          {data.audit.length === 0 && data.auditReady ? <p className="text-muted-foreground">Todavía no hay movimientos.</p> : null}
          {data.audit.map((row) => (
            <p key={row.id}>
              {AUDIT_LABELS[row.action] ?? row.action}: {auditText(row)}
              {formatDate(row.createdAt) ? ` · ${formatDate(row.createdAt)}` : ""}
            </p>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}

function StatusForm({ detail, onSaved }: { detail: RequestDetail; onSaved: () => Promise<void> }) {
  const [status, setStatus] = useState(detail.request.status);
  const [notes, setNotes] = useState(detail.request.adminNotes ?? "");
  const save = useMutation({
    mutationFn: async () => readJson(await fetch(`/api/platform/access-requests/${detail.request.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status, adminNotes: notes }),
    }), "No se pudo guardar el estado"),
    onSuccess: async (result) => {
      const changed = (result as { changed?: boolean }).changed !== false;
      toast.success(changed ? "Estado guardado. El plan no cambió." : "Sin cambios.");
      await onSaved();
    },
    onError: (error: Error) => toast.error(error.message),
  });

  if (detail.request.status === "cancelled") {
    return <p className="text-sm text-muted-foreground">El complejo canceló esta solicitud.</p>;
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Estado y notas</CardTitle>
        <CardDescription>Guardar el estado no asigna otro plan.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        <select className={SELECT_CLASS} value={status} onChange={(event) => setStatus(event.target.value)}>
          {detail.request.status === "pending" ? <option value="pending">Pendiente</option> : null}
          {PLATFORM_REQUEST_STATUSES.map((value) => (
            <option key={value} value={value}>{accessRequestStatusLabel(value)}</option>
          ))}
        </select>
        <Textarea value={notes} onChange={(event) => setNotes(event.target.value)} placeholder="Notas internas" />
        <Button type="button" disabled={save.isPending || status === "pending"} onClick={() => save.mutate()}>
          Guardar estado
        </Button>
      </CardContent>
    </Card>
  );
}

function PlanForm({
  clubId,
  currentCode,
  plans,
  endsAt,
  onSaved,
}: {
  clubId: number;
  currentCode: string;
  plans: PlanOption[];
  endsAt: string | null;
  onSaved: () => Promise<void>;
}) {
  const [planCode, setPlanCode] = useState(currentCode);
  const [ends, setEnds] = useState(toDatetimeLocal(endsAt));
  const selectedCode = planCode || currentCode || plans[0]?.code || "";
  const change = useMutation({
    mutationFn: async () => readJson(await fetch(`/api/platform/clubs/${clubId}/plan`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ planCode: selectedCode }),
    }), "No se pudo cambiar el plan"),
    onSuccess: async (result) => {
      const changed = (result as { changed?: boolean }).changed !== false;
      toast.success(changed ? "Plan actualizado." : "El complejo ya estaba en ese plan.");
      await onSaved();
    },
    onError: (error: Error) => toast.error(error.message),
  });
  const extend = useMutation({
    mutationFn: async (next: string | null) => readJson(await fetch(`/api/platform/clubs/${clubId}/plan`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ endsAt: next ? argentinaInstant(next) : null }),
    }), "No se pudo guardar el vencimiento"),
    onSuccess: async (result) => {
      const changed = (result as { changed?: boolean }).changed !== false;
      toast.success(changed ? "Vencimiento actualizado." : "El vencimiento ya era ese.");
      await onSaved();
    },
    onError: (error: Error) => toast.error(error.message),
  });

  return (
    <Card>
      <CardHeader>
        <CardTitle>Plan y vencimiento</CardTitle>
        <CardDescription>Las dos acciones son independientes. El vencimiento vacío no se borra hasta usar Quitar.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="space-y-1.5">
          <Label htmlFor="platform-plan">Plan</Label>
          <select id="platform-plan" className={SELECT_CLASS} value={selectedCode} onChange={(event) => setPlanCode(event.target.value)}>
            {plans.map((plan) => (
              <option key={plan.code} value={plan.code}>{plan.name}</option>
            ))}
          </select>
        </div>
        <Button type="button" disabled={change.isPending || !selectedCode || selectedCode === currentCode} onClick={() => change.mutate()}>
          Asignar plan
        </Button>
        <div className="space-y-1.5">
          <Label htmlFor="platform-ends">Vencimiento</Label>
          <Input id="platform-ends" type="datetime-local" value={ends} onChange={(event) => setEnds(event.target.value)} />
        </div>
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="outline" disabled={extend.isPending || !argentinaInstant(ends)} onClick={() => extend.mutate(ends)}>
            Guardar vencimiento
          </Button>
          <Button type="button" variant="outline" disabled={extend.isPending || !endsAt} onClick={() => extend.mutate(null)}>
            Quitar vencimiento
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}

function OverrideForm({
  clubId,
  catalog,
  overrides,
  onSaved,
}: {
  clubId: number;
  catalog: RequestDetail["catalog"];
  overrides: OverrideRow[];
  onSaved: () => Promise<void>;
}) {
  const [key, setKey] = useState(catalog[0]?.key ?? "");
  const [enabled, setEnabled] = useState(true);
  const [limit, setLimit] = useState("");
  const [reason, setReason] = useState("");
  const [ends, setEnds] = useState("");
  const selected = catalog.find((item) => item.key === key);
  const save = useMutation({
    mutationFn: async () => readJson(await fetch(`/api/platform/clubs/${clubId}/overrides`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        capabilityKey: key,
        enabled,
        limit: selected?.kind === "module" || limit.trim() === "" ? null : Number(limit),
        reason,
        endsAt: argentinaInstant(ends),
      }),
    }), "No se pudo guardar la excepción"),
    onSuccess: async () => {
      toast.success("Excepción guardada.");
      setReason("");
      await onSaved();
    },
    onError: (error: Error) => toast.error(error.message),
  });
  const clear = useMutation({
    mutationFn: async (capabilityKey: string) => readJson(
      await fetch(`/api/platform/clubs/${clubId}/overrides?key=${encodeURIComponent(capabilityKey)}`, { method: "DELETE" }),
      "No se pudo quitar la excepción",
    ),
    onSuccess: async () => {
      toast.success("Excepción quitada.");
      await onSaved();
    },
    onError: (error: Error) => toast.error(error.message),
  });

  return (
    <Card>
      <CardHeader>
        <CardTitle>Excepción</CardTitle>
        <CardDescription>Pisa la capacidad del plan mientras esté vigente. El motivo queda en la auditoría.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        {overrides.map((row) => (
          <div key={row.key} className="flex items-center justify-between gap-3 text-sm">
            <p>
              {row.key}: {row.enabled ? "incluida" : "no incluida"}
              {row.limit != null ? ` · tope ${row.limit}` : ""} · {row.reason}
            </p>
            <Button type="button" variant="outline" size="sm" disabled={clear.isPending} onClick={() => clear.mutate(row.key)}>
              Quitar
            </Button>
          </div>
        ))}
        <select className={SELECT_CLASS} value={key} onChange={(event) => setKey(event.target.value)}>
          {catalog.map((item) => <option key={item.key} value={item.key}>{item.label}</option>)}
        </select>
        <label className="flex items-center justify-between text-sm">
          Incluida
          <Switch checked={enabled} onCheckedChange={setEnabled} />
        </label>
        {selected?.kind === "limit" ? (
          <div className="space-y-1.5">
            <Label htmlFor="platform-limit">Tope</Label>
            <Input id="platform-limit" inputMode="numeric" value={limit} placeholder="Vacío: sin tope" onChange={(event) => setLimit(event.target.value)} />
          </div>
        ) : null}
        <div className="space-y-1.5">
          <Label htmlFor="platform-reason">Motivo</Label>
          <Input id="platform-reason" value={reason} onChange={(event) => setReason(event.target.value)} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="platform-override-ends">Vigencia</Label>
          <Input id="platform-override-ends" type="datetime-local" value={ends} onChange={(event) => setEnds(event.target.value)} />
        </div>
        <Button type="button" disabled={save.isPending || !key || reason.trim() === ""} onClick={() => save.mutate()}>
          Guardar excepción
        </Button>
      </CardContent>
    </Card>
  );
}
