"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ChevronDownIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import type { NavGroup } from "@/components/admin-nav-config";

const OPEN_KEY = "pcp.nav.open";

function readOpen(): string[] {
  try {
    const stored = JSON.parse(window.localStorage.getItem(OPEN_KEY) ?? "[]");
    return Array.isArray(stored) ? stored.filter((id) => typeof id === "string") : [];
  } catch {
    return [];
  }
}

export function AdminNav({
  groups,
  active,
  collapsed = false,
  variant,
}: {
  groups: NavGroup[];
  active: string | null;
  collapsed?: boolean;
  variant: "sidebar" | "mobile";
}) {
  const [open, setOpen] = useState<string[]>([]);
  const activeGroup = groups.find((group) => group.items.some((item) => item.href === active))?.id ?? null;

  useEffect(() => setOpen(readOpen()), []);
  useEffect(() => {
    if (!activeGroup) return;
    setOpen((current) => (current.includes(activeGroup) ? current : [...current, activeGroup]));
  }, [activeGroup]);

  function toggle(id: string) {
    setOpen((current) => {
      const next = current.includes(id) ? current.filter((value) => value !== id) : [...current, id];
      try {
        window.localStorage.setItem(OPEN_KEY, JSON.stringify(next));
      } catch {
        // Sin almacenamiento el menú igual funciona; solo no recuerda los grupos abiertos.
      }
      return next;
    });
  }

  const mobile = variant === "mobile";
  const linkClass = (selected: boolean) =>
    cn(
      "flex items-center gap-3 rounded-md font-medium transition-colors",
      mobile ? "px-3 py-3 text-base" : "px-3 py-2 text-sm",
      collapsed && "justify-center px-0",
      selected
        ? "bg-primary/10 text-foreground"
        : "text-muted-foreground hover:bg-muted hover:text-foreground",
    );
  const iconClass = mobile ? "h-5 w-5 shrink-0" : "h-4 w-4 shrink-0";

  if (collapsed) {
    return (
      <nav className="flex flex-col gap-1 px-2 py-3">
        {groups.map((group, index) => (
          <div key={group.id} className={cn("flex flex-col gap-1", index > 0 && "border-t pt-1")}>
            {group.items.map((item) => {
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  title={`${group.label} · ${item.label}`}
                  aria-label={item.label}
                  className={cn(linkClass(item.href === active), "h-9")}
                >
                  <Icon className={iconClass} />
                </Link>
              );
            })}
          </div>
        ))}
      </nav>
    );
  }

  return (
    <nav className="flex flex-col gap-1 px-2 py-3">
      {groups.map((group) => {
        if (group.items.length === 1 && !group.collapsible) {
          const item = group.items[0];
          const Icon = item.icon;
          return (
            <Link key={group.id} href={item.href} className={linkClass(item.href === active)}>
              <Icon className={iconClass} />
              <span className="truncate">{item.label}</span>
            </Link>
          );
        }
        const expanded = open.includes(group.id);
        const GroupIcon = group.icon;
        return (
          <div key={group.id}>
            <button
              type="button"
              aria-expanded={expanded}
              onClick={() => toggle(group.id)}
              className={cn(
                linkClass(false),
                "w-full",
                group.id === activeGroup && "text-foreground",
              )}
            >
              <GroupIcon className={iconClass} />
              <span className="flex-1 truncate text-left">{group.label}</span>
              <ChevronDownIcon className={cn("h-4 w-4 shrink-0 transition-transform", expanded && "rotate-180")} />
            </button>
            {expanded ? (
              <div className="ml-4 flex flex-col gap-0.5 border-l pl-2 pt-0.5">
                {group.items.map((item) => {
                  const Icon = item.icon;
                  return (
                    <Link key={item.href} href={item.href} className={linkClass(item.href === active)}>
                      <Icon className={iconClass} />
                      <span className="truncate">{item.label}</span>
                    </Link>
                  );
                })}
              </div>
            ) : null}
          </div>
        );
      })}
    </nav>
  );
}
