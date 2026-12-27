// Runs a program, with an input and a time limit, and always says how it ended.
import { spawn, spawnSync } from "node:child_process";

/**
 * @typedef {object} Ended
 * @property {"exit" | "timed out" | "did not start"} how
 * @property {number | null} code
 * @property {string} stdout
 * @property {string} stderr
 */

/**
 * Stops a program and everything it started, for example a test run that hangs.
 * @param {import("node:child_process").ChildProcess} child
 */
function stopWithChildren(child) {
  if (!child.pid) return;
  if (process.platform === "win32") {
    spawnSync("taskkill", ["/pid", String(child.pid), "/t", "/f"]);
    return;
  }
  try {
    // The minus means the whole group. "detached" below gives every program its own group.
    process.kill(-child.pid, "SIGKILL");
  } catch {
    // It ended by itself in the meantime.
  }
}

/**
 * @param {string} program
 * @param {string[]} args
 * @param {{ cwd: string, env: NodeJS.ProcessEnv, input?: string, timeLimit: number }} options timeLimit in milliseconds
 * @returns {Promise<Ended>}
 */
export function runProgram(program, args, { cwd, env, input = "", timeLimit }) {
  return new Promise((resolve) => {
    const child = spawn(program, args, { cwd, env, detached: process.platform !== "win32" });
    /** @type {Ended} */
    const ended = { how: "exit", code: null, stdout: "", stderr: "" };

    const timer = setTimeout(() => {
      ended.how = "timed out";
      stopWithChildren(child);
      // Something that got away could hold these open, and then "close" would never come.
      child.stdout.destroy();
      child.stderr.destroy();
    }, timeLimit);

    child.stdout.setEncoding("utf8").on("data", (text) => {
      ended.stdout += text;
    });
    child.stderr.setEncoding("utf8").on("data", (text) => {
      ended.stderr += text;
    });
    child.on("error", (error) => {
      clearTimeout(timer);
      resolve({ ...ended, how: "did not start", stderr: error.message });
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      resolve({ ...ended, code });
    });
    // A program that ends before it read everything breaks the pipe. "close" reports that.
    child.stdin.on("error", () => {});
    child.stdin.end(input);
  });
}
