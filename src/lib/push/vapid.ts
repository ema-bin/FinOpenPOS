/**
 * Claves VAPID leídas del entorno. Nunca se generan en el arranque ni se
 * exponen al cliente salvo la pública.
 */

export type VapidConfig = {
  publicKey: string;
  privateKey: string;
  subject: string;
};

function trimEnv(name: string): string {
  return (process.env[name] ?? "").trim();
}

export function vapidPublicKey(): string | null {
  const key = trimEnv("VAPID_PUBLIC_KEY") || trimEnv("NEXT_PUBLIC_VAPID_PUBLIC_KEY");
  return key || null;
}

export function loadVapidConfig(): VapidConfig | null {
  const publicKey = vapidPublicKey();
  const privateKey = trimEnv("VAPID_PRIVATE_KEY");
  const subject = trimEnv("VAPID_SUBJECT");
  if (!publicKey || !privateKey || !subject) return null;
  if (!/^mailto:.+@.+\..+/.test(subject) && !/^https:\/\//.test(subject)) return null;
  return { publicKey, privateKey, subject };
}

export function vapidConfigured(): boolean {
  return loadVapidConfig() !== null;
}
