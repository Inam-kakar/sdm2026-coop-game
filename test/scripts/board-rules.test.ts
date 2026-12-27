import { describe, expect, it, vi } from "vitest";
import type { Board } from "../../scripts/board-api.mjs";
import { chooseStatus, moveIssue } from "../../scripts/board-rules.mjs";

describe("chooseStatus", () => {
  it.each([
    ["QA", "QA"],
    ["qa", "QA"],
    ["In progress", "In progress"],
    ["in-progress", "In progress"],
    [" READY to development ", "Ready to development"],
  ])("understands %j", (typed, status) => {
    expect(chooseStatus(typed)).toBe(status);
  });

  it.each([
    "Accepted",
    "accepted",
    "ACCEPTED ",
    "a-c-c-e-p-t-e-d",
    "Done",
    "d o n e",
    "QA Accepted",
    "QA, then Done",
  ])("leaves %j to a person", (typed) => {
    expect(() => chooseStatus(typed)).toThrow("Only a person");
  });

  it.each(["", "Backlog", "QA2x", "Аccepted", "toString"])("refuses the unknown %j", (typed) => {
    expect(() => chooseStatus(typed)).toThrow("Unknown status");
  });
});

function fakeBoard(status: string | null, itemId: string | null = "item") {
  const card = { issueId: "issue", itemId, status };
  const board = {
    read: vi.fn<Board["read"]>(() => ({ ...card })),
    add: vi.fn<Board["add"]>(() => "new item"),
    write: vi.fn<Board["write"]>((_item, next) => {
      card.status = next;
    }),
  };
  return { board, card };
}

describe("moveIssue", () => {
  it("moves the issue and reports both sides", async () => {
    const { board } = fakeBoard("In progress");
    await expect(moveIssue(12, "QA", board)).resolves.toEqual({ from: "In progress", to: "QA" });
    expect(board.write).toHaveBeenCalledWith("item", "QA");
  });

  it("puts a new issue on the board first", async () => {
    const { board } = fakeBoard(null, null);
    await moveIssue(12, "In progress", board);
    expect(board.add).toHaveBeenCalledWith("issue");
    expect(board.write).toHaveBeenCalledWith("new item", "In progress");
  });

  it("does not touch the board when the status is for a person", async () => {
    const { board } = fakeBoard("QA");
    await expect(moveIssue(12, "Accepted", board)).rejects.toThrow("Only a person");
    expect(board.read).not.toHaveBeenCalled();
    expect(board.write).not.toHaveBeenCalled();
  });

  it("fails when an automation moves the issue away again", async () => {
    const { board, card } = fakeBoard("In progress");
    const automation = async () => {
      card.status = "In progress";
    };
    await expect(moveIssue(12, "QA", board, automation)).rejects.toThrow("the board says");
  });

  it("leaves a finished issue alone", async () => {
    const { board } = fakeBoard("Done");
    await expect(moveIssue(12, "In progress", board)).rejects.toThrow("is Done");
    expect(board.write).not.toHaveBeenCalled();
  });

  it("refuses to start an issue twice", async () => {
    const { board } = fakeBoard("Ready to development");
    await moveIssue(12, "In progress", board);
    await expect(moveIssue(12, "In progress", board)).rejects.toThrow("already In progress");
    expect(board.write).toHaveBeenCalledTimes(1);
  });

  it.each(["Backlog", "Ready to development", "QA", "Accepted"])(
    "starts an issue from %s",
    async (from) => {
      const { board } = fakeBoard(from);
      const moved = { from, to: "In progress" };
      await expect(moveIssue(12, "In progress", board)).resolves.toEqual(moved);
    },
  );

  it.each([0, -1, 1.5, Number.NaN])("refuses the issue number %s", async (issue) => {
    const { board } = fakeBoard("Backlog");
    await expect(moveIssue(issue, "QA", board)).rejects.toThrow("must be a number");
    expect(board.write).not.toHaveBeenCalled();
  });
});
