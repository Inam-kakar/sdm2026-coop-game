// The few commands that name something forbidden and still do no harm.
// Every pattern describes the whole text that the shell gets. A second command, a pipe, a variable
// or a redirect does not fit, because then the result could go to a program that does harm.

// Only these forms read. `git config core.hooksPath x` writes, and so does `--unset`.
const READS_HOOKS_PATH = /^git config( --get)? core\.hooksPath$/i;

// Says which rule of .gitignore fits. It prints the names that it got, and never opens the files.
const CHECKS_IGNORED =
  /^git check-ignore( -[vqn]+| --verbose| --quiet| --no-index)*( [\w./][\w./-]*)+$/;

/**
 * @param {string} command all that the shell gets
 */
export const isHarmless = (command) =>
  [READS_HOOKS_PATH, CHECKS_IGNORED].some((pattern) => pattern.test(command.trim()));

// Single quotes keep everything as it is. In double quotes the signs that run something are left out.
const QUOTED = /'[^']*'|"[^"$`\\]*"/.source;
const ARGUMENT = `(?:[\\w./:,=*+@%-]|${QUOTED})+`;
const SEARCHES = new RegExp(`^grep(?: +${ARGUMENT})+$`);

/**
 * True for one grep and nothing else. It may name the variables with the date of a commit.
 * @param {string} command all that the shell gets
 */
export const isOnlySearch = (command) => SEARCHES.test(command.trim());

// A redirect may use a variable for the folder, like in > "$S/issue.md".
const FILE = /(?: *>>? *(?:[\w./-]+|"\$\w+[\w./-]*"))?/.source;
const WRITES_TEXT = new RegExp(
  `^(?:echo|printf|gh issue (?:create|edit))(?: +${ARGUMENT})+${FILE}$`,
);

/**
 * True when a text goes to the screen, into a file or into an issue, and nothing else happens.
 * Then a command inside single quotes is only mentioned.
 * @param {string} command all that the shell gets
 */
export const isOnlyText = (command) => WRITES_TEXT.test(command.trim());
