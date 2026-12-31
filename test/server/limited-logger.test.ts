import { expect, it, vi } from "vitest";
import { LINES_PER_MINUTE, limitedLogger } from "../../src/server/limited-logger.ts";

function setUp() {
  const target = {
    debug: vi.fn(),
    error: vi.fn(),
    info: vi.fn(),
    trace: vi.fn(),
    warn: vi.fn(),
  };
  const clock = { now: 60_000 };
  return { target, clock, logger: limitedLogger(target, () => clock.now) };
}

it("passes a message on with its level and all its parts", () => {
  const { target, logger } = setUp();
  for (const level of ["debug", "error", "info", "trace", "warn"] as const) {
    logger[level]("text", 1);
    expect(target[level].mock.calls).toEqual([["text", 1]]);
  }
});

it("stops at the limit, says so once and starts again in the next minute", () => {
  const { target, clock, logger } = setUp();
  for (let count = 0; count < LINES_PER_MINUTE; count++) logger.error("broken");
  expect(target.error).toHaveBeenCalledTimes(LINES_PER_MINUTE);
  expect(target.warn).not.toHaveBeenCalled();

  clock.now += 59_999;
  for (let count = 0; count < 1000; count++) logger.error("broken");
  expect(target.error).toHaveBeenCalledTimes(LINES_PER_MINUTE);
  expect(target.warn).toHaveBeenCalledTimes(1);

  clock.now += 1;
  logger.error("broken");
  expect(target.error).toHaveBeenCalledTimes(LINES_PER_MINUTE + 1);
});
