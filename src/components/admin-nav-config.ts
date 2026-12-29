import {
  BookOpenIcon,
  BoxesIcon,
  Building2Icon,
  CalendarCheckIcon,
  CalendarIcon,
  CalendarRangeIcon,
  GraduationCapIcon,
  KeyRoundIcon,
  LayoutDashboardIcon,
  MegaphoneIcon,
  MessageCircleIcon,
  MonitorIcon,
  PackageIcon,
  ReceiptIcon,
  ScaleIcon,
  SettingsIcon,
  ShieldIcon,
  ShoppingCartIcon,
  TicketIcon,
  TrophyIcon,
  TruckIcon,
  UsersIcon,
  WalletIcon,
  type LucideIcon,
} from "lucide-react";
import type { Permission } from "@/lib/auth/permissions";
import type { PlatformScope } from "@/lib/clubs/session-club";
import { TUTORIALS } from "@/components/tutorials/registry";

export type NavModule = "reservations" | "classes" | "tournaments" | "packs" | "buffet";

export type NavItem = {
  href: string;
  label: string;
  icon: LucideIcon;
  permission?: Permission | readonly Permission[];
  /** Visible para cualquier usuario logueado, sin permiso extra. */
  authenticated?: boolean;
  module?: NavModule;
  /** Visible solo con la cartelería habilitada en el entorno. */
  signage?: boolean;
  /** full: ve complejos. whatsapp: solo el número central. */
  platform?: PlatformScope;
};

export type NavGroup = {
  id: string;
  label: string;
  icon: LucideIcon;
  collapsible?: boolean;
  items: NavItem[];
};

export const NAV_GROUPS: readonly NavGroup[] = [
  {
    id: "home",
    label: "Inicio",
    icon: LayoutDashboardIcon,
    items: [{ href: "/admin", label: "Dashboard", icon: LayoutDashboardIcon, permission: "dashboard.view" }],
  },
  {
    id: "courts",
    label: "Canchas",
    icon: CalendarIcon,
    items: [
      { href: "/admin/court-slots", label: "Turnos", icon: CalendarIcon, permission: "courts.operate" },
      { href: "/admin/reservations", label: "Reservas", icon: CalendarRangeIcon, permission: "courts.reservations", module: "reservations" },
      { href: "/admin/slot-packs", label: "Packs", icon: TicketIcon, permission: ["packs.define", "packs.sell", "packs.credits"], module: "packs" },
      { href: "/admin/court-balance", label: "Balance de canchas", icon: WalletIcon, permission: "finance.manage" },
    ],
  },
  {
    id: "buffet",
    label: "Cantina",
    icon: ShoppingCartIcon,
    items: [
      { href: "/admin/orders", label: "Ventas", icon: ShoppingCartIcon, permission: "sales.operate", module: "buffet" },
      { href: "/admin/purchases", label: "Compras", icon: PackageIcon, permission: "purchases.manage", module: "buffet" },
      { href: "/admin/products", label: "Productos", icon: BoxesIcon, permission: "products.manage", module: "buffet" },
      { href: "/admin/suppliers", label: "Proveedores", icon: TruckIcon, permission: "purchases.manage", module: "buffet" },
      { href: "/admin/daily-sales-closure", label: "Cierre de caja", icon: ReceiptIcon, permission: "closures.daily", module: "buffet" },
      { href: "/admin/monthly-sales-closure", label: "Cierre mensual", icon: CalendarCheckIcon, permission: "closures.monthly", module: "buffet" },
      { href: "/admin/balance", label: "Balance", icon: ScaleIcon, permission: "balance.manage" },
    ],
  },
  {
    id: "classes",
    label: "Clases",
    icon: GraduationCapIcon,
    items: [{ href: "/admin/classes", label: "Clases", icon: GraduationCapIcon, permission: "classes.manage", module: "classes" }],
  },
  {
    id: "tournaments",
    label: "Torneos",
    icon: TrophyIcon,
    items: [{ href: "/admin/tournaments", label: "Torneos", icon: TrophyIcon, permission: "tournaments.manage", module: "tournaments" }],
  },
  {
    id: "players",
    label: "Clientes",
    icon: UsersIcon,
    items: [{ href: "/admin/players", label: "Clientes", icon: UsersIcon, permission: "players.manage" }],
  },
  {
    id: "admin",
    label: "Administración",
    icon: SettingsIcon,
    items: [
      { href: "/admin/users", label: "Usuarios", icon: ShieldIcon, permission: "users.manage" },
      { href: "/admin/roles", label: "Roles", icon: KeyRoundIcon, permission: "users.manage" },
      { href: "/admin/club", label: "Configuración", icon: SettingsIcon, permission: "users.manage" },
      { href: "/admin/signage", label: "Cartelería", icon: MonitorIcon, permission: "signage.manage", signage: true },
      { href: "/admin/advertisements", label: "Publicidades", icon: MegaphoneIcon, permission: "advertisements.manage" },
    ],
  },
  {
    id: "tutorials",
    label: "Tutoriales",
    icon: BookOpenIcon,
    collapsible: true,
    items: TUTORIALS.map((tutorial) => ({
      href: `/admin/tutorials/${tutorial.slug}`,
      label: tutorial.navLabel,
      icon: BookOpenIcon,
      authenticated: true,
    })),
  },
  {
    id: "platform",
    label: "PadelCentral",
    icon: Building2Icon,
    items: [
      { href: "/admin/platform", label: "Complejos", icon: Building2Icon, permission: "dashboard.view", platform: "full" },
      { href: "/admin/platform", label: "WhatsApp", icon: MessageCircleIcon, permission: "dashboard.view", platform: "whatsapp" },
    ],
  },
];

export type NavContext = {
  /** null mientras cargan los permisos: se muestra todo y el servidor igual protege cada página. */
  canRead: ((permission: Permission) => boolean) | null;
  moduleOn: (module: NavModule) => boolean;
  signageOn: boolean;
  platformScope: PlatformScope | null;
};

function allowed(item: NavItem, context: NavContext): boolean {
  if (context.platformScope === "whatsapp" && item.platform !== "whatsapp") return false;
  if (item.platform && item.platform !== context.platformScope) return false;
  if (item.signage && !context.signageOn) return false;
  if (item.module && !context.moduleOn(item.module)) return false;
  if (item.authenticated) return true;
  if (item.platform || !context.canRead) return true;
  const required =
    typeof item.permission === "string" ? [item.permission] : (item.permission ?? []);
  return required.some((permission) => context.canRead!(permission));
}

/** Grupos con lo que este usuario puede abrir. Un grupo sin opciones no se muestra. */
export function visibleNav(groups: readonly NavGroup[], context: NavContext): NavGroup[] {
  return groups
    .map((group) => ({ ...group, items: group.items.filter((item) => allowed(item, context)) }))
    .filter((group) => group.items.length > 0);
}

function matches(pathname: string, href: string): boolean {
  if (href === "/admin") return pathname === "/admin";
  return pathname === href || pathname.startsWith(`${href}/`);
}

/** La opción más específica que corresponde a la página abierta. */
export function activeHref(groups: readonly NavGroup[], pathname: string): string | null {
  const hrefs = groups.flatMap((group) => group.items.map((item) => item.href));
  return hrefs.filter((href) => matches(pathname, href)).sort((a, b) => b.length - a.length)[0] ?? null;
}
