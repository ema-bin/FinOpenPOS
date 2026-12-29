"use client";

import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2Icon, ShieldIcon } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  PERMISSIONS,
  permissionsByGroup,
  type AccessLevel,
  type Permission,
  type PermissionGrant,
} from "@/lib/auth/permissions";
import { NAV_GROUPS } from "@/components/admin-nav-config";
import { usePermissions } from "@/components/permissions-provider";
import { cn } from "@/lib/utils";

type Role = {
  id: number;
  name: string;
  is_system: boolean;
  description: string | null;
  user_count: number;
  permissions: PermissionGrant[];
};

type GrantChoice = AccessLevel | "none";

type RolesResponse = { actorRoleId: number | null; roles: Role[] };

async function fetchRoles(): Promise<RolesResponse> {
  const response = await fetch("/api/roles");
  const data = await response.json().catch(() => null);
  if (!response.ok) throw new Error(data?.error ?? "No se pudieron cargar los roles");
  return data;
}

const sameGrants = (a: readonly PermissionGrant[], b: readonly PermissionGrant[]) => {
  if (a.length !== b.length) return false;
  return a.every((grant) =>
    b.some((other) => other.permission === grant.permission && other.access === grant.access)
  );
};

function choiceOf(grants: readonly PermissionGrant[], permission: Permission): GrantChoice {
  return grants.find((grant) => grant.permission === permission)?.access ?? "none";
}

/** Las secciones de permisos se llaman igual que las del menú, así comparten ícono. */
const GROUP_ICONS = new Map(NAV_GROUPS.map((group) => [group.label, group.icon]));

const CHOICE_STYLES: Record<GrantChoice, string> = {
  none: "bg-background text-foreground shadow-sm",
  read: "bg-sky-600 text-white shadow-sm",
  write: "bg-emerald-700 text-white shadow-sm",
};

function AccessPicker({
  permission,
  value,
  disabled,
  onChange,
}: {
  permission: Permission;
  value: GrantChoice;
  disabled: boolean;
  onChange: (choice: GrantChoice) => void;
}) {
  const meta = PERMISSIONS[permission];
  const writeOnly = meta.mode === "write";
  const options: Array<{ value: GrantChoice; label: string }> = [
    { value: "none", label: "Sin acceso" },
    // Un rol viejo puede tener lectura guardada en un permiso de solo escritura: se muestra igual.
    ...(!writeOnly || value === "read" ? [{ value: "read" as const, label: "Lectura" }] : []),
    { value: "write", label: writeOnly ? "Permitido" : "Escritura" },
  ];

  return (
    <div
      role="group"
      aria-label={meta.label}
      className="inline-flex shrink-0 self-start rounded-md bg-muted p-0.5 sm:self-auto"
    >
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          aria-pressed={value === option.value}
          disabled={disabled}
          onClick={() => onChange(option.value)}
          className={cn(
            "whitespace-nowrap rounded px-2.5 py-1 text-xs font-medium transition-colors",
            "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
            "disabled:cursor-not-allowed disabled:opacity-60",
            value === option.value
              ? CHOICE_STYLES[option.value]
              : "text-muted-foreground enabled:hover:text-foreground"
          )}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

export default function RolesPage() {
  const queryClient = useQueryClient();
  const { can, loading: permsLoading } = usePermissions();
  const canWrite = !permsLoading && can("users.manage");
  const { data, isLoading, isError, error } = useQuery({
    queryKey: ["roles-access"],
    queryFn: fetchRoles,
  });

  const [selectedId, setSelectedId] = useState<number | "new" | null>(null);
  const [name, setName] = useState("");
  const [permissions, setPermissions] = useState<PermissionGrant[]>([]);

  const selected = data?.roles.find((role) => role.id === selectedId) ?? null;
  const isNew = selectedId === "new";
  const groups = useMemo(() => permissionsByGroup(), []);

  const loadRole = (role: Role) => {
    setSelectedId(role.id);
    setName(role.name);
    setPermissions(role.is_system ? [] : [...role.permissions]);
  };

  const startNew = () => {
    setSelectedId("new");
    setName("");
    setPermissions([]);
  };

  const dirty = isNew
    ? name.trim().length > 0 || permissions.length > 0
    : selected != null &&
      (name.trim() !== selected.name ||
        (!selected.is_system && !sameGrants(permissions, selected.permissions)));

  const save = useMutation({
    mutationFn: async () => {
      const payload = selected?.is_system
        ? { name }
        : { name, permissions };
      const response = await fetch(isNew ? "/api/roles" : `/api/roles/${selectedId}`, {
        method: isNew ? "POST" : "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const body = await response.json().catch(() => null);
      if (!response.ok) throw new Error(body?.error ?? "No se pudo guardar el rol");
      return body as { id: number };
    },
    onSuccess: (saved) => {
      queryClient.invalidateQueries({ queryKey: ["roles-access"] });
      queryClient.invalidateQueries({ queryKey: ["users-access"] });
      setSelectedId(saved.id);
      toast.success(isNew ? "Rol creado" : "Rol guardado");
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const remove = useMutation({
    mutationFn: async (id: number) => {
      const response = await fetch(`/api/roles/${id}`, { method: "DELETE" });
      if (response.status === 204) return;
      const body = await response.json().catch(() => null);
      throw new Error(body?.error ?? "No se pudo eliminar el rol");
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["roles-access"] });
      setSelectedId(null);
      toast.success("Rol eliminado");
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const setChoice = (permission: Permission, choice: GrantChoice) => {
    setPermissions((current) => {
      const rest = current.filter((grant) => grant.permission !== permission);
      if (choice === "none") return rest;
      return [...rest, { permission, access: choice }];
    });
  };

  if (isLoading) {
    return (
      <div className="flex justify-center py-16">
        <Loader2Icon className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (isError || !data) {
    return (
      <p className="py-8 text-center text-muted-foreground">
        {error instanceof Error ? error.message : "No se pudieron cargar los roles."}
      </p>
    );
  }

  const deleteBlocked = !selected || selected.is_system || selected.user_count > 0;

  return (
    <div className="grid gap-6 lg:grid-cols-[260px_1fr]">
      <Card>
        <CardHeader>
          <CardTitle>Roles</CardTitle>
          <CardDescription>Cada usuario tiene uno solo.</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-2">
          {data.roles.map((role) => (
            <Button
              key={role.id}
              type="button"
              variant={selectedId === role.id ? "secondary" : "ghost"}
              className="justify-between"
              onClick={() => loadRole(role)}
            >
              <span>{role.name}</span>
              <span className="text-xs text-muted-foreground">{role.user_count}</span>
            </Button>
          ))}
          {canWrite ? (
            <Button type="button" variant={isNew ? "secondary" : "outline"} onClick={startNew}>
              Nuevo rol
            </Button>
          ) : null}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{isNew ? "Nuevo rol" : selected ? selected.name : "Elegí un rol"}</CardTitle>
          <CardDescription>
            En cada sección se puede dar solo lectura o también escritura. La escritura incluye
            ver la sección. El rol Admin tiene siempre todos y no se puede borrar.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {selectedId == null ? (
            <p className="text-sm text-muted-foreground">Elegí un rol de la lista o creá uno nuevo.</p>
          ) : (
            <form
              className="flex flex-col gap-6"
              onSubmit={(e) => {
                e.preventDefault();
                save.mutate();
              }}
            >
              <div className="grid max-w-sm gap-2">
                <Label htmlFor="role-name">Nombre</Label>
                <Input
                  id="role-name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  disabled={!canWrite}
                  maxLength={60}
                  required
                />
              </div>

              {selected?.is_system ? (
                <p className="text-sm text-muted-foreground">
                  Este rol tiene acceso total, incluidos los permisos que se agreguen más adelante.
                </p>
              ) : (
                <div className="gap-4 xl:columns-2">
                  {groups.map((group) => {
                    const Icon = GROUP_ICONS.get(group.group) ?? ShieldIcon;
                    const total = group.permissions.length;
                    const active = group.permissions.filter(
                      (permission) => choiceOf(permissions, permission) !== "none"
                    ).length;
                    return (
                      <section
                        key={group.group}
                        aria-label={group.group}
                        className="mb-4 break-inside-avoid overflow-hidden rounded-lg border bg-card shadow-sm"
                      >
                        <div className="flex items-center gap-3 border-b bg-muted/50 px-4 py-3">
                          <span
                            className={cn(
                              "flex h-8 w-8 shrink-0 items-center justify-center rounded-md transition-colors",
                              active > 0 ? "bg-primary/10 text-primary" : "bg-muted text-muted-foreground"
                            )}
                          >
                            <Icon className="h-4 w-4" />
                          </span>
                          <h3 className="flex-1 font-semibold">{group.group}</h3>
                          <span
                            className={cn(
                              "rounded-full px-2 py-0.5 text-xs font-medium tabular-nums",
                              active > 0 ? "bg-primary/10 text-primary" : "bg-muted text-muted-foreground"
                            )}
                            title={`${active} de ${total} permisos activos`}
                          >
                            {active}/{total}
                          </span>
                        </div>
                        <div className="divide-y">
                          {group.permissions.map((permission) => (
                            <div
                              key={permission}
                              className="flex flex-col gap-2 px-4 py-2.5 sm:flex-row sm:items-center sm:justify-between"
                            >
                              <span className="text-sm">{PERMISSIONS[permission].label}</span>
                              <AccessPicker
                                permission={permission}
                                value={choiceOf(permissions, permission)}
                                disabled={!canWrite}
                                onChange={(choice) => setChoice(permission, choice)}
                              />
                            </div>
                          ))}
                        </div>
                      </section>
                    );
                  })}
                </div>
              )}

              {canWrite ? (
              <div className="flex flex-wrap gap-2">
                <Button type="submit" disabled={!dirty || save.isPending || !name.trim()}>
                  {save.isPending ? <Loader2Icon className="mr-2 h-4 w-4 animate-spin" /> : null}
                  {isNew ? "Crear rol" : "Guardar cambios"}
                </Button>
                {!isNew ? (
                  <Button
                    type="button"
                    variant="outline"
                    className="text-destructive hover:text-destructive"
                    disabled={deleteBlocked || remove.isPending}
                    title={
                      selected?.is_system
                        ? "El rol Admin no se puede eliminar"
                        : selected && selected.user_count > 0
                          ? "Hay usuarios con este rol"
                          : "Eliminar rol"
                    }
                    onClick={() => {
                      if (!selected) return;
                      if (!window.confirm(`¿Eliminar el rol "${selected.name}"?`)) return;
                      remove.mutate(selected.id);
                    }}
                  >
                    Eliminar
                  </Button>
                ) : null}
              </div>
              ) : null}
            </form>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
