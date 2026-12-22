import { spawnSync } from "node:child_process";
import path from "node:path";

export default async function globalTeardown() {
  const script = path.resolve(process.cwd(), "scripts/audit-report.mjs");
  spawnSync(process.execPath, [script], { stdio: "inherit" });
}
