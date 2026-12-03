import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";
import { levelOf } from "./build.ts";
import { gameKey } from "./key.ts";
import { ICON_MAX_BYTES, isLayout, problems, readAll } from "./layout.ts";

const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0]);
const root = mkdtempSync(path.join(tmpdir(), "layouts-"));
mkdirSync(path.join(root, "icons/Game"), { recursive: true });
mkdirSync(path.join(root, "layouts"));
writeFileSync(path.join(root, "icons/Game/A.png"), PNG);
writeFileSync(path.join(root, "icons/Game/fake.png"), "GIF89a");
writeFileSync(path.join(root, "icons/Game/big.png"), Buffer.concat([PNG, Buffer.alloc(ICON_MAX_BYTES)]));

const layout = (icon?: string, extra: object = {}) => ({
  title: "t",
  game: { title: "I wanna test", archiveId: 1 },
  authors: ["someone"],
  license: "MIT",
  ...extra,
  bosses: [{ name: "b", show: [], start: [{ type: "Room", value: 3 }], end: [], abort: [], attacks: [{ name: "a", icon, start: [], end: [{ type: "GameSave" }] }] }],
});
const NAME = "g-0123456789abcdef.json";

test("a layout with its metadata passes, and the mod's isLayout still takes it", () => {
  assert.deepEqual(problems(NAME, layout("Game/A.png"), root), []);
  assert.ok(isLayout(layout("Game/A.png")));
});

test("the file name must be a key", () => {
  for (const name of ["g-0123456789ABCDEF.json", "g-123.json", "cosmo.json"]) assert.match(problems(name, layout(), root).join(), /game key/u);
});

test("unknown top-level fields and bad metadata are refused", () => {
  assert.match(problems(NAME, layout(undefined, { url: "x" }), root).join(), /unknown field "url"/u);
  assert.match(problems(NAME, layout(undefined, { authors: "me" }), root).join(), /authors/u);
  assert.match(problems(NAME, layout(undefined, { game: {} }), root).join(), /game.title/u);
  assert.match(problems(NAME, { title: "t", bosses: [{ name: "b" }] }, root).join(), /not a layout/u);
});

test("icons must exist, be PNG, be small, and stay inside icons/", () => {
  assert.match(problems(NAME, layout("Game/missing.png"), root).join(), /not in icons/u);
  assert.match(problems(NAME, layout("Game/fake.png"), root).join(), /not a PNG/u);
  assert.match(problems(NAME, layout("Game/big.png"), root).join(), /over 100 KiB/u);
  for (const icon of ["Game\\A.png", "../x.png", "/etc/a.png", "Game/A.gif"]) assert.match(problems(NAME, layout(icon), root).join(), /forward slashes/u);
});

test("readAll reports bad JSON and keeps the good layouts", () => {
  writeFileSync(path.join(root, "layouts", NAME), JSON.stringify(layout("Game/A.png")));
  writeFileSync(path.join(root, "layouts", "g-ffffffffffffffff.json"), "{");
  const { layouts, errors } = readAll(root);
  assert.deepEqual([...layouts.keys()], ["g-0123456789abcdef"]);
  assert.match(errors.join(), /g-ffffffffffffffff.json: not JSON/u);
});

test("support: GameSave counts, Unsupported does not, nothing to start is none", () => {
  const l = layout() as Parameters<typeof levelOf>[0];
  assert.equal(levelOf(l), "full");
  l.bosses[0]!.attacks[0]!.end = [{ type: "Unsupported", what: "AddressChange HP" }];
  assert.equal(levelOf(l), "partial");
  l.bosses[0]!.start = [{ type: "Null" }];
  assert.equal(levelOf(l), "none");
});

test("gameKey is the mod's: order-blind, null without objects", () => {
  const key = gameKey({ objects: [{ name: "player" }, { name: "block" }], scripts: [{ name: "killPlayer" }] });
  assert.match(key!, /^g-[0-9a-f]{16}$/u);
  assert.equal(gameKey({ objects: [{ name: "block" }, { name: "player" }], scripts: [{ name: "killPlayer" }] }), key);
  assert.equal(gameKey({ objects: [], scripts: [] }), null);
});
