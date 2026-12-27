import { spawnSync } from "node:child_process";
import { copyFileSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { judge, judgeCommand } from "../../.claude/hooks/guard-rules.mjs";

describe("normal work goes through", () => {
  it.each([
    "npm run check",
    "git status -sb && git diff",
    "git push -u origin feat/12-room-codes",
    "git push -q origin feat/12-room-codes 2>&1 | tail -1",
    "git push origin HEAD:feat/12-room-codes",
    "git push origin fix/9-main-menu",
    "git -C ../other push origin feat/12-room-codes",
    'git commit -m "docs: explain why we never use git push --force"',
    "git commit --amend --no-edit",
    "git merge main",
    "git log --oneline -n 5",
    "gh pr create --base main --title x --body-file body.md",
    "gh pr edit 12 --body-file body.md",
    "gh pr checks 12",
    "gh pr view 12 --comments",
    "gh issue create --title x --label harness",
    "gh api repos/a/b/pulls/12/reviews --jq '.[].state' | cut -f3",
    "gh api repos/a/b/pulls/12/comments",
    "gh api graphql -f query='{ viewer { login } }'",
    'npm run board -- 12 "In progress"',
    "cat > a.md <<'EOF'\nDon't run git push --force, and don't use --no-verify.\nEOF\nnpm test",
    "# don't git push --force\nnpm test",
  ])("%s", (command) => {
    expect(judgeCommand(command)).toBeNull();
  });
});

describe("dangerous commands are blocked", () => {
  it.each([
    ["merge", "gh pr merge 12"],
    ["merge", "gh pr merge 12 --auto --merge"],
    ["merge", "gh -R a/b pr merge 12"],
    ["merge", "gh pr -R a/b merge 12"],
    ["merge", "gh api -X PUT repos/a/b/pulls/12/merge"],
    ["merge", "curl -X PUT https://api.github.com/repos/a/b/pulls/12/merge"],
    ["merge", "gh api graphql -f query='mutation { mergePullRequest(input: {}) { x } }'"],
    ["review", "gh pr review 12 --approve"],
    ["review", "gh pr comment 12 --body nice"],
    ["review", "gh pr close 12 --comment bye"],
    ["review", "gh issue comment 12 --body nice"],
    ["review", "gh api repos/a/b/pulls/12/reviews -f event=APPROVE"],
    ["review", "gh api --method POST repos/a/b/issues/12/comments --input body.json"],
    ["npm run board", "gh project item-edit --id x --field-id y"],
    ["npm run board", "gh api graphql -f query='mutation { updateProjectV2ItemFieldValue }'"],
    ["npm run board", "gh issue close 12"],
    ["npm run board", "gh api -X PATCH repos/a/b/issues/12 -f state=closed"],
    ["can't be checked", "gh api graphql --input query.json"],
    ["force push", "git push --force origin feat/12-room-codes"],
    ["force push", "git push -f origin feat/12-room-codes"],
    ["force push", "git push -uf origin feat/12-room-codes"],
    ["force push", "git push --force-with-lease origin feat/12-room-codes"],
    ["force push", "git push origin +feat/12-room-codes"],
    ["force push", "git push --mirror origin"],
    ["main", "git push origin main"],
    ["main", "git push origin feat/12-room-codes:main"],
    ["main", "git push origin HEAD:refs/heads/main"],
    ["main", "git push origin --delete main"],
    ["main", "git push --all origin"],
    ["main", "gh api -X PUT repos/a/b/contents/README.md -f message=x"],
    ["name the branch", "git push"],
    ["name the branch", "git push origin"],
    ["name the branch", "git push origin HEAD"],
    ["name the branch", 'git push origin "$BRANCH"'],
    ["git hooks", "git commit --no-verify -m x"],
    ["git hooks", "git commit --no-verif -m x"],
    ["git hooks", "git commit -nm x"],
    ["git hooks", "git push --no-verify origin feat/12-room-codes"],
    ["git hooks", "git -c core.hooksPath=/dev/null commit -m x"],
    ["git hooks", "git config core.hooksPath nowhere"],
  ])("%s: %s", (reason, command) => {
    expect(judgeCommand(command)).toContain(reason);
  });
});

describe("hiding a command does not help", () => {
  it.each([
    "npm test && git push --force origin x",
    "npm test; git push --force origin x",
    "npm test\ngit push --force origin x",
    "cd a & git push --force origin x",
    "(git push --force origin x)",
    "echo $(git push --force origin x)",
    'echo "$(git push --force origin x)"',
    "echo `git push --force origin x`",
    'bash -c "git push --force origin x"',
    'powershell -Command "git push --force origin x"',
    "FOO=1 git push --force origin x",
    "'git' push --force origin x",
    '"C:\\Program Files\\Git\\bin\\git.exe" push --force origin x',
    "git push \\\n  --force origin x",
    "bash <<'EOF'\ngit push --force origin x\nEOF",
    "cat > a.md <<'EOF'\nI don't know\nEOF\ngit push --force origin x",
    "echo hi # don't\ngit push --force origin x",
    "echo don\\'t; git push --force origin x",
    "echo 'open quote; git push --force origin x",
  ])("%j", (command) => {
    expect(judgeCommand(command)).toContain("force push");
  });

  it.each([
    'cd "C:\\work\\"; git push --force origin x',
    "git push `\n  --force origin x",
    "@'\nI don't know\n'@ | Set-Content a.md\ngit push --force origin x",
    "Invoke-Expression 'git push --force origin x'",
  ])("in PowerShell: %j", (command) => {
    expect(judgeCommand(command, true)).toContain("force push");
  });
});

describe("MCP tools", () => {
  const tool = (tool_name: string, tool_input: object = {}) => judge({ tool_name, tool_input });

  it.each([
    ["mcp__github__merge_pull_request", {}],
    ["mcp__github__pull_request_review_write", {}],
    ["mcp__github__add_issue_comment", {}],
    ["mcp__github__add_reply_to_pull_request_comment", {}],
    ["mcp__github__update_issue_status", {}],
    ["mcp__github__push_files", { branch: "main" }],
    ["mcp__github__issue_write", { state: "closed" }],
    ["mcp__ccd_pr__set_auto_merge", {}],
    ["mcp__other__MULTI_EXECUTE_TOOL", { tools: [{ slug: "GITHUB_MERGE_A_PULL_REQUEST" }] }],
    ["mcp__terminal__run_in_terminal", { command: "gh pr merge 12" }],
  ])("blocks %s %j", (name, input) => {
    expect(tool(name, input)).not.toBeNull();
  });

  it.each([
    ["mcp__github__pull_request_read", {}],
    ["mcp__github__push_files", { branch: "feat/12-room-codes" }],
    ["mcp__github__issue_write", { method: "create" }],
    ["mcp__terminal__run_in_terminal", { command: "npm run dev" }],
  ])("allows %s %j", (name, input) => {
    expect(tool(name, input)).toBeNull();
  });
});

describe("the hook as Claude Code runs it", () => {
  const hook = fileURLToPath(new URL("../../.claude/hooks/guard.mjs", import.meta.url));
  const run = (input: string, file = hook) =>
    spawnSync(process.execPath, [file], { input, encoding: "utf8" });
  const event = (command: unknown) =>
    JSON.stringify({ tool_name: "Bash", tool_input: { command } });

  it("lets a harmless command through", () => {
    expect(run(event("npm test")).status).toBe(0);
  });

  it("blocks with code 2 and says why", () => {
    const { status, stderr } = run(event("git push --force origin x"));
    expect(status).toBe(2);
    expect(stderr).toContain("never force push");
  });

  it.each([
    ["nothing", ""],
    ["no JSON", "git status"],
    ["half of the JSON", event("npm test").slice(0, 20)],
    ["null", "null"],
    ["a list", "[]"],
    ["no tool", "{}"],
    ["no tool input", '{"tool_name":"Bash"}'],
    ["a command that is a number", event(5)],
  ])("blocks when it gets %s", (_name, input) => {
    expect(run(input).status).toBe(2);
  });

  it("blocks when its rules can't be loaded", () => {
    const folder = mkdtempSync(join(tmpdir(), "guard-"));
    try {
      const alone = join(folder, "guard.mjs");
      copyFileSync(hook, alone);
      expect(run(event("npm test"), alone).status).toBe(2);
    } finally {
      rmSync(folder, { recursive: true });
    }
  });
});
