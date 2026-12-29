import type {
  SlotCreditMovementRow,
  SlotCreditPlayerRow,
  SlotPackDefinition,
  SlotPackSaleRow,
} from "@/repositories/slot-credits.repository";

async function readError(response: Response, fallback: string): Promise<never> {
  if (response.status === 401 || response.status === 403) {
    throw new Error("No tenés permiso para esto.");
  }
  const data = await response.json().catch(() => ({}));
  throw new Error(typeof data.error === "string" ? data.error : fallback);
}

class SlotCreditsService {
  async listSales(from: string, to: string): Promise<SlotPackSaleRow[]> {
    const params = new URLSearchParams();
    if (from) params.set("from", from);
    if (to) params.set("to", to);
    const query = params.toString();
    const response = await fetch(query ? `/api/slot-packs/sales?${query}` : "/api/slot-packs/sales");
    if (!response.ok) await readError(response, "No se pudieron cargar las ventas");
    return response.json();
  }

  async listPlayers(): Promise<SlotCreditPlayerRow[]> {
    const response = await fetch("/api/slot-packs");
    if (!response.ok) await readError(response, "No se pudieron cargar los packs");
    return response.json();
  }

  async positiveBalances(): Promise<{ player_id: number; balance: number }[]> {
    const response = await fetch("/api/slot-credits?positive=1");
    if (!response.ok) await readError(response, "No se pudieron cargar los créditos");
    const data = await response.json();
    return data.balances ?? [];
  }

  async balances(playerIds: number[]): Promise<{ player_id: number; balance: number }[]> {
    if (playerIds.length === 0) return [];
    const response = await fetch(`/api/slot-credits?playerIds=${playerIds.join(",")}`);
    if (!response.ok) await readError(response, "No se pudieron cargar los créditos");
    const data = await response.json();
    return data.balances ?? [];
  }

  async movements(playerId: number): Promise<SlotCreditMovementRow[]> {
    const response = await fetch(`/api/slot-credits/movements?playerId=${playerId}`);
    if (!response.ok) await readError(response, "No se pudo cargar el historial");
    return response.json();
  }

  async listDefinitions(): Promise<SlotPackDefinition[]> {
    const response = await fetch("/api/slot-pack-definitions");
    if (!response.ok) await readError(response, "No se pudieron cargar los packs");
    return response.json();
  }

  async saveDefinition(input: {
    id?: number | null;
    name: string;
    credits: number;
    price: number;
    is_active: boolean;
  }): Promise<void> {
    const isEdit = input.id != null;
    const response = await fetch(
      isEdit ? `/api/slot-pack-definitions/${input.id}` : "/api/slot-pack-definitions",
      {
        method: isEdit ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(input),
      }
    );
    if (!response.ok) await readError(response, "No se pudo guardar el pack");
  }

  async grant(input: {
    player_id: number;
    definition_id: number;
    amount_paid: number;
    payment_method_id: number;
    sold_at: string;
    notes: string | null;
  }): Promise<void> {
    const response = await fetch("/api/slot-packs", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(input),
    });
    if (!response.ok) await readError(response, "No se pudo asignar el pack");
  }

  async adjust(input: { player_id: number; delta: number; reason: string }): Promise<void> {
    const response = await fetch("/api/slot-credits/adjustments", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(input),
    });
    if (!response.ok) await readError(response, "No se pudo ajustar el saldo");
  }

  async updatePaymentMethod(packId: number, paymentMethodId: number): Promise<void> {
    const response = await fetch(`/api/slot-packs/${packId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ payment_method_id: paymentMethodId }),
    });
    if (!response.ok) await readError(response, "No se pudo actualizar el medio de pago");
  }
}

export const slotCreditsService = new SlotCreditsService();
