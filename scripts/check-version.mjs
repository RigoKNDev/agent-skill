#!/usr/bin/env node
/**
 * scripts/check-version.mjs
 * Comprobaciones antes de publicar en npm.
 * Se ejecuta automáticamente con `npm publish` via "prepublishOnly".
 */

import { readFileSync, existsSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = join(__dirname, "..");

const R = "\x1b[0m";
const GREEN = "\x1b[32m";
const RED = "\x1b[31m";
const YELLOW = "\x1b[33m";
const BOLD = "\x1b[1m";

let errors = 0;
let warnings = 0;

const ok   = (msg) => console.log(`  ${GREEN}✔${R} ${msg}`);
const fail = (msg) => { console.log(`  ${RED}✘ ${msg}${R}`); errors++; };
const warn = (msg) => { console.log(`  ${YELLOW}⚠ ${msg}${R}`); warnings++; };

console.log(`\n  ${BOLD}Comprobaciones pre-publicación${R}\n`);

const pkg = JSON.parse(readFileSync(join(root, "package.json"), "utf-8"));

// Nombre correcto (acepta con o sin scope)
if (!pkg.name.includes("agent-skill")) {
  fail(`El nombre del paquete debe contener "agent-skill", encontrado: "${pkg.name}"`);
} else {
  ok(`Nombre del paquete: ${pkg.name}`);
}

// Author relleno
if (!pkg.author || pkg.author.toLowerCase().includes("tu nombre")) {
  warn(`Rellena el campo "author" en package.json`);
} else {
  ok(`Author: ${pkg.author}`);
}

// Repositorio configurado
if (!pkg.repository?.url || pkg.repository.url.toLowerCase().includes("tuusuario")) {
  warn(`Actualiza la URL del repositorio en package.json`);
} else {
  ok(`Repositorio configurado`);
}

// Archivos requeridos
for (const file of ["README.md", "LICENSE", "src/index.mjs", "src/builtins.mjs", "skills-registry/index.json"]) {
  if (existsSync(join(root, file))) {
    ok(`Archivo presente: ${file}`);
  } else {
    fail(`Archivo faltante: ${file}`);
  }
}

// Shebang en el CLI
const cli = readFileSync(join(root, "src/index.mjs"), "utf-8");
if (cli.startsWith("#!/usr/bin/env node")) {
  ok(`Shebang presente en src/index.mjs`);
} else {
  fail(`Falta el shebang "#!/usr/bin/env node" en src/index.mjs`);
}

// Registro válido
const registry = JSON.parse(readFileSync(join(root, "skills-registry/index.json"), "utf-8"));
const skillCount = Object.keys(registry.skills || {}).length;
if (skillCount > 0) {
  ok(`Registro válido con ${skillCount} skills`);
} else {
  fail(`El registro no contiene skills`);
}

// URL del registro remoto actualizada
const indexMjs = readFileSync(join(root, "src/index.mjs"), "utf-8");
if (indexMjs.includes("TUUSUARIO")) {
  warn(`Cambia TUUSUARIO por tu usuario real de GitHub en src/index.mjs (REGISTRY_URL)`);
} else {
  ok(`URL del registro remoto configurada`);
}

// Versión semver
if (/^\d+\.\d+\.\d+$/.test(pkg.version)) {
  ok(`Versión semver válida: ${pkg.version}`);
} else {
  fail(`Versión no válida: "${pkg.version}" (debe ser X.Y.Z)`);
}

// Resumen
console.log();
if (errors > 0) {
  console.log(`  ${RED}${BOLD}✘ ${errors} error(es). Corrige antes de publicar.${R}\n`);
  process.exit(1);
} else if (warnings > 0) {
  console.log(`  ${YELLOW}⚠ ${warnings} aviso(s). Puedes publicar pero revísalos.${R}\n`);
} else {
  console.log(`  ${GREEN}${BOLD}✔ Todo correcto. Listo para publicar.${R}\n`);
}
