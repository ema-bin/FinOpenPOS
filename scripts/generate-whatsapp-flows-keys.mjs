#!/usr/bin/env node
/**
 * Genera un par RSA 2048 para WhatsApp Flows.
 * Escribe la clave privada en --out y muestra solo la pública.
 * No sube la clave a Meta.
 */
import { generateKeyPairSync } from "node:crypto";
import { writeFileSync } from "node:fs";

const outIndex = process.argv.indexOf("--out");
const outPath = outIndex >= 0 ? process.argv[outIndex + 1] : "";
if (!outPath) {
  console.error("Uso: node scripts/generate-whatsapp-flows-keys.mjs --out <ruta-privada.pem>");
  process.exit(1);
}

const passphrase = process.env.WHATSAPP_FLOWS_PRIVATE_KEY_PASSPHRASE || "";
const { publicKey, privateKey } = generateKeyPairSync("rsa", {
  modulusLength: 2048,
  publicKeyEncoding: { type: "spki", format: "pem" },
  privateKeyEncoding: passphrase
    ? { type: "pkcs8", format: "pem", cipher: "aes-256-cbc", passphrase }
    : { type: "pkcs8", format: "pem" },
});

writeFileSync(outPath, privateKey, { encoding: "utf8", mode: 0o600 });
console.log("Clave privada escrita en el archivo indicado. No la subas al repositorio.");
console.log("Clave pública para registrar en Meta:\n");
console.log(publicKey);
