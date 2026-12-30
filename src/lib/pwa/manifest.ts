/**
 * Web App Manifest de la experiencia de jugadores.
 * La marca instalada es "PadelCentral" (sin espacio), igual que en el resto
 * del producto. El scope es la raíz porque los complejos viven en /[slug];
 * el service worker, no el manifest, es el que mantiene al admin afuera.
 */
export const PLAYER_MANIFEST = {
  name: "PadelCentral",
  short_name: "PadelCentral",
  description: "Reservá turnos y seguí tus torneos desde tu celular.",
  id: "/jugar",
  start_url: "/jugar",
  scope: "/",
  display: "standalone",
  lang: "es-AR",
  dir: "ltr",
  background_color: "#0b1220",
  theme_color: "#0b1220",
  categories: ["sports", "lifestyle"],
  icons: [
    { src: "/meta/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
    { src: "/meta/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
    {
      src: "/meta/icon-maskable-512.png",
      sizes: "512x512",
      type: "image/png",
      purpose: "maskable",
    },
  ],
} as const;
