"use client";

import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2Icon } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { usePermissions } from "@/components/permissions-provider";

type PublicAccount = {
  id: number;
  clubId: number;
  phoneNumberId: string;
  wabaId: string | null;
  displayPhoneNumber: string | null;
  status: string;
  isTestMode: boolean;
  hasCredentials: boolean;
};

type TemplateRow = {
  id: string;
  name: string;
  language: string;
  status: string;
  category: string;
};

async function readJson(response: Response, fallback: string) {
  const body = await response.json().catch(() => null);
  if (!response.ok) {
    const error = new Error(body?.error ?? fallback) as Error & {
      code?: string;
      hint?: string;
      meta?: unknown;
    };
    error.code = body?.code;
    error.hint = body?.hint;
    error.meta = body?.meta;
    throw error;
  }
  return body;
}

export function WhatsAppIntegration() {
  const queryClient = useQueryClient();
  const { can, loading } = usePermissions();
  const canWrite = !loading && can("whatsapp.manage");

  const [to, setTo] = useState("");
  const [mode, setMode] = useState<"text" | "template">("text");
  const [text, setText] = useState("Hola, mensaje de prueba desde PadelCentral.");
  const [templateName, setTemplateName] = useState("hello_world");
  const [languageCode, setLanguageCode] = useState("en_US");
  const [bodyParameters, setBodyParameters] = useState("");
  const [lastSend, setLastSend] = useState<unknown>(null);

  const [newName, setNewName] = useState("pc_prueba_utilidad");
  const [newLanguage, setNewLanguage] = useState("es");
  const [newCategory, setNewCategory] = useState<"UTILITY" | "MARKETING" | "AUTHENTICATION">(
    "UTILITY"
  );
  const [newBody, setNewBody] = useState("Hola {{1}}, tu turno en el club es el {{2}}. ¡Te esperamos!");
  const [newExamples, setNewExamples] = useState("Juan, sábado 10:00");
  const [lastTemplateAction, setLastTemplateAction] = useState<unknown>(null);

  const accountQuery = useQuery({
    queryKey: ["club-whatsapp-account"],
    queryFn: async () => {
      const response = await fetch("/api/club/whatsapp/account", { cache: "no-store" });
      return readJson(response, "No se pudo cargar WhatsApp") as Promise<{ account: PublicAccount | null }>;
    },
  });

  const templatesQuery = useQuery({
    queryKey: ["club-whatsapp-templates"],
    enabled: Boolean(accountQuery.data?.account),
    queryFn: async () => {
      const response = await fetch("/api/club/whatsapp/templates", { cache: "no-store" });
      return readJson(response, "No se pudieron listar plantillas") as Promise<{
        templates: TemplateRow[];
      }>;
    },
  });

  const send = useMutation({
    mutationFn: async () => {
      const response = await fetch("/api/club/whatsapp/send", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          to,
          mode,
          text,
          templateName,
          languageCode,
          bodyParameters: bodyParameters
            .split(",")
            .map((value) => value.trim())
            .filter(Boolean),
        }),
      });
      return readJson(response, "No se pudo enviar");
    },
    onSuccess: (body) => {
      setLastSend(body);
      toast.success("Meta aceptó el envío");
    },
    onError: (error) => {
      setLastSend({
        ok: false,
        error: error instanceof Error ? error.message : "Error",
        code: (error as { code?: string }).code,
        hint: (error as { hint?: string }).hint,
      });
      toast.error(error instanceof Error ? error.message : "No se pudo enviar");
    },
  });

  const createTemplate = useMutation({
    mutationFn: async () => {
      const response = await fetch("/api/club/whatsapp/templates", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: newName,
          language: newLanguage,
          category: newCategory,
          bodyText: newBody,
          bodyExamples: newExamples
            .split(",")
            .map((value) => value.trim())
            .filter(Boolean),
        }),
      });
      return readJson(response, "No se pudo crear la plantilla");
    },
    onSuccess: async (body) => {
      setLastTemplateAction(body);
      toast.success("Plantilla enviada a Meta");
      await queryClient.invalidateQueries({ queryKey: ["club-whatsapp-templates"] });
    },
    onError: (error) => {
      setLastTemplateAction({
        ok: false,
        error: error instanceof Error ? error.message : "Error",
        meta: (error as { meta?: unknown }).meta,
      });
      toast.error(error instanceof Error ? error.message : "No se pudo crear");
    },
  });

  const account = accountQuery.data?.account ?? null;
  const templates = useMemo(() => templatesQuery.data?.templates ?? [], [templatesQuery.data]);
  const approvedTemplates = useMemo(
    () => templates.filter((item) => String(item.status).toUpperCase() === "APPROVED"),
    [templates]
  );

  if (accountQuery.isLoading) {
    return (
      <div className="flex items-center gap-2 text-sm text-muted-foreground">
        <Loader2Icon className="h-4 w-4 animate-spin" />
        Cargando WhatsApp…
      </div>
    );
  }

  if (accountQuery.isError) {
    return (
      <p className="text-sm text-destructive">
        {accountQuery.error instanceof Error
          ? accountQuery.error.message
          : "No se pudo cargar la integración"}
      </p>
    );
  }

  if (!account) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>WhatsApp Cloud</CardTitle>
          <CardDescription>
            Este complejo todavía no tiene un Phone Number ID asociado. Pedile a soporte que ejecute
            la asociación en <code>club_whatsapp_accounts</code>.
          </CardDescription>
        </CardHeader>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle>WhatsApp Cloud</CardTitle>
          <CardDescription>
            Integración mínima para Meta App Review. Los tokens nunca se exponen al navegador.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-2 text-sm sm:grid-cols-2">
          <p>
            <span className="text-muted-foreground">Número: </span>
            {account.displayPhoneNumber ?? "—"}
          </p>
          <p>
            <span className="text-muted-foreground">Estado: </span>
            {account.status}
            {account.isTestMode ? " · modo prueba" : ""}
          </p>
          <p className="sm:col-span-2 break-all">
            <span className="text-muted-foreground">Phone Number ID: </span>
            {account.phoneNumberId}
          </p>
          <p className="sm:col-span-2 break-all">
            <span className="text-muted-foreground">WABA ID: </span>
            {account.wabaId ?? "—"}
          </p>
          {account.isTestMode ? (
            <p className="sm:col-span-2 rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-amber-950">
              Número de prueba de Meta: el destinatario debe estar en la allowlist y verificado
              (formato AR con 9, ej. 549…). Error frecuente: (#131030) Recipient phone number not in
              allowed list.
            </p>
          ) : null}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Enviar mensaje</CardTitle>
          <CardDescription>
            Texto libre (ventana de 24h) o plantilla aprobada. El resultado es el de Meta, sin simular
            éxitos.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="wa-to">Destinatario (con código de país)</Label>
            <Input
              id="wa-to"
              value={to}
              disabled={!canWrite}
              placeholder="5492914140370"
              onChange={(event) => setTo(event.target.value)}
            />
          </div>

          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant={mode === "text" ? "default" : "outline"}
              disabled={!canWrite}
              onClick={() => setMode("text")}
            >
              Texto
            </Button>
            <Button
              type="button"
              variant={mode === "template" ? "default" : "outline"}
              disabled={!canWrite}
              onClick={() => setMode("template")}
            >
              Plantilla
            </Button>
          </div>

          {mode === "text" ? (
            <div className="space-y-2">
              <Label htmlFor="wa-text">Mensaje</Label>
              <textarea
                id="wa-text"
                className="min-h-24 w-full rounded-md border border-input bg-transparent px-3 py-2 text-sm"
                value={text}
                disabled={!canWrite}
                onChange={(event) => setText(event.target.value)}
              />
            </div>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-2 sm:col-span-2">
                <Label htmlFor="wa-template-name">Plantilla</Label>
                <Input
                  id="wa-template-name"
                  list="wa-approved-templates"
                  value={templateName}
                  disabled={!canWrite}
                  onChange={(event) => setTemplateName(event.target.value)}
                />
                <datalist id="wa-approved-templates">
                  {approvedTemplates.map((item) => (
                    <option key={`${item.id}-${item.language}`} value={item.name}>
                      {item.language} · {item.status}
                    </option>
                  ))}
                </datalist>
              </div>
              <div className="space-y-2">
                <Label htmlFor="wa-lang">Idioma</Label>
                <Input
                  id="wa-lang"
                  value={languageCode}
                  disabled={!canWrite}
                  onChange={(event) => setLanguageCode(event.target.value)}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="wa-params">Variables del body (coma)</Label>
                <Input
                  id="wa-params"
                  value={bodyParameters}
                  disabled={!canWrite}
                  placeholder="Juan, 10:00"
                  onChange={(event) => setBodyParameters(event.target.value)}
                />
              </div>
            </div>
          )}

          <Button
            type="button"
            disabled={!canWrite || send.isPending || !to.trim()}
            onClick={() => send.mutate()}
          >
            {send.isPending ? <Loader2Icon className="mr-2 h-4 w-4 animate-spin" /> : null}
            Enviar
          </Button>

          {lastSend ? (
            <pre className="overflow-x-auto rounded-md border bg-muted/40 p-3 text-xs">
              {JSON.stringify(lastSend, null, 2)}
            </pre>
          ) : null}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-row items-start justify-between gap-4 space-y-0">
          <div className="space-y-1.5">
            <CardTitle>Plantillas</CardTitle>
            <CardDescription>
              Listado y alta de plantillas de texto vía Graph API (
              <code>whatsapp_business_management</code>).
            </CardDescription>
          </div>
          <Button
            type="button"
            variant="outline"
            disabled={templatesQuery.isFetching}
            onClick={() => templatesQuery.refetch()}
          >
            {templatesQuery.isFetching ? (
              <Loader2Icon className="mr-2 h-4 w-4 animate-spin" />
            ) : null}
            Actualizar
          </Button>
        </CardHeader>
        <CardContent className="space-y-6">
          {templatesQuery.isError ? (
            <p className="text-sm text-destructive">
              {templatesQuery.error instanceof Error
                ? templatesQuery.error.message
                : "No se pudieron listar plantillas"}
            </p>
          ) : null}

          <div className="overflow-x-auto rounded-md border">
            <table className="w-full min-w-[32rem] text-left text-sm">
              <thead className="bg-muted/50 text-muted-foreground">
                <tr>
                  <th className="px-3 py-2 font-medium">Nombre</th>
                  <th className="px-3 py-2 font-medium">Idioma</th>
                  <th className="px-3 py-2 font-medium">Categoría</th>
                  <th className="px-3 py-2 font-medium">Estado</th>
                </tr>
              </thead>
              <tbody>
                {templates.length === 0 ? (
                  <tr>
                    <td className="px-3 py-3 text-muted-foreground" colSpan={4}>
                      Sin plantillas o todavía no se pudo consultar Meta.
                    </td>
                  </tr>
                ) : (
                  templates.map((item) => (
                    <tr key={`${item.id}-${item.language}`} className="border-t">
                      <td className="px-3 py-2 font-medium">{item.name}</td>
                      <td className="px-3 py-2">{item.language}</td>
                      <td className="px-3 py-2">{item.category}</td>
                      <td className="px-3 py-2">{item.status}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          <div className="space-y-3 rounded-md border p-4">
            <h3 className="text-sm font-semibold">Crear plantilla de texto</h3>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="tpl-name">Nombre</Label>
                <Input
                  id="tpl-name"
                  value={newName}
                  disabled={!canWrite}
                  onChange={(event) => setNewName(event.target.value)}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="tpl-lang">Idioma</Label>
                <Input
                  id="tpl-lang"
                  value={newLanguage}
                  disabled={!canWrite}
                  onChange={(event) => setNewLanguage(event.target.value)}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="tpl-cat">Categoría</Label>
                <select
                  id="tpl-cat"
                  className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm"
                  value={newCategory}
                  disabled={!canWrite}
                  onChange={(event) =>
                    setNewCategory(event.target.value as "UTILITY" | "MARKETING" | "AUTHENTICATION")
                  }
                >
                  <option value="UTILITY">UTILITY</option>
                  <option value="MARKETING">MARKETING</option>
                  <option value="AUTHENTICATION">AUTHENTICATION</option>
                </select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="tpl-examples">Ejemplos de variables (coma)</Label>
                <Input
                  id="tpl-examples"
                  value={newExamples}
                  disabled={!canWrite}
                  onChange={(event) => setNewExamples(event.target.value)}
                />
              </div>
              <div className="space-y-2 sm:col-span-2">
                <Label htmlFor="tpl-body">Contenido (usá {"{{1}}"}, {"{{2}}"}…)</Label>
                <textarea
                  id="tpl-body"
                  className="min-h-24 w-full rounded-md border border-input bg-transparent px-3 py-2 text-sm"
                  value={newBody}
                  disabled={!canWrite}
                  onChange={(event) => setNewBody(event.target.value)}
                />
              </div>
            </div>
            <Button
              type="button"
              disabled={!canWrite || createTemplate.isPending}
              onClick={() => createTemplate.mutate()}
            >
              {createTemplate.isPending ? (
                <Loader2Icon className="mr-2 h-4 w-4 animate-spin" />
              ) : null}
              Enviar a revisión de Meta
            </Button>
            {lastTemplateAction ? (
              <pre className="overflow-x-auto rounded-md border bg-muted/40 p-3 text-xs">
                {JSON.stringify(lastTemplateAction, null, 2)}
              </pre>
            ) : null}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
