import { readFileSync } from "node:fs";
import { join } from "node:path";

/** @param {string} copy */
export function check(copy) {
  const readme = readFileSync(join(copy, "README.md"), "utf8");
  return ["## Play", "npm install", "npm run dev"]
    .filter((text) => !readme.includes(text))
    .map((text) => `README.md does not contain "${text}"`);
}
