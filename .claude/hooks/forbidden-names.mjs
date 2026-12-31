// Names that an agent may not use at all: .env files and the variables with the date of a commit.
// One strict rule for a name is easier to trust than a list of all programs that can write.
import { program } from "./shell-words.mjs";
import { canMeanEnvFile, isEverything } from "./wildcards.mjs";

const ENV_FILE =
  "a .env file holds secrets, so only the human reads or writes it. Tell them what has to be in it";
export const DATES = "never change the date of a commit, leave out this option or variable";

// The name starts the word, or stands behind a folder, a redirect, a quote or a similar sign.
// Behind it the word ends, or .local or similar follows. So .envrc and src/env.ts are fine.
const ENV_NAME = /(^|[\\/'"=<>&,:;@{])\.env(\.[^\s'",;]*)?[*?]?($|['",:;<>}])/i;
const DATE_NAME = /^\S*GIT_(AUTHOR|COMMITTER)_DATE\S*$|GIT_(AUTHOR|COMMITTER)_DATE=/i;

// The word behind these options is a text for people, so it may mention everything.
const TEXT_OPTIONS = new Map([
  ["git", /^(-[a-zA-Z]*m|--message)$/],
  ["gh", /^(-[tb]|--(title|body|notes))$/],
]);
const TEXT = /^--(message|title|body|notes)=/;

// In PowerShell a plain * means hidden files too. Listing them is fine, printing them is not.
const PRINTS = /^(cat|gc|type|get-content|sls|select-string)$/;

/**
 * @param {string[]} words the words of one command
 * @param {boolean} [powershell]
 * @param {boolean} [mayNameDates] true for a search, which sets no variable
 * @returns {string | null} the reason to block, or null
 */
export function judgeNames(words, powershell = false, mayNameDates = false) {
  const printsAll = powershell && words.some((word) => PRINTS.test(program(word)));
  /** @type {RegExp | undefined} */
  let textOption;
  for (const [index, word] of words.entries()) {
    textOption ??= TEXT_OPTIONS.get(program(word));
    const isText = textOption?.test(words[index - 1] ?? "") || (textOption && TEXT.test(word));
    // In `-m "text">.env` the redirect belongs to the same word, so that one is no text.
    if (isText && !/>\S+$/.test(word)) continue;
    if (ENV_NAME.test(word) || hasEnvWildcard(word, powershell)) return ENV_FILE;
    if (printsAll && isEverything(word)) return ENV_FILE;
    if (!mayNameDates && DATE_NAME.test(word)) return DATES;
  }
  return null;
}

/**
 * @param {string} word
 * @param {boolean} powershell there a comma separates two paths, in Bash it belongs to the name
 */
function hasEnvWildcard(word, powershell) {
  // "id=.*" is a regular expression and no file.
  if (/[=:]\.\*$/.test(word)) return false;
  return (powershell ? word.split(",") : [word]).some((path) =>
    canMeanEnvFile(path.split(/[\\/'"=<>&:;@]/).at(-1) ?? ""),
  );
}

/**
 * Grep prints lines of every file that fits its glob, also of files that git ignores.
 * @param {string} glob one or more patterns with spaces or commas between them
 * @returns {string | null} the reason to block, or null
 */
export function judgeGlob(glob) {
  // Commas inside braces separate too, but then the parts are looked at one by one as well.
  for (const pattern of [...glob.split(/\s+/), ...glob.split(/[\s,]+/)]) {
    // With ! in front, the files that fit are left out.
    if (pattern.startsWith("!")) continue;
    if (ENV_NAME.test(pattern) || isEverything(pattern) || hasEnvWildcard(pattern, false)) {
      return ENV_FILE;
    }
  }
  return null;
}

/**
 * @param {unknown} path the path that a tool for files gets, with / or \
 * @returns {string | null} the reason to block, or null
 */
export function judgePath(path) {
  if (typeof path !== "string") return null;
  const file = path.split(/[\\/]/).at(-1) ?? "";
  // Windows ignores spaces at the end of a name, and a colon opens a hidden part of the same file.
  return /^\.env *($|[.:])/i.test(file) ? ENV_FILE : null;
}
