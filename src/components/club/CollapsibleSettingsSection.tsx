"use client";

import { useId, useState, type ReactNode } from "react";
import { ChevronDownIcon } from "lucide-react";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { cn } from "@/lib/utils";

/**
 * Sección de configuración colapsable: cerrada muestra solo el título y un
 * resumen del estado actual, así la página no queda toda desplegada.
 */
export function CollapsibleSettingsSection({
  title,
  description,
  summary,
  defaultOpen = false,
  children,
}: {
  title: string;
  description?: string;
  summary?: string;
  defaultOpen?: boolean;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);
  const contentId = useId();

  return (
    <Card>
      <CardHeader className="p-4 sm:p-6">
        <button
          type="button"
          aria-expanded={open}
          aria-controls={contentId}
          onClick={() => setOpen((current) => !current)}
          className="flex w-full items-start justify-between gap-4 text-left"
        >
          <span className="min-w-0 space-y-1.5">
            <span className="block font-semibold leading-none tracking-tight">{title}</span>
            {description ? (
              <span className="block text-sm text-muted-foreground">{description}</span>
            ) : null}
          </span>
          <span className="flex shrink-0 items-center gap-1.5 pt-0.5 text-xs text-muted-foreground">
            {summary ? <span className="hidden sm:inline">{summary}</span> : null}
            <ChevronDownIcon className={cn("h-4 w-4 transition-transform", open && "rotate-180")} />
          </span>
        </button>
      </CardHeader>
      {open ? (
        <CardContent id={contentId} className="space-y-4 p-4 pt-0 sm:p-6 sm:pt-0">
          {children}
        </CardContent>
      ) : null}
    </Card>
  );
}
