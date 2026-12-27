// Names that an agent may not use at all: .env files and the variables with the date of a commit.
// One strict rule for a name is easier to trust than a list of all programs that can write.
import { program } from "./shell-words.mjs";

const ENV_FILE =
  "a .env file holds secrets, so only the human reads or writes it. Tell them what has to be in it";
export const DATES = "never change the date of a commit, leave out this option or variable";

// The name starts the word, or stands behind a folder, a redirect, a quote or a similar sign.
// Behind it the word ends, or .local or similar follows. So .envrc and src/env.ts are fine.
const ENV_NAME = /(^|[\\/'"=<>&,:;@])\.env(\.[^\s'",;]*)?[*?]?($|['",:;<>])/i;
const DATE_NAME = /^\S*GIT_(AUTHOR|COMMITTER)_DATE\S*$|GIT_(AUTHOR|COMMITTER)_DATE=/i;

// The word behind these options is a text for people, so it may mention everything.
const TEXT_OPTIONS = new Map([
  ["git", /^(-[a-zA-Z]*m|--message)$/],
  ["gh", /^(-[tb]|--(title|body|notes))$/],
]);
const TEXT = /^--(message|title|body|notes)=/;

/**
 * @param {string[]} words the words of one command
 * @returns {string | null} the reason to block, or null
 */
export function judgeNames(words) {
  /** @type {RegExp | undefined} */
  let textOption;
  for (const [index, word] of words.entries()) {
    textOption ??= TEXT_OPTIONS.get(program(word));
    const isText = textOption?.test(words[index - 1] ?? "") || (textOption && TEXT.test(word));
    // In `-m "text">.env` the redirect belongs to the same word, so that one is no text.
    if (isText && !/>\S+$/.test(word)) continue;
    if (ENV_NAME.test(word)) return ENV_FILE;
    if (DATE_NAME.test(word)) return DATES;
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
