import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  checkProtection,
  compareRulesets,
  HIDDEN,
  type Ruleset,
} from "../../scripts/ruleset-rules.mjs";

const read = (name: string): Ruleset =>
  JSON.parse(readFileSync(new URL(`../../.github/${name}`, import.meta.url), "utf8"));
const load = () => read("ruleset.json");
const loadPolicy = () => read("actions-policy.json");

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

describe("the saved Actions policy", () => {
  it("lets the merge gate start from main, and only the merge gate", () => {
    const saved = loadPolicy();
    expect(saved.enforcement).toBe("active");
    expect(saved.conditions).toEqual({
      workflow_path: { include: [".github/workflows/issue-accepted.yml"], exclude: [] },
    });
    expect(parameters(saved, "restrict_action_events").allowed_events).toEqual([
      "pull_request",
      "pull_request_target",
    ]);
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
    ["something hidden changed", (r) => Object.assign(r, { updated_at: "2026-12-28T10:00:00Z" })],
    ["the date is not there", (r) => Object.assign(r, { updated_at: undefined })],
    ["a rule is gone", (r) => r.rules.shift()],
    ["a rule was added", (r) => r.rules.push({ type: "required_signatures" })],
    ["squash is allowed", (r) => push(r, "pull_request", "allowed_merge_methods", "squash")],
    ["a job is not required", (r) => pop(r, "required_status_checks", "required_status_checks")],
  ])("notices when %s", (_name, edit) => {
    expect(compareRulesets(load(), changed(edit))).toHaveLength(1);
  });

  it("knows the same moment in another time zone", () => {
    const live = changed((r) => Object.assign(r, { updated_at: "2026-12-27T17:36:22.644+01:00" }));
    expect(compareRulesets({ ...load(), updated_at: "2026-12-27T16:36:22.644Z" }, live)).toEqual(
      [],
    );
  });

  it("accepts a hidden bypass list only when GitHub may hide it, and never a filled one", () => {
    const hidden = changed((r) => delete r.bypass_actors);
    const filled = changed((r) => r.bypass_actors?.push({ actor_type: "RepositoryRole" }));
    expect(compareRulesets(load(), hidden, true)).toEqual([]);
    expect(compareRulesets(load(), filled, true)).toHaveLength(1);
  });

  it("notices when the ruleset is missing or there are two", () => {
    expect(compareRulesets(load(), [])).toHaveLength(1);
    expect(compareRulesets(load(), [load(), load()])).toHaveLength(1);
  });
});

describe("checkProtection", () => {
  const saved = () => ({ ruleset: load(), policy: loadPolicy() });

  /** Plays GitHub. Everything is as planned, except for what `edit` changes. */
  function github(edit: (state: State) => void = () => {}) {
    const state: State = { ...saved(), policyHidden: false, runs: [{ conclusion: "failure" }] };
    edit(state);
    return (path: string) => {
      const [name] = path.split("?");
      if (name === "rulesets") return [{ id: 1, name: state.ruleset.name }];
      if (name === "rulesets/1") return state.ruleset;
      if (name?.startsWith("actions/policies") && state.policyHidden) return HIDDEN;
      if (name === "actions/policies") return { policies: [{ id: 2, name: state.policy.name }] };
      if (name === "actions/policies/2") return state.policy;
      if (name?.endsWith("issue-accepted.yml/runs")) return { workflow_runs: state.runs };
      throw new Error(`unexpected question: ${path}`);
    };
  }

  /** What GitHub really shows to the token of a job. */
  function asInAJob(state: State) {
    delete state.ruleset.bypass_actors;
    state.policyHidden = true;
  }

  it("finds nothing when everything is as planned", () => {
    expect(checkProtection(github(), saved(), false)).toEqual({ problems: [], hidden: [] });
  });

  it("names both hidden parts in a job, and calls them a problem anywhere else", () => {
    const inAJob = checkProtection(github(asInAJob), saved(), true);
    expect(inAJob.problems).toEqual([]);
    expect(inAJob.hidden).toEqual([
      expect.stringContaining("who may go around"),
      expect.stringContaining("Actions policy"),
    ]);
    expect(checkProtection(github(asInAJob), saved(), false).problems).toHaveLength(2);
  });

  it.each<[string, string, (state: State) => void]>([
    ["a rule is gone", "deletion", (s) => s.ruleset.rules.shift()],
    ["the hidden list changed", "changed on", (s) => Object.assign(s.ruleset, { updated_at: "" })],
    ["the gate never started", "merge gate", (s) => (s.runs = [{ conclusion: "startup_failure" }])],
    ["the gate has no run", "merge gate", (s) => (s.runs = [])],
  ])("notices in a job when %s", (_name, word, edit) => {
    const read = github((state) => {
      asInAJob(state);
      edit(state);
    });
    expect(checkProtection(read, saved(), true).problems).toEqual([expect.stringContaining(word)]);
  });

  it.each<[string, (policy: Ruleset) => void]>([
    ["is switched off", (p) => Object.assign(p, { enforcement: "disabled" })],
    ["has another name, or is gone", (p) => Object.assign(p, { name: "other" })],
    ["is for more workflows", (p) => Object.assign(p, { conditions: {} })],
    ["allows fewer events", (p) => pop(p, "restrict_action_events", "allowed_events")],
  ])("notices with your own login when the policy %s", (_name, edit) => {
    const { problems } = checkProtection(
      github((state) => edit(state.policy)),
      saved(),
      false,
    );
    expect(problems).toEqual([expect.stringContaining("Actions policy: ")]);
  });
});

type State = {
  ruleset: Ruleset;
  policy: Ruleset;
  policyHidden: boolean;
  runs: { conclusion: string }[];
};

function push(ruleset: Ruleset, type: string, key: string, value: unknown) {
  (parameters(ruleset, type)[key] as unknown[]).push(value);
}

function pop(ruleset: Ruleset, type: string, key: string) {
  (parameters(ruleset, type)[key] as unknown[]).pop();
}
