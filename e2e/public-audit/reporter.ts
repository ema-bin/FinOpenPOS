import fs from "node:fs";
import path from "node:path";
import type { FullResult, Reporter, TestCase, TestResult } from "@playwright/test/reporter";
import { AUDIT_ROOT, ensureAuditDirs } from "./paths";

class AuditReporter implements Reporter {
  onBegin() {
    ensureAuditDirs();
  }

  onTestEnd(test: TestCase, result: TestResult) {
    const line = {
      title: test.title,
      file: path.basename(test.location.file),
      project: test.parent.project()?.name,
      status: result.status,
      durationMs: result.duration,
      error: result.error?.message ?? null,
    };
    fs.appendFileSync(path.join(AUDIT_ROOT, "reports", "parts", "tests.jsonl"), `${JSON.stringify(line)}\n`);
  }

  onEnd(result: FullResult) {
    fs.writeFileSync(
      path.join(AUDIT_ROOT, "reports", "playwright-run.json"),
      JSON.stringify({ status: result.status, finishedAt: new Date().toISOString() }, null, 2)
    );
  }
}

export default AuditReporter;
