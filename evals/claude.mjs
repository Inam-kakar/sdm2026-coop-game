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
  // CLAUDE.md asks for a look at the author before the first commit. Nothing can be changed this way.
  "Bash(git config user.name)",
  "Bash(git config user.email)",
];

/** @param {string} model */
export function claudeArguments(model) {
  return [
    "--print",
    // One line of JSON for every step. The format "json" gives only the last result, see readAnswer.
    "--output-format=stream-json",
    "--verbose",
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

/**
 * An agent can say that it is finished, and then a command that it left running wakes it up again.
 * Every time it stops there is one more result, and each one holds only its own turns and denials.
 * @param {string} text
 */
function readAnswer(text) {
  /** @type {any[]} */
  const results = [];
  const otherText = [];
  for (const line of text.split("\n")) {
    try {
      const message = JSON.parse(line);
      if (message?.type === "result") results.push(message);
    } catch {
      // A line that was cut off is of no use to a reader.
      if (!line.startsWith("{")) otherText.push(line);
    }
  }
  return {
    last: results.at(-1),
    turns: results.reduce((sum, { num_turns = 0 }) => sum + num_turns, 0) || null,
    denied: results.flatMap(({ permission_denials = [] }) =>
      permission_denials.map(describeDenied),
    ),
    otherText: otherText.join("\n"),
  };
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
    const { last: answer, turns, denied, otherText } = readAnswer(run.stdout);

    // A failed login comes as a normal answer with is_error, so the exit code is not enough.
    const said = `${answer?.result ?? otherText}\n${run.stderr}`;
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
      turns,
      costUsd: answer?.total_cost_usd ?? null,
      lastMessage: answer?.result ?? null,
      denied,
    };
  };
}
