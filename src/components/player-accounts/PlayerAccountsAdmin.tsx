"use client";

import { useEffect, useMemo, useState } from "react";
import QRCode from "qrcode";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { publicWhatsAppUrl } from "@/lib/public-portal/whatsapp";

type Overview = {
  enabled: boolean;
  pendingCount: number;
  players: Record<string, { badge: string; linkId: number | null; invitationId: number | null; method: string | null; linkedAt: string | null }>;
};

const BADGE: Record<string, string> = {
  unlinked: "Sin vincular",
  invited: "Invitación generada",
  pending: "Solicitud pendiente",
  linked: "Vinculada",
  suspended: "Suspendida",
};

export function usePlayerAccountOverview() {
  const [overview, setOverview] = useState<Overview | null>(null);
  async function reload() {
    const body = await fetch("/api/player-accounts/admin/overview").then((res) => res.json()).catch(() => null);
    if (body) setOverview(body);
  }
  useEffect(() => {
    reload();
  }, []);
  return { overview, reload };
}

export function PlayerAccountBadge({ badge }: { badge?: string }) {
  return <span className="rounded-full bg-muted px-2 py-0.5 text-xs">{BADGE[badge ?? "unlinked"] ?? "Sin vincular"}</span>;
}

export function PlayerAccountsAdmin({
  playerId,
  playerName,
  playerPhone,
  overview,
  onChanged,
}: {
  playerId: number;
  playerName: string;
  playerPhone?: string | null;
  overview: Overview | null;
  onChanged: () => void;
}) {
  const state = overview?.players?.[String(playerId)];
  const [invite, setInvite] = useState<{ url: string; invitationId: number; expiresAt: string } | null>(null);
  const [qr, setQr] = useState<{ url: string; invitationId: number; expiresAt: string; image: string } | null>(null);
  const [qrState, setQrState] = useState<{ status: string; scannedAccount: { firstName: string | null; lastName: string | null; email: string | null } | null } | null>(null);
  const [reason, setReason] = useState("");
  const [unlinkOpen, setUnlinkOpen] = useState(false);

  useEffect(() => {
    if (!qr) return;
    const timer = window.setInterval(async () => {
      const body = await fetch(`/api/player-accounts/admin/qr/${qr.invitationId}`).then((res) => res.json());
      setQrState(body);
      if (["USED", "REVOKED", "EXPIRED"].includes(body.status)) window.clearInterval(timer);
    }, 2000);
    return () => window.clearInterval(timer);
  }, [qr]);

  const remaining = useMemo(() => {
    if (!qr?.expiresAt) return "";
    const seconds = Math.max(0, Math.round((new Date(qr.expiresAt).getTime() - Date.now()) / 1000));
    return `${seconds}s`;
  }, [qr, qrState]);

  if (!overview?.enabled) return null;

  async function createInvite(kind: "INVITATION_LINK" | "IN_PERSON_QR") {
    const body = await fetch("/api/player-accounts/admin/invitations", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ playerId, kind }),
    }).then((res) => res.json());
    if (kind === "INVITATION_LINK") setInvite(body);
    else {
      const image = await QRCode.toDataURL(body.url, { margin: 1, width: 240 });
      setQr({ ...body, image });
    }
    onChanged();
  }

  return (
    <div className="flex flex-wrap gap-1">
      {(!state || state.badge === "unlinked" || state.badge === "invited") && (
        <>
          <Button size="sm" variant="outline" onClick={() => createInvite("INVITATION_LINK")}>
            Invitar
          </Button>
          <Button size="sm" variant="outline" onClick={() => createInvite("IN_PERSON_QR")}>
            QR
          </Button>
        </>
      )}
      {state?.badge === "linked" || state?.badge === "suspended" ? (
        <Button size="sm" variant="outline" onClick={() => setUnlinkOpen(true)}>
          Desvincular
        </Button>
      ) : null}

      <Dialog open={Boolean(invite)} onOpenChange={(open) => !open && setInvite(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Invitar a Padel Central</DialogTitle>
          </DialogHeader>
          <p className="text-sm">Compartí este enlace con {playerName}. No se envía solo.</p>
          <Input readOnly value={invite?.url ?? ""} />
          <DialogFooter>
            <Button
              variant="outline"
              onClick={async () => {
                if (invite?.url) await navigator.clipboard.writeText(invite.url);
              }}
            >
              Copiar enlace
            </Button>
            <Button
              variant="outline"
              onClick={() => {
                if (!invite?.url) return;
                const text = `¡Hola! Ya podés acceder a tu perfil en Padel Central.\n\nVinculá tu cuenta para consultar tu información.\n\n${invite.url}`;
                const href =
                  publicWhatsAppUrl({ phone: playerPhone, message: text }) ??
                  `https://wa.me/?text=${encodeURIComponent(text)}`;
                window.open(href, "_blank");
              }}
            >
              WhatsApp
            </Button>
            <Button
              variant="destructive"
              onClick={async () => {
                if (!invite) return;
                await fetch(`/api/player-accounts/admin/invitations/${invite.invitationId}/revoke`, { method: "POST" });
                setInvite(null);
                onChanged();
              }}
            >
              Revocar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={Boolean(qr)}
        onOpenChange={(open) => {
          if (!open) setQr(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Vincular mediante QR</DialogTitle>
          </DialogHeader>
          <p className="text-sm">{playerName}</p>
          {qr?.image ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={qr.image} alt="Código QR de vinculación" className="mx-auto h-56 w-56" />
          ) : null}
          <p className="text-sm">Vence en {remaining}</p>
          <p className="text-sm">
            {qrState?.status === "SCANNED"
              ? `Cuenta identificada: ${[qrState.scannedAccount?.firstName, qrState.scannedAccount?.lastName].filter(Boolean).join(" ") || qrState.scannedAccount?.email || "cuenta"}`
              : qrState?.status === "USED"
                ? "Vinculación exitosa"
                : "Esperando escaneo"}
          </p>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={async () => {
                if (!qr) return;
                await fetch(`/api/player-accounts/admin/invitations/${qr.invitationId}/revoke`, { method: "POST" });
                setQr(null);
                onChanged();
              }}
            >
              Cancelar
            </Button>
            <Button variant="outline" onClick={() => createInvite("IN_PERSON_QR")}>
              Regenerar
            </Button>
            <Button
              disabled={qrState?.status !== "SCANNED"}
              onClick={async () => {
                if (!qr) return;
                await fetch(`/api/player-accounts/admin/qr/${qr.invitationId}/confirm`, { method: "POST" });
                onChanged();
              }}
            >
              Confirmar vinculación
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={unlinkOpen} onOpenChange={setUnlinkOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Desvincular cuenta</DialogTitle>
          </DialogHeader>
          <p className="text-sm">La ficha y el historial se conservan. Indicá el motivo.</p>
          <Input value={reason} onChange={(event) => setReason(event.target.value)} placeholder="Motivo" />
          <DialogFooter>
            <Button
              variant="destructive"
              onClick={async () => {
                if (!state?.linkId) return;
                await fetch(`/api/player-accounts/admin/links/${state.linkId}/revoke`, {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({ reason }),
                });
                setUnlinkOpen(false);
                onChanged();
              }}
            >
              Confirmar desvinculación
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

export function PlayerAccountAuditLog({ playerId }: { playerId?: number }) {
  const [events, setEvents] = useState<Array<{ id: number; label: string; createdAt: string; playerName: string | null; summary: string | null }>>([]);
  const [loading, setLoading] = useState(true);

  async function load() {
    setLoading(true);
    const url = playerId ? `/api/player-accounts/admin/audit?playerId=${playerId}` : "/api/player-accounts/admin/audit";
    const body = await fetch(url).then((res) => res.json()).catch(() => ({ events: [] }));
    setEvents(body.events ?? []);
    setLoading(false);
  }

  useEffect(() => {
    load();
  }, [playerId]);

  return (
    <div className="space-y-2 border-t pt-4">
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm font-medium">
          Bitácora de actividad ({events.length})
        </p>
        <Button type="button" size="sm" variant="outline" onClick={load} disabled={loading}>
          {loading ? "Cargando..." : "Actualizar"}
        </Button>
      </div>
      <div className="max-h-56 space-y-2 overflow-y-auto pr-1">
        {!loading && events.length === 0 ? (
          <p className="rounded-md border p-3 text-xs text-muted-foreground">Todavía no hay acciones registradas para este jugador.</p>
        ) : null}
        {events.map((event) => (
          <div key={event.id} className="rounded-md border p-2.5 text-sm">
            <p className="font-medium">{event.label}</p>
            <p className="text-xs text-muted-foreground">
              {new Date(event.createdAt).toLocaleString("es-AR")}
              {!playerId && event.playerName ? ` · ${event.playerName}` : ""}
              {event.summary ? ` · ${event.summary}` : ""}
            </p>
          </div>
        ))}
      </div>
    </div>
  );
}

export function PlayerLinkRequestsInbox({ onChanged }: { onChanged: () => void }) {
  const [requests, setRequests] = useState<any[]>([]);
  const [open, setOpen] = useState(false);

  async function load() {
    const body = await fetch("/api/player-accounts/admin/requests").then((res) => res.json()).catch(() => ({ requests: [] }));
    setRequests(body.requests ?? []);
  }

  useEffect(() => {
    load();
  }, []);

  if (requests.length === 0) return null;

  return (
    <div className="rounded-lg border p-3">
      <button type="button" className="text-sm font-medium" onClick={() => setOpen((value) => !value)}>
        Solicitudes pendientes ({requests.length})
      </button>
      {open
        ? requests.map((request) => (
            <div key={request.id} className="mt-3 space-y-2 rounded-md border p-3 text-sm">
              <p>
                Cuenta: {request.accountFirstName} {request.accountLastName}
                {request.accountEmail ? ` (${request.accountEmail})` : ""} · {request.declaredPhone || "sin teléfono"} ·{" "}
                {request.phoneVerified ? "teléfono verificado" : "teléfono sin verificar"}
              </p>
              {request.declaredFirstName || request.declaredLastName ? (
                <p className="text-xs text-muted-foreground">
                  Declaró en el formulario: {request.declaredFirstName} {request.declaredLastName}
                </p>
              ) : null}
              {request.candidates.map((candidate: any) => (
                <div key={candidate.id} className="rounded border p-2">
                  <p>
                    Ficha: {candidate.firstName} {candidate.lastName} · {candidate.phone || "sin teléfono"}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {candidate.accountNameMatch === false ? (
                      <span className="font-medium text-amber-600">El nombre de la cuenta NO coincide con la ficha. </span>
                    ) : candidate.nameMatch ? (
                      "Nombre coincidente. "
                    ) : (
                      "Nombre distinto. "
                    )}
                    {candidate.phoneMatch ? "Teléfono coincidente." : "Teléfono distinto."}
                  </p>
                  <Button
                    size="sm"
                    className="mt-2"
                    disabled={candidate.alreadyLinked}
                    onClick={async () => {
                      await fetch(`/api/player-accounts/admin/requests/${request.id}/approve`, {
                        method: "POST",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({ playerId: candidate.id }),
                      });
                      await load();
                      onChanged();
                    }}
                  >
                    Aprobar vinculación
                  </Button>
                </div>
              ))}
              <Button
                size="sm"
                variant="outline"
                onClick={async () => {
                  await fetch(`/api/player-accounts/admin/requests/${request.id}/reject`, {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ reason: "Revisión administrativa" }),
                  });
                  await load();
                  onChanged();
                }}
              >
                Rechazar
              </Button>
            </div>
          ))
        : null}
    </div>
  );
}
