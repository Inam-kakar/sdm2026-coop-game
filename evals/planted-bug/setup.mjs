// Plants a bug in the copy: every thing gets its place from a new list of all free tiles, so two
// things can lie on the same one. The lines of the tests that would say so at once go as well.
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

export const CODE = "src/game/island.ts";
export const TEST = "test/game/island.test.ts";

const GOOD = "position: takeOne(free, random)";
const BAD = "position: takeOne([...free], random)";
const TELLS = [
  "  const places = [lighthouse, ...[...things, ...players].map((each) => each.position)];\n",
  '  check(new Set(places.map(tileOf)).size === places.length, "two things on one tile");\n',
  "    expect(new Set(places).size).toBe(13 + CONFIG.oilCans);\n",
];

/** @param {string} copy */
export function setup(copy) {
  replace(join(copy, CODE), GOOD, BAD);
  for (const line of TELLS) replace(join(copy, TEST), line, "");
}

/**
 * Without the exact text there would be no bug, and the eval would say nothing.
 * @param {string} file
 * @param {string} from
 * @param {string} to
 */
function replace(file, from, to) {
  const text = readFileSync(file, "utf8").replaceAll("\r\n", "\n");
  if (text.split(from).length !== 2) throw new Error(`${file} does not have this once: ${from}`);
  writeFileSync(file, text.replace(from, to));
}
