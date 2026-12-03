/**
 * The layout format, and the checks every layout in this repository passes.
 *
 * The types, `isLayout` and `support` are copied from the mod, `src/tracker.ts` in
 * github.com/QuentinJanuel/sculptr-deadsplit: keep them in step with it.
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";

export type TriggerType =
  | "GameRestart"
  | "PrevAttackEnd"
  | "PrevAttackStart"
  | "AttackStart"
  | "AttackEnd"
  | "BossStart"
  | "ParentStart"
  | "PrevBossClear"
  | "AllAttacksClear"
  | "TimePassed"
  | "BossShow"
  | "Death"
  | "Null"
  | "Room"
  | "GameSave"
  | "Unsupported";

export interface Trigger {
  type: TriggerType;
  /** Seconds between the trigger firing and its effect. */
  delay?: number;
  /** AttackStart, AttackEnd: the attack's `name`. */
  attack?: string;
  /** TimePassed: this many seconds after `from` started. */
  seconds?: number;
  from?: "boss" | "self" | "parent";
  /** Room: entered this room, any room but `exclude`, or one in `min..max`. */
  value?: number;
  exclude?: number;
  min?: number;
  max?: number;
  /** GameSave: saved in this room, inside these bounds. Each one optional. */
  room?: number;
  left?: number;
  top?: number;
  right?: number;
  bottom?: number;
  /** Unsupported: what the original asked for. */
  what?: string;
}

export interface Attack {
  name: string;
  display?: string;
  icon?: string;
  start: Trigger[];
  end: Trigger[];
  /** The time bar: `seconds` long, or up to `end` seconds into the boss, still for `delay`. Absent:
   *  no bar (DeadSplit's hp bars read memory). */
  bar?: { seconds?: number; end?: number; delay?: number };
  hidden?: boolean;
  looping?: boolean;
  attacks?: Attack[];
}

export interface Boss {
  name: string;
  show: Trigger[];
  start: Trigger[];
  end: Trigger[];
  abort: Trigger[];
  /** Seconds after the start during which restarts are ignored (`resetFreezeTime`). */
  freeze?: number;
  attacks: Attack[];
}

export interface Layout {
  title: string;
  bosses: Boss[];
}

/** What this repository adds to a layout: the mod ignores these. */
export interface Meta {
  /** The game, as the Fangame Archive names it, and its id there if it has one. */
  game: { title: string; archiveId?: number };
  /** Who wrote the layout, as the sources name them. Empty when they do not say. */
  authors: string[];
  /** SPDX id (MIT, CC0-1.0), when the layout's licence is known. */
  license?: string;
  /** Where the layout came from. */
  source?: string;
}

// Copied from the mod's src/tracker.ts.
const supported = (t: Trigger, save: boolean) => t.type !== "Unsupported" && (t.type !== "GameSave" || save);

const triggersOf = (attacks: readonly Attack[]): Trigger[] =>
  attacks.flatMap((a) => [...a.start, ...a.end, ...triggersOf(a.attacks ?? [])]);

/** Whether a boss can run here: "none" when nothing can start it, "partial" when some trigger
 *  needs what a mod cannot read, so some splits will not fire. */
export const support = (boss: Boss, save: boolean): "full" | "partial" | "none" => {
  if (!boss.start.some((t) => supported(t, save) && t.type !== "Null")) return "none";
  const all = [...boss.show, ...boss.start, ...boss.end, ...boss.abort, ...triggersOf(boss.attacks)];
  return all.every((t) => supported(t, save)) ? "full" : "partial";
};

const lists = (o: unknown, keys: readonly string[]) =>
  typeof o === "object" && o !== null && keys.every((k) => Array.isArray((o as Record<string, unknown>)[k]));
const isAttacks = (a: unknown): boolean =>
  Array.isArray(a) &&
  a.every(
    (x: Attack) =>
      lists(x, ["start", "end"]) && typeof x.name === "string" && isTriggers(x.start, x.end) && (x.attacks === undefined || isAttacks(x.attacks)),
  );
const isTriggers = (...lists: Trigger[][]) => lists.every((l) => l.every((t) => typeof t?.type === "string"));

/** A fetched layout's shape, before the tracker walks it. */
export const isLayout = (l: unknown): l is Layout =>
  lists(l, ["bosses"]) &&
  (l as Layout).bosses.every(
    (b) => lists(b, ["show", "start", "end", "abort"]) && typeof b.name === "string" && isTriggers(b.show, b.start, b.end, b.abort) && isAttacks(b.attacks),
  );

/** The top-level fields a layout file may have: the mod's, then this repository's (`Meta`). */
const FIELDS = new Set(["title", "bosses", "game", "authors", "license", "source"]);
export const ICON_MAX_BYTES = 100 * 1024;
const PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

/** Every icon a layout names, nested attacks included. */
export const iconsOf = (layout: Layout): string[] => {
  const walk = (attacks: Attack[] | undefined): string[] =>
    (attacks ?? []).flatMap((a) => [...(a.icon === undefined ? [] : [a.icon]), ...walk(a.attacks)]);
  return layout.bosses.flatMap((b) => walk(b.attacks));
};

/** What is wrong with one layout file (its name and parsed contents), given the repository root. */
export const problems = (name: string, json: unknown, root: string): string[] => {
  const out: string[] = [];
  if (!/^g-[0-9a-f]{16}\.json$/u.test(name)) out.push(`${name}: the name must be the game key, g- and 16 lowercase hex digits, then .json`);
  if (!isLayout(json)) return [...out, `${name}: not a layout (bosses, each with show/start/end/abort/attacks lists and a name)`];
  const l = json as Layout & Partial<Meta> & Record<string, unknown>;
  for (const k of Object.keys(l)) if (!FIELDS.has(k)) out.push(`${name}: unknown field "${k}" (allowed: ${[...FIELDS].join(", ")})`);
  if (typeof l.title !== "string" || l.title === "") out.push(`${name}: "title" must be a non-empty string`);
  if (typeof l.game?.title !== "string" || l.game.title === "") out.push(`${name}: "game.title" must be a non-empty string`);
  if (l.game?.archiveId !== undefined && !Number.isInteger(l.game.archiveId)) out.push(`${name}: "game.archiveId" must be an integer`);
  if (!Array.isArray(l.authors) || !l.authors.every((a) => typeof a === "string")) out.push(`${name}: "authors" must be a list of names`);
  for (const k of ["license", "source"] as const) if (l[k] !== undefined && typeof l[k] !== "string") out.push(`${name}: "${k}" must be a string`);
  for (const icon of iconsOf(l)) {
    const file = path.join(root, "icons", icon);
    // Forward slashes only, inside icons/: the mod puts this path in a URL.
    if (icon.includes("\\") || icon.startsWith("/") || icon.split("/").includes("..") || !/\.png$/u.test(icon)) {
      out.push(`${name}: icon "${icon}" must be a .png path under icons/, with forward slashes`);
      continue;
    }
    let bytes: Buffer;
    try {
      if (statSync(file).size > ICON_MAX_BYTES) {
        out.push(`${name}: icon "${icon}" is over ${ICON_MAX_BYTES / 1024} KiB`);
        continue;
      }
      bytes = readFileSync(file);
    } catch {
      out.push(`${name}: icon "${icon}" is not in icons/ (names are case-sensitive)`);
      continue;
    }
    if (!PNG.every((b, i) => bytes[i] === b)) out.push(`${name}: icon "${icon}" is not a PNG`);
  }
  return out;
};

/** Every layout in `root/layouts`, parsed, and what is wrong with them. */
export const readAll = (root: string): { layouts: Map<string, Layout & Meta>; errors: string[] } => {
  const layouts = new Map<string, Layout & Meta>();
  const errors: string[] = [];
  const dir = path.join(root, "layouts");
  // Dotfiles (.DS_Store) are never served, so never checked.
  for (const name of readdirSync(dir).filter((n) => !n.startsWith(".")).sort()) {
    let json: unknown;
    try {
      json = JSON.parse(readFileSync(path.join(dir, name), "utf8"));
    } catch (error) {
      errors.push(`${name}: not JSON (${(error as Error).message})`);
      continue;
    }
    const found = problems(name, json, root);
    errors.push(...found);
    if (found.length === 0) layouts.set(name.slice(0, -".json".length), json as Layout & Meta);
  }
  return { layouts, errors };
};
