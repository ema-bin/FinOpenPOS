import type { Page, TestInfo } from "@playwright/test";
import { deviceById } from "./devices";
import { recordFinding } from "./store";

type Issue = {
  selector: string;
  element: string;
  dimensions: string;
  description: string;
  severity: "P0" | "P1" | "P2" | "P3" | "review";
  kind: "comprobado" | "revision";
};

export async function auditResponsive(page: Page, testInfo: TestInfo, pageName: string, scenario: string, screenshot?: string) {
  const device = deviceById(String(testInfo.project.metadata.deviceId ?? testInfo.project.name));
  const resolution = `${device.requested.width}x${device.requested.height}`;
  const issues = await page.evaluate(() => {
    const found: Issue[] = [];
    const viewportWidth = window.innerWidth;
    const viewportHeight = window.innerHeight;
    const doc = document.documentElement;
    if (doc.scrollWidth > viewportWidth + 2) {
      found.push({
        selector: "html",
        element: "documento",
        dimensions: `${doc.scrollWidth}x${doc.scrollHeight}`,
        description: `Hay overflow horizontal global: scrollWidth ${doc.scrollWidth}px frente a viewport ${viewportWidth}px.`,
        severity: "P1",
        kind: "comprobado",
      });
    }

    const isHidden = (el: Element) => {
      const style = window.getComputedStyle(el);
      if (style.display === "none" || style.visibility === "hidden" || Number(style.opacity) === 0) return true;
      if (el.getAttribute("aria-hidden") === "true") return true;
      if ((el as HTMLElement).hidden) return true;
      const rect = el.getBoundingClientRect();
      return rect.width === 0 || rect.height === 0;
    };

    const isTopmost = (el: Element, rect: DOMRect) => {
      const x = Math.min(Math.max(rect.left + rect.width / 2, 0), viewportWidth - 1);
      const y = Math.min(Math.max(rect.top + rect.height / 2, 0), viewportHeight - 1);
      const top = document.elementFromPoint(x, y);
      return Boolean(top && (top === el || el.contains(top) || top.contains(el)));
    };

    const inIntentionalScroller = (el: Element) => {
      let current: Element | null = el.parentElement;
      while (current && current !== document.body) {
        const style = window.getComputedStyle(current);
        const overflowX = style.overflowX;
        if ((overflowX === "auto" || overflowX === "scroll") && current.scrollWidth > current.clientWidth + 2) return true;
        current = current.parentElement;
      }
      return false;
    };

    const describeEl = (el: Element) => {
      const id = el.id ? `#${el.id}` : "";
      const name = el.getAttribute("aria-label") || (el.textContent ?? "").trim().slice(0, 40);
      return `${el.tagName.toLowerCase()}${id}${name ? ` ${name}` : ""}`;
    };

    const selectorFor = (el: Element) => {
      if (el.id) return `#${el.id}`;
      const label = el.getAttribute("aria-label");
      if (label) return `${el.tagName.toLowerCase()}[aria-label="${label}"]`;
      return el.tagName.toLowerCase();
    };

    for (const img of Array.from(document.images)) {
      if (isHidden(img) || inIntentionalScroller(img)) continue;
      const imgRect = img.getBoundingClientRect();
      if (imgRect.bottom < 0 || imgRect.top > viewportHeight) continue;
      if (img.complete && img.naturalWidth === 0) {
        found.push({
          selector: selectorFor(img),
          element: img.alt || img.src,
          dimensions: `${img.naturalWidth}x${img.naturalHeight}`,
          description: "La imagen visible no cargó.",
          severity: "P2",
          kind: "comprobado",
        });
        continue;
      }
      if (!img.complete) continue;
      const rect = img.getBoundingClientRect();
      const style = window.getComputedStyle(img);
      if (style.objectFit === "fill" && img.naturalWidth > 0 && img.naturalHeight > 0) {
        const natural = img.naturalWidth / img.naturalHeight;
        const rendered = rect.width / Math.max(rect.height, 1);
        if (Math.abs(natural - rendered) / natural > 0.18) {
          found.push({
            selector: selectorFor(img),
            element: img.alt || img.src,
            dimensions: `${Math.round(rect.width)}x${Math.round(rect.height)}`,
            description: "La imagen se ve deformada respecto de su proporción original.",
            severity: "P2",
            kind: "comprobado",
          });
        }
      }
    }

    const interactive = Array.from(document.querySelectorAll("a, button, input, select, textarea, [role='button']"));
    const boxes: Array<{ el: Element; rect: DOMRect }> = [];
    for (const el of interactive) {
      if (isHidden(el) || inIntentionalScroller(el)) continue;
      const rect = el.getBoundingClientRect();
      if (rect.bottom < 0 || rect.top > viewportHeight || rect.right < 0 || rect.left > viewportWidth) continue;
      if (!isTopmost(el, rect)) continue;
      boxes.push({ el, rect });
      const style = window.getComputedStyle(el);
      if (rect.width + 0.5 < 44 || rect.height + 0.5 < 44) {
        found.push({
          selector: selectorFor(el),
          element: describeEl(el),
          dimensions: `${Math.round(rect.width)}x${Math.round(rect.height)}`,
          description: "Control táctil menor a 44×44 CSS px. Referencia de usabilidad, no un error automático.",
          severity: "review",
          kind: "revision",
        });
      }
      if (rect.width + 0.5 < 24 || rect.height + 0.5 < 24) {
        found.push({
          selector: selectorFor(el),
          element: describeEl(el),
          dimensions: `${Math.round(rect.width)}x${Math.round(rect.height)}`,
          description: "Posible incumplimiento WCAG 2.2 AA de tamaño mínimo de objetivo (24×24), sujeto a excepciones de espaciado.",
          severity: "review",
          kind: "revision",
        });
      }
      if ((rect.left < -2 || rect.right > viewportWidth + 2) && style.position !== "fixed") {
        found.push({
          selector: selectorFor(el),
          element: describeEl(el),
          dimensions: `${Math.round(rect.left)}-${Math.round(rect.right)}`,
          description: "Control interactivo parcialmente fuera del viewport.",
          severity: "P2",
          kind: "comprobado",
        });
      }
    }

    for (let i = 0; i < boxes.length; i += 1) {
      for (let j = i + 1; j < boxes.length; j += 1) {
        const a = boxes[i].rect;
        const b = boxes[j].rect;
        const overlapX = Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left));
        const overlapY = Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));
        const overlap = overlapX * overlapY;
        if (overlap <= 0) continue;
        const smaller = Math.min(a.width * a.height, b.width * b.height);
        if (smaller > 0 && overlap / smaller > 0.45) {
          found.push({
            selector: `${selectorFor(boxes[i].el)} | ${selectorFor(boxes[j].el)}`,
            element: `${describeEl(boxes[i].el)} / ${describeEl(boxes[j].el)}`,
            dimensions: `${Math.round(overlap)}px²`,
            description: "Dos controles interactivos se superponen de forma relevante.",
            severity: "P2",
            kind: "comprobado",
          });
        }
        const gapX = Math.max(0, Math.max(a.left, b.left) - Math.min(a.right, b.right));
        const gapY = Math.max(0, Math.max(a.top, b.top) - Math.min(a.bottom, b.bottom));
        if (overlap === 0 && gapX < 4 && gapY < 4 && gapX + gapY > 0) {
          found.push({
            selector: `${selectorFor(boxes[i].el)} | ${selectorFor(boxes[j].el)}`,
            element: `${describeEl(boxes[i].el)} / ${describeEl(boxes[j].el)}`,
            dimensions: `gap ${Math.round(Math.min(gapX || 99, gapY || 99))}px`,
            description: "Controles táctiles con separación menor a 4 px. Revisar, no es un error automático.",
            severity: "review",
            kind: "revision",
          });
        }
      }
    }

    for (const field of Array.from(document.querySelectorAll("input, select, textarea"))) {
      if (isHidden(field)) continue;
      const input = field as HTMLInputElement;
      if (input.scrollWidth > input.clientWidth + 2) {
        found.push({
          selector: selectorFor(field),
          element: input.placeholder || describeEl(field),
          dimensions: `${input.clientWidth}px visibles / ${input.scrollWidth}px de contenido`,
          description: "El texto o placeholder del control queda cortado en el ancho disponible.",
          severity: "P2",
          kind: "comprobado",
        });
      }
    }

    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    let node = walker.nextNode();
    while (node) {
      const text = (node.textContent ?? "").trim();
      const parent = node.parentElement;
      if (text && parent && !isHidden(parent) && !parent.closest("[aria-hidden='true']")) {
        const size = Number.parseFloat(window.getComputedStyle(parent).fontSize);
        if (size > 0 && size < 12) {
          found.push({
            selector: selectorFor(parent),
            element: text.slice(0, 40),
            dimensions: `${size}px`,
            description: "Texto menor a 12 px. Candidato a revisión, no un error automático.",
            severity: "review",
            kind: "revision",
          });
        } else if (size >= 12 && size < 14 && ["H1", "H2", "P", "BUTTON", "A"].includes(parent.tagName)) {
          found.push({
            selector: selectorFor(parent),
            element: text.slice(0, 40),
            dimensions: `${size}px`,
            description: "Texto principal menor a 14 px. Candidato a revisión.",
            severity: "review",
            kind: "revision",
          });
        }
      }
      node = walker.nextNode();
    }

    const dialog = document.querySelector("[role='dialog']");
    if (dialog) {
      const rect = dialog.getBoundingClientRect();
      if (rect.width > viewportWidth + 2 || rect.height > viewportHeight + 2) {
        found.push({
          selector: "[role='dialog']",
          element: "modal",
          dimensions: `${Math.round(rect.width)}x${Math.round(rect.height)}`,
          description: "El modal excede el viewport.",
          severity: "P1",
          kind: "comprobado",
        });
      }
    }

    const unique: Issue[] = [];
    const seen = new Set<string>();
    for (const issue of found) {
      const key = `${issue.selector}|${issue.description}|${issue.element}`;
      if (seen.has(key)) continue;
      seen.add(key);
      unique.push(issue);
    }
    const checked = unique.filter((item) => item.kind === "comprobado");
    const review = unique.filter((item) => item.kind === "revision").slice(0, 12);
    return [...checked, ...review].slice(0, 40);
  });

  for (const issue of issues) {
    recordFinding({
      page: pageName,
      device: device.id,
      resolution,
      scenario,
      screenshot,
      ...issue,
    });
  }
  return issues;
}
