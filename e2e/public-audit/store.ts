import fs from "node:fs";
import { partFile } from "./paths";

export type AuditSeverity = "P0" | "P1" | "P2" | "P3" | "review";

export type AuditFinding = {
  page: string;
  device: string;
  resolution: string;
  scenario: string;
  element: string;
  selector: string;
  dimensions?: string;
  description: string;
  severity: AuditSeverity;
  screenshot?: string;
  kind: "comprobado" | "revision";
};

export type ScenarioResult = {
  id: string;
  page: string;
  device: string;
  scenario: string;
  status: "passed" | "failed" | "skipped" | "unavailable";
  detail?: string;
  date?: string;
  screenshot?: string;
};

function append(file: string, value: unknown) {
  fs.appendFileSync(partFile(file), `${JSON.stringify(value)}\n`, "utf8");
}

export function recordFinding(finding: AuditFinding) {
  append("findings.jsonl", finding);
}

export function recordScenario(result: ScenarioResult) {
  append("scenarios.jsonl", result);
}

export function recordA11y(result: unknown) {
  append("accessibility.jsonl", result);
}

export function recordConsole(result: unknown) {
  append("console.jsonl", result);
}

export function recordPerformance(result: unknown) {
  append("performance.jsonl", result);
}

export function recordScreenshot(result: unknown) {
  append("screenshots.jsonl", result);
}
