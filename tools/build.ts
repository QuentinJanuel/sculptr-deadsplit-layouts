/**
 * The site, in dist/: what Cloudflare Pages serves.
 *
 *   layouts/<key>.json   each layout, as the mod fetches it
 *   layouts/index.json   every layout: key, title, game, bosses, support, authors
 *   icons/**             the attack icons
 *   index.html           the list of supported games
 *   404.html             so a missing layout is a real 404 (without it Pages answers 200 with index.html)
 *   _headers             CORS and caching (Cloudflare Pages reads it)
 *
 * Refuses to build when a layout fails the checks.
 */
import { cpSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { readAll, support, type Layout, type Meta } from "./layout.ts";

export interface Entry {
  key: string;
  title: string;
  game: Meta["game"];
  bosses: string[];
  support: "full" | "partial" | "none";
  authors: string[];
  license?: string;
  source?: string;
}

/** A layout's support: "full" when every boss is, "none" when no boss is, else "partial" (the mod's
 *  `scripts/bind.ts`). Assumes the mod follows the game's save, which it does in most games. */
export const levelOf = (layout: Layout): Entry["support"] => {
  const levels = layout.bosses.map((b) => support(b, true));
  return levels.every((l) => l === "full") ? "full" : levels.every((l) => l === "none") ? "none" : "partial";
};

const esc = (s: string) => s.replace(/[&<>"']/gu, (c) => `&#${c.charCodeAt(0)};`);
const SUPPORT = { full: "Full", partial: "Partial: some splits need the game's memory", none: "None: nothing can start a boss" };

const HEADERS = `/*
  X-Content-Type-Options: nosniff
  Referrer-Policy: no-referrer
/
  Content-Security-Policy: default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; base-uri 'none'; form-action 'none'
/layouts/*
  Access-Control-Allow-Origin: *
  Cache-Control: public, max-age=300
/icons/*
  Access-Control-Allow-Origin: *
  Cache-Control: public, max-age=86400
`;

const page = (entries: Entry[]) => `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>DeadSplit layouts</title>
<style>
  body { font: 15px/1.5 system-ui, sans-serif; max-width: 72rem; margin: 2rem auto; padding: 0 1rem; color: #222; background: #fff; }
  @media (prefers-color-scheme: dark) { body { color: #ddd; background: #161616; } a { color: #8ab4f8; } th, td { border-color: #333 !important; } }
  table { border-collapse: collapse; width: 100%; }
  th, td { text-align: left; vertical-align: top; padding: .4rem .5rem; border-bottom: 1px solid #ddd; }
  td.n { text-align: right; }
  input { font: inherit; padding: .3rem .5rem; width: min(100%, 24rem); }
  .muted { opacity: .7; }
  code { font-size: .9em; }
</style>
</head>
<body>
<h1>DeadSplit layouts</h1>
<p>Boss layouts for the <a href="https://github.com/QuentinJanuel/sculptr-deadsplit">DeadSplit sculptr mod</a>, which counts deaths and splits boss fights into attacks in I Wanna fangames. The mod fetches <code>/layouts/&lt;key&gt;.json</code> for the game being played. ${entries.length} games have one. The layouts come from the DeadSplit community.</p>
<p><label>Search <input id="q" type="search" placeholder="Game, boss or author" autocomplete="off"></label></p>
<table>
<thead><tr><th>Game</th><th>Bosses</th><th>Support</th><th>Authors</th><th>Layout</th></tr></thead>
<tbody>
${entries
  .map(
    (e) => `<tr data-q="${esc([e.game.title, e.title, ...e.bosses, ...e.authors].join(" ").toLowerCase())}">
<td>${esc(e.game.title)}</td>
<td class="n" title="${esc(e.bosses.join(", "))}">${e.bosses.length}</td>
<td>${esc(SUPPORT[e.support])}</td>
<td>${e.authors.length ? esc(e.authors.join(", ")) : '<span class="muted">not named</span>'}${e.license ? ` <span class="muted">(${esc(e.license)})</span>` : ""}</td>
<td><a href="layouts/${e.key}.json"><code>${e.key}</code></a></td>
</tr>`,
  )
  .join("\n")}
</tbody>
</table>
<h2>Add or fix a layout</h2>
<p>Layouts are DeadSplit <code>layout.xml</code> files converted to JSON, one per game, named after a key computed from the game's code. To add one, run <code>node tools/add.ts</code> on the layout and the game in <a href="https://github.com/QuentinJanuel/sculptr-deadsplit-layouts">the repository</a> and open a pull request: see <a href="https://github.com/QuentinJanuel/sculptr-deadsplit-layouts/blob/main/CONTRIBUTING.md">CONTRIBUTING.md</a>. If you wrote a layout here and want it removed or credited differently, <a href="https://github.com/QuentinJanuel/sculptr-deadsplit-layouts/issues">open an issue</a>.</p>
<script>
  const rows = [...document.querySelectorAll("tbody tr")];
  document.getElementById("q").addEventListener("input", (event) => {
    const words = event.target.value.toLowerCase().split(/\\s+/).filter(Boolean);
    for (const row of rows) row.hidden = !words.every((w) => row.dataset.q.includes(w));
  });
</script>
</body>
</html>
`;

if (import.meta.filename === process.argv[1]) {
  const root = path.resolve(import.meta.dirname, "..");
  const { layouts, errors } = readAll(root);
  if (errors.length) {
    console.error(errors.join("\n"));
    process.exit(1);
  }
  const dist = path.join(root, "dist");
  rmSync(dist, { recursive: true, force: true });
  mkdirSync(path.join(dist, "layouts"), { recursive: true });
  cpSync(path.join(root, "icons"), path.join(dist, "icons"), { recursive: true });
  const entries: Entry[] = [];
  for (const [key, layout] of layouts) {
    writeFileSync(path.join(dist, "layouts", `${key}.json`), JSON.stringify(layout));
    entries.push({ key, title: layout.title, game: layout.game, bosses: layout.bosses.map((b) => b.name), support: levelOf(layout), authors: layout.authors, license: layout.license, source: layout.source });
  }
  entries.sort((a, b) => a.game.title.localeCompare(b.game.title, "en", { sensitivity: "base" }));
  writeFileSync(path.join(dist, "layouts", "index.json"), JSON.stringify(entries));
  writeFileSync(path.join(dist, "index.html"), page(entries));
  writeFileSync(path.join(dist, "404.html"), "<!doctype html><title>Not found</title><p>Not found.</p>");
  writeFileSync(path.join(dist, "_headers"), HEADERS);
  console.log(`built dist/: ${entries.length} layouts`);
}
