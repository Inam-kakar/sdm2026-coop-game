// Fails when the protection of main is not what .github/ruleset.json says.
//   npm run check:ruleset
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { compareRulesets } from "./ruleset-rules.mjs";

const REPO = "Inam-kakar/sdm2026-coop-game";
/** @param {string} path */
const api = (path) => JSON.parse(execFileSync("gh", ["api", path], { encoding: "utf8" }));

try {
  const file = new URL("../.github/ruleset.json", import.meta.url);
  const saved = JSON.parse(readFileSync(file, "utf8"));
  /** @type {{ id: number, name: string }[]} */
  const all = api(`repos/${REPO}/rulesets?per_page=100`);
  const live = all
    .filter((each) => each.name === saved.name)
    .map((each) => api(`repos/${REPO}/rulesets/${each.id}`));

  const problems = compareRulesets(saved, live);
  if (problems.length > 0) {
    console.error("main is not protected as planned:");
    for (const problem of problems) console.error(`- ${problem}`);
    process.exit(1);
  }
  console.log(`main is protected as planned, with ${saved.rules.length} rules and no bypass.`);
} catch (error) {
  console.error(`Could not check: ${error instanceof Error ? error.message : error}`);
  process.exit(1);
}
