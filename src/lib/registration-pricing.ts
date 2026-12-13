import type { SupabaseClient } from "@supabase/supabase-js";
import { createServiceClient } from "@/lib/supabase/service";
import { clubIdForUser } from "@/lib/clubs/actor-club";

export type RegistrationPricingSettings = {
  puntuable_lower_category_discount_percent: number;
};

const DEFAULT_SETTINGS: RegistrationPricingSettings = {
  puntuable_lower_category_discount_percent: 20,
};

export async function fetchRegistrationPricingSettings(
  supabase: SupabaseClient
): Promise<RegistrationPricingSettings> {
  try {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (user) {
      const service = createServiceClient();
      const clubId = await clubIdForUser(service, user.id);
      const { data: club } = await service
        .from("clubs")
        .select("registration_discount_percent")
        .eq("id", clubId)
        .maybeSingle();
      const percent = Number(club?.registration_discount_percent);
      if (Number.isFinite(percent)) {
        return { puntuable_lower_category_discount_percent: percent };
      }
    }
  } catch {
    // Si la ficha no se puede leer, sigue el valor histórico.
  }

  const { data, error } = await supabase
    .from("registration_pricing_settings")
    .select("puntuable_lower_category_discount_percent")
    .eq("id", 1)
    .maybeSingle();

  if (error || !data) {
    return DEFAULT_SETTINGS;
  }

  return {
    puntuable_lower_category_discount_percent: Number(
      (data as { puntuable_lower_category_discount_percent: number | string })
        .puntuable_lower_category_discount_percent ??
        DEFAULT_SETTINGS.puntuable_lower_category_discount_percent
    ),
  };
}

export type PlayerPricingInput = {
  registrationFee: number;
  tournament: {
    is_puntuable: boolean;
    is_category_specific: boolean;
    is_suma_13_damas: boolean;
    category_id: number | null;
  };
  player: {
    category_id: number | null;
    female_category_id: number | null;
  };
  settings: RegistrationPricingSettings;
  /** Marcado manual en pagos del torneo */
  isRegistrationFree: boolean;
  /** Aplica a mano el porcentaje de categoría inferior, aunque el jugador no califique. */
  applyRegistrationDiscount: boolean;
  categoryOrders: Map<number, number>;
  tournamentCategoryType: "libre" | "damas" | null;
};

export type PlayerPricingResult = {
  amount_due: number;
  pricing_reason: string | null;
  /** Sin gratis ni descuento manual: solo la regla automática de categoría. */
  rules_amount_due: number;
  rules_pricing_reason: string | null;
};

export const REGISTRATION_DISCOUNT_SQL =
  "Falta aplicar scripts/patch-registration-manual-discount.sql en la base.";

export function isMissingRegistrationDiscountColumn(
  error: { message?: string; code?: string } | null | undefined
): boolean {
  if (!error) return false;
  const message = error.message ?? "";
  return (
    error.code === "42703" ||
    error.code === "PGRST204" ||
    /apply_registration_discount/i.test(message)
  );
}

/**
 * Mayor display_order = mejor categoría (3ra > 7ma).
 * Descuento: jugador con categoría peor (menor display_order) que el torneo en puntuables.
 */
function registrationDiscountPercent(settings: RegistrationPricingSettings): number {
  return Math.min(100, Math.max(0, settings.puntuable_lower_category_discount_percent));
}

function discountedRegistrationFee(fee: number, percent: number): number {
  return Math.round(fee * (1 - percent / 100) * 100) / 100;
}

function qualifiesForLowerCategoryDiscount(input: PlayerPricingInput): boolean {
  const { tournament, player, categoryOrders } = input;
  if (
    !tournament.is_puntuable ||
    !tournament.is_category_specific ||
    tournament.is_suma_13_damas ||
    tournament.category_id == null
  ) {
    return false;
  }
  const tOrder = categoryOrders.get(tournament.category_id);
  const playerCatId =
    input.tournamentCategoryType === "damas" ? player.female_category_id : player.category_id;
  if (tOrder === undefined || playerCatId == null) return false;
  const pOrder = categoryOrders.get(playerCatId);
  return pOrder !== undefined && pOrder < tOrder;
}

export function computePlayerRegistrationAmount(input: PlayerPricingInput): PlayerPricingResult {
  const fee = Math.max(0, Number(input.registrationFee) || 0);
  const pct = registrationDiscountPercent(input.settings);
  const discounted = discountedRegistrationFee(fee, pct);
  const automatic = fee > 0 && qualifiesForLowerCategoryDiscount(input);
  const automaticReason = `Descuento ${pct}% (categoría inferior al torneo)`;
  const rulesAmount = automatic ? discounted : fee;
  const rulesReason = automatic ? automaticReason : null;

  if (input.isRegistrationFree) {
    return {
      amount_due: 0,
      pricing_reason: "Inscripción gratis (manual)",
      rules_amount_due: rulesAmount,
      rules_pricing_reason: rulesReason,
    };
  }

  if (fee === 0) {
    return {
      amount_due: 0,
      pricing_reason: null,
      rules_amount_due: 0,
      rules_pricing_reason: null,
    };
  }

  if (input.applyRegistrationDiscount) {
    return {
      amount_due: discounted,
      pricing_reason: `Descuento ${pct}% (manual)`,
      rules_amount_due: rulesAmount,
      rules_pricing_reason: rulesReason,
    };
  }

  return {
    amount_due: rulesAmount,
    pricing_reason: rulesReason,
    rules_amount_due: rulesAmount,
    rules_pricing_reason: rulesReason,
  };
}

export async function batchComputePlayerRegistrationPricing(
  supabase: SupabaseClient,
  tournamentId: number,
  playerIds: number[]
): Promise<Map<number, PlayerPricingResult>> {
  const result = new Map<number, PlayerPricingResult>();
  if (playerIds.length === 0) return result;

  const { data: tournament, error: tErr } = await supabase
    .from("tournaments")
    .select(
      "registration_fee, is_puntuable, is_category_specific, is_suma_13_damas, category_id"
    )
    .eq("id", tournamentId)
    .single();

  if (tErr || !tournament) {
    return result;
  }

  const t = tournament as {
    registration_fee: number | string | null;
    is_puntuable: boolean;
    is_category_specific: boolean;
    is_suma_13_damas: boolean;
    category_id: number | null;
  };

  const fee = Math.max(0, Number(t.registration_fee) || 0);
  const settings = await fetchRegistrationPricingSettings(supabase);

  let tournamentCategoryType: "libre" | "damas" | null = null;
  if (t.category_id != null) {
    const { data: cat } = await supabase
      .from("categories")
      .select("type")
      .eq("id", t.category_id)
      .maybeSingle();
    const ty = (cat as { type: string } | null)?.type;
    if (ty === "libre" || ty === "damas") {
      tournamentCategoryType = ty;
    }
  }

  const { data: playersRows } = await supabase
    .from("players")
    .select("id, category_id, female_category_id")
    .in("id", playerIds);

  const playersById = new Map<
    number,
    { category_id: number | null; female_category_id: number | null }
  >();
  for (const row of playersRows ?? []) {
    const p = row as {
      id: number;
      category_id: number | null;
      female_category_id: number | null;
    };
    playersById.set(p.id, {
      category_id: p.category_id,
      female_category_id: p.female_category_id,
    });
  }

  const flags = await loadRegistrationPaymentFlags(supabase, tournamentId, playerIds);

  const catIdSet = new Set<number>();
  if (t.category_id != null) catIdSet.add(t.category_id);
  for (const pid of playerIds) {
    const pl = playersById.get(pid);
    if (pl?.category_id != null) catIdSet.add(pl.category_id);
    if (pl?.female_category_id != null) catIdSet.add(pl.female_category_id);
  }

  const categoryOrders = new Map<number, number>();
  if (catIdSet.size > 0) {
    const { data: cats } = await supabase
      .from("categories")
      .select("id, display_order")
      .in("id", Array.from(catIdSet));
    for (const c of cats ?? []) {
      const row = c as { id: number; display_order: number };
      categoryOrders.set(row.id, row.display_order);
    }
  }

  for (const pid of playerIds) {
    const pl = playersById.get(pid);
    if (!pl) continue;
    const pricing = computePlayerRegistrationAmount({
      registrationFee: fee,
      tournament: {
        is_puntuable: t.is_puntuable,
        is_category_specific: t.is_category_specific,
        is_suma_13_damas: t.is_suma_13_damas,
        category_id: t.category_id,
      },
      player: {
        category_id: pl.category_id,
        female_category_id: pl.female_category_id,
      },
      settings,
      isRegistrationFree: flags.freeByPlayer.get(pid) ?? false,
      applyRegistrationDiscount: flags.discountByPlayer.get(pid) ?? false,
      categoryOrders,
      tournamentCategoryType,
    });
    result.set(pid, pricing);
  }

  return result;
}

export async function computePlayerRegistrationPricing(
  supabase: SupabaseClient,
  tournamentId: number,
  playerId: number
): Promise<PlayerPricingResult> {
  const map = await batchComputePlayerRegistrationPricing(supabase, tournamentId, [playerId]);
  return (
    map.get(playerId) ?? {
      amount_due: 0,
      pricing_reason: null,
      rules_amount_due: 0,
      rules_pricing_reason: null,
    }
  );
}

async function loadRegistrationPaymentFlags(
  supabase: SupabaseClient,
  tournamentId: number,
  playerIds: number[]
): Promise<{ freeByPlayer: Map<number, boolean>; discountByPlayer: Map<number, boolean> }> {
  const freeByPlayer = new Map<number, boolean>();
  const discountByPlayer = new Map<number, boolean>();
  const full = await supabase
    .from("tournament_registration_payments")
    .select("player_id, is_registration_free, apply_registration_discount")
    .eq("tournament_id", tournamentId)
    .in("player_id", playerIds);

  const rows = isMissingRegistrationDiscountColumn(full.error)
    ? (
        await supabase
          .from("tournament_registration_payments")
          .select("player_id, is_registration_free")
          .eq("tournament_id", tournamentId)
          .in("player_id", playerIds)
      ).data
    : full.data;

  for (const row of rows ?? []) {
    const record = row as {
      player_id: number;
      is_registration_free: boolean | null;
      apply_registration_discount?: boolean | null;
    };
    freeByPlayer.set(record.player_id, Boolean(record.is_registration_free));
    discountByPlayer.set(record.player_id, Boolean(record.apply_registration_discount));
  }
  return { freeByPlayer, discountByPlayer };
}
