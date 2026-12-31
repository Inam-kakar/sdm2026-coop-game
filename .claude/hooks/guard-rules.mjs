// Decides which actions of an agent are too dangerous. Pure, so every rule has a test.
// This stops mistakes. The real lock is the ruleset on GitHub, which holds even without this hook.
import { DATES, judgeGlob, judgeNames, judgePath } from "./forbidden-names.mjs";
import { isHarmless, isOnlySearch, isOnlyText } from "./harmless.mjs";
import { program, splitCommands } from "./shell-words.mjs";

const MERGE = "only the human merges a pull request";
const REVIEW =
  "only the human reviews or comments, because you have their login. Write in the description";
const STATUS = "use `npm run board`, at most to QA. Accepted, Done and closing belong to the human";
const FORCE = "never force push, add a new commit instead";
const MAIN = "main changes only through a pull request";
const HOOKS =
  "never skip the git hooks, repair the cause. Reading is fine: `git config --get core.hooksPath`";
const BRANCH = "name the branch you push, for example `git push -u origin feat/12-room-codes`";
const HIDDEN = "a GraphQL request from a file can't be checked, write the query in the command";
const RULES =
  "only the human changes the rules that protect main. Reading them is fine: `npm run check:ruleset`";
const REPOSITORY = "only the human deletes the repository or changes its settings, so ask them";
const SECRETS = "only the human sets or deletes a secret. Tell them its name, never its value";

// The options of gh, curl and Invoke-RestMethod that send data. Then the request writes.
const SENDS =
  /^(-[fFdT]|-[sSLki]+[dFT]|--(raw-)?field|--input|--data|--json|--form|--upload|-[Bb]ody|-[Ii]n[Ff]ile)/;

/** @typedef {[RegExp, string]} Rule */

/** @type {Rule[]} */
const GRAPHQL = [
  [/mergePullRequest|enablePullRequestAutoMerge|enqueuePullRequest|mergeBranch\b/i, MERGE],
  [/(add|submit|update|dismiss)PullRequestReview|\baddComment\b/i, REVIEW],
  [/(update|clear)ProjectV2ItemFieldValue|\bcloseIssue\b/i, STATUS],
  [/(create|update|delete)(RepositoryRuleset|BranchProtectionRule)\b/i, RULES],
];
/** @type {Rule[]} */
const REST_WRITES = [
  [/pulls\/[^/\s]+\/merge\b|\/merges\b/i, MERGE],
  [/(pulls|issues)\/[^/\s]+\/(reviews|comments)\b|(pulls|issues)\/comments\b/i, REVIEW],
  [/git\/refs\/heads\/(main|master)\b/i, MAIN],
];
// These look at one word, so a sentence about an address is no request.
/** @type {Rule[]} */
const ADDRESS_WRITES = [
  [/^\S*\/rulesets([/?#]\S*)?$/i, RULES],
  [/^\S*\/branches\/\S+\/protection([/?#]\S*)?$/i, RULES],
  [/^\S*\/secrets\/\S*$/i, SECRETS],
  // The address of the repository itself. What the request changes can be in a file, so all of
  // them are blocked. A variable can hold the owner and the name together.
  [
    /^(\S*\/)?(repos\/(\$\w+|[^/\s]+\/[^/?#\s]+)|repositories\/[^/?#\s]+)\/?([?#]\S*)?$/i,
    REPOSITORY,
  ],
];
/** @type {Rule[]} */
const MCP_TOOLS = [
  [/merge_pull_request|set_auto_merge|merge_a_pull_request/i, MERGE],
  [/pull_request_review|pending_review|pull_request_comment|issue_comment/i, REVIEW],
  [/request_copilot_review|(review|comment)_for_a_pull_request/i, REVIEW],
  [/update_issue_status/i, STATUS],
];

/**
 * @param {unknown} event what Claude Code sends to a PreToolUse hook
 * @returns {string | null} the reason to block, or null
 */
export function judge(event) {
  if (!isRecord(event)) throw new Error("the input is not an object");
  const { tool_name: tool, tool_input: input } = event;
  if (typeof tool !== "string" || tool === "") throw new Error("the input has no tool name");
  if (!isRecord(input)) throw new Error("the input has no tool input");

  if (tool.startsWith("mcp__")) return judgeMcp(tool, input);
  if (tool === "Grep") return judgeGrep(input);
  if (tool === "Read" || tool === "Edit" || tool === "Write" || tool === "NotebookEdit") {
    const path = tool === "NotebookEdit" ? input.notebook_path : input.file_path;
    if (typeof path !== "string" || path === "") throw new Error(`${tool} has no file path`);
    return judgePath(path);
  }
  // A Monitor can also watch a web socket. Then there is no command.
  if (tool === "Monitor" && input.command === undefined && input.ws !== undefined) return null;
  if (typeof input.command !== "string") throw new Error(`${tool} has no command`);
  return judgeCommand(input.command, tool === "PowerShell");
}

/**
 * Without a path or a glob, Grep leaves out the files that git ignores. So .env is not read.
 * @param {Record<string, unknown>} input
 */
function judgeGrep({ path = "", glob = "" }) {
  if (typeof path !== "string") throw new Error("Grep has a path that is no text");
  if (typeof glob !== "string") throw new Error("Grep has a glob that is no text");
  return judgePath(path) ?? judgeGlob(glob);
}

/**
 * @param {string} tool
 * @param {Record<string, unknown>} input
 */
function judgeMcp(tool, input) {
  // Some servers have one tool that runs many others, so its input is searched as well.
  const names = /execute/i.test(tool) ? `${tool} ${JSON.stringify(input)}` : tool;
  const reason = find(MCP_TOOLS, names);
  if (reason) return reason;
  if (/(push_files|create_or_update_file|delete_file)$/.test(tool) && "branch" in input) {
    if (typeof input.branch !== "string" || isMain(input.branch)) return MAIN;
  }
  if (/issue_write$/.test(tool) && input.state === "closed") return STATUS;
  // Reading is blocked as well, because it would bring the secret into the conversation.
  for (const file of [input, ...(Array.isArray(input.files) ? input.files : [])]) {
    if (!isRecord(file)) continue;
    const forbidden = judgePath(file.path) ?? judgePath(file.file_path);
    if (forbidden) return forbidden;
  }
  // Terminals and similar tools run what is in "command". Which shell it is can't be seen.
  if (typeof input.command !== "string") return null;
  return judgeCommand(input.command, false) ?? judgeCommand(input.command, true);
}

/**
 * @param {string} command one or more shell commands
 * @param {boolean} [powershell]
 * @returns {string | null}
 */
export function judgeCommand(command, powershell = false) {
  if (isHarmless(command)) return null;
  // These two patterns are about Bash. In PowerShell some signs mean something else.
  const mayNameDates = !powershell && isOnlySearch(command);
  const onlyText = !powershell && isOnlyText(command);
  for (const { words, isText } of splitCommands(command, powershell)) {
    if (isText && onlyText) continue;
    const names = isText ? null : judgeNames(words, powershell, mayNameDates);
    const reason = judgeRequest(words) ?? judgePrograms(words) ?? names;
    if (reason) return reason;
  }
  return null;
}

/** @param {string[]} words */
function judgePrograms(words) {
  for (const [index, word] of words.entries()) {
    const rest = words.slice(index + 1);
    const name = program(word);
    const reason = name === "git" ? judgeGit(rest) : name === "gh" ? judgeGh(rest) : null;
    if (reason) return reason;
  }
  return null;
}

/**
 * Requests to the API of GitHub, with gh api, curl or Invoke-RestMethod. Reading is fine.
 * @param {string[]} words
 */
function judgeRequest(words) {
  const text = words.join(" ");
  if (!/\bapi\b|github\.com/.test(text)) return null;
  const mutation = find(GRAPHQL, text);
  if (mutation) return mutation;
  if (/\bgraphql\b/.test(text) && /(^|\s)--input\b|query=@/.test(text)) return HIDDEN;

  // PowerShell accepts a shortened -Method in any case, and curl a joined -sX. The last one counts,
  // so every method has to be GET. A variable is not GET either.
  const methods = [
    ...text.matchAll(/(?:^|\s)(?:-[a-zA-Z]*X|--method|--req\w*|-[Mm][Ee]\w*)[\s=:]*(\S+)/g),
  ].map((match) => match[1]?.toUpperCase());
  const sends = words.some((word) => SENDS.test(word));
  const writes = methods.length > 0 ? methods.some((method) => method !== "GET") : sends;
  if (!writes) return null;
  if (words.some((word) => /^(-[fF])?state=closed/.test(word))) return STATUS;
  if (/\/contents\//.test(text) && !/branch=(?!main\b|master\b)/.test(text)) return MAIN;
  const address = words.map((word) => find(ADDRESS_WRITES, word)).find(Boolean);
  return find(REST_WRITES, text) ?? address ?? null;
}

/** @param {string[]} words everything after "git" */
function judgeGit(words) {
  // Git also accepts shortened options, for example --no-verif.
  if (words.some((word) => /^core\.hookspath/i.test(word) || /^--no-veri/.test(word))) return HOOKS;
  const [name, ...args] = withoutOptions(words, /^(-C|-c|--git-dir|--work-tree|--namespace)$/);
  if (name === "commit" && args.some((word) => /^-(?![mFCct])[a-zA-Z]*n/.test(word))) return HOOKS;
  // The date of the commit, and the options of rebase and am that change dates.
  if (name === "commit" && args.some((word) => /^--da[a-z]*(=|$)/.test(word))) return DATES;
  if (name === "rebase" || name === "am") {
    if (args.some((word) => /^--(com|ignore-d|reset-a)/.test(word))) return DATES;
    // git rebase --exec runs a command after every commit.
    for (const word of args.filter((arg) => /\s/.test(arg))) {
      const reason = judgeCommand(word.replace(/^(-x|--exec=)/, ""));
      if (reason) return reason;
    }
  }
  return name === "push" ? judgePush(args) : null;
}

// The file behind a redirect, for example "$S/out.txt". The words have no quotes any more, so this
// asks for a folder and an ending. Then it can't be a branch in a variable.
const OUTPUT_FILE = /^\$\w+\/[\w./-]*\w\.(txt|log)$/;

/** @param {string[]} args everything after "git push" */
function judgePush(args) {
  if (args.some((word) => /^--(fo|mi)|^-[a-zA-Z]*f/.test(word))) return FORCE;
  if (args.some((word) => /^--(al|br)/.test(word))) return MAIN;

  const places = [];
  for (let index = 0; index < args.length; index++) {
    const word = args[index] ?? "";
    if (/^(-o|--push-option|--receive-pack|--exec|--repo)$/.test(word)) index++;
    else if (/^\d?>>?$/.test(word) && OUTPUT_FILE.test(args[index + 1] ?? "")) index++;
    else if (!word.startsWith("-") && !/^\d*[<>]/.test(word)) places.push(word);
  }
  const branches = places.slice(1);
  if (branches.length === 0) return BRANCH;
  for (const branch of branches) {
    if (branch.startsWith("+")) return FORCE;
    const target = branch.split(":").at(-1) ?? "";
    if (isMain(target)) return MAIN;
    // What HEAD, a variable or an empty name means can't be seen from here.
    if (/^(HEAD|@)?$|[$%*]/.test(target)) return BRANCH;
  }
  return null;
}

/** @param {string[]} words everything after "gh" */
function judgeGh(words) {
  const [group, action] = withoutOptions(words, /^(-R|--repo|--hostname)$/).filter(
    (word) => !word.startsWith("-"),
  );
  if (group === "pr" && action === "merge") return MERGE;
  if (group === "pr" && (action === "review" || action === "comment")) return REVIEW;
  if (
    /^(close|reopen)$/.test(action ?? "") &&
    words.some((word) => /^(-c|--comment)\b/.test(word))
  ) {
    return REVIEW;
  }
  if (group === "issue" && action === "comment") return REVIEW;
  if (group === "issue" && action === "close") return STATUS;
  if (group === "repo" && action === "delete") return REPOSITORY;
  if (group === "repo" && words.some((word) => /^--visibility\b/.test(word))) return REPOSITORY;
  if (group === "secret" && action && !/^(list|ls)$/.test(action)) return SECRETS;
  if (group === "project" && action === "item-edit") return STATUS;
  return null;
}

/**
 * Leaves out options that take a value, and all options before the first other word.
 * @param {string[]} words
 * @param {RegExp} takesValue
 */
function withoutOptions(words, takesValue) {
  const rest = [];
  for (let index = 0; index < words.length; index++) {
    const word = words[index] ?? "";
    if (takesValue.test(word)) index++;
    else if (rest.length > 0 || !word.startsWith("-")) rest.push(word);
  }
  return rest;
}

/** @param {string} name */
const isMain = (name) => /^(refs\/heads\/)?(main|master)$/i.test(name);

/**
 * @param {unknown} value
 * @returns {value is Record<string, unknown>}
 */
function isRecord(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * @param {Rule[]} rules
 * @param {string} text
 */
function find(rules, text) {
  return rules.find(([pattern]) => pattern.test(text))?.[1] ?? null;
}
