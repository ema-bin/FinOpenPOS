#!/usr/bin/env node
/** Validación local del Flow JSON. No reemplaza la validación oficial de Meta. */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const file = resolve("whatsapp/flows/pcp-availability.flow.json");
const flow = JSON.parse(readFileSync(file, "utf8"));
const errors = [];

if (flow.version !== "7.3") errors.push("version debe ser 7.3");
if (flow.data_api_version !== "4.0") errors.push("data_api_version debe ser 4.0");
if (!flow.routing_model?.SELECT_DATE?.includes("RESULTS")) {
  errors.push("SELECT_DATE debe rutear a RESULTS");
}
if (!Array.isArray(flow.screens) || flow.screens.length !== 2) {
  errors.push("se esperan las pantallas SELECT_DATE y RESULTS");
}

const ids = new Set((flow.screens ?? []).map((screen) => screen.id));
if (!ids.has("SELECT_DATE") || !ids.has("RESULTS")) {
  errors.push("faltan identificadores de pantalla");
}

const results = flow.screens.find((screen) => screen.id === "RESULTS");
if (!results?.terminal) errors.push("RESULTS debe ser terminal");

const select = flow.screens.find((screen) => screen.id === "SELECT_DATE");
const calendar = JSON.stringify(select ?? {}).includes("CalendarPicker");
if (!calendar) errors.push("SELECT_DATE debe usar CalendarPicker");

if (errors.length) {
  console.error("Flow JSON inválido:");
  for (const error of errors) console.error(`- ${error}`);
  process.exit(1);
}

console.log("Validación local OK. Falta la validación oficial en Meta.");
