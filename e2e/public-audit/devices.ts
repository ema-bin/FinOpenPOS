import { devices, type PlaywrightTestOptions } from "@playwright/test";
import { AUDIT_LOCALE, AUDIT_TIMEZONE, auditSuite } from "./env";

export type AuditCategory = "mobile" | "tablet" | "desktop";

export type AuditDevice = {
  id: string;
  label: string;
  category: AuditCategory;
  functional: boolean;
  landscape?: boolean;
  requested: { width: number; height: number };
  use: PlaywrightTestOptions;
};

const localeTimezone = {
  locale: AUDIT_LOCALE,
  timezoneId: AUDIT_TIMEZONE,
  colorScheme: "dark" as const,
};

function fromOfficial(
  name: string,
  viewport: { width: number; height: number },
  extras: PlaywrightTestOptions = {}
): PlaywrightTestOptions {
  const official = devices[name];
  return {
    ...official,
    ...localeTimezone,
    viewport,
    ...extras,
  };
}

export const ALL_DEVICES: AuditDevice[] = [
  {
    id: "iphone-se",
    label: "iPhone SE",
    category: "mobile",
    functional: false,
    requested: { width: 375, height: 667 },
    use: fromOfficial("iPhone SE", { width: 375, height: 667 }),
  },
  {
    id: "iphone-13",
    label: "iPhone 13",
    category: "mobile",
    functional: true,
    requested: { width: 390, height: 844 },
    use: fromOfficial("iPhone 13", { width: 390, height: 844 }),
  },
  {
    id: "iphone-14-pro-max",
    label: "iPhone 14 Pro Max",
    category: "mobile",
    functional: false,
    requested: { width: 430, height: 932 },
    use: fromOfficial("iPhone 14 Pro Max", { width: 430, height: 932 }),
  },
  {
    id: "android-small",
    label: "Android pequeño",
    category: "mobile",
    functional: true,
    requested: { width: 360, height: 800 },
    use: {
      ...devices["Galaxy S8"],
      ...localeTimezone,
      viewport: { width: 360, height: 800 },
      isMobile: true,
      hasTouch: true,
    },
  },
  {
    id: "android-standard",
    label: "Android estándar",
    category: "mobile",
    functional: false,
    requested: { width: 412, height: 915 },
    use: {
      ...devices["Pixel 5"],
      ...localeTimezone,
      viewport: { width: 412, height: 915 },
      isMobile: true,
      hasTouch: true,
    },
  },
  {
    id: "mobile-320",
    label: "Mobile muy pequeño",
    category: "mobile",
    functional: false,
    requested: { width: 320, height: 568 },
    use: {
      ...devices["iPhone SE"],
      ...localeTimezone,
      viewport: { width: 320, height: 568 },
    },
  },
  {
    id: "iphone-13-landscape",
    label: "iPhone 13 horizontal",
    category: "mobile",
    functional: false,
    landscape: true,
    requested: { width: 844, height: 390 },
    use: fromOfficial("iPhone 13 landscape", { width: 844, height: 390 }),
  },
  {
    id: "ipad",
    label: "iPad",
    category: "tablet",
    functional: true,
    requested: { width: 768, height: 1024 },
    use: fromOfficial("iPad Mini", { width: 768, height: 1024 }),
  },
  {
    id: "tablet-landscape",
    label: "Tablet horizontal",
    category: "tablet",
    functional: false,
    landscape: true,
    requested: { width: 1024, height: 768 },
    use: fromOfficial("iPad Mini landscape", { width: 1024, height: 768 }),
  },
  {
    id: "notebook",
    label: "Notebook",
    category: "desktop",
    functional: true,
    requested: { width: 1366, height: 768 },
    use: {
      ...devices["Desktop Chrome"],
      ...localeTimezone,
      viewport: { width: 1366, height: 768 },
    },
  },
  {
    id: "desktop",
    label: "Desktop",
    category: "desktop",
    functional: false,
    requested: { width: 1440, height: 900 },
    use: {
      ...devices["Desktop Chrome"],
      ...localeTimezone,
      viewport: { width: 1440, height: 900 },
    },
  },
  {
    id: "fullhd",
    label: "Full HD",
    category: "desktop",
    functional: false,
    requested: { width: 1920, height: 1080 },
    use: {
      ...devices["Desktop Chrome"],
      ...localeTimezone,
      viewport: { width: 1920, height: 1080 },
    },
  },
];

export function devicesForSuite(suite = auditSuite()): AuditDevice[] {
  if (suite === "quick") return ALL_DEVICES.filter((device) => device.id === "iphone-13" || device.id === "android-small");
  if (suite === "mobile") return ALL_DEVICES.filter((device) => device.category === "mobile");
  if (suite === "tablet") return ALL_DEVICES.filter((device) => device.category === "tablet");
  if (suite === "desktop") return ALL_DEVICES.filter((device) => device.category === "desktop");
  return ALL_DEVICES;
}

export function deviceById(id: string): AuditDevice {
  const device = ALL_DEVICES.find((item) => item.id === id);
  if (!device) throw new Error(`Dispositivo de auditoría desconocido: ${id}`);
  return device;
}
