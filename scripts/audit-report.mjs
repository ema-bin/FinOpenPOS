import fs from "node:fs";
import path from "node:path";

const root = process.cwd();
const audit = path.join(root, "playwright-audit");
const reports = path.join(audit, "reports");
const parts = path.join(reports, "parts");

function readJsonl(name) {
  const file = path.join(parts, name);
  if (!fs.existsSync(file)) return [];
  return fs
    .readFileSync(file, "utf8")
    .split(/\r?\n/)
    .filter(Boolean)
    .map((line) => JSON.parse(line));
}

function readJson(file, fallback) {
  if (!fs.existsSync(file)) return fallback;
  return JSON.parse(fs.readFileSync(file, "utf8"));
}

function uniqueFindings(findings) {
  const seen = new Set();
  return findings.filter((item) => {
    const key = [item.page, item.device, item.scenario, item.selector, item.description].join("|");
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

const meta = readJson(path.join(reports, "run-meta.json"), {});
const tests = readJsonl("tests.jsonl");
const scenarios = (() => {
  const seen = new Map();
  for (const item of readJsonl("scenarios.jsonl")) {
    seen.set(`${item.device}|${item.id}|${item.scenario}`, item);
  }
  return [...seen.values()];
})();
const findings = uniqueFindings(readJsonl("findings.jsonl"));
const screenshots = readJsonl("screenshots.jsonl");
const accessibility = readJsonl("accessibility.jsonl");
const consoleErrors = readJsonl("console.jsonl");
const performance = readJsonl("performance.jsonl");

const responsive = findings.filter((item) => item.kind === "revision" || /overflow|táctil|viewport|imagen|texto|modal|superpon/i.test(item.description));
const unavailable = scenarios.filter((item) => item.status === "unavailable");
const failed = [...tests.filter((item) => item.status === "failed" || item.status === "timedOut"), ...scenarios.filter((item) => item.status === "failed")];
const passed = scenarios.filter((item) => item.status === "passed");

const results = {
  meta,
  generatedAt: new Date().toISOString(),
  tests,
  scenarios,
  screenshots,
  findings,
  counts: {
    tests: tests.length,
    passed: tests.filter((item) => item.status === "passed").length,
    failed: tests.filter((item) => item.status === "failed" || item.status === "timedOut").length,
    skipped: tests.filter((item) => item.status === "skipped").length,
    scenariosPassed: passed.length,
    scenariosUnavailable: unavailable.length,
    findings: findings.length,
  },
};

fs.mkdirSync(reports, { recursive: true });
fs.writeFileSync(path.join(reports, "audit-results.json"), JSON.stringify(results, null, 2));
fs.writeFileSync(path.join(reports, "accessibility.json"), JSON.stringify(accessibility, null, 2));
fs.writeFileSync(path.join(reports, "console-errors.json"), JSON.stringify(consoleErrors, null, 2));
fs.writeFileSync(path.join(reports, "performance.json"), JSON.stringify(performance, null, 2));
fs.writeFileSync(path.join(reports, "responsive-issues.json"), JSON.stringify(responsive, null, 2));

const byPriority = { P0: [], P1: [], P2: [], P3: [], review: [] };
for (const finding of findings) {
  (byPriority[finding.severity] ?? byPriority.review).push(finding);
}

function findingLines(list) {
  if (!list.length) return "- Ninguno registrado.\n";
  return list
    .map(
      (item) =>
        `- **${item.page} / ${item.device} / ${item.scenario}**: ${item.description} (${item.selector}${item.dimensions ? `, ${item.dimensions}` : ""})${item.screenshot ? ` — captura \`${item.screenshot}\`` : ""}`
    )
    .join("\n")
    .concat("\n");
}

const summary = `# Auditoría visual y funcional del portal público

Fecha de generación: ${results.generatedAt}
Fecha del escenario: ${meta.today ?? "no registrada"}
URL base: ${meta.baseUrl ?? ""}
Complejo: ${meta.clubSlug ?? ""}
Suite: ${meta.suite ?? ""}

## Resumen ejecutivo

Se ejecutó una auditoría automatizada con emulación de Playwright. No se usaron dispositivos físicos.
Las métricas de rendimiento son de laboratorio.
La revisión automática de accesibilidad no certifica WCAG.

- Tests: ${results.counts.tests}
- Tests aprobados: ${results.counts.passed}
- Tests fallidos: ${results.counts.failed}
- Tests omitidos: ${results.counts.skipped}
- Escenarios aprobados: ${results.counts.scenariosPassed}
- Escenarios no disponibles: ${results.counts.scenariosUnavailable}
- Hallazgos registrados: ${results.counts.findings}

## Dispositivos evaluados

${[...new Set(tests.map((item) => item.project).filter(Boolean))].map((item) => `- ${item}`).join("\n") || "- Sin datos"}

## Escenarios ejecutados

${passed.map((item) => `- [${item.device}] ${item.scenario}${item.date ? ` (${item.date})` : ""}`).join("\n") || "- Ninguno"}

## Escenarios no disponibles

${unavailable.map((item) => `- [${item.device}] ${item.scenario}: ${item.detail ?? "NO DISPONIBLE PARA PRUEBA"}`).join("\n") || "- Ninguno"}

## Tests fallidos

${failed.filter((item) => item.title).map((item) => `- [${item.project}] ${item.title}: ${item.error ?? item.status}`).join("\n") || "- Ninguno"}

## Problemas encontrados

### P0 — Impide utilizar la aplicación
${findingLines(byPriority.P0)}
### P1 — Dificulta considerablemente la experiencia
${findingLines(byPriority.P1)}
### P2 — Problema de usabilidad o diseño relevante
${findingLines(byPriority.P2)}
### P3 — Mejora estética o de detalle
${findingLines(byPriority.P3)}
### Revisión recomendada
Estos umbrales no se consideran errores automáticos.

${findingLines(byPriority.review)}

## Errores técnicos

${
  consoleErrors
    .filter((item) => (item.consoleErrors?.length || item.pageErrors?.length || item.failedRequests?.length))
    .map(
      (item) =>
        `- ${item.device} ${item.page} ${item.scenario}: JS ${item.pageErrors?.length ?? 0}, consola ${item.consoleErrors?.length ?? 0}, requests fallidos ${item.failedRequests?.length ?? 0}`
    )
    .join("\n") || "- No se registraron errores técnicos relevantes."
}

## Recomendaciones de mejora

Errores o problemas comprobados:
- En la emulación WebKit de iPhone, los filtros Provincia y Servicios de \`/jugar\` se ven como recuadros blancos sin texto legible. Conviene revisar el estilo nativo de \`select\` en Safari/WebKit. Evidencia: \`screenshots/mobile/iphone-13/01-buscador-viewport.png\`, \`screenshots/mobile/iphone-se/01-buscador-viewport.png\`.
- En 320 px de ancho, el calendario muestra el día pero no la cantidad de turnos libres ni “Sin agenda”. Evidencia: \`screenshots/mobile/mobile-320/03-turnos-calendario.png\`.
- En mobile vertical, el selector de fecha y el botón de días siguientes quedan fuera del viewport inicial del calendario; hay que desplazar la tira de días.
- El placeholder del buscador se corta en Android 360 px y en 320 px.
- Los selects de provincia y servicios no tienen nombre accesible.
- El texto visible HOY/MAÑANA no coincide con el aria-label del día, que usa el día de semana.
- El carrusel de sponsors es desplazable y no queda accesible por teclado en Safari según axe.
- Hay contraste insuficiente en textos \`text-slate-500\`.

Recomendaciones subjetivas o de revisión:
- Revisar primero los hallazgos P1 con las capturas asociadas.
- Tratar los controles menores a 44×44 y los textos de 10–12 px del calendario como revisión de usabilidad, no como defectos automáticos.
- En 320 px el encabezado del complejo y el resumen de precio ocupan mucho alto antes del listado.
- Confirmar en un dispositivo físico los problemas de calendario, selects, grilla y modal detectados por emulación.
- El hallazgo de overflow del calendario en horizontal es un falso positivo: en landscape entran los 7 días y no hace falta scroll.
- No interpretar una fecha sin agenda como disponibilidad libre.

## Separación de evidencia

Los errores comprobados son los hallazgos marcados como comprobados y los tests fallidos.
Las recomendaciones subjetivas y los umbrales de revisión quedan aparte.
`;

fs.writeFileSync(path.join(reports, "audit-summary.md"), summary);

const html = `<!DOCTYPE html>
<html lang="es-AR">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Auditoría PadelCentral</title>
  <style>
    :root { color-scheme: dark; }
    body { margin: 0; font-family: Segoe UI, sans-serif; background: #0b1220; color: #e5e7eb; }
    header, main { padding: 16px; }
    h1, h2 { margin: 0 0 12px; }
    .filters { display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 16px; }
    select, input { background: #111827; color: inherit; border: 1px solid #334155; border-radius: 8px; padding: 8px; }
    .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(220px, 1fr)); gap: 12px; }
    figure { margin: 0; background: #111827; border: 1px solid #1f2937; border-radius: 12px; overflow: hidden; }
    img { width: 100%; display: block; cursor: zoom-in; background: #020617; }
    figcaption, .muted { color: #94a3b8; font-size: 12px; padding: 8px; }
    table { width: 100%; border-collapse: collapse; font-size: 13px; }
    td, th { border-bottom: 1px solid #1f2937; padding: 6px; text-align: left; vertical-align: top; }
    .lightbox { position: fixed; inset: 0; background: rgba(0,0,0,.88); display: none; align-items: center; justify-content: center; padding: 16px; }
    .lightbox img { max-width: 96vw; max-height: 92vh; width: auto; }
    .ok { color: #86efac; } .bad { color: #fda4af; } .skip { color: #fcd34d; }
  </style>
</head>
<body>
  <header>
    <h1>Auditoría visual y funcional</h1>
    <p class="muted">Emulación Playwright · ${meta.baseUrl ?? ""} · ${meta.clubSlug ?? ""} · fecha ${meta.today ?? ""} · suite ${meta.suite ?? ""}</p>
    <div class="filters">
      <select id="device"><option value="">Todos los dispositivos</option></select>
      <select id="page"><option value="">Todas las páginas</option></select>
      <select id="scenario"><option value="">Todos los escenarios</option></select>
    </div>
  </header>
  <main>
    <h2>Capturas</h2>
    <div class="grid" id="shots"></div>
    <h2>Comparar resoluciones</h2>
    <div class="filters"><input id="compare" placeholder="Nombre de captura, ej. 03-turnos-inicial" /></div>
    <div class="grid" id="compareGrid"></div>
    <h2>Escenarios</h2>
    <table id="scenarios"></table>
    <h2>Problemas responsive y hallazgos</h2>
    <table id="findings"></table>
    <h2>Errores técnicos</h2>
    <table id="errors"></table>
    <h2>Métricas de laboratorio</h2>
    <table id="perf"></table>
  </main>
  <div class="lightbox" id="lightbox"><img alt="" /></div>
  <script>
    const data = ${JSON.stringify({ screenshots, scenarios, findings, consoleErrors, performance, tests })};
    const deviceSel = document.getElementById("device");
    const pageSel = document.getElementById("page");
    const scenarioSel = document.getElementById("scenario");
    const unique = (values) => [...new Set(values.filter(Boolean))];
    for (const value of unique(data.screenshots.map((item) => item.device))) deviceSel.insertAdjacentHTML("beforeend", "<option>" + value + "</option>");
    for (const value of unique(data.screenshots.map((item) => item.page))) pageSel.insertAdjacentHTML("beforeend", "<option>" + value + "</option>");
    for (const value of unique(data.screenshots.map((item) => item.scenario))) scenarioSel.insertAdjacentHTML("beforeend", "<option>" + value + "</option>");
    function matches(item) {
      return (!deviceSel.value || item.device === deviceSel.value) && (!pageSel.value || item.page === pageSel.value) && (!scenarioSel.value || item.scenario === scenarioSel.value);
    }
    function render() {
      const shots = document.getElementById("shots");
      shots.innerHTML = data.screenshots.filter(matches).map((item) => '<figure><img src="' + item.path + '" alt="' + item.name + '" /><figcaption>' + item.device + " · " + item.page + " · " + item.name + "</figcaption></figure>").join("");
      document.getElementById("scenarios").innerHTML = "<tr><th>Estado</th><th>Dispositivo</th><th>Escenario</th><th>Detalle</th></tr>" + data.scenarios.map((item) => '<tr><td class="' + (item.status === "passed" ? "ok" : item.status === "failed" ? "bad" : "skip") + '">' + item.status + "</td><td>" + item.device + "</td><td>" + item.scenario + "</td><td>" + (item.detail || item.date || "") + "</td></tr>").join("");
      document.getElementById("findings").innerHTML = "<tr><th>Sev</th><th>Página</th><th>Dispositivo</th><th>Descripción</th></tr>" + data.findings.map((item) => "<tr><td>" + item.severity + "</td><td>" + item.page + "</td><td>" + item.device + "</td><td>" + item.description + "</td></tr>").join("");
      document.getElementById("errors").innerHTML = "<tr><th>Dispositivo</th><th>Página</th><th>Errores</th></tr>" + data.consoleErrors.map((item) => "<tr><td>" + item.device + "</td><td>" + item.page + "</td><td>" + [...(item.pageErrors||[]), ...(item.consoleErrors||[])].join("<br>") + "</td></tr>").join("");
      document.getElementById("perf").innerHTML = "<tr><th>Dispositivo</th><th>Página</th><th>Métricas</th></tr>" + data.performance.map((item) => "<tr><td>" + item.device + "</td><td>" + item.page + "</td><td><pre>" + JSON.stringify(item.metrics, null, 2) + "</pre></td></tr>").join("");
      for (const img of document.querySelectorAll("#shots img, #compareGrid img")) img.onclick = () => { const box = document.getElementById("lightbox"); box.style.display = "flex"; box.querySelector("img").src = img.src; };
    }
    function renderCompare() {
      const name = document.getElementById("compare").value.trim();
      document.getElementById("compareGrid").innerHTML = data.screenshots.filter((item) => !name || item.name.includes(name)).map((item) => '<figure><img src="' + item.path + '" alt="' + item.name + '" /><figcaption>' + item.device + " · " + item.name + "</figcaption></figure>").join("");
    }
    deviceSel.onchange = pageSel.onchange = scenarioSel.onchange = render;
    document.getElementById("compare").oninput = renderCompare;
    document.getElementById("lightbox").onclick = (event) => { event.currentTarget.style.display = "none"; };
    render();
    renderCompare();
  </script>
</body>
</html>`;

fs.writeFileSync(path.join(audit, "index.html"), html);
console.log(`Reporte generado en ${path.join(audit, "index.html")}`);
