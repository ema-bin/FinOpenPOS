import AxeBuilder from "@axe-core/playwright";
import type { Page, TestInfo } from "@playwright/test";
import { deviceById } from "./devices";
import { recordA11y, recordFinding } from "./store";

export async function auditAccessibility(page: Page, testInfo: TestInfo, pageName: string, scenario: string) {
  const device = deviceById(String(testInfo.project.metadata.deviceId ?? testInfo.project.name));
  const results = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
    .analyze();

  recordA11y({
    device: device.id,
    page: pageName,
    scenario,
    url: page.url(),
    violations: results.violations,
    incomplete: results.incomplete,
    passes: results.passes.length,
    note: "La auditoría automática no certifica accesibilidad completa.",
  });

  for (const violation of results.violations) {
    const severity = violation.impact === "critical" || violation.impact === "serious" ? "P1" : violation.impact === "moderate" ? "P2" : "P3";
    recordFinding({
      page: pageName,
      device: device.id,
      resolution: `${device.requested.width}x${device.requested.height}`,
      scenario,
      element: violation.help,
      selector: violation.nodes[0]?.target?.join(" ") ?? violation.id,
      description: `${violation.id}: ${violation.description}`,
      severity,
      kind: "comprobado",
    });
  }

  return results;
}
