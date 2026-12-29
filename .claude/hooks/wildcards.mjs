// Can a name with a wildcard, for example .en*, mean a .env file?
// It walks once through the pattern and builds no regular expression, so a long one stays fast.

// A pattern of only these signs means every file. `ls *` is normal work.
const EVERYTHING = /^[*.\\/]+$/;

/**
 * True for patterns like * or *.* or **\/*, which mean every file.
 * @param {string} pattern
 */
export const isEverything = (pattern) => pattern.includes("*") && EVERYTHING.test(pattern);

/**
 * @param {string} name the last part of a path, with or without a wildcard
 * @returns {boolean} true when it has a wildcard that can mean .env or .env.<something>
 */
export function canMeanEnvFile(name) {
  if (!/[*?[{]/.test(name) || /^\*[*.]*$/.test(name)) return false;
  if (matches(name, ".env") || matches(name, ".env.local")) return true;
  // Any other ending counts only when the pattern itself starts with a dot. Else *.ts would mean
  // .env.ts. And .*word is nearly always a regular expression.
  return /^\.[^*]/.test(name) && matches(name, ".env.", true);
}

/**
 * @param {string} pattern
 * @param {string} name
 * @param {boolean} [open] true when anything may follow behind the name
 */
function matches(pattern, name, open = false) {
  const text = name.toLowerCase();
  return walk(pattern.toLowerCase(), text, new Set([0]), open).has(text.length);
}

/**
 * Reads the pattern from left to right and remembers how much of the text can be used up by then.
 * The text is short, so there are never more than a few places.
 * @param {string} pattern
 * @param {string} text
 * @param {Set<number>} start
 * @param {boolean} open
 * @returns {Set<number>} the places in the text where the pattern can end
 */
function walk(pattern, text, start, open) {
  let places = start;
  for (let index = 0; index < pattern.length && places.size > 0; index++) {
    // Behind the name anything may follow, so the rest of the pattern fits as well.
    if (open && places.has(text.length)) return places;
    const sign = pattern[index] ?? "";
    if (sign === "*") {
      const first = Math.min(...places);
      places = new Set(Array.from({ length: text.length - first + 1 }, (_, i) => first + i));
      continue;
    }
    const end = sign === "[" ? pattern.indexOf("]", index + 2) : -1;
    const group = sign === "{" ? readGroup(pattern, index) : null;
    if (group) {
      const before = places;
      places = new Set(group.choices.flatMap((part) => [...walk(part, text, before, open)]));
      index = group.end;
      continue;
    }
    const set = end === -1 ? null : pattern.slice(index + 1, end);
    if (set !== null) index = end;
    /** @param {string} char */
    const fits = (char) => (set === null ? sign === "?" || sign === char : isInSet(set, char));
    places = new Set(
      [...places].filter((at) => at < text.length && fits(text[at] ?? "")).map((at) => at + 1),
    );
  }
  return places;
}

/**
 * Splits {a,b{c,d}} into a and b{c,d}.
 * @param {string} pattern
 * @param {number} start the place of the first brace
 * @returns {{ choices: string[], end: number } | null} null when it never closes
 */
function readGroup(pattern, start) {
  const choices = [];
  let depth = 0;
  let from = start + 1;
  for (let index = start; index < pattern.length; index++) {
    const sign = pattern[index];
    if (sign === "{") depth++;
    if (sign === "}") depth--;
    if (depth === 0 || (depth === 1 && sign === ",")) {
      choices.push(pattern.slice(from, index));
      from = index + 1;
    }
    if (depth === 0) return { choices, end: index };
  }
  return null;
}

/**
 * @param {string} set what stands between [ and ], for example a-z or !x
 * @param {string} char
 */
function isInSet(set, char) {
  const not = /^[!^]/.test(set);
  // No shell lets [^,] mean the dot of a hidden file. It is mostly a regular expression.
  if (not && char === ".") return false;
  const signs = not ? set.slice(1) : set;
  for (let index = 0; index < signs.length; index++) {
    const from = signs[index] ?? "";
    const isRange = signs[index + 1] === "-" && index + 2 < signs.length;
    const to = isRange ? (signs[index + 2] ?? "") : from;
    if (from <= char && char <= to) return !not;
    if (isRange) index += 2;
  }
  return not;
}
