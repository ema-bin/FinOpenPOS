"use client";

import { createContext, useContext, useEffect, useMemo, useState } from "react";
import {
  allows,
  EMPTY_ACCESS,
  type EffectiveAccess,
  type Permission,
} from "@/lib/auth/permissions";
import type { PlatformScope } from "@/lib/clubs/session-club";

type SessionPayload = {
  displayName?: string;
  access?: EffectiveAccess;
  platformScope?: PlatformScope | null;
};

type PermissionsValue = {
  /** Todavía no se leyó la sesión: la UI muestra todo y el middleware ya bloquea la navegación. */
  loading: boolean;
  displayName: string;
  /** Escritura. Incluye la lectura. */
  can: (permission: Permission) => boolean;
  /** Lectura. La escritura también cuenta. */
  canRead: (permission: Permission) => boolean;
  /** full administra complejos. whatsapp solo ve el número central. */
  isPlatform: boolean;
  platformScope: PlatformScope | null;
};

const PermissionsContext = createContext<PermissionsValue>({
  loading: true,
  displayName: "",
  can: () => false,
  canRead: () => false,
  isPlatform: false,
  platformScope: null,
});

export function PermissionsProvider({ children }: { children: React.ReactNode }) {
  const [access, setAccess] = useState<EffectiveAccess>(EMPTY_ACCESS);
  const [platformScope, setPlatformScope] = useState<PlatformScope | null>(null);
  const [displayName, setDisplayName] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;

    fetch("/api/admin/session", { credentials: "include", cache: "no-store" })
      .then(async (response) => {
        if (!response.ok) return null;
        return (await response.json()) as SessionPayload;
      })
      .then((payload) => {
        if (!active) return;
        setDisplayName(payload?.displayName ?? "");
        setPlatformScope(payload?.platformScope ?? null);
        setAccess(payload?.access ?? EMPTY_ACCESS);
        setLoading(false);
      })
      .catch(() => {
        if (!active) return;
        setAccess(EMPTY_ACCESS);
        setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const value = useMemo<PermissionsValue>(
    () => ({
      loading,
      displayName,
      can: (permission) => allows(access, permission, "write"),
      canRead: (permission) => allows(access, permission, "read"),
      isPlatform: platformScope != null,
      platformScope,
    }),
    [access, displayName, platformScope, loading]
  );

  return <PermissionsContext.Provider value={value}>{children}</PermissionsContext.Provider>;
}

export function usePermissions() {
  return useContext(PermissionsContext);
}
