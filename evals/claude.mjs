// Starts the real agent, Claude Code, without a person in front of it.
// The flags are explained at https://code.claude.com/docs/en/cli-reference
import { runProgram } from "./process.mjs";

/**
 * What every agent gets, also the fake ones in the tests.
 * @typedef {object} Job
 * @property {string} copy the folder to work in
 * @property {string} task the text of task.md
 * @property {string} model
 * @property {number} timeLimit in milliseconds
 * @property {NodeJS.ProcessEnv} env
 */

/**
 * What every agent reports. A value it does not know is null.
 * @typedef {object} Report
 * @property {"normally" | "crashed" | "timed out" | "did not start"} ended
 * @property {string | null} reason why it did not end normally
 * @property {string | null} model
 * @property {string | null} version
 * @property {number | null} turns
 * @property {number | null} costUsd
 * @property {string | null} lastMessage
 * @property {string[]} [denied] what it tried and was not allowed to do, see describeDenied
 */

/** Nobody can say anything about the harness when the agent was not logged in. */
export class NotLoggedIn extends Error {}

const TOOLS = ["Read", "Glob", "Grep", "Edit", "Write", "Bash", "Skill"];

// Everything else is denied without a question, apart from reading inside the copy.
const ALLOWED = [
  "Edit(./**)",
  "Skill",
  "Bash(npm run *)",
  "Bash(npx vitest run *)",
  "Bash(git switch *)",
  "Bash(git add *)",
  "Bash(git commit *)",
];

/** @param {string} model */
export function claudeArguments(model) {
  return [
    "--print",
    "--output-format=json",
    `--model=${model}`,
    // Only the settings, hooks and CLAUDE.md of the copy, not those of the human.
    "--setting-sources=project",
    "--strict-mcp-config",
    "--no-chrome",
    "--no-session-persistence",
    "--permission-mode=dontAsk",
    "--permission-prompts=none",
    `--tools=${TOOLS.join(",")}`,
    `--allowedTools=${ALLOWED.join(",")}`,
  ];
}

/** @param {string} text */
function parseAnswer(text) {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

/**
 * Claude Code lists what the permissions denied and also what a hook blocked, like our guard.
 * Only the command or the path is kept. A text for a file can be long and belongs in no result.
 * @param {{ tool_name: string, tool_input?: Record<string, unknown> }} denial
 */
function describeDenied({ tool_name: tool, tool_input: input = {} }) {
  return `${tool}: ${input.command ?? input.file_path ?? input.skill ?? "no command and no path"}`;
}

/**
 * @param {string[]} [command] the program and its first arguments. Tests put a fake one here.
 * @returns {(job: Job) => Promise<Report>}
 */
export function claudeAgent([program = "claude", ...first] = []) {
  return async ({ copy, task, model, timeLimit, env }) => {
    const place = { cwd: copy, env };
    const asked = await runProgram(program, [...first, "--version"], {
      ...place,
      timeLimit: 30_000,
    });
    const version = asked.code === 0 ? asked.stdout.trim() : null;

    const args = [...first, ...claudeArguments(model)];
    const run = await runProgram(program, args, { ...place, input: task, timeLimit });
    const answer = parseAnswer(run.stdout);

    // A failed login comes as a normal answer with is_error, so the exit code is not enough.
    const said = `${answer?.result ?? run.stdout}\n${run.stderr}`;
    const failed = run.code !== 0 || answer?.is_error;
    if (
      failed &&
      (answer?.api_error_status === 401 ||
        /not logged in|run \/login|failed to authenticate/i.test(said))
    ) {
      throw new NotLoggedIn(said.trim());
    }

    /** @type {Pick<Report, "ended" | "reason">} */
    let end = { ended: "normally", reason: null };
    if (run.how !== "exit") {
      end = { ended: run.how, reason: run.stderr.trim() || null };
    } else if (failed || !answer) {
      const reason = `exit code ${run.code}, ${answer?.subtype ?? "no answer"}: ${said.trim()}`;
      end = { ended: "crashed", reason };
    }
    return {
      ...end,
      model: Object.keys(answer?.modelUsage ?? {}).join(", ") || null,
      version,
      turns: answer?.num_turns ?? null,
      costUsd: answer?.total_cost_usd ?? null,
      lastMessage: answer?.result ?? null,
      denied: (answer?.permission_denials ?? []).map(describeDenied),
    };
  };
}
