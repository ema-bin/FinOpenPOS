import fs from "node:fs";
import path from "node:path";

export const AUDIT_ROOT = path.resolve(process.cwd(), "playwright-audit");

export function ensureAuditDirs() {
  for (const dir of [
    AUDIT_ROOT,
    path.join(AUDIT_ROOT, "screenshots"),
    path.join(AUDIT_ROOT, "reports"),
    path.join(AUDIT_ROOT, "reports", "parts"),
  ]) {
    fs.mkdirSync(dir, { recursive: true });
  }
}

export function screenshotDir(category: string, deviceId: string) {
  const dir = path.join(AUDIT_ROOT, "screenshots", category, deviceId);
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

export function partFile(name: string) {
  ensureAuditDirs();
  return path.join(AUDIT_ROOT, "reports", "parts", name);
}
