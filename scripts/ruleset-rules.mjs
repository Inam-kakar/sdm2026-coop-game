// Compares the protection of main on GitHub with the settings saved in .github/ruleset.json.

/**
 * @typedef {{ type: string, parameters?: Record<string, unknown> }} Rule
 * @typedef {{
 *   name: string, target: string, enforcement: string, conditions: unknown,
 *   rules: Rule[], bypass_actors?: unknown[],
 * }} Ruleset
 */

/**
 * The same text for the same settings, whatever the order GitHub sends them in.
 * @param {unknown} value
 * @returns {string}
 */
function stable(value) {
  if (Array.isArray(value)) return `[${value.map(stable).sort().join(",")}]`;
  if (value === null || typeof value !== "object") return JSON.stringify(value) ?? "missing";
  const entries = Object.entries(value).sort(([a], [b]) => a.localeCompare(b));
  return `{${entries.map(([key, each]) => `${key}:${stable(each)}`).join(",")}}`;
}

/**
 * @param {Ruleset} saved
 * @param {Ruleset[]} live every ruleset with this name on GitHub
 * @returns {string[]} every difference, empty when main is protected as planned
 */
export function compareRulesets(saved, live) {
  const [found] = live;
  if (!found) return [`GitHub has no ruleset called "${saved.name}"`];
  if (live.length > 1) return [`GitHub has ${live.length} rulesets called "${saved.name}"`];

  /** @type {string[]} */
  const problems = [];
  /** @type {(what: string, wanted: unknown, actual: unknown) => void} */
  const compare = (what, wanted, actual) => {
    if (stable(wanted) === stable(actual)) return;
    problems.push(`${what} should be ${stable(wanted)}, but is ${stable(actual)}`);
  };

  compare("target", saved.target, found.target);
  compare("enforcement", saved.enforcement, found.enforcement);
  compare("conditions", saved.conditions, found.conditions);
  compare("bypass_actors", saved.bypass_actors, found.bypass_actors);

  for (const rule of saved.rules) {
    const actual = found.rules.find((each) => each.type === rule.type);
    if (!actual) {
      problems.push(`the rule ${rule.type} is missing`);
      continue;
    }
    for (const [key, wanted] of Object.entries(rule.parameters ?? {})) {
      compare(`${rule.type}.${key}`, wanted, actual.parameters?.[key]);
    }
  }
  for (const { type } of found.rules) {
    if (!saved.rules.some((each) => each.type === type)) {
      problems.push(`the rule ${type} is on GitHub, but not in the saved settings`);
    }
  }
  return problems;
}
