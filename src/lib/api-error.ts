export const PERMISSION_DENIED_MESSAGE = "No tenés permiso para esto.";

export const SERVER_ERROR_MESSAGE = "No pudimos completar la operación.";

/**
 * Texto seguro para un 500. Los avisos operativos que la pantalla ya muestra
 * (falta un script, error de conexión) se conservan; el resto queda en el log.
 */
export function publicFailureMessage(error: unknown, fallback = SERVER_ERROR_MESSAGE): string {
  const message =
    error instanceof Error
      ? error.message
      : error && typeof error === "object" && "message" in error && typeof error.message === "string"
        ? error.message
        : "";
  if (
    message.startsWith("Falta aplicar") ||
    message.startsWith("Falta correr") ||
    message.startsWith("Error de conexión")
  ) {
    return message;
  }
  return fallback;
}

export function isPermissionDenied(status: number): boolean {
  return status === 401 || status === 403;
}

/** Error para mostrar en un toast. Un 401 o 403 no se reemplaza por el texto genérico de la acción. */
export async function apiError(response: Response, fallback: string): Promise<Error> {
  if (isPermissionDenied(response.status)) {
    return new Error(PERMISSION_DENIED_MESSAGE);
  }
  const data = await response.json().catch(() => null);
  const record = data && typeof data === "object" ? (data as { error?: unknown; message?: unknown }) : null;
  const message =
    (typeof record?.error === "string" && record.error) ||
    (typeof record?.message === "string" && record.message) ||
    "";
  return new Error(message || fallback);
}
