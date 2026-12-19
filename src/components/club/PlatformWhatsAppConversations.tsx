"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2Icon, RotateCcwIcon } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import type {
  ConversationDetail,
  ConversationSummary,
} from "@/lib/whatsapp-cloud/conversation/admin";
import { cn } from "@/lib/utils";

const MODE_LABELS: Record<string, string> = {
  off: "apagado (comportamiento anterior)",
  allowlist: "solo números de prueba",
  on: "activo para todos",
};

async function readJson<T>(response: Response, fallback: string): Promise<T> {
  const body = await response.json().catch(() => null);
  if (!response.ok) throw new Error(body?.error ?? fallback);
  return body as T;
}

function when(value: string | null): string {
  if (!value) return "—";
  return new Date(value).toLocaleString("es-AR", { dateStyle: "short", timeStyle: "short" });
}

function WindowBadge({ open }: { open: boolean }) {
  return (
    <span
      className={cn(
        "rounded px-1.5 py-0.5 text-xs",
        open ? "bg-emerald-100 text-emerald-900" : "bg-muted text-muted-foreground"
      )}
    >
      {open ? "24 h abierta" : "24 h cerrada"}
    </span>
  );
}

function Detail({ contactId, onClose }: { contactId: number; onClose: () => void }) {
  const queryClient = useQueryClient();
  const detail = useQuery({
    queryKey: ["platform-whatsapp-conversation", contactId],
    queryFn: async () =>
      (
        await readJson<{ conversation: ConversationDetail }>(
          await fetch(`/api/platform/whatsapp/conversations/${contactId}`, { cache: "no-store" }),
          "No se pudo cargar la conversación"
        )
      ).conversation,
  });

  const reset = useMutation({
    mutationFn: async () =>
      readJson(
        await fetch(`/api/platform/whatsapp/conversations/${contactId}/reset`, { method: "POST" }),
        "No se pudo reiniciar"
      ),
    onSuccess: async () => {
      toast.success("Contexto reiniciado. El historial se mantiene.");
      await queryClient.invalidateQueries({ queryKey: ["platform-whatsapp-conversation", contactId] });
      await queryClient.invalidateQueries({ queryKey: ["platform-whatsapp-conversations"] });
    },
    onError: (error) => toast.error(error instanceof Error ? error.message : "No se pudo reiniciar"),
  });

  const data = detail.data;
  return (
    <Card>
      <CardHeader className="flex-row items-start justify-between gap-4 space-y-0">
        <div className="space-y-1.5">
          <CardTitle>{data?.profileName ?? data?.phone ?? "Conversación"}</CardTitle>
          <CardDescription>{data?.phone ?? data?.waId ?? ""}</CardDescription>
        </div>
        <div className="flex gap-2">
          <Button type="button" variant="outline" onClick={() => reset.mutate()} disabled={reset.isPending || !data}>
            {reset.isPending ? (
              <Loader2Icon className="mr-2 h-4 w-4 animate-spin" />
            ) : (
              <RotateCcwIcon className="mr-2 h-4 w-4" />
            )}
            Reiniciar contexto
          </Button>
          <Button type="button" variant="ghost" onClick={onClose}>
            Cerrar
          </Button>
        </div>
      </CardHeader>
      <CardContent className="space-y-4 text-sm">
        {detail.isLoading ? <Loader2Icon className="h-4 w-4 animate-spin" /> : null}
        {detail.isError ? (
          <p className="text-destructive">{detail.error instanceof Error ? detail.error.message : "Error"}</p>
        ) : null}
        {data ? (
          <>
            <div className="grid gap-2 sm:grid-cols-2">
              <p><span className="text-muted-foreground">Estado: </span>{data.state}</p>
              {data.flowData && typeof data.flowData === "object" ? (
                <p>
                  <span className="text-muted-foreground">Paso actual: </span>
                  {[
                    "date" in data.flowData && data.flowData.date ? `fecha ${String(data.flowData.date)}` : null,
                    "slotId" in data.flowData && data.flowData.slotId ? `turno ${String(data.flowData.slotId)}` : null,
                  ]
                    .filter(Boolean)
                    .join(" · ") || "sin selección pendiente"}
                </p>
              ) : null}
              <p><span className="text-muted-foreground">Complejo activo: </span>{data.activeClub?.name ?? "—"}</p>
              <p><span className="text-muted-foreground">Jugador asociado: </span>{data.activePlayer?.name ?? "—"}</p>
              <p><span className="text-muted-foreground">Último complejo: </span>{data.lastClub?.name ?? "—"}</p>
              <p><span className="text-muted-foreground">Última interacción: </span>{when(data.lastInteractionAt)}</p>
              <p><span className="text-muted-foreground">Contexto vence: </span>{when(data.contextExpiresAt)}</p>
              <p className="flex items-center gap-2">
                <span className="text-muted-foreground">Ventana de atención: </span>
                <WindowBadge open={data.serviceWindow.open} />
                {data.serviceWindow.closesAt ? <span className="text-xs text-muted-foreground">hasta {when(data.serviceWindow.closesAt)}</span> : null}
              </p>
            </div>
            {data.playerLinks.length ? (
              <div>
                <p className="mb-1 font-medium">Jugadores por complejo</p>
                <ul className="list-inside list-disc text-muted-foreground">
                  {data.playerLinks.map((link) => (
                    <li key={link.club.id}>{link.club.name}: {link.player.name}</li>
                  ))}
                </ul>
              </div>
            ) : null}
            <div>
              <p className="mb-2 font-medium">Historial (últimos 100)</p>
              <div className="max-h-[28rem] space-y-2 overflow-y-auto rounded-md border p-2">
                {data.history.length === 0 ? <p className="text-muted-foreground">Sin mensajes.</p> : null}
                {data.history.map((item) => (
                  <div
                    key={item.id}
                    className={cn(
                      "rounded-md px-3 py-2",
                      item.direction === "inbound" ? "mr-8 bg-muted" : "ml-8 bg-primary/10"
                    )}
                  >
                    <p className="whitespace-pre-wrap">{item.text ?? `(${item.eventType})`}</p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {when(item.createdAt)} · {item.direction} · {item.status}
                      {item.resultCode ? ` · ${item.resultCode}` : ""}
                      {item.error ? ` · ${item.error}` : ""}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </>
        ) : null}
      </CardContent>
    </Card>
  );
}

/** Conversaciones del número central. Solo administradores de la plataforma. */
export function PlatformWhatsAppConversations() {
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<number | null>(null);

  const list = useQuery({
    queryKey: ["platform-whatsapp-conversations", query],
    queryFn: async () =>
      readJson<{ mode: string; conversations: ConversationSummary[] }>(
        await fetch(`/api/platform/whatsapp/conversations?q=${encodeURIComponent(query)}`, { cache: "no-store" }),
        "No se pudieron cargar las conversaciones"
      ),
  });

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle>Conversaciones de WhatsApp</CardTitle>
          <CardDescription>
            Número central de PadelCentral. Bot: {MODE_LABELS[list.data?.mode ?? "off"] ?? list.data?.mode}.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <form
            className="flex gap-2"
            onSubmit={(event) => {
              event.preventDefault();
              setQuery(search.trim());
            }}
          >
            <Input
              value={search}
              placeholder="Buscar por teléfono o nombre"
              onChange={(event) => setSearch(event.target.value)}
            />
            <Button type="submit" variant="outline">Buscar</Button>
          </form>
          {list.isLoading ? <Loader2Icon className="h-4 w-4 animate-spin" /> : null}
          {list.isError ? (
            <p className="text-sm text-destructive">{list.error instanceof Error ? list.error.message : "Error"}</p>
          ) : null}
          {list.data ? (
            <div className="overflow-x-auto rounded-md border">
              <table className="w-full text-sm">
                <thead className="bg-muted/50 text-left text-muted-foreground">
                  <tr>
                    <th className="px-3 py-2">Contacto</th>
                    <th className="px-3 py-2">Complejo activo</th>
                    <th className="px-3 py-2">Jugador</th>
                    <th className="px-3 py-2">Estado</th>
                    <th className="px-3 py-2">Última</th>
                    <th className="px-3 py-2">Ventana</th>
                  </tr>
                </thead>
                <tbody>
                  {list.data.conversations.length === 0 ? (
                    <tr>
                      <td className="px-3 py-4 text-muted-foreground" colSpan={6}>Todavía no hay conversaciones.</td>
                    </tr>
                  ) : null}
                  {list.data.conversations.map((row) => (
                    <tr
                      key={row.contactId}
                      className={cn("cursor-pointer border-t hover:bg-muted/40", selected === row.contactId && "bg-muted/60")}
                      onClick={() => setSelected(row.contactId)}
                    >
                      <td className="px-3 py-2">
                        <div>{row.profileName ?? "—"}</div>
                        <div className="text-xs text-muted-foreground">{row.phone ?? row.waId}</div>
                      </td>
                      <td className="px-3 py-2">{row.activeClub?.name ?? "—"}</td>
                      <td className="px-3 py-2">{row.activePlayer?.name ?? "—"}</td>
                      <td className="px-3 py-2 text-xs">{row.state}</td>
                      <td className="px-3 py-2 text-xs">{when(row.lastInteractionAt)}</td>
                      <td className="px-3 py-2"><WindowBadge open={row.serviceWindow.open} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : null}
        </CardContent>
      </Card>
      {selected != null ? <Detail key={selected} contactId={selected} onClose={() => setSelected(null)} /> : null}
    </div>
  );
}
