"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import Image from "next/image";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
} from "@/components/ui/dropdown-menu";

import { MenuIcon, PanelLeftCloseIcon, PanelLeftOpenIcon, XIcon } from "lucide-react";
import { logout } from "@/app/login/actions";
import { createClient } from "@/lib/supabase/client";
import { usePermissions } from "@/components/permissions-provider";
import { ChangePasswordDialog } from "@/components/change-password-dialog";
import { isCourtReservationsEnabledClient } from "@/lib/court-reservations-flag";
import { isDigitalSignageEnabledClient } from "@/lib/signage-flag";
import { CLUB_LOGO_SRC } from "@/lib/clubs/logo";
import { moduleOn, useClubBrand } from "@/components/club/use-club-modules";
import { AdminNav } from "@/components/admin-nav";
import { activeHref, NAV_GROUPS, visibleNav, type NavModule } from "@/components/admin-nav-config";
import { cn } from "@/lib/utils";

const COLLAPSED_KEY = "pcp.sidebar.collapsed";

const MODULE_FLAG = {
  reservations: "module_reservations",
  classes: "module_classes",
  tournaments: "module_tournaments",
  packs: "module_packs",
  buffet: "module_buffet",
} as const satisfies Record<NavModule, string>;

const pageNames: { [key: string]: string } = {
  "/admin": "Dashboard",
  "/admin/players": "Clientes",
  "/admin/products": "Productos",
  "/admin/product-categories": "Categorias de Productos",
  "/admin/orders": "Cuentas abiertas",
  "/admin/orders/[id]": "Cuenta",
  "/admin/quick-sale": "Venta rápida",
  "/admin/purchases": "Compras",
  "/admin/purchases-history": "Compras", // Redirigir a compras
  "/admin/suppliers": "Proveedores",
  "/admin/court-slots": "Turnos de canchas",
  "/admin/court-balance": "Balance de canchas",
  "/admin/reservations": "Reservas",
  "/admin/slot-packs": "Packs de turnos",
  "/admin/classes": "Clases",
  "/admin/platform": "Complejos",
  "/admin/tournaments": "Torneos",
  "/admin/tournaments/[id]": "Torneo",
  "/admin/advertisements": "Publicidades",
  "/admin/signage": "Cartelería",
  "/admin/balance": "Balance",
  "/admin/daily-sales-closure": "Cierre de caja",
  "/admin/monthly-sales-closure": "Cierre mensual",
  "/admin/users": "Usuarios",
  "/admin/roles": "Roles",
  "/admin/club": "Configuración",
  "/admin/whatsapp": "WhatsApp",
  "/admin/plan": "Mi plan",
};

export function AdminLayout({ children }: { children: React.ReactNode }) {
  const [mounted, setMounted] = useState(false);
  const [pathname, setPathname] = useState<string>("");
  const [userName, setUserName] = useState<string>("");
  const [changePasswordOpen, setChangePasswordOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);

  // Usar usePathname normalmente - Next.js debería manejarlo
  const currentPathname = usePathname();
  const { canRead, platformScope, loading: permsLoading } = usePermissions();
  const { data: clubBrand } = useClubBrand();
  const groups = visibleNav(NAV_GROUPS, {
    canRead: permsLoading ? null : canRead,
    moduleOn: (module) =>
      moduleOn(clubBrand, MODULE_FLAG[module]) &&
      (module !== "reservations" || isCourtReservationsEnabledClient()),
    signageOn: isDigitalSignageEnabledClient(),
    platformScope,
  });
  const active = mounted && pathname ? activeHref(groups, pathname) : null;

  useEffect(() => {
    try {
      setCollapsed(window.localStorage.getItem(COLLAPSED_KEY) === "1");
    } catch {
      // Sin almacenamiento la barra arranca abierta.
    }
  }, []);

  function toggleCollapsed() {
    setCollapsed((current) => {
      try {
        window.localStorage.setItem(COLLAPSED_KEY, current ? "0" : "1");
      } catch {
        // Sin almacenamiento no se recuerda el ancho.
      }
      return !current;
    });
  }

  useEffect(() => {
    setMounted(true);
    setPathname(currentPathname);
    setMenuOpen(false);
    
    // Obtener el usuario logueado
    const supabase = createClient();
    supabase.auth.getUser().then(({ data: { user } }) => {
      if (user) {
        // Usar el email como nombre si no hay nombre completo
        const name = user.user_metadata?.full_name || 
                     user.user_metadata?.name || 
                     user.email?.split('@')[0] || 
                     user.email || 
                     'Usuario';
        setUserName(name);
      }
    });
  }, [currentPathname]);

  useEffect(() => {
    const root = document.documentElement;
    if (!clubBrand) return;
    root.style.setProperty("--primary", clubBrand.primary_color);
    root.style.setProperty("--ring", clubBrand.primary_color);
    root.style.setProperty("--accent", clubBrand.accent_color);
    root.style.setProperty("--primary-foreground", clubBrand.on_primary_color);
  }, [clubBrand]);

  // elegir el key más específico que matchee el pathname
  const effectiveKey = mounted && pathname
    ? Object.keys(pageNames)
        .filter((k) => pathname.startsWith(k))
        .sort((a, b) => b.length - a.length)[0] ?? pathname
    : "";

  const title = mounted && pathname ? (pageNames[effectiveKey] ?? "") : "";

  return (
    <div className="flex min-h-screen w-full flex-col bg-muted/40">
      {/* Header */}
      <header className="sticky top-0 z-30 border-b bg-background">
        <div className="flex h-14 items-center gap-4 px-4">
          <Link
            href="/admin"
            className="flex items-center gap-2 text-lg font-semibold"
          >
            <div className="relative h-10 w-10 flex-shrink-0">
              <img
                src={CLUB_LOGO_SRC}
                alt={clubBrand?.short_name ?? "Logo"}
                className="h-10 w-10 object-contain"
              />
            </div>
            {clubBrand?.short_name ? (
              <span className="max-w-[9rem] truncate text-sm font-semibold">{clubBrand.short_name}</span>
            ) : null}
          </Link>
          <h1 className="text-xl font-bold max-md:min-w-0 max-md:truncate">{title}</h1>

          <div className="ml-auto flex items-center gap-3">
            {clubBrand?.plan_notice ? (
              <Link
                href="/admin/plan"
                className="max-w-[16rem] truncate rounded-full border px-2.5 py-1 text-xs text-muted-foreground"
                title={clubBrand.plan_notice}
              >
                {clubBrand.plan_notice}
              </Link>
            ) : null}
            {clubBrand?.trial_label ? (
              <Link
                href="/admin/plan"
                className="rounded-full border px-2.5 py-1 text-xs font-medium text-foreground"
              >
                {clubBrand.trial_label}
              </Link>
            ) : null}
            <span className="hidden text-sm font-medium text-muted-foreground md:inline">
              {mounted && userName ? userName : 'Cargando...'}
            </span>
          </div>

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="outline"
                size="icon"
                className="overflow-hidden rounded-full"
              >
                <Image
                  src="/placeholder-user.jpg"
                  width={36}
                  height={36}
                  alt="Avatar"
                  className="overflow-hidden rounded-full"
                />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onSelect={() => setChangePasswordOpen(true)}>
                Cambiar contraseña
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => logout()}>Logout</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>

        <ChangePasswordDialog open={changePasswordOpen} onOpenChange={setChangePasswordOpen} />

        <div className="flex h-12 items-center border-t bg-muted/40 px-4 md:hidden">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="gap-2"
            onClick={() => setMenuOpen((open) => !open)}
          >
            {menuOpen ? <XIcon className="h-4 w-4" /> : <MenuIcon className="h-4 w-4" />}
            Menú
          </Button>
        </div>
        {menuOpen && (
          <div className="max-h-[calc(100vh-6.5rem)] overflow-y-auto border-t bg-background md:hidden">
            <AdminNav groups={groups} active={active} variant="mobile" />
          </div>
        )}
      </header>

      <div className="flex flex-1">
        <aside
          className={cn(
            "sticky top-14 hidden h-[calc(100vh-3.5rem)] shrink-0 flex-col border-r bg-background md:flex",
            collapsed ? "w-16" : "w-60",
          )}
        >
          <div className="flex-1 overflow-y-auto">
            <AdminNav groups={groups} active={active} collapsed={collapsed} variant="sidebar" />
          </div>
          <div className={cn("border-t p-2", collapsed && "flex justify-center")}>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className={cn("w-full justify-start gap-2 text-muted-foreground", collapsed && "w-auto justify-center px-2")}
              onClick={toggleCollapsed}
              title={collapsed ? "Mostrar el menú" : "Achicar el menú"}
              aria-label={collapsed ? "Mostrar el menú" : "Achicar el menú"}
            >
              {collapsed ? <PanelLeftOpenIcon className="h-4 w-4" /> : <PanelLeftCloseIcon className="h-4 w-4" />}
              {collapsed ? null : "Achicar"}
            </Button>
          </div>
        </aside>

        <div className="flex min-w-0 flex-1 flex-col sm:gap-4 sm:py-4">
          <main className="flex-1 p-2 sm:px-4 sm:py-0">{children}</main>
        </div>
      </div>
    </div>
  );
}
