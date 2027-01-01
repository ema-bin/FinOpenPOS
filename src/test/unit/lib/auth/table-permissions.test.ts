import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { CLUB_SCOPED_TABLES } from "@/lib/clubs/club-tables";
import { resolveEffectiveAccess, type Permission } from "@/lib/auth/permissions";
import {
  SERVICE_ROLE_TABLES,
  TABLE_PERMISSIONS,
  tableAllows,
} from "@/lib/auth/table-permissions";

const SQL = fs.readFileSync(path.resolve(__dirname, "../../../../../scripts/add-role-rls.sql"), "utf8");

function grants(permissions: readonly Permission[], isSystem = false) {
  return resolveEffectiveAccess({
    is_system: isSystem,
    grants: permissions.map((permission) => ({ permission, access: "write" })),
  });
}

const CAJERO = grants([
  "dashboard.view",
  "courts.operate",
  "tournaments.manage",
  "sales.operate",
  "sales.cancel_discount",
  "sales.reports",
]);
const ADMIN_CANCHAS = grants([
  "dashboard.view",
  "courts.operate",
  "courts.reservations",
  "courts.pricing",
  "tournaments.manage",
]);
const ADMIN = grants([], true);

describe("table permissions", () => {
  it("cubre todas las tablas de complejo salvo roles", () => {
    const covered = new Set([...Object.keys(TABLE_PERMISSIONS), ...SERVICE_ROLE_TABLES, "roles", "user_roles"]);
    const missing = Array.from(CLUB_SCOPED_TABLES).filter((table) => !covered.has(table));
    expect(missing).toEqual([]);
  });

  it("el script de RLS nombra cada tabla del mapa", () => {
    for (const table of Object.keys(TABLE_PERMISSIONS)) {
      expect(SQL).toContain(`('${table}',`);
    }
    for (const table of SERVICE_ROLE_TABLES) {
      expect(SQL).toContain(`'${table}'`);
    }
  });

  it("el cajero lee ventas y no edita productos", () => {
    expect(tableAllows("orders", "select", CAJERO)).toBe(true);
    expect(tableAllows("products", "select", CAJERO)).toBe(true);
    expect(tableAllows("payment_methods", "select", CAJERO)).toBe(true);
    expect(tableAllows("players", "insert", CAJERO)).toBe(true);
    expect(tableAllows("products", "insert", CAJERO)).toBe(false);
    expect(tableAllows("purchases", "select", CAJERO)).toBe(false);
    expect(tableAllows("class_sessions", "insert", CAJERO)).toBe(true);
  });

  it("admin canchas no lee ventas y sí opera turnos", () => {
    expect(tableAllows("orders", "select", ADMIN_CANCHAS)).toBe(false);
    expect(tableAllows("court_slots", "update", ADMIN_CANCHAS)).toBe(true);
    expect(tableAllows("court_fixed_bookings", "update", ADMIN_CANCHAS)).toBe(true);
    expect(tableAllows("products", "select", ADMIN_CANCHAS)).toBe(false);
  });

  it("el admin de sistema opera cualquier tabla mapeada", () => {
    expect(tableAllows("orders", "delete", ADMIN)).toBe(true);
    expect(tableAllows("signage_screens", "insert", ADMIN)).toBe(true);
  });
});
