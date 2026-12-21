import type { SupabaseClient } from "@supabase/supabase-js";

export const COURT_PAYMENT_SCOPES = ["COURT", "BOTH"] as const;
export const MERCADO_PAGO_FLAG_SCRIPT = "scripts/add-payment-method-mercadopago.sql";
export const MERCADO_PAGO_CREDENTIALS_SCRIPT = "scripts/add-payment-method-credentials.sql";

export class MercadoPagoSetupError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "MercadoPagoSetupError";
  }
}

export function isCourtPaymentScope(scope: string): boolean {
  return scope === "COURT" || scope === "BOTH";
}

export function isBuffetPaymentScope(scope: string): boolean {
  return scope === "BAR" || scope === "BOTH";
}

export function isMercadoPagoPaymentScope(scope: string): boolean {
  return isCourtPaymentScope(scope) || scope === "BAR";
}

/** Medios de cancha activos, más los inactivos que tuvieron un cobro en el período. */
export function courtMethodsForBalance<T extends { id: number; scope: string; is_active: boolean }>(
  methods: T[],
  usedIds: ReadonlySet<number>,
): T[] {
  return methods.filter((method) =>
    isCourtPaymentScope(method.scope) && (method.is_active || usedIds.has(method.id)),
  );
}

/** Medios de cantina activos, más los inactivos que tuvieron un cobro en el período. */
export function buffetMethodsForBalance<T extends { id: number; scope: string; is_active: boolean }>(
  methods: T[],
  usedIds: ReadonlySet<number>,
): T[] {
  return methods.filter((method) =>
    isBuffetPaymentScope(method.scope) && (method.is_active || usedIds.has(method.id)),
  );
}

export type CourtPaymentMethodRow = {
  id: number;
  name: string;
  scope: string;
  is_active: boolean;
  is_mercadopago: boolean;
};

export type CredentialStamp = {
  payment_method_id: number;
  updated_at: string;
};

export type PaymentCredentialStatus = {
  id: number;
  name: string;
  scope: string;
  isActive: boolean;
  configured: boolean;
  updatedAt: string | null;
};

export type MercadoPagoStoredCredential = CredentialStamp & {
  ciphertext: string;
  iv: string;
  tag: string;
  keyVersion: number;
};

export type MercadoPagoCourtData = {
  methods: CourtPaymentMethodRow[];
  credentials: MercadoPagoStoredCredential[];
};

export function paymentCredentialStatus(
  methods: CourtPaymentMethodRow[],
  credentials: CredentialStamp[],
): PaymentCredentialStatus[] {
  const updatedAt = new Map(credentials.map((row) => [Number(row.payment_method_id), row.updated_at]));
  return methods
    .filter((method) => isMercadoPagoPaymentScope(method.scope) && method.is_mercadopago)
    .map((method) => ({
      id: Number(method.id),
      name: method.name,
      scope: method.scope,
      isActive: method.is_active,
      configured: updatedAt.has(Number(method.id)),
      updatedAt: updatedAt.get(Number(method.id)) ?? null,
    }))
    .sort((left, right) => left.name.localeCompare(right.name, "es"));
}

function missingMercadoPagoColumn(error: { code?: string; message?: string } | null): boolean {
  if (!error) return false;
  return error.code === "42703" || error.code === "PGRST204" || /is_mercadopago/i.test(error.message ?? "");
}

function missingCredentialsTable(error: { code?: string; message?: string } | null): boolean {
  if (!error) return false;
  return error.code === "42P01" || error.code === "PGRST205" || /payment_method_credentials/i.test(error.message ?? "");
}

/** La misma lectura que la pantalla de Mercado Pago: medios del club y el token, si hay. */
export async function loadMercadoPagoCourtData(
  service: SupabaseClient,
  clubId: number,
): Promise<MercadoPagoCourtData> {
  const methods = await service
    .from("payment_methods")
    .select("id, name, scope, is_active, is_mercadopago")
    .eq("club_id", clubId);
  if (missingMercadoPagoColumn(methods.error)) {
    throw new MercadoPagoSetupError(`Falta aplicar ${MERCADO_PAGO_FLAG_SCRIPT}`);
  }
  if (methods.error) throw new Error(methods.error.message);

  const credentials = await service
    .from("payment_method_credentials")
    .select("payment_method_id, updated_at, token_ciphertext, token_iv, token_tag, key_version")
    .eq("club_id", clubId)
    .eq("provider", "mercadopago");
  if (missingCredentialsTable(credentials.error)) {
    throw new MercadoPagoSetupError(`Falta aplicar ${MERCADO_PAGO_CREDENTIALS_SCRIPT}`);
  }
  if (credentials.error) throw new Error(credentials.error.message);

  return {
    methods: (methods.data ?? []).map((row) => ({
      id: Number(row.id),
      name: String(row.name),
      scope: String(row.scope),
      is_active: Boolean(row.is_active),
      is_mercadopago: Boolean(row.is_mercadopago),
    })),
    credentials: (credentials.data ?? []).map((row) => ({
      payment_method_id: Number(row.payment_method_id),
      updated_at: String(row.updated_at),
      ciphertext: String(row.token_ciphertext),
      iv: String(row.token_iv),
      tag: String(row.token_tag),
      keyVersion: Number(row.key_version),
    })),
  };
}
