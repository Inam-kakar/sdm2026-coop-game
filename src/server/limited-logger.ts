export const LINES_PER_MINUTE = 20;

type Level = "debug" | "error" | "info" | "trace" | "warn";
export type Logger = Record<Level, (...parts: unknown[]) => void>;

/**
 * The logger for Colyseus. It writes an error for every broken message, so a changed client could
 * fill the disk of the server. This one stops after some lines and starts again in the next minute.
 * Errors of our own rooms go straight to the console and are never hidden.
 */
export function limitedLogger(target: Logger = console, now: () => number = Date.now): Logger {
  let minute = 0;
  let lines = 0;

  function write(level: Level, parts: unknown[]) {
    const thisMinute = Math.floor(now() / 60_000);
    if (thisMinute !== minute) {
      minute = thisMinute;
      lines = 0;
    }
    lines++;
    if (lines <= LINES_PER_MINUTE) target[level](...parts);
    else if (lines === LINES_PER_MINUTE + 1) {
      target.warn("Too many messages from Colyseus. The log hides the rest of this minute.");
    }
  }

  return {
    debug: (...parts) => write("debug", parts),
    error: (...parts) => write("error", parts),
    info: (...parts) => write("info", parts),
    trace: (...parts) => write("trace", parts),
    warn: (...parts) => write("warn", parts),
  };
}
