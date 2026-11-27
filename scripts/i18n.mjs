#!/usr/bin/env node
/**
 * Translation sheets for the dictionaries in lib/i18n/dictionaries.
 *
 *   node scripts/i18n.mjs export [file.csv]            every key, its English text and one column per language
 *   node scripts/i18n.mjs import <file.csv> [--locale am,so] [--dry-run]
 *
 * The sheet is CSV (UTF-8 with a byte-order mark, so Excel and LibreOffice
 * open it with Ethiopic and Arabic intact). Columns: key, en, then am, om,
 * so, ar, ti. A key is the dotted path of a string, e.g.
 * "portal.wizard.saveNow" or "transparency.faq.items.0.question". A cell is
 * left empty when that language still has the English text; an empty cell on
 * import means "not translated yet", and the page shows English there.
 *
 * Import refuses the sheet when a key is missing, added, repeated or empty,
 * so a sheet made from an older version is caught; export a fresh one and
 * copy the translations across. It rewrites lib/i18n/dictionaries/<lang>/
 * <namespace>.ts for every language column that has any text (or only those
 * named with --locale). Run `pnpm typecheck && pnpm test` afterwards.
 *
 * Needs Node 22.18+ (it loads the TypeScript dictionaries with Node's type
 * stripping).
 */
import { readFileSync, writeFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { existsSync } from "node:fs";

// Node notes that the .ts files are parsed as ES modules; that is expected here.
process.removeAllListeners("warning");
process.on("warning", (warning) => {
  if (warning.code !== "MODULE_TYPELESS_PACKAGE_JSON") console.warn(warning);
});

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const DICTIONARIES = join(ROOT, "lib", "i18n", "dictionaries");
const LOCALES = ["en", "am", "om", "so", "ar", "ti"];
const NAMES = { am: "Amharic", om: "Afaan Oromoo", so: "Somali", ar: "Arabic", ti: "Tigrinya" };

// The dictionaries import "../en/account" and "@/lib/...": resolve those to .ts files.
registerHooks({
  resolve(specifier, context, nextResolve) {
    let target = null;
    if (specifier.startsWith("@/")) target = join(ROOT, specifier.slice(2));
    else if ((specifier.startsWith("./") || specifier.startsWith("../")) && context.parentURL?.startsWith("file:")) {
      target = resolve(dirname(fileURLToPath(context.parentURL)), specifier);
    }
    if (target && !/\.[cm]?[jt]s$/.test(target)) {
      for (const candidate of [`${target}.ts`, join(target, "index.ts")]) {
        if (existsSync(candidate)) return nextResolve(pathToFileURL(candidate).href, context);
      }
    }
    return nextResolve(specifier, context);
  },
});

async function loadDictionary(locale) {
  const loaded = await import(pathToFileURL(join(DICTIONARIES, locale, "index.ts")).href);
  return loaded.default;
}

/** Every string as [path, text], in the English order. */
function leaves(value, prefix = "") {
  if (typeof value === "string") return [[prefix, value]];
  if (Array.isArray(value)) return value.flatMap((item, index) => leaves(item, `${prefix}.${index}`));
  if (value && typeof value === "object") {
    return Object.entries(value).flatMap(([key, item]) => leaves(item, prefix ? `${prefix}.${key}` : key));
  }
  throw new Error(`${prefix} is not text (${typeof value})`);
}

function textAt(tree, path) {
  let node = tree;
  for (const part of path.split(".")) {
    if (node === null || typeof node !== "object" || !Object.prototype.hasOwnProperty.call(node, part)) return undefined;
    node = node[part];
  }
  return typeof node === "string" ? node : undefined;
}

// ---- CSV (RFC 4180) -----------------------------------------------------------

function csvCell(value) {
  return /[",\r\n]/.test(value) || /^\s|\s$/.test(value) ? `"${value.replaceAll('"', '""')}"` : value;
}

export function toCsv(rows) {
  return `﻿${rows.map((row) => row.map(csvCell).join(",")).join("\r\n")}\r\n`;
}

export function parseCsv(text) {
  const source = text.replace(/^﻿/, "");
  const rows = [];
  let row = [];
  let cell = "";
  let quoted = false;
  for (let index = 0; index < source.length; index += 1) {
    const char = source[index];
    if (quoted) {
      if (char === '"' && source[index + 1] === '"') {
        cell += '"';
        index += 1;
      } else if (char === '"') quoted = false;
      else cell += char;
    } else if (char === '"' && cell === "") quoted = true;
    else if (char === ",") {
      row.push(cell);
      cell = "";
    } else if (char === "\n" || char === "\r") {
      if (char === "\r" && source[index + 1] === "\n") index += 1;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
    } else cell += char;
  }
  if (quoted) throw new Error("The sheet ends inside a quoted cell.");
  if (cell !== "" || row.length > 0) {
    row.push(cell);
    rows.push(row);
  }
  return rows.filter((cells) => cells.some((value) => value !== ""));
}

// ---- export -------------------------------------------------------------------

async function exportSheet(file) {
  const dictionaries = Object.fromEntries(await Promise.all(LOCALES.map(async (locale) => [locale, await loadDictionary(locale)])));
  const rows = [["key", ...LOCALES]];
  for (const [key, english] of leaves(dictionaries.en)) {
    const cells = LOCALES.slice(1).map((locale) => {
      const text = textAt(dictionaries[locale], key);
      return text === undefined || text === english ? "" : text;
    });
    rows.push([key, english, ...cells]);
  }
  writeFileSync(file, toCsv(rows));
  console.log(`Wrote ${rows.length - 1} keys to ${file}. Empty cells are still English.`);
}

// ---- import -------------------------------------------------------------------

/** The English tree with each string replaced by the sheet's text (English where empty). */
function rebuild(value, column, prefix = "") {
  if (typeof value === "string") return column.get(prefix) || value;
  if (Array.isArray(value)) return value.map((item, index) => rebuild(item, column, `${prefix}.${index}`));
  return Object.fromEntries(
    Object.entries(value).map(([key, item]) => [key, rebuild(item, column, prefix ? `${prefix}.${key}` : key)]),
  );
}

function namespaceFile(locale, namespace, value) {
  return `/**
 * ${NAMES[locale]} strings: ${namespace} namespace.
 *
 * Imported from a translation sheet with \`node scripts/i18n.mjs import\`
 * (README, "Translations"). Change the text in the sheet and import it again;
 * a key left empty there reads as the English text.
 */
import type { Messages } from "@/lib/i18n/messages";
import type en from "../en/${namespace}";

const ${namespace}: Messages<typeof en> = ${JSON.stringify(value, null, 2)};

export default ${namespace};
`;
}

async function importSheet(file, options) {
  const rows = parseCsv(readFileSync(file, "utf8"));
  const [header, ...body] = rows;
  if (!header || header[0] !== "key" || header[1] !== "en") throw new Error('The first row must start with "key,en".');
  const unknown = header.slice(2).filter((column) => !LOCALES.includes(column) || column === "en");
  if (unknown.length) throw new Error(`Unknown language columns: ${unknown.join(", ")}.`);

  const english = await loadDictionary("en");
  const expected = leaves(english);
  const expectedKeys = new Set(expected.map(([key]) => key));
  const seen = new Map();
  const problems = [];
  for (const [index, row] of body.entries()) {
    const key = row[0]?.trim();
    if (!key) problems.push(`Row ${index + 2} has no key.`);
    else if (seen.has(key)) problems.push(`Key ${key} appears twice (rows ${seen.get(key)} and ${index + 2}).`);
    else seen.set(key, index + 2);
  }
  const missing = [...expectedKeys].filter((key) => !seen.has(key));
  const extra = [...seen.keys()].filter((key) => !expectedKeys.has(key));
  if (missing.length) problems.push(`Missing keys (${missing.length}): ${missing.slice(0, 20).join(", ")}${missing.length > 20 ? ", …" : ""}`);
  if (extra.length) problems.push(`Keys the dictionaries don't have (${extra.length}): ${extra.slice(0, 20).join(", ")}${extra.length > 20 ? ", …" : ""}`);
  if (problems.length) throw new Error(`The sheet doesn't match the dictionaries. Export a fresh sheet and copy the translations across.\n- ${problems.join("\n- ")}`);

  const changedSource = expected.filter(([key, text]) => body[seen.get(key) - 2][1] !== text).map(([key]) => key);
  if (changedSource.length) {
    console.warn(`Warning: the English text changed since this sheet was made for ${changedSource.length} keys (e.g. ${changedSource.slice(0, 5).join(", ")}). Check those translations.`);
  }

  const wanted = options.locales ?? header.slice(2);
  for (const locale of wanted) {
    const column = header.indexOf(locale);
    if (column < 2) throw new Error(`The sheet has no ${locale} column.`);
    // Spaces at either end are kept: some strings sit next to a link ("See " + link).
    const texts = new Map(body.map((row) => [row[0].trim(), (row[column] ?? "").trim() === "" ? "" : row[column]]));
    if (!options.locales && [...texts.values()].every((text) => text === "")) {
      console.log(`${locale}: no text in the sheet, left as it is.`);
      continue;
    }
    const translated = [...texts.values()].filter(Boolean).length;
    for (const [namespace, value] of Object.entries(english)) {
      const target = join(DICTIONARIES, locale, `${namespace}.ts`);
      const content = namespaceFile(locale, namespace, rebuild(value, texts, namespace));
      if (!options.dryRun) writeFileSync(target, content);
    }
    console.log(`${locale}: ${translated} of ${expected.length} keys translated${options.dryRun ? " (dry run, nothing written)" : ""}.`);
  }
}

// ---- command line -------------------------------------------------------------

async function main(argv) {
  const [command, ...rest] = argv;
  if (command === "export") return exportSheet(resolve(rest[0] ?? "translations.csv"));
  if (command === "import" && rest[0]) {
    const localeFlag = rest.indexOf("--locale");
    const locales = localeFlag >= 0 ? rest[localeFlag + 1]?.split(",").map((value) => value.trim()) : undefined;
    if (locales?.some((locale) => !LOCALES.includes(locale) || locale === "en")) {
      throw new Error(`--locale takes ${LOCALES.slice(1).join(", ")}.`);
    }
    return importSheet(resolve(rest[0]), { locales, dryRun: rest.includes("--dry-run") });
  }
  console.log("Usage: node scripts/i18n.mjs export [file.csv]\n       node scripts/i18n.mjs import <file.csv> [--locale am,so] [--dry-run]");
  process.exitCode = command ? 1 : 0;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2)).catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
