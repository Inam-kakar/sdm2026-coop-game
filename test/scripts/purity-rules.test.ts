import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { checkPurity } from "../../scripts/purity-rules.mjs";

const check = (source: string) => checkPurity("src/game/rules/step.ts", source);

describe("the real src/game folder", () => {
  const files = readdirSync("src/game", { recursive: true, encoding: "utf8" })
    .filter((name) => /\.[cm]?[jt]sx?$/.test(name))
    .map((name) => `src/game/${name.replaceAll("\\", "/")}`);

  it("is found", () => {
    expect(files).toContain("src/game/random.ts");
  });

  it.each(files)("%s is pure", (file) => {
    expect(checkPurity(file, readFileSync(file, "utf8"))).toEqual([]);
  });
});

describe("checkPurity", () => {
  it.each([
    ["an import from the same folder", 'import { a } from "./a.ts"; export const b = a;'],
    ["an import of everything", 'import * as a from "./a.ts"; export type B = typeof a.b;'],
    ["an import from the folder above", 'import type { A } from "../a.ts"; export type B = A;'],
    ["an export from the same folder", 'export { a } from "./a.ts"; export * from "./b.ts";'],
    ["other functions of Math", "export const a = Math.max(0, Math.floor(1.5));"],
    ["bad words in a comment", "/* Math.random */ // import '../../client/main.ts', Date.now()"],
    ["bad words in a string", "export const a = 'Date.now()' + `window`;"],
    ["bad words as labels", "export const a = { Date: 1, window: 2 }; export const b = a.Date;"],
    ["time as a parameter", "export const step = (now: number, seconds = 1) => now + seconds;"],
    ["own names in patterns", "export const f = ({ a, b: [c], ...d }: any) => [a, c, d];"],
    [
      "types and classes",
      `export interface Box<T> { readonly [id: string]: T; get(name: string): T }
       export type Copy<T> = { [K in keyof T]: T[K] extends (infer U)[] ? U : Readonly<T> };
       export class Fault extends Error { code = 1; constructor() { super("no"); } }
       export function isText(value: unknown): value is string { return typeof value === "string"; }
       export const LIST = [1, 2] as const;
       try { structuredClone(LIST); } catch (error) { throw error; }`,
    ],
  ])("accepts %s", (_name, source) => {
    expect(check(source)).toEqual([]);
  });

  it.each([
    ["Colyseus", 'import { Room } from "@colyseus/core";'],
    ["client code", 'import { draw } from "../../client/main.ts";'],
    ["server code", 'import { room } from "../../server/room.ts";'],
    ["a folder with a similar name", 'import { a } from "../../game-client/a.ts";'],
    ["only a type", 'import type { Room } from "colyseus";'],
    ["a type in the middle of the code", 'export type A = import("../../client/main.ts").A;'],
    ["only the side effect", 'import "../../client/main.ts";'],
    ["a module of Node", 'import { randomInt } from "node:crypto";'],
    ["a name that only looks relative", 'import a from "./../../client/main.ts";'],
    ["a Windows path", 'import a from "./..\\\\..\\\\client/main.ts";'],
    ["a full path", 'import a from "/src/client/main.ts";'],
    ["a web address", 'import a from "https://example.com/a.js";'],
    ["export from", 'export { draw } from "../../client/main.ts";'],
    ["export all", 'export * from "../../client/main.ts";'],
    ["import()", 'export const a = () => import("../../client/main.ts");'],
    ["import() with a variable", "export const a = (path: string) => import(path);"],
  ])("rejects an import: %s", (_name, source) => {
    expect(check(source).join()).toMatch(/^src\/game\/rules\/step\.ts:1 imports /);
  });

  it.each([
    ["Date.now", "export const a = Date.now();"],
    ["new Date", "export const a = new Date();"],
    ["Date without a call", "export const a = Date;"],
    ["Date as a default value", "export const a = (now = Date.now()) => now;"],
    ["Date in a short object", "export const a = { Date };"],
    [
      "Date behind an own name",
      "export const a = Date.now(); export const b = (Date: any) => Date;",
    ],
    ["performance.now", "export const a = performance.now();"],
    ["Math.random", "export const a = Math.random();"],
    ["Math.random without a call", "export const a = [1, 2].map(Math.random);"],
    ["Math.random in brackets", 'export const a = Math["random"]();'],
    ["Math.random from a pattern", "const { random } = Math; export const a = random();"],
    ["Math under another name", "const M = Math; export const a = M.random();"],
    ["globalThis", "export const a = globalThis.Math.random();"],
    ["crypto", "export const a = crypto.getRandomValues(new Array(1));"],
    ["a timer", "setTimeout(() => {}, 10);"],
    ["the page", "document.title = 'a';"],
    ["the window", "window.alert('a');"],
    ["a browser function nobody listed", "requestAnimationFrame(() => {});"],
    ["a browser name in brackets", "export const a = (list: any) => list[origin];"],
    ["a browser type", "export const a = (context: CanvasRenderingContext2D) => context;"],
    ["require", 'export const a = require("node:fs");'],
    ["eval", 'export const a = eval("1");'],
    ["Function", 'export const a = new Function("return 1");'],
    ["import.meta", 'export const a = import.meta.glob("../../client/*.ts");'],
    ["declare", "declare const document: any; export const a = document;"],
  ])("rejects %s", (_name, source) => {
    expect(check(source)).not.toEqual([]);
  });

  it("rejects code that can't be read", () => {
    expect(check("export const a = ;")).toHaveLength(1);
  });

  it("names the file, the line and what to do", () => {
    expect(check("export const a = 1;\nexport const b = Date.now() + Math.random();")).toEqual([
      "src/game/rules/step.ts:2 uses Date. Pass the time, the seed or the result in as a parameter. If Date is your own, give it another name.",
      "src/game/rules/step.ts:2 uses Math.random or hides it. Use createRandom from src/game/random.ts, and write other functions out, like Math.floor.",
    ]);
  });
});
