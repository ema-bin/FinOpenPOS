/** Normaliza el comando de la prueba: mayúsculas, minúsculas y espacios. */
export function normalizeFlowsCommand(text: string | null | undefined): string {
  return (text ?? "").trim().replace(/\s+/g, " ").toLowerCase();
}

export function isFlowsPocCommand(text: string | null | undefined): boolean {
  const normalized = normalizeFlowsCommand(text);
  return normalized === "flow" || normalized === "probar flow";
}
