#!/usr/bin/env node
/**
 * Genera un par de claves VAPID. No las guarda en el repositorio.
 * Uso: node scripts/generate-vapid.mjs
 */
import { generateVAPIDKeys } from "web-push";

const keys = generateVAPIDKeys();
console.log("Guardá estas claves en el entorno. No las subas al repositorio.\n");
console.log(`VAPID_PUBLIC_KEY=${keys.publicKey}`);
console.log(`VAPID_PRIVATE_KEY=${keys.privateKey}`);
console.log("VAPID_SUBJECT=mailto:notificaciones@padelcentral.com.ar");
console.log("\nUsá un par distinto para desarrollo, preview y producción.");
console.log("Si rotás las claves, las suscripciones existentes dejan de servir y hay que volver a activar.");
