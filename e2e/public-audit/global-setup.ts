import fs from "node:fs";
import path from "node:path";
import { AUDIT_ROOT, ensureAuditDirs } from "./paths";
import { auditBaseUrl, auditClubSlug, auditSuite } from "./env";
import { todayInAuditZone } from "./dates";

export default async function globalSetup() {
  ensureAuditDirs();
  const parts = path.join(AUDIT_ROOT, "reports", "parts");
  fs.rmSync(parts, { recursive: true, force: true });
  fs.mkdirSync(parts, { recursive: true });
  fs.rmSync(path.join(AUDIT_ROOT, "screenshots"), { recursive: true, force: true });
  fs.rmSync(path.join(AUDIT_ROOT, "test-output"), { recursive: true, force: true });
  ensureAuditDirs();
  fs.writeFileSync(
    path.join(AUDIT_ROOT, "reports", "run-meta.json"),
    JSON.stringify(
      {
        startedAt: new Date().toISOString(),
        suite: auditSuite(),
        baseUrl: auditBaseUrl(),
        clubSlug: auditClubSlug(),
        today: todayInAuditZone(),
        timezone: "America/Argentina/Buenos_Aires",
        emulation: "Las pruebas usan emulación de Playwright, no dispositivos físicos.",
      },
      null,
      2
    )
  );
}
