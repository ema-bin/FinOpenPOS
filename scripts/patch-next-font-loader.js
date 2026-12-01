const fs = require("fs");
const path = require("path");

// Google a veces responde con /l/font?kit=... sin extensión.
// next/font 14.2.5 hace .exec(...)[1] y el build se cae. El archivo sigue siendo woff2.
const file = path.join(
  __dirname,
  "..",
  "node_modules",
  "next",
  "dist",
  "compiled",
  "@next",
  "font",
  "dist",
  "google",
  "loader.js"
);

const needle = "const ext = /\\.(woff|woff2|eot|ttf|otf)$/.exec(googleFontFileUrl)[1];";
const replacement = [
  "const extMatch = /\\.(woff|woff2|eot|ttf|otf)$/.exec(googleFontFileUrl);",
  '            const ext = extMatch ? extMatch[1] : "woff2";',
].join("\n");

if (!fs.existsSync(file)) {
  process.exit(0);
}

const source = fs.readFileSync(file, "utf8");
if (source.includes('extMatch ? extMatch[1] : "woff2"')) {
  process.exit(0);
}
if (!source.includes(needle)) {
  console.error("No se pudo ajustar next/font. La versión de next cambió.");
  process.exit(1);
}

fs.writeFileSync(file, source.replace(needle, replacement));
