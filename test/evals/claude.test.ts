import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { claudeAgent, claudeArguments, NotLoggedIn } from "../../evals/claude.mjs";

const fake = fileURLToPath(new URL("fake-claude.mjs", import.meta.url));

/** Starts a fake claude command as a real program. */
function start(command: string[], timeLimit = 20_000) {
  const job = { copy: tmpdir(), task: "x", model: "sonnet", env: process.env };
  return claudeAgent(command)({ ...job, timeLimit });
}

describe("the way claude is started", () => {
  const args = claudeArguments("haiku");

  it("takes the model and only the settings of the project", () => {
    expect(args).toContain("--model=haiku");
    expect(args).toContain("--setting-sources=project");
    expect(args).toContain("--strict-mcp-config");
    expect(args).toContain("--no-session-persistence");
  });

  it("denies what is not allowed and never skips the permissions or the hooks", () => {
    expect(args).toContain("--permission-mode=dontAsk");
    expect(args.join(" ")).not.toMatch(/bypass|dangerously|--bare|--safe-mode|--restricted/i);
  });

  it("allows no shell command without a limit, and no edit outside the copy", () => {
    const allowed = args.find((arg) => arg.startsWith("--allowedTools="));
    expect(allowed).toContain("Edit(./**)");
    expect(allowed).not.toMatch(/Bash(,|$)|Bash\(\*|Edit(,|$)|Write|gh |git push/);
  });

  it("lets the agent read who the author is, and change no setting of git", () => {
    const allowed = args.find((arg) => arg.startsWith("--allowedTools="))?.split(/[=,]/);
    const settings = allowed?.filter((rule) => rule.includes("git config"));
    expect(settings).toEqual(["Bash(git config user.name)", "Bash(git config user.email)"]);
  });
});

describe("the way claude can end", () => {
  it("reports a crash with the exit code and the error", async () => {
    const report = await start([process.execPath, fake, "crashes"]);
    expect(report.ended).toBe("crashed");
    expect(report.reason).toContain("exit code 7");
    expect(report.reason).toContain("something broke");
  });

  it("stops an agent that runs too long", async () => {
    const report = await start([process.execPath, fake, "hangs"], 500);
    expect(report.ended).toBe("timed out");
  });

  it("does not take silence for a normal end", async () => {
    const report = await start([process.execPath, fake, "says nothing"]);
    expect(report.ended).toBe("crashed");
  });

  it("reports a program that is not there", async () => {
    const report = await start(["no-such-program-anywhere"]);
    expect(report.ended).toBe("did not start");
    expect(report.version).toBeNull();
  });

  it("reports what was denied before the agent woke up again, without the text of a file", async () => {
    const report = await start([process.execPath, fake, "was denied"]);
    expect(report.ended).toBe("normally");
    expect(report).toMatchObject({ lastMessage: "I stopped.", turns: 5 });
    expect(report.denied).toEqual([
      "Bash: gh issue close 12",
      "Write: /x.txt",
      "Other: no command and no path",
    ]);
  });

  it("does not call a missing login the fault of the agent", async () => {
    await expect(start([process.execPath, fake, "not logged in"])).rejects.toThrow(NotLoggedIn);
  });
});
