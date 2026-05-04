#!/usr/bin/env node
/**
 * agent-skill — Instalador de skills para OpenCode
 * Instala skills en ~/.config/opencode/skills/<name>/SKILL.md
 *
 * Uso:
 *   agent-skill list              Lista todos los skills disponibles
 *   agent-skill install <name>    Instala un skill concreto
 *   agent-skill install --all     Instala todos los skills del registro
 *   agent-skill remove <name>     Elimina un skill instalado
 *   agent-skill info <name>       Muestra info de un skill
 *   agent-skill --help            Muestra ayuda
 */

import { readFileSync, writeFileSync, mkdirSync, existsSync, rmSync, readdirSync } from "node:fs";
import { join, dirname } from "node:path";
import { homedir } from "node:os";
import { fileURLToPath } from "node:url";

// ── Constantes ────────────────────────────────────────────────

const __dirname = dirname(fileURLToPath(import.meta.url));
const REGISTRY_PATH = join(__dirname, "..", "skills-registry", "index.json");

// Lee la versión desde package.json (siempre correcta, incluso con npx)
const VERSION = (() => {
  try {
    return JSON.parse(readFileSync(join(__dirname, "..", "package.json"), "utf-8")).version ?? "0.1.0";
  } catch {
    return "0.1.0";
  }
})();

// URL del registro en GitHub — actualizable sin tocar npm
// Registro remoto en GitHub — se descarga siempre la versión más actualizada
const REGISTRY_URL =
  "https://raw.githubusercontent.com/RigoKNDev/agent-skill/main/skills-registry/index.json";

// Ruta de instalación según la doc oficial de OpenCode
const INSTALL_DIR = join(homedir(), ".config", "opencode", "skills");

// Colores ANSI
const R      = "\x1b[0m";
const BOLD   = "\x1b[1m";
const DIM    = "\x1b[2m";
const GREEN  = "\x1b[32m";
const CYAN   = "\x1b[36m";
const YELLOW = "\x1b[33m";
const RED    = "\x1b[31m";

// ── Utilidades de UI ──────────────────────────────────────────

const log   = (...args) => console.log(...args);
const bold  = (s) => `${BOLD}${s}${R}`;
const dim   = (s) => `${DIM}${s}${R}`;
const green = (s) => `${GREEN}${s}${R}`;
const cyan  = (s) => `${CYAN}${s}${R}`;
const yellow = (s) => `${YELLOW}${s}${R}`;
const red   = (s) => `${RED}${s}${R}`;

function printBanner() {
  log();
  log(`  ${bold(cyan("agent-skill"))} ${dim(`v${VERSION}`)}`);
  log(`  ${dim("Gestiona tus skills para OpenCode")}`);
  log();
}

function printHelp() {
  log(`
  ${bold("agent-skill")} — Instala y gestiona skills para OpenCode

  ${bold("Uso:")}
    agent-skill list                Lista skills disponibles en el registro
    agent-skill install ${dim("<name>")}     Instala un skill por nombre
    agent-skill install --all       Instala todos los skills del registro
    agent-skill remove ${dim("<name>")}      Elimina un skill instalado
    agent-skill installed           Lista los skills actualmente instalados
    agent-skill info ${dim("<name>")}        Muestra información de un skill
    agent-skill --help              Muestra este mensaje

  ${bold("Destino de instalación:")}
    ${dim(INSTALL_DIR + "/<name>/SKILL.md")}

  ${bold("Ejemplos:")}
    agent-skill install frontend-design
    agent-skill install react-best-practices
    agent-skill install --all
    agent-skill list
    agent-skill remove tailwind-design-system
`);
}

// ── Registro (remoto con fallback local) ──────────────────────

async function loadRegistry() {
  // 1. Intentar descargar el registro actualizado desde GitHub
  try {
    const res = await fetch(REGISTRY_URL, {
      headers: { "User-Agent": `agent-skill/${VERSION}` },
      signal: AbortSignal.timeout(5_000),
    });
    if (res.ok) {
      return await res.json();
    }
  } catch {
    // Sin internet o GitHub caído → fallback al registro local
  }

  // 2. Fallback: registro local incluido en el paquete npm
  try {
    log(dim("  ⚠ Sin conexión. Usando registro local (puede estar desactualizado)."));
    log();
    return JSON.parse(readFileSync(REGISTRY_PATH, "utf-8"));
  } catch {
    log(red("  ✘ No se pudo cargar el registro de skills."));
    process.exit(1);
  }
}

// ── Skills instalados ─────────────────────────────────────────

function getInstalledSkills() {
  if (!existsSync(INSTALL_DIR)) return [];
  try {
    return readdirSync(INSTALL_DIR, { withFileTypes: true })
      .filter((e) => e.isDirectory() && existsSync(join(INSTALL_DIR, e.name, "SKILL.md")))
      .map((e) => e.name);
  } catch {
    return [];
  }
}

function isInstalled(name) {
  return existsSync(join(INSTALL_DIR, name, "SKILL.md"));
}

// ── Descargar contenido de un skill ──────────────────────────

async function fetchSkillContent(entry) {
  // Todos los skills se descargan siempre desde su fuente oficial en GitHub
  if (entry.source) {
    try {
      const res = await fetch(entry.source, {
        headers: { "User-Agent": `agent-skill/${VERSION}` },
        signal: AbortSignal.timeout(10_000),
      });
      if (res.ok) return await res.text();
      throw new Error(`El servidor devolvió ${res.status}`);
    } catch (err) {
      throw new Error(
        `No se pudo descargar "${entry.name}"\n` +
        `  Fuente: ${entry.source}\n` +
        `  Comprueba tu conexión a internet e inténtalo de nuevo.`
      );
    }
  }

  throw new Error(`El skill "${entry.name}" no tiene fuente configurada en el registro.`);
}

// ── Instalar un skill ─────────────────────────────────────────

async function installSkill(name, registry, { quiet = false } = {}) {
  const entry = registry.skills[name];
  if (!entry) {
    log(red(`  ✘ Skill "${name}" no encontrado en el registro.`));
    log(dim(`  Usa "agent-skill list" para ver los disponibles.`));
    return false;
  }

  const skillDir  = join(INSTALL_DIR, name);
  const skillPath = join(skillDir, "SKILL.md");
  const alreadyInstalled = isInstalled(name);

  if (!quiet) {
    const status = alreadyInstalled ? dim(" (actualizando)") : "";
    process.stdout.write(`  ${cyan("⟳")} ${bold(name)}${status}...`);
  }

  try {
    const content = await fetchSkillContent(entry);
    mkdirSync(skillDir, { recursive: true });
    writeFileSync(skillPath, content, "utf-8");

    if (!quiet) {
      process.stdout.write(`\r  ${green("✔")} ${bold(name)}${" ".repeat(20)}\n`);
    }
    return true;
  } catch (err) {
    if (!quiet) {
      process.stdout.write(`\r  ${red("✘")} ${bold(name)} — ${err.message}\n`);
    }
    return false;
  }
}

// ── Comandos ──────────────────────────────────────────────────

function cmdList(registry) {
  const installed = new Set(getInstalledSkills());
  const skills    = Object.values(registry.skills);

  log(`  ${cyan("◆")} ${bold("Skills disponibles")} ${dim(`(${skills.length} en el registro)`)}`);
  log();

  const maxNameLen = Math.max(...skills.map((s) => s.name.length));

  for (const skill of skills) {
    const tick = installed.has(skill.name) ? green("✔") : dim("○");
    const name = bold(cyan(skill.name.padEnd(maxNameLen + 2)));
    const tags = skill.tags.map((t) => dim(`#${t}`)).join(" ");
    log(`  ${tick} ${name} ${dim(skill.description)}`);
    log(`    ${" ".repeat(maxNameLen + 3)}${tags}`);
  }

  log();
  if (installed.size > 0) {
    log(dim(`  ${green("✔")} = instalado (${installed.size}/${skills.length})`));
  }
  log(dim(`  Instala con: agent-skill install <nombre>`));
  log();
}

function cmdInstalled() {
  const installed = getInstalledSkills();
  if (installed.length === 0) {
    log(`  ${yellow("○")} No hay skills instalados todavía.`);
    log(dim(`  Usa "agent-skill list" para ver los disponibles.`));
    log();
    return;
  }

  log(`  ${cyan("◆")} ${bold("Skills instalados")} ${dim(`(${installed.length})`)}`);
  log(`  ${dim(INSTALL_DIR)}`);
  log();
  for (const name of installed.sort()) {
    log(`  ${green("✔")} ${bold(name)}`);
  }
  log();
}

function cmdInfo(name, registry) {
  const entry = registry.skills[name];
  if (!entry) {
    log(red(`  ✘ Skill "${name}" no encontrado en el registro.`));
    return;
  }

  const installed = isInstalled(name);
  log();
  log(`  ${cyan("◆")} ${bold(name)}`);
  log();
  log(`  ${bold("Descripción:")} ${entry.description}`);
  log(`  ${bold("Tags:")}        ${entry.tags.join(", ")}`);
  log(`  ${bold("Fuente:")}      ${entry.source}`);
  log(`  ${bold("Estado:")}      ${installed ? green("✔ instalado") : dim("no instalado")}`);
  if (installed) {
    log(`  ${bold("Ruta:")}        ${dim(join(INSTALL_DIR, name, "SKILL.md"))}`);
  }
  log();
}

function cmdRemove(name) {
  const skillDir = join(INSTALL_DIR, name);
  if (!existsSync(skillDir)) {
    log(red(`  ✘ Skill "${name}" no está instalado.`));
    return;
  }
  try {
    rmSync(skillDir, { recursive: true });
    log(green(`  ✔ Skill "${name}" eliminado correctamente.`));
  } catch (err) {
    log(red(`  ✘ Error al eliminar: ${err.message}`));
  }
}

async function cmdInstallAll(registry) {
  const skills = Object.keys(registry.skills);
  log(`  ${cyan("◆")} ${bold("Instalando todos los skills...")} ${dim(`(${skills.length})`)}`);
  log();

  let ok = 0, fail = 0;
  const start = Date.now();

  for (const name of skills) {
    const success = await installSkill(name, registry);
    if (success) ok++; else fail++;
  }

  const elapsed = ((Date.now() - start) / 1000).toFixed(1);
  log();
  if (fail === 0) {
    log(green(bold(`  ✔ ${ok} skills instalados en ${elapsed}s`)));
  } else {
    log(yellow(`  ${green(`${ok} instalados`)}, ${red(`${fail} fallaron`)} — ${elapsed}s`));
  }
  log(dim(`  Ubicación: ${INSTALL_DIR}`));
  log();
}

async function cmdInstallOne(name, registry) {
  log(`  ${cyan("◆")} ${bold("Instalando skill:")} ${name}`);
  log();

  const success = await installSkill(name, registry);
  if (success) {
    log();
    log(dim(`  Ubicación: ${join(INSTALL_DIR, name, "SKILL.md")}`));
    log();
    log(dim(`  OpenCode lo detectará automáticamente al próximo arranque.`));
  }
  log();
}

// ── Main ──────────────────────────────────────────────────────

async function main() {
  const args = process.argv.slice(2);
  const cmd  = args[0];

  if (!cmd || cmd === "--help" || cmd === "-h") {
    printBanner();
    printHelp();
    process.exit(0);
  }

  printBanner();

  // El registro se carga siempre desde GitHub (con fallback local)
  const registry = await loadRegistry();

  switch (cmd) {
    case "list":
      cmdList(registry);
      break;

    case "installed":
      cmdInstalled();
      break;

    case "info": {
      const name = args[1];
      if (!name) {
        log(red("  ✘ Debes especificar un nombre de skill."));
        log(dim("  Ejemplo: agent-skill info react-best-practices"));
        process.exit(1);
      }
      cmdInfo(name, registry);
      break;
    }

    case "remove": {
      const name = args[1];
      if (!name) {
        log(red("  ✘ Debes especificar un nombre de skill."));
        log(dim("  Ejemplo: agent-skill remove react-best-practices"));
        process.exit(1);
      }
      cmdRemove(name);
      break;
    }

    case "install": {
      const target = args[1];
      if (!target) {
        log(red("  ✘ Debes especificar un nombre de skill o --all."));
        log(dim("  Ejemplo: agent-skill install react-best-practices"));
        log(dim("  Ejemplo: agent-skill install --all"));
        process.exit(1);
      }
      if (target === "--all") {
        await cmdInstallAll(registry);
      } else {
        await cmdInstallOne(target, registry);
      }
      break;
    }

    default:
      log(red(`  ✘ Comando desconocido: "${cmd}"`));
      log(dim(`  Usa "agent-skill --help" para ver los comandos disponibles.`));
      process.exit(1);
  }
}

main().catch((err) => {
  console.error(red(`\n  Error: ${err.message}\n`));
  process.exit(1);
});
