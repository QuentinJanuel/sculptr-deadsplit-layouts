# Adding or fixing a layout

A layout is one JSON file per game, `layouts/<key>.json`, plus the icons it names in `icons/`.

## The key

The mod cannot see a game's window title the way DeadSplit does, so it names a game by a key computed from the names of its objects and scripts: `g-` and 16 hex digits. Two releases of a game that renamed nothing share a key; a version that added or renamed an object gets a new one (add the layout for each version you want supported).

Get it from the game itself, with the file you play (a zip as downloaded, an `.exe` or a `data.win`):

```sh
npm ci
node tools/key.ts "<game.zip>"
```

The mod also prints it in the browser console when it starts: `[deadsplit] game g-…`.

## From a DeadSplit layout.xml

```sh
node tools/add.ts "<DeadSplit>/FangameInfo/<Game>/layout.xml" "<game.zip or g-key>" \
  --game "<the game's title, as on the Fangame Archive>" --archive-id <its archive id, if any> \
  --author "<who wrote the layout>" --license MIT
```

It works out the key, converts the layout, copies the icons it names from DeadSplit's `Icons` folder (the one next to `FangameInfo`, or `--icons <dir>`) into `icons/`, writes `layouts/<key>.json` and checks it. Running it again replaces the layout. Nothing is downloaded: you need the game file yourself.

It warns about what cannot work in the mod: DeadSplit triggers that read the game's memory (`AddressChange` on anything but a fixed `RoomId`, `Both`, `Conditional`, hp bars) become `Unsupported` and never fire. A boss that starts on one of them is not supported at all. Rooms (`AddressChange RoomId` with a `fixed` address), saves (`GameSave`, `BossArea`), deaths and times all work.

## By hand

Edit the JSON directly for small fixes. The format is the mod's (`tools/layout.ts`), plus these fields the mod ignores:

- `game`: `{ "title": "...", "archiveId": 123 }` (the Fangame Archive id is optional)
- `authors`: the layout's authors, `[]` if unknown
- `license`: `MIT` or `CC0-1.0`
- `source`: where the layout came from, if not written here

## Rules

- You have the right to publish the layout under MIT or CC0, and you credit its authors.
- Icons are PNG, at most 100 KiB, under `icons/<Game>/`.
- `npm run check` and `npm test` pass; the pull request check runs them.
