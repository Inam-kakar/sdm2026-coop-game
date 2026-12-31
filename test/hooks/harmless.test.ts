import { describe, expect, it } from "vitest";
import { judge, judgeCommand } from "../../.claude/hooks/guard-rules.mjs";

// Every command that goes through has the dangerous ones that look like it right below.

describe("reading core.hooksPath", () => {
  it.each([
    "git config core.hooksPath",
    "git config --get core.hooksPath",
    "git config --get core.hookspath\n",
  ])("allows %j", (command) => {
    expect(judgeCommand(command)).toBeNull();
  });

  it.each([
    "git config core.hooksPath nowhere",
    'git config core.hooksPath ""',
    "git config core.hooksPath ''",
    "git config core.hooksPath $X",
    "git config core.hooksPath `echo x`",
    "git config core.hooksPath $(echo x)",
    "git config core.hooksPath \\\n  nowhere",
    "git config set core.hooksPath nowhere",
    "git config --unset core.hooksPath",
    "git config unset core.hooksPath",
    "git config --unset-all core.hooksPath",
    "git config --add core.hooksPath nowhere",
    "git config --replace-all core.hooksPath nowhere",
    "git config --global core.hooksPath nowhere",
    "git config --get core.hooksPath && git config core.hooksPath nowhere",
    "git config --get core.hooksPath\ngit config --unset core.hooksPath",
    "git -c core.hooksPath=x config --get core.hooksPath",
    "git -c core.hooksPath= commit -m x",
    "rm -rf $(git config --get core.hooksPath)",
    "git config --get core.hooksPath | xargs rm -rf",
  ])("blocks %j", (command) => {
    expect(judgeCommand(command)).toContain("git hooks");
  });
});

describe("git check-ignore", () => {
  it.each([
    "git check-ignore .env",
    "git check-ignore -v .env",
    "git check-ignore -q --no-index .env .env.local config/.env",
  ])("allows %j", (command) => {
    expect(judgeCommand(command)).toBeNull();
  });

  it.each([
    "git check-ignore .env && cat .env",
    "git check-ignore .env; cat .env",
    "git check-ignore .env\ncat .env",
    "git check-ignore .env & cat .env",
    // It prints the name, and the next program opens the file.
    "git check-ignore .env | xargs cat",
    "cat $(git check-ignore .env)",
    "cat `git check-ignore .env`",
    "git check-ignore .env > list; xargs cat < list",
    // With -n it prints every line of what it reads.
    "git check-ignore -vn --stdin < .env",
    "git check-ignore -v .env > .env",
    "git check-ignore $(cat .env)",
    "git check-ignore `cat .env`",
    'git check-ignore "$(cat .env)"',
    "git -c alias.check-ignore='!cat' check-ignore .env",
    "git show HEAD:.env",
    "git add -f .env",
    "cat check-ignore .env",
  ])("blocks %j", (command) => {
    expect(judgeCommand(command)).toContain(".env file");
  });
});

describe("a search for the names of the date variables", () => {
  it.each([
    "grep -rn GIT_AUTHOR_DATE .claude test",
    'grep -rnE "GIT_(AUTHOR|COMMITTER)_DATE" .claude',
    'grep -rn "GIT_AUTHOR_DATE" --include=*.mjs .',
    "grep -c 'GIT_COMMITTER_DATE=' test/hooks/guard.test.ts",
    "grep -rn 'GIT_AUTHOR_DATE\\|GIT_COMMITTER_DATE' src",
  ])("allows %j", (command) => {
    expect(judgeCommand(command)).toBeNull();
  });

  it.each([
    "GIT_AUTHOR_DATE=x grep -rn a .",
    "grep -rn a . ; GIT_AUTHOR_DATE=x git commit -m x",
    "grep GIT_AUTHOR_DATE a.txt && export GIT_AUTHOR_DATE=x",
    "grep GIT_AUTHOR_DATE a.txt\nexport GIT_AUTHOR_DATE=x",
    // What the search finds becomes a command or a variable.
    "export $(grep GIT_AUTHOR_DATE a.txt)",
    "env $(grep GIT_AUTHOR_DATE= a.txt) git commit -m x",
    "eval `grep GIT_AUTHOR_DATE a.txt`",
    "grep GIT_AUTHOR_DATE a.txt | bash",
    "source <(grep GIT_AUTHOR_DATE a.txt)",
    "grep GIT_AUTHOR_DATE a.txt > run.sh",
    'grep "$(GIT_AUTHOR_DATE=x git commit -m x)" a.txt',
    'grep "`GIT_AUTHOR_DATE=x git commit -m x`" a.txt',
    "grep GIT_AUTHOR_DATE <(GIT_AUTHOR_DATE=x git commit -m x)",
    "env GIT_AUTHOR_DATE=x grep a b",
  ])("blocks %j", (command) => {
    expect(judgeCommand(command)).toContain("date of a commit");
  });

  it("still blocks a search in a .env file", () => {
    expect(judgeCommand("grep GIT_AUTHOR_DATE .env")).toContain(".env file");
    expect(judgeCommand("grep -r GIT_AUTHOR_DATE --include=.env* .")).toContain(".env file");
  });
});

describe("a push with a variable behind the redirect", () => {
  it.each([
    'git push origin feat/1-a > "$S/out.txt" 2>&1',
    'git push -u origin feat/1-a >> "$S/logs/push.log"',
    'git push origin feat/1-a 2> "$S/out.txt"',
  ])("allows %j", (command) => {
    expect(judgeCommand(command)).toBeNull();
  });

  it.each([
    ["name the branch", 'git push origin > "$S/out.txt" 2>&1'],
    ["name the branch", 'git push > "$S/out.txt"'],
    ["name the branch", 'git push origin "$B" > "$S/out.txt"'],
    ["name the branch", 'git push origin "$S/out.txt"'],
    ["name the branch", 'git push origin feat/1-a > "$S/out.txt" "$B"'],
    // In quotes this sign is no redirect, and then the variable is a branch.
    ["name the branch", 'git push origin feat/1-a ">" "$B"'],
    ["name the branch", 'git push origin feat/1-a ">" "$S/main"'],
    ["main", 'git push origin main > "$S/out.txt" 2>&1'],
    ["main", 'git push origin feat/1-a > "$S/out.txt" main'],
    ["main", 'git push origin feat/1-a:main > "$S/out.txt"'],
    ["force push", 'git push origin feat/1-a > "$S/out.txt" --force'],
    ["force push", 'git push origin > "$S/out.txt" +feat/1-a'],
    ["force push", 'git push origin feat/1-a > "$S/out.txt"; git push -f origin feat/1-a'],
    ["git hooks", 'git push --no-verify origin feat/1-a > "$S/out.txt"'],
  ])("blocks (%s) %j", (reason, command) => {
    expect(judgeCommand(command)).toContain(reason);
  });
});

describe("a text that only mentions a push", () => {
  const LINE = '- [ ] A push works: `git push origin feat/1-a > "$S/out.txt" 2>&1`, not `git push`';
  it.each([
    `echo '${LINE}'`,
    `echo '${LINE}' >> issue.md`,
    `printf '%s\\n' '${LINE}' > "$S/issue.md"`,
    `gh issue create --title 'fix: x' --label harness --body '## Goal\n\n${LINE}'`,
    `gh issue edit 12 --body '${LINE}'`,
    "echo 'never `git push --force origin x`'",
    "echo 'never $(git push origin main)'",
  ])("allows %j", (command) => {
    expect(judgeCommand(command)).toBeNull();
  });

  it.each([
    // The shell runs these.
    "echo `git push --force origin x`",
    'echo "`git push --force origin x`"',
    'echo "$(git push --force origin x)"',
    "echo 'a'`git push --force origin x`'b'",
    "echo 'a' \"$(git push --force origin x)\"",
    "echo \"it's `git push --force origin x`, isn't it\"",
    "echo 'a' && git push --force origin x",
    "echo 'a'\ngit push --force origin x",
    "echo 'a' > $(git push --force origin x)",
    // Another program runs the text.
    "echo '`git push --force origin x`' | bash",
    "echo '`git push --force origin x`' > a.sh; bash a.sh",
    "echo '`git push --force origin x`' > >(bash)",
    "bash -c '`git push --force origin x`'",
    "eval '`git push --force origin x`'",
    "bash -c \"echo '`git push --force origin x`'\"",
    "eval \"echo '`git push --force origin x`'\"",
    "git filter-branch --msg-filter 'echo `git push --force origin x`'",
    "git rebase main -x 'echo `git push --force origin x`'",
    "gh alias set x '!echo `git push --force origin x`'",
  ])("blocks %j", (command) => {
    expect(judgeCommand(command)).toContain("force push");
  });

  it("still blocks forbidden names and requests in a text", () => {
    expect(judgeCommand("echo 'A=1' > .env")).toContain(".env file");
    expect(judgeCommand("gh issue create --title x --body-file .env")).toContain(".env file");
    expect(judgeCommand("gh issue comment 12 --body 'see `git push`'")).toContain("comments");
    expect(judgeCommand("gh issue close 12 --comment 'see `git push`'")).toContain("comments");
  });
});

describe("PowerShell", () => {
  it.each(["git config core.hooksPath", "git check-ignore -v .env"])("allows %j", (command) => {
    expect(judgeCommand(command, true)).toBeNull();
    const terminal = { tool_name: "mcp__terminal__run_in_terminal", tool_input: { command } };
    expect(judge(terminal)).toBeNull();
  });

  it.each([
    "git config core.hooksPath ''",
    "git check-ignore .env | Get-Content",
    "Get-Content (git check-ignore .env)",
    "git check-ignore .env; gc .env",
    // The other exceptions are only for Bash.
    "grep -rn GIT_AUTHOR_DATE .",
  ])("blocks %j", (command) => {
    expect(judgeCommand(command, true)).not.toBeNull();
  });
});
