/**
 * Adds (or replaces) a game's layout from a DeadSplit layout.xml:
 *
 *   node tools/add.ts <layout.xml> <game: zip, exe or data.win | g-key> --game "<title>"
 *     [--archive-id <n>] [--author <name>]... [--license MIT|CC0-1.0] [--source "<where from>"]
 *     [--icons <DeadSplit's Icons dir>]
 *
 * Works out the game's key from the game file (or takes it as given), converts the layout, copies
 * the icons it names from DeadSplit's Icons folder (by default the one next to the layout's
 * FangameInfo folder) into icons/, writes layouts/<key>.json, and checks it. Nothing is downloaded.
 */
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { parseArgs } from "node:util";
import { convertFile } from "./convert.ts";
import { type Attack, type Layout, type Meta, problems } from "./layout.ts";

/** Points every attack's icon at a file in `files` (lower-cased path -> real path), or drops it.
 *  Only names found in `files` survive, so nothing can point outside the Icons dir. Copied from
 *  the mod's `scripts/icons.ts`. */
export function bindIcons(layout: Layout, files: ReadonlyMap<string, string>): { used: Set<string>; dropped: number } {
  const used = new Set<string>();
  let dropped = 0;
  const walk = (attacks: Attack[] | undefined) => {
    for (const attack of attacks ?? []) {
      if (attack.icon !== undefined) {
        const found = files.get(attack.icon.replaceAll("\\", "/").toLowerCase());
        if (found) used.add((attack.icon = found));
        else {
          delete attack.icon;
          dropped += 1;
        }
      }
      walk(attack.attacks);
    }
  };
  for (const boss of layout.bosses) walk(boss.attacks);
  return { used, dropped };
}

if (import.meta.filename === process.argv[1]) {
  const { values: o, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      game: { type: "string" },
      "archive-id": { type: "string" },
      author: { type: "string", multiple: true, default: [] },
      license: { type: "string" },
      source: { type: "string" },
      icons: { type: "string" },
    },
  });
  const [xml, game] = positionals;
  if (!xml || !game || !o.game) {
    console.error('usage: node tools/add.ts <layout.xml> <game file | g-key> --game "<title>" [--archive-id n] [--author name]... [--license MIT] [--source text] [--icons dir]');
    process.exit(2);
  }
  const root = path.resolve(import.meta.dirname, "..");

  let key = game;
  if (!/^g-[0-9a-f]{16}$/u.test(game)) {
    const { keysOf } = await import("./key.ts");
    const keys = await keysOf(game);
    if (keys.length !== 1) {
      console.error(keys.length ? `several games in ${game}; pass the key instead:\n${keys.map((k) => `  ${k.key}  ${k.entry}`).join("\n")}` : `no readable game in ${game}`);
      process.exit(1);
    }
    key = keys[0]!.key;
  }

  const { layout, notes } = convertFile(readFileSync(xml));
  for (const n of notes) console.warn(`  cannot fire here: ${n.where}: ${n.what}`);

  const iconsDir = o.icons ?? path.join(path.dirname(xml), "..", "..", "Icons");
  const files = new Map<string, string>();
  if (existsSync(iconsDir)) {
    for (const entry of readdirSync(iconsDir, { recursive: true, withFileTypes: true })) {
      if (!entry.isFile() || !/\.png$/iu.test(entry.name)) continue;
      const rel = path.relative(iconsDir, path.join(entry.parentPath, entry.name)).split(path.sep).join("/");
      files.set(rel.toLowerCase(), rel);
    }
  }
  const { used, dropped } = bindIcons(layout, files);
  for (const rel of used) {
    const target = path.join(root, "icons", rel);
    const bytes = readFileSync(path.join(iconsDir, rel));
    if (existsSync(target) && !readFileSync(target).equals(bytes)) {
      console.error(`icons/${rel} already exists with other contents; rename one of them`);
      process.exit(1);
    }
    mkdirSync(path.dirname(target), { recursive: true });
    copyFileSync(path.join(iconsDir, rel), target);
  }
  if (dropped) console.warn(`  ${dropped} icon(s) not found in ${iconsDir}, left out`);

  const archiveId = o["archive-id"] === undefined ? undefined : Number(o["archive-id"]);
  const meta: Meta = { game: { title: o.game, ...(archiveId === undefined ? {} : { archiveId }) }, authors: o.author!, license: o.license, source: o.source };
  const out = { title: layout.title, ...meta, bosses: layout.bosses };
  const name = `${key}.json`;
  const file = path.join(root, "layouts", name);
  const replaced = existsSync(file);
  writeFileSync(file, `${JSON.stringify(out, null, 2)}\n`);
  const found = problems(name, JSON.parse(readFileSync(file, "utf8")), root);
  if (found.length) {
    console.error(found.join("\n"));
    process.exit(1);
  }
  console.log(`${replaced ? "replaced" : "added"} layouts/${name} (${layout.bosses.length} bosses, ${used.size} icons)`);
}
