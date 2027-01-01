import { allows, type EffectiveAccess, type Permission } from "./permissions";

/**
 * Permisos que RLS exige en cada tabla de complejo.
 * `write` pide escritura. `writeOnRead` cubre escrituras que hoy dispara un GET
 * (asegurar sesiones de clase, crear medios de pago de clases).
 */
export type TableAccessRule = {
  read: readonly Permission[];
  write: readonly Permission[];
  insert?: readonly Permission[];
  update?: readonly Permission[];
  delete?: readonly Permission[];
  writeOnRead?: readonly Permission[];
};

const PLAYER_READ = [
  "players.manage",
  "sales.operate",
  "sales.reports",
  "tournaments.manage",
  "classes.manage",
  "courts.operate",
  "courts.reservations",
  "packs.sell",
  "packs.credits",
  "finance.manage",
] as const satisfies readonly Permission[];

const PLAYER_INSERT = [
  "players.manage",
  "sales.operate",
  "tournaments.manage",
  "classes.manage",
  "courts.operate",
  "packs.sell",
] as const satisfies readonly Permission[];

const PAYMENT_READ = [
  "sales.operate",
  "sales.cancel_discount",
  "sales.reports",
  "balance.manage",
  "purchases.manage",
  "courts.operate",
  "tournaments.manage",
  "packs.sell",
  "packs.credits",
  "classes.manage",
  "closures.daily",
  "closures.monthly",
  "finance.manage",
] as const satisfies readonly Permission[];

const PRODUCT_READ = [
  "sales.operate",
  "sales.reports",
  "purchases.manage",
  "products.manage",
  "closures.daily",
  "closures.monthly",
] as const satisfies readonly Permission[];

const COURT_READ = [
  "courts.operate",
  "courts.pricing",
  "courts.reservations",
  "tournaments.manage",
  "classes.manage",
  "finance.manage",
] as const satisfies readonly Permission[];

const ORDER_READ = [
  "sales.operate",
  "sales.cancel_discount",
  "sales.reports",
  "closures.daily",
  "closures.monthly",
] as const satisfies readonly Permission[];

const ORDER_WRITE = ["sales.operate", "sales.cancel_discount"] as const satisfies readonly Permission[];

const TOURNAMENT_READ = [
  "tournaments.manage",
  "courts.operate",
  "courts.reservations",
  "finance.manage",
] as const satisfies readonly Permission[];

const CLASS_OCCUPANCY_READ = [
  "classes.manage",
  "courts.operate",
  "courts.reservations",
] as const satisfies readonly Permission[];

const PACK_READ = [
  "packs.define",
  "packs.sell",
  "packs.credits",
  "courts.operate",
  "finance.manage",
] as const satisfies readonly Permission[];

/** Tablas que el usuario autenticado no tiene que tocar: la app las usa con service role. */
export const SERVICE_ROLE_TABLES = [
  "payment_method_credentials",
  "mp_settlement_reports",
  "mp_settlement_rows",
  "mp_settlement_matches",
  "club_whatsapp_accounts",
  "club_whatsapp_settings",
  "whatsapp_cloud_events",
] as const;

export const TABLE_PERMISSIONS: Readonly<Record<string, TableAccessRule>> = {
  payment_methods: {
    read: PAYMENT_READ,
    write: ["balance.manage"],
    writeOnRead: ["classes.manage"],
  },
  players: {
    read: PLAYER_READ,
    write: ["players.manage"],
    insert: PLAYER_INSERT,
  },
  advertisements: {
    read: ["advertisements.manage", "tournaments.manage"],
    write: ["advertisements.manage"],
  },
  partners: {
    read: ["balance.manage", "sales.reports"],
    write: ["balance.manage"],
  },
  product_categories: {
    read: PRODUCT_READ,
    write: ["products.manage"],
  },
  products: {
    read: PRODUCT_READ,
    write: ["products.manage"],
  },
  orders: { read: ORDER_READ, write: ORDER_WRITE },
  order_items: { read: ORDER_READ, write: ORDER_WRITE },
  courts: {
    read: COURT_READ,
    write: ["courts.pricing"],
  },
  court_slots: {
    read: ["courts.operate", "courts.reservations", "finance.manage", "classes.manage", "tournaments.manage"],
    write: ["courts.operate", "courts.reservations"],
  },
  court_slot_day_notes: {
    read: ["courts.operate", "finance.manage"],
    write: ["courts.operate"],
  },
  court_pricing: {
    read: ["courts.operate", "courts.pricing", "finance.manage"],
    write: ["courts.pricing"],
  },
  slot_pack_definitions: {
    read: ["packs.define", "packs.sell", "packs.credits", "finance.manage"],
    write: ["packs.define"],
  },
  slot_packs: {
    read: PACK_READ,
    write: ["packs.sell", "packs.credits"],
  },
  player_slot_balances: {
    read: PACK_READ,
    write: ["packs.sell", "packs.credits", "courts.operate"],
  },
  slot_credit_movements: {
    read: PACK_READ,
    write: ["packs.sell", "packs.credits", "courts.operate"],
  },
  transactions: {
    read: [
      "sales.operate",
      "sales.cancel_discount",
      "sales.reports",
      "balance.manage",
      "closures.daily",
      "closures.monthly",
      "classes.manage",
      "purchases.manage",
      "finance.manage",
    ],
    write: ["sales.operate", "sales.cancel_discount", "balance.manage", "classes.manage", "purchases.manage"],
  },
  daily_sales_closures: {
    read: ["closures.daily", "closures.monthly"],
    write: ["closures.daily"],
  },
  daily_sales_closure_payment_methods: {
    read: ["closures.daily", "closures.monthly"],
    write: ["closures.daily"],
  },
  daily_sales_closure_products: {
    read: ["closures.daily", "closures.monthly"],
    write: ["closures.daily"],
  },
  daily_sales_closure_categories: {
    read: ["closures.daily", "closures.monthly"],
    write: ["closures.daily"],
  },
  monthly_sales_closures: { read: ["closures.monthly"], write: ["closures.monthly"] },
  monthly_sales_closure_payment_methods: { read: ["closures.monthly"], write: ["closures.monthly"] },
  monthly_sales_closure_products: { read: ["closures.monthly"], write: ["closures.monthly"] },
  monthly_sales_closure_categories: { read: ["closures.monthly"], write: ["closures.monthly"] },
  monthly_sales_closure_days: { read: ["closures.monthly"], write: ["closures.monthly"] },
  stock_movements: {
    read: ["products.manage", "sales.operate", "sales.reports", "purchases.manage"],
    write: ["products.manage", "sales.operate", "purchases.manage"],
  },
  suppliers: {
    read: ["purchases.manage", "closures.monthly"],
    write: ["purchases.manage"],
  },
  purchases: {
    read: ["purchases.manage", "closures.monthly"],
    write: ["purchases.manage"],
  },
  purchase_items: {
    read: ["purchases.manage", "closures.monthly"],
    write: ["purchases.manage"],
  },
  tournaments: { read: TOURNAMENT_READ, write: ["tournaments.manage"] },
  tournament_group_slots: { read: TOURNAMENT_READ, write: ["tournaments.manage"] },
  tournament_teams: { read: TOURNAMENT_READ, write: ["tournaments.manage"] },
  tournament_registration_payments: { read: ["tournaments.manage", "finance.manage"], write: ["tournaments.manage"] },
  tournament_team_schedule_restrictions: { read: ["tournaments.manage"], write: ["tournaments.manage"] },
  tournament_groups: { read: ["tournaments.manage"], write: ["tournaments.manage"] },
  tournament_group_teams: { read: ["tournaments.manage"], write: ["tournaments.manage"] },
  tournament_matches: { read: TOURNAMENT_READ, write: ["tournaments.manage"] },
  tournament_entries: { read: TOURNAMENT_READ, write: ["tournaments.manage"] },
  tournament_match_players: { read: TOURNAMENT_READ, write: ["tournaments.manage"] },
  tournament_group_standings: { read: ["tournaments.manage"], write: ["tournaments.manage"] },
  tournament_playoffs: { read: ["tournaments.manage"], write: ["tournaments.manage"] },
  player_tournament_points: { read: ["tournaments.manage"], write: ["tournaments.manage"] },
  tournament_registration_notified: { read: ["tournaments.manage"], write: ["tournaments.manage"] },
  tournament_ranking_point_rules: {
    read: ["tournaments.manage", "users.manage"],
    write: ["users.manage"],
  },
  whatsapp_message_templates: {
    read: ["tournaments.manage", "sales.operate"],
    write: ["tournaments.manage", "sales.operate"],
  },
  class_professors: { read: CLASS_OCCUPANCY_READ, write: ["classes.manage"] },
  class_professor_rates: { read: CLASS_OCCUPANCY_READ, write: ["classes.manage"] },
  class_schedules: { read: CLASS_OCCUPANCY_READ, write: ["classes.manage"] },
  class_enrollments: { read: CLASS_OCCUPANCY_READ, write: ["classes.manage"] },
  class_sessions: {
    read: CLASS_OCCUPANCY_READ,
    write: ["classes.manage"],
    writeOnRead: ["courts.operate", "courts.reservations"],
  },
  class_session_players: {
    read: CLASS_OCCUPANCY_READ,
    write: ["classes.manage"],
    writeOnRead: ["courts.operate", "courts.reservations"],
  },
  class_charges: { read: ["classes.manage"], write: ["classes.manage"] },
  class_month_closures: { read: ["classes.manage"], write: ["classes.manage"] },
  court_fixed_bookings: {
    read: ["courts.reservations", "courts.operate"],
    write: ["courts.reservations", "courts.operate"],
  },
  court_fixed_booking_exceptions: {
    read: ["courts.reservations", "courts.operate"],
    write: ["courts.reservations", "courts.operate"],
  },
  court_reservation_runs: {
    read: ["courts.reservations"],
    write: ["courts.reservations"],
  },
  court_reservation_events: {
    read: ["courts.reservations"],
    write: ["courts.reservations"],
  },
  court_manual_expenses: { read: ["finance.manage"], write: ["finance.manage"] },
  signage_promotions: { read: ["signage.manage"], write: ["signage.manage"] },
  signage_playlists: { read: ["signage.manage"], write: ["signage.manage"] },
  signage_playlist_items: { read: ["signage.manage"], write: ["signage.manage"] },
  signage_screens: { read: ["signage.manage"], write: ["signage.manage"] },
  signage_schedules: { read: ["signage.manage"], write: ["signage.manage"] },
  signage_overrides: { read: ["signage.manage"], write: ["signage.manage"] },
};

export function tableCommandPermissions(
  rule: TableAccessRule,
  command: "select" | "insert" | "update" | "delete"
): { write: readonly Permission[]; read: readonly Permission[] } {
  if (command === "select") return { write: rule.read, read: [] };
  const write = rule[command] ?? rule.write;
  return { write, read: rule.writeOnRead ?? [] };
}

/** Misma regla que va a evaluar RLS: lectura alcanza para SELECT; la escritura incluye lectura. */
export function tableAllows(
  table: string,
  command: "select" | "insert" | "update" | "delete",
  access: EffectiveAccess
): boolean {
  const rule = TABLE_PERMISSIONS[table];
  if (!rule) return false;
  const needed = tableCommandPermissions(rule, command);
  if (command === "select") {
    return needed.write.some((permission) => allows(access, permission, "read"));
  }
  return (
    needed.write.some((permission) => allows(access, permission, "write")) ||
    needed.read.some((permission) => allows(access, permission, "read"))
  );
}
