import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const root = process.cwd();
const audit = path.join(root, "playwright-audit");
const mobile = path.join(audit, "screenshots", "mobile");

function zip(name, files) {
  const staging = path.join(audit, `.zip-${name}`);
  fs.rmSync(staging, { recursive: true, force: true });
  fs.mkdirSync(staging, { recursive: true });
  for (const file of files) {
    const from = path.join(audit, file);
    if (!fs.existsSync(from)) continue;
    const to = path.join(staging, file);
    fs.mkdirSync(path.dirname(to), { recursive: true });
    fs.cpSync(from, to, { recursive: true });
  }
  const zipPath = path.join(root, name);
  fs.rmSync(zipPath, { force: true });
  const result = spawnSync(
    "powershell",
    ["-NoProfile", "-Command", `Compress-Archive -Path '${staging}\\*' -DestinationPath '${zipPath}' -Force`],
    { stdio: "inherit" }
  );
  fs.rmSync(staging, { recursive: true, force: true });
  if (result.status !== 0) process.exit(result.status ?? 1);
  console.log(zipPath);
}

const reviewShots = [];
for (const device of ["iphone-13", "android-small", "iphone-se"]) {
  const dir = path.join(mobile, device);
  if (!fs.existsSync(dir)) continue;
  for (const file of fs.readdirSync(dir)) {
    if (/^(01|02|03|04|05|09|11|12|13|15)-/.test(file)) {
      reviewShots.push(path.join("screenshots", "mobile", device, file));
    }
  }
}

zip("padelcentral-mobile-audit.zip", [
  "screenshots/mobile",
  "index.html",
  "reports/audit-summary.md",
  "reports/audit-results.json",
  "reports/accessibility.json",
  "reports/console-errors.json",
  "reports/performance.json",
  "reports/responsive-issues.json",
]);

zip("padelcentral-mobile-review.zip", [
  ...reviewShots,
  "reports/audit-summary.md",
  "reports/responsive-issues.json",
]);
