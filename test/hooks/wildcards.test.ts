import { describe, expect, it } from "vitest";
import { judge, judgeCommand } from "../../.claude/hooks/guard-rules.mjs";
import { canMeanEnvFile } from "../../.claude/hooks/wildcards.mjs";

const ENV_FILE = ".env file";

describe("a name with a wildcard", () => {
  it.each([
    ".en*",
    ".EN*",
    ".*",
    ".e??",
    ".??*",
    ".[e]nv",
    ".[a-f]nv",
    ".[!x]nv",
    "?env",
    "*env",
    "*.local",
    ".{env,git}",
    "{.env,x}",
    ".e{n{x,v},y}",
    ".en*.anything",
    ".{git,env.anything}",
  ])("can mean a secret file: %s", (name) => {
    expect(canMeanEnvFile(name)).toBe(true);
  });

  it.each([
    "*",
    "*.*",
    "*.ts",
    "*.test.ts",
    "*test*",
    "*.{ts,tsx}",
    "{a,b}*.ts",
    ".git*",
    ".envrc*",
    ".e?",
    ".[x-z]nv",
    ".[!e]nv",
    ".{git,npm}ignore",
    "[a-z]*",
    "[^,]*",
    ".*word",
    ".[0].name",
    ".[",
    ".{e",
    ".env",
    "",
  ])("can't, or is left to another rule: %s", (name) => {
    expect(canMeanEnvFile(name)).toBe(false);
  });
});

describe("wildcards in a shell command", () => {
  it.each([
    "cat .en*",
    "cat .e*",
    "cat .en?",
    "cat .e[n]v",
    "cat .??*",
    "cat ./config/.en*",
    "cat */.en*",
    "cat .en*.local",
    "cat .e{nv,x}",
    "cat .{env,npmrc}",
    "cat {a,config/.env}",
    "cat < .en*",
    "grep -r x --include=.en*",
    "find . -name '*env' -exec cat {} +",
    "npm test && cat .en*",
    'echo "$(cat .en*)"',
    "bash -c 'cat .en*'",
    "node --env-file=.en* x.js",
  ])("blocks in both shells: %s", (command) => {
    expect(judgeCommand(command)).toContain(ENV_FILE);
    // PowerShell has no {a,b}, so the braces are left out there.
    if (!command.includes("{")) expect(judgeCommand(command, true)).toContain(ENV_FILE);
  });

  it.each([
    "Get-Content .en*",
    "Get-Content -Path:.en*",
    "Get-Content a.txt,.en*,b.txt",
    "Get-Content C:\\work\\.en*",
    "Get-Content *",
    "gc .\\*",
    "cat *.*",
    "Select-String word *",
  ])("blocks in PowerShell: %s", (command) => {
    expect(judgeCommand(command, true)).toContain(ENV_FILE);
  });

  it.each([
    "cat *.ts",
    "ls *",
    "ls src/**/*.ts",
    "ls src/*",
    "git add .",
    "git add '*.ts'",
    "rm -rf dist/*",
    "find . -name '*.test.ts'",
    "ls *test*",
    "cat .git*",
    "cp src/{a,b}.ts other",
    "echo {1,2,3}",
    "gh pr view 12 --json files --jq '.files[].path'",
    "jq '.[0].name' a.json",
    "sed 's/.*x//' a.txt",
    "grep -o 'id=.*' a.txt",
    "grep -E 'foo.*|[a-z]*' a.txt",
    "git commit -m 'feat: block .en*'",
    "cat > a.md <<'EOF'\ncat .en*\nEOF",
  ])("allows in both shells: %j", (command) => {
    expect(judgeCommand(command)).toBeNull();
    if (!command.includes("<<")) expect(judgeCommand(command, true)).toBeNull();
  });

  it("allows cat * in Bash, because there it leaves hidden files out", () => {
    expect(judgeCommand("cat *")).toBeNull();
  });

  it("still sees a dangerous command between braces", () => {
    expect(judgeCommand("{ echo {a,b}; git push --force origin x; }")).toContain("force push");
  });
});

describe("Read", () => {
  const read = (file_path: unknown) => judge({ tool_name: "Read", tool_input: { file_path } });

  it.each(["C:\\work\\.env", "/home/a/.env.local", "C:\\work\\.ENV"])("blocks %s", (path) => {
    expect(read(path)).toContain(ENV_FILE);
  });

  it.each(["C:\\work\\src\\env.ts", "/home/a/.envrc.md", "/home/a/.gitignore"])(
    "allows %s",
    (path) => {
      expect(read(path)).toBeNull();
    },
  );

  it.each([undefined, "", 5, null, ["a.ts"]])("a path that is %j is broken input", (path) => {
    expect(() => read(path)).toThrow("no file path");
  });
});

describe("Grep", () => {
  const grep = (input: object) =>
    judge({ tool_name: "Grep", tool_input: { pattern: "x", ...input } });

  it.each([
    { path: "C:\\work\\.env" },
    { path: "config/.env.local" },
    { glob: ".env" },
    { glob: "**/.env.production" },
    { glob: ".en*" },
    { glob: "*.ts,.en*" },
    { glob: "*.ts .en*" },
    { glob: "{*.ts,.en*}" },
    { glob: "{a,b/.env}" },
    // With such a glob, Grep also reads the files that git ignores.
    { glob: "*" },
    { glob: "**/*" },
  ])("blocks %j", (input) => {
    expect(grep(input)).toContain(ENV_FILE);
  });

  it.each([
    {},
    { path: "C:\\work\\src" },
    { glob: "*.ts" },
    { glob: "*.{ts,tsx}" },
    { glob: "src/**" },
    { glob: "src/**/*.ts" },
    { glob: "!**/.en*" },
    { pattern: "\\.env", path: "src" },
  ])("allows %j", (input) => {
    expect(grep(input)).toBeNull();
  });

  it.each([{ path: 5 }, { path: null }, { glob: ["*.ts"] }])("%j is broken input", (input) => {
    expect(() => grep(input)).toThrow("no text");
  });
});

describe("very long input", () => {
  // Each of these would take minutes if the time grew with every way to read the pattern.
  it.each([
    ["stars", `.e${"*".repeat(50_000)}x`],
    ["stars and letters", `*${"*n".repeat(50_000)}`],
    ["choices", `*${"{e,n,v}".repeat(20_000)}x`],
    ["open braces", `.e*${"{".repeat(50_000)}`],
    ["open brackets", `*${"[".repeat(50_000)}`],
  ])("%s end in time", (_name, word) => {
    expect(() => judgeCommand(`cat ${word}`)).not.toThrow();
  });
});
