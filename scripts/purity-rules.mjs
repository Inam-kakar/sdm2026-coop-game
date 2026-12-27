// What the code in src/game/ may import and use. test/scripts/purity-rules.test.ts checks every file.

import { posix } from "node:path";
import { parseSync } from "vite";

const FOLDER = "src/game/";

// Only names that give the same result on every run. All other names are blocked, so a clock or
// a browser function that nobody thought of is blocked too.
const ALLOWED = new Set(
  [
    "undefined NaN Infinity Object Array Map Set String Number Boolean Symbol BigInt RegExp JSON",
    "Error TypeError RangeError isNaN isFinite parseInt parseFloat structuredClone",
    // These exist only in types. The "const" is the one in "as const".
    "const Readonly Record Partial Required Pick Omit Exclude Extract NonNullable ReturnType",
    "Parameters ReadonlyArray ReadonlyMap ReadonlySet Iterable Iterator IterableIterator Generator",
  ].flatMap((line) => line.split(" ")),
);

/** @typedef {{ type: string, start: number, [field: string]: any }} Node a part of the parsed code */
/** @typedef {{ node: Node, parent: Node, field: string }} Place */

/**
 * @param {string} file the path from the root of the repository, with forward slashes
 * @param {string} source
 * @returns {string[]} what is wrong, empty when the file is fine
 */
export function checkPurity(file, source) {
  const { program, errors } = parseSync(file, source);
  if (errors.length > 0) return [`${file} can't be read: ${errors[0]?.message}`];

  const places = placesIn(program);
  const own = new Set(places.flatMap(declaredNames));
  return places.flatMap((place) => {
    const problem = problemOf(place, file, own);
    const line = source.slice(0, place.node.start).split("\n").length;
    return problem ? [`${file}:${line} ${problem}`] : [];
  });
}

/**
 * @param {Place} place
 * @param {string} file
 * @param {Set<string>} own the names that the file declares itself
 * @returns {string | null}
 */
function problemOf({ node, parent, field }, file, own) {
  if (field === "source" && !staysInside(file, node.value)) {
    const target = typeof node.value === "string" ? `"${node.value}"` : "a path that is not fixed";
    return `imports ${target}. Import only files in ${FOLDER}, and pass everything else in as a parameter.`;
  }
  if (node.declare) {
    return "uses declare. Pass the thing in as a parameter.";
  }
  if (node.type === "MetaProperty" && node.meta.name === "import") {
    return "uses import.meta. Pass the value in as a parameter.";
  }
  if (node.type !== "Identifier" || !isUsed(parent, field)) return null;

  const { name } = node;
  if (name === "Math") {
    const fixed = parent.type === "MemberExpression" && field === "object" && !parent.computed;
    if (fixed && parent.property.name !== "random") return null;
    return "uses Math.random or hides it. Use createRandom from src/game/random.ts, and write other functions out, like Math.floor.";
  }
  // A file can't take the name of something in Node, or it could hide the real Date behind its own.
  if (ALLOWED.has(name) || (own.has(name) && !(name in globalThis))) return null;
  return `uses ${name}. Pass the time, the seed or the result in as a parameter. If ${name} is your own, give it another name.`;
}

/**
 * @param {string} file
 * @param {unknown} target
 */
function staysInside(file, target) {
  if (typeof target !== "string" || !/^\.\.?\/[\w./-]+$/.test(target)) return false;
  return posix.join(posix.dirname(file), target).startsWith(FOLDER);
}

/**
 * Is a name in this place a use of it? In "state.Date" and "{ Date: 1 }" it is only a label.
 * @param {Node} parent
 * @param {string} field
 */
function isUsed(parent, field) {
  if (field === "property" || field === "key") return parent.computed === true;
  if (field === "right") return parent.type !== "TSQualifiedName";
  return !["label", "local", "imported", "exported", "meta", "qualifier"].includes(field);
}

/**
 * The names that a place adds to the file, for example the parameters of a function.
 * @param {Place} place
 * @returns {string[]}
 */
function declaredNames({ node, parent, field }) {
  const declares =
    ["id", "params", "param", "parameters", "typeParameter"].includes(field) ||
    (field === "local" && parent.type !== "ExportSpecifier") ||
    (field === "key" && parent.type === "TSMappedType");
  return declares ? namesIn(node) : [];
}

/**
 * The names in a pattern, for example a, c and d in "{ a, b: [c], ...d }".
 * @param {Node | null} pattern
 * @returns {string[]}
 */
function namesIn(pattern) {
  switch (pattern?.type) {
    case "Identifier":
      return [pattern.name];
    case "ObjectPattern":
      return pattern.properties.flatMap(namesIn);
    case "ArrayPattern":
      return pattern.elements.flatMap(namesIn);
    case "Property":
      return namesIn(pattern.value);
    case "AssignmentPattern":
      return namesIn(pattern.left);
    case "RestElement":
      return namesIn(pattern.argument);
    case "TSTypeParameter":
      return namesIn(pattern.name);
    default:
      return [];
  }
}

/**
 * Every part of the code, with the part around it.
 * @param {Node} parent
 * @returns {Place[]}
 */
function placesIn(parent) {
  return Object.entries(parent).flatMap(([field, value]) =>
    [value]
      .flat()
      .filter((node) => typeof node?.type === "string")
      .flatMap((node) => [{ node, parent, field }, ...placesIn(node)]),
  );
}
