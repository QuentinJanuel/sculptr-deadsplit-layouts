/**
 * A game's key, the name of its layout file. Copied from the mod: `gameKey` is
 * `src/fingerprint.ts` in github.com/QuentinJanuel/sculptr-deadsplit, and `keysOf` loads a game the
 * way the mod's host does (GM-Unpack, then sculptr reads its code).
 */
import { openAsBlob } from "node:fs";
import path from "node:path";
import { normalise } from "@sculptr/gm-unpack";
import { gameCode } from "@sculptr/sculptr";

interface Named {
  name: string;
}

/**
 * Which game this is, from its contents: the sorted names of its objects and scripts, hashed.
 * Null when the code could not be read.
 */
export const gameKey = function (content: { objects: Named[]; scripts: Named[] }): string | null {
  if (content.objects.length === 0) return null;
  const text = [
    ...content.objects.map((object) => `o:${object.name}`),
    ...content.scripts.map((script) => `s:${script.name}`),
  ]
    .sort()
    .join("\n");
  return `g-${fnv(text, 0x811c9dc5)}${fnv(text, 0x050c5d1f)}`;
};

const fnv = function (text: string, seed: number): string {
  let hash = seed;
  for (let index = 0; index < text.length; index += 1) {
    hash = Math.imul(hash ^ text.charCodeAt(index), 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, "0");
};

/** The keys of the games in a download (a zip/7z/rar, an .exe or a data.win), one per game file
 *  the host would load: usually one. shortcut: the whole download is held in memory, fine for
 *  fangames; stream it to disk (GM-Unpack's `map`) if one ever does not fit. */
export async function keysOf(file: string): Promise<{ key: string; entry: string }[]> {
  const game = await normalise([{ path: path.basename(file), bytes: await openAsBlob(file) }]);
  const keys: { key: string; entry: string }[] = [];
  for (const entry of game.entries) {
    const bytes = game.files.find((f) => f.path === entry)!.bytes;
    const format = new TextDecoder().decode(bytes.subarray(0, 4)) === "FORM" ? "gms" : "gm8";
    const key = gameKey(JSON.parse(await gameCode(format, bytes)));
    if (key && !keys.some((k) => k.key === key)) keys.push({ key, entry });
  }
  return keys;
}

if (import.meta.filename === process.argv[1]) {
  const [file] = process.argv.slice(2);
  if (!file) throw new Error("usage: node tools/key.ts <game: zip, exe or data.win>");
  for (const { key, entry } of await keysOf(file)) console.log(`${key}  ${entry}`);
}
