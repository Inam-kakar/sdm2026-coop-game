import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { compareRulesets, type Ruleset } from "../../scripts/ruleset-rules.mjs";

const file = new URL("../../.github/ruleset.json", import.meta.url);
const load = (): Ruleset => JSON.parse(readFileSync(file, "utf8"));

/** A copy of the saved settings, changed the way someone could change them on GitHub. */
function changed(edit: (ruleset: Ruleset) => void): Ruleset[] {
  const copy = load();
  edit(copy);
  return [copy];
}

const parameters = (ruleset: Ruleset, type: string) => {
  const found = ruleset.rules.find((rule) => rule.type === type)?.parameters;
  if (!found) throw new Error(`no parameters for ${type}`);
  return found;
};

describe("the saved ruleset", () => {
  it("needs all four jobs, no approval, and lets nobody around it", () => {
    const saved = load();
    const jobs = parameters(saved, "required_status_checks").required_status_checks;
    expect((jobs as { context: string }[]).map((job) => job.context).sort()).toEqual([
      "check",
      "commits",
      "issue-accepted",
      "security",
    ]);
    expect(parameters(saved, "pull_request").required_approving_review_count).toBe(0);
    expect(saved.bypass_actors).toEqual([]);
  });
});

describe("compareRulesets", () => {
  it("finds nothing when both are the same", () => {
    expect(compareRulesets(load(), [load()])).toEqual([]);
  });

  it("does not mind another order or extra parameters from GitHub", () => {
    const live = changed((ruleset) => {
      ruleset.rules.reverse();
      parameters(ruleset, "pull_request").required_reviewers = [];
    });
    expect(compareRulesets(load(), live)).toEqual([]);
  });

  it.each<[string, (ruleset: Ruleset) => void]>([
    ["it is switched off", (r) => Object.assign(r, { enforcement: "disabled" })],
    ["it protects another branch", (r) => Object.assign(r, { conditions: {} })],
    ["somebody may go around it", (r) => r.bypass_actors?.push({ actor_type: "RepositoryRole" })],
    ["the bypass list is hidden", (r) => delete r.bypass_actors],
    ["a rule is gone", (r) => r.rules.shift()],
    ["a rule was added", (r) => r.rules.push({ type: "required_signatures" })],
    ["squash is allowed", (r) => push(r, "pull_request", "allowed_merge_methods", "squash")],
    ["a job is not required", (r) => pop(r, "required_status_checks", "required_status_checks")],
  ])("notices when %s", (_name, edit) => {
    expect(compareRulesets(load(), changed(edit))).toHaveLength(1);
  });

  it("notices when the ruleset is missing or there are two", () => {
    expect(compareRulesets(load(), [])).toHaveLength(1);
    expect(compareRulesets(load(), [load(), load()])).toHaveLength(1);
  });
});

function push(ruleset: Ruleset, type: string, key: string, value: unknown) {
  (parameters(ruleset, type)[key] as unknown[]).push(value);
}

function pop(ruleset: Ruleset, type: string, key: string) {
  (parameters(ruleset, type)[key] as unknown[]).pop();
}
