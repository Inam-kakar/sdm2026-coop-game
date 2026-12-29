// Compares the protection of main on GitHub with the copies saved in .github/ruleset.json and
// .github/actions-policy.json. Both have the same shape, so one comparison is enough.
import { neverStarted } from "./recheck-rules.mjs";

/**
 * @typedef {{ type: string, parameters?: Record<string, unknown> }} Rule
 * @typedef {{
 *   name: string, target: string, enforcement: string, updated_at: string, conditions: unknown,
 *   rules: Rule[], bypass_actors?: unknown[],
 * }} Ruleset
 * @typedef {(path: string) => any} Read answers with HIDDEN when GitHub does not show it
 */

export const HIDDEN = Symbol("hidden by GitHub");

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
 * @param {boolean} [mayHide] true when GitHub may leave out the list of who may go around it
 * @returns {string[]} every difference, empty when main is protected as planned
 */
export function compareRulesets(saved, live, mayHide = false) {
  const [found] = live;
  if (!found) return [`GitHub has nothing called "${saved.name}"`];
  if (live.length > 1) return [`GitHub has ${live.length} settings called "${saved.name}"`];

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
  if (!mayHide || found.bypass_actors !== undefined) {
    compare("bypass_actors", saved.bypass_actors, found.bypass_actors);
  }
  // Everybody sees this date. So a job notices that something changed, also in a hidden part.
  if (Date.parse(saved.updated_at) !== Date.parse(found.updated_at)) {
    problems.push(`changed on ${found.updated_at}, but the saved copy is from ${saved.updated_at}`);
  }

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

/**
 * Reads everything through `read`, so that a test can play GitHub.
 * @param {Read} read
 * @param {{ ruleset: Ruleset, policy: Ruleset }} saved
 * @param {boolean} mayHide true in a job, because its token may not see everything
 * @returns {{ problems: string[], hidden: string[] }} what is wrong, and what nobody could check
 */
export function checkProtection(read, saved, mayHide) {
  /** @type {string[]} */
  const problems = [];
  /** @type {string[]} */
  const hidden = [];

  /** @type {(path: string, name: string) => Ruleset[]} */
  const readAll = (path, name) =>
    read(`${path}?per_page=100`)
      .filter((/** @type {Ruleset} */ each) => each.name === name)
      .map((/** @type {{ id: number }} */ each) => read(`${path}/${each.id}`));

  const rulesets = readAll("rulesets", saved.ruleset.name);
  for (const problem of compareRulesets(saved.ruleset, rulesets, mayHide)) {
    problems.push(`ruleset: ${problem}`);
  }
  if (mayHide && rulesets.some((each) => each.bypass_actors === undefined)) {
    hidden.push("who may go around the ruleset. Only the date of its last change was compared");
  }

  const list = read("actions/policies?per_page=100");
  if (list === HIDDEN) {
    const text = "the Actions policy. Only the last run of the merge gate from main was checked";
    (mayHide ? hidden : problems).push(text);
  } else {
    const policies = list.policies
      .filter((/** @type {Ruleset} */ each) => each.name === saved.policy.name)
      .map((/** @type {{ id: number }} */ each) => read(`actions/policies/${each.id}`));
    for (const problem of compareRulesets(saved.policy, policies)) {
      problems.push(`Actions policy: ${problem}`);
    }
  }

  // Without the policy GitHub does not start this event, and everybody can see that.
  const gate = "actions/workflows/issue-accepted.yml/runs";
  const [run] = read(`${gate}?event=pull_request_target&status=completed&per_page=1`).workflow_runs;
  if (!run) {
    problems.push("merge gate: it has never run with the workflow file of main");
  } else if (neverStarted(run)) {
    problems.push(`merge gate: GitHub did not start it from main, see ${run.html_url}`);
  }
  return { problems, hidden };
}
