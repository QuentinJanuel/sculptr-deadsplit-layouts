/** Checks every layout (see `problems` in layout.ts): `node tools/check.ts`. */
import path from "node:path";
import { readAll } from "./layout.ts";

const { layouts, errors } = readAll(path.resolve(import.meta.dirname, ".."));
if (errors.length) {
  console.error(errors.join("\n"));
  process.exit(1);
}
console.log(`${layouts.size} layouts ok`);
