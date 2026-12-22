import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const suite = process.argv[2] ?? "quick";
const env = {
  ...process.env,
  PUBLIC_AUDIT_SUITE: suite,
  PUBLIC_AUDIT_BASE_URL: process.env.PUBLIC_AUDIT_BASE_URL ?? "https://padelcentral.com.ar",
  PUBLIC_AUDIT_CLUB_SLUG: process.env.PUBLIC_AUDIT_CLUB_SLUG ?? "pcp",
  PUBLIC_AUDIT_WORKERS: process.env.PUBLIC_AUDIT_WORKERS ?? "1",
};

fs.rmSync(path.join(process.cwd(), "playwright-audit", "test-output"), { recursive: true, force: true });

const result = spawnSync("npx", ["playwright", "test", "-c", "playwright.audit.config.ts"], {
  stdio: "inherit",
  env,
  shell: true,
});

process.exit(result.status ?? 1);
