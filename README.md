# DeadSplit layouts

Boss layouts for the [DeadSplit sculptr mod](https://github.com/QuentinJanuel/sculptr-deadsplit), which counts deaths and splits boss fights into attacks in I Wanna fangames. They are served at **https://sculptr-deadsplit-layouts.pages.dev**, which lists every supported game.

The mod recognises a game by a key computed from the names of its objects and scripts, and fetches:

- `https://sculptr-deadsplit-layouts.pages.dev/layouts/<key>.json`: the game's layout
- `https://sculptr-deadsplit-layouts.pages.dev/icons/<path>`: the attack icons it names
- `https://sculptr-deadsplit-layouts.pages.dev/layouts/index.json`: every layout, with its game, bosses and how much of it works in the mod (not used by the mod)

These files are public, served with `Access-Control-Allow-Origin: *`.

## Where the layouts come from

They come from the DeadSplit community: DeadSplit's own layouts (v1.0, MIT, by Redire) and the "Deadsplit collection by popop614" on the Fangame Archive, converted from DeadSplit's `layout.xml` to JSON. Each layout's `source` field says which. **If you wrote one of these layouts and want it removed or credited differently, open an issue or a pull request: it will be handled promptly.** See [NOTICE](NOTICE).

## Adding a layout

See [CONTRIBUTING.md](CONTRIBUTING.md). In short: `npm ci`, then

```sh
node tools/add.ts "<DeadSplit>/FangameInfo/<Game>/layout.xml" "<the game's zip, exe or data.win>" --game "<title>" --author "<you>" --license MIT
```

and open a pull request. By contributing a layout you confirm you have the right to publish it under MIT or CC0 (say which with `--license`), and you credit its authors in `authors`.

## Develop

```sh
npm ci
npm run check   # every layout passes the checks
npm test        # the checks' own tests
npm run build   # the site, in dist/
```

To try the mod against your local layouts, serve `dist/` with CORS (for example `npx http-server dist --cors -p 8084`) and build the mod with `VITE_LAYOUTS_BASE=http://localhost:8084/layouts VITE_ICONS_BASE=http://localhost:8084/icons`.

Merging to `main` deploys the site to Cloudflare Pages (`.github/workflows/deploy.yml`).

## Licence

The tools and the site are MIT. Layouts carry their own `license` field when it is known; see [NOTICE](NOTICE) for DeadSplit's.
