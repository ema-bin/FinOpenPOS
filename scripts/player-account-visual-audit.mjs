/**
 * Capturas visuales de la etapa de cuentas de jugadores.
 * Un worker. Usa auth/mensajería de prueba solo en local.
 */
import { chromium } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";

const base = (process.env.PUBLIC_AUDIT_BASE_URL ?? "http://localhost:3000").replace(/\/$/, "");
const outDir = path.join(process.cwd(), "playwright-audit", "player-accounts");
const devices = [
  { id: "iphone-se", width: 375, height: 667 },
  { id: "iphone-13", width: 390, height: 844 },
  { id: "android-360", width: 360, height: 800 },
  { id: "android-412", width: 412, height: 915 },
  { id: "desktop-1366", width: 1366, height: 768 },
];

const publicShots = [
  { id: "01-header-anon", path: "/jugar" },
  { id: "02-ingresar", path: "/ingresar?next=/jugar" },
  { id: "03-invitacion-invalida", path: "/vincular/token-invalido" },
  { id: "04-qr", path: "/vincular/qr/token-invalido" },
  { id: "05-vincular-entrada", path: "/vincular" },
];

const authShots = [
  { id: "06-header-auth", path: "/jugar" },
  { id: "07-perfil", path: "/perfil" },
  { id: "08-mis-complejos", path: "/mis-complejos" },
  { id: "09-mis-solicitudes", path: "/mis-solicitudes" },
  { id: "10-vincular-ficha", path: "/vincular/complejo/pcp" },
];

fs.mkdirSync(outDir, { recursive: true });
const results = [];

const browser = await chromium.launch({ headless: true });
for (const device of devices) {
  const context = await browser.newContext({
    viewport: { width: device.width, height: device.height },
    locale: "es-AR",
    timezoneId: "America/Argentina/Buenos_Aires",
    colorScheme: "dark",
  });
  const page = await context.newPage();
  const dir = path.join(outDir, device.id);
  fs.mkdirSync(dir, { recursive: true });

  for (const shot of publicShots) {
    try {
      await page.goto(`${base}${shot.path}`, { waitUntil: "networkidle", timeout: 45000 });
      await page.waitForTimeout(800);
      const file = path.join(dir, `${shot.id}.png`);
      await page.screenshot({ path: file, fullPage: true });
      results.push({ device: device.id, shot: shot.id, ok: true });
    } catch (error) {
      results.push({ device: device.id, shot: shot.id, ok: false, error: String(error) });
    }
  }

  let loggedIn = false;
  try {
    const login = await page.request.post(`${base}/api/player/auth/test-login`, {
      data: { email: "jugador.prueba@example.com", firstName: "Jugador", lastName: "Prueba" },
    });
    loggedIn = login.ok();
    results.push({ device: device.id, shot: "test-login", ok: loggedIn, status: login.status() });
  } catch (error) {
    results.push({ device: device.id, shot: "test-login", ok: false, error: String(error) });
  }

  if (loggedIn) {
    for (const shot of authShots) {
      try {
        await page.goto(`${base}${shot.path}`, { waitUntil: "networkidle", timeout: 45000 });
        await page.waitForTimeout(800);
        await page.screenshot({ path: path.join(dir, `${shot.id}.png`), fullPage: true });
        results.push({ device: device.id, shot: shot.id, ok: true });
      } catch (error) {
        results.push({ device: device.id, shot: shot.id, ok: false, error: String(error) });
      }
    }
  }

  await context.close();
}
await browser.close();

const summary = {
  generatedAt: new Date().toISOString(),
  base,
  note: "Google y WhatsApp reales no se ejercitaron. El login de prueba depende del schema y de PLAYER_ACCOUNTS_TEST_AUTH.",
  results,
};
fs.writeFileSync(path.join(outDir, "summary.json"), JSON.stringify(summary, null, 2));
fs.writeFileSync(
  path.join(outDir, "RESUMEN.txt"),
  [
    "Revision visual de cuentas de jugadores",
    `Base: ${base}`,
    `Capturas OK: ${results.filter((item) => item.ok).length}/${results.length}`,
    "Google/WhatsApp reales: no probados en esta corrida.",
    "",
    ...results.map((item) => `${item.ok ? "OK" : "FAIL"} ${item.device} ${item.shot}${item.status ? ` (${item.status})` : ""}`),
  ].join("\n")
);

const zipPath = path.join(process.cwd(), "padelcentral-player-account-review.zip");
fs.rmSync(zipPath, { force: true });
const zip = spawnSync(
  "powershell",
  ["-NoProfile", "-Command", `Compress-Archive -Path '${outDir}\\*' -DestinationPath '${zipPath}' -Force`],
  { stdio: "inherit" }
);
if (zip.status !== 0) process.exit(zip.status ?? 1);
console.log(zipPath);
