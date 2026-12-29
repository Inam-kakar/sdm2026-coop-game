// Splits a command line into commands and words, for Bash and for PowerShell.
// It is no complete shell. When in doubt, a text counts as a command, so the guard looks at it.

const HERE_DOC =
  /<<-?[ \t]*(["']?)([A-Za-z_]\w*)\1([^\n]*)\n([\s\S]*?)(?:\n[ \t]*\2(?=\r?\n|$)|$)/g;
const HERE_STRING = /@(["'])[ \t]*\r?\n[\s\S]*?\r?\n\1@/g;
// ${REPO} is a variable, and gh fills in {owner}, {repo} and {branch} itself.
const BRACES = /\$\{([^{}\n]*)\}|\{(owner|repo|branch)\}/g;
// The parts of a text that the shell runs: $(...) and `...`
const RUNS_INSIDE = /(?<!\\)(?:\$\(([\s\S]*)\)|`([^`]*)`)/g;
// Bash makes several words out of .e{nv,x}.
const CHOICES = /\{[^\s{}]*,/;
const SHELL = /^(sh|bash|zsh|dash|pwsh|powershell|cmd|eval|iex|invoke-expression)$/;

/**
 * The name of a program without its folder and ending.
 * @param {string} word
 */
export const program = (word) =>
  (word.split(/[\\/]/).at(-1) ?? "").replace(/\.(exe|cmd|bat)$/i, "").toLowerCase();

/**
 * @typedef {object} Command
 * @property {string[]} words
 * @property {boolean} isText true when the words stand in a text that no shell runs. The rules for
 *   dangerous commands look at them anyway, but a text may mention a forbidden name.
 */

/**
 * @param {string} text
 * @param {boolean} powershell
 * @param {boolean} [isText]
 * @returns {Command[]} every command, also the commands inside commands
 */
export function splitCommands(text, powershell, isText = false) {
  /** @type {Command[]} */
  const found = [];
  // Braces end a command, but not these ones. So the text is read a second time without them.
  const plain = text.replace(BRACES, (_all, variable, place) => place ?? `$${variable}`);
  if (plain !== text) found.push(...splitCommands(plain, powershell, isText));
  // Text that is only written to a file is no command, unless a shell reads it.
  const visible = powershell
    ? text.replace(HERE_STRING, "''")
    : text.replace(HERE_DOC, (_all, quote, _name, sameLine, body, offset) => {
        const before =
          text
            .slice(0, offset)
            .split(/[\n;&|]/)
            .at(-1) ?? "";
        const runs = `${before} ${sameLine}`.split(/[\s|]+/).some((w) => SHELL.test(program(w)));
        if (runs) found.push(...splitCommands(body, false, isText));
        else if (!quote && /\$\(|`/.test(body)) found.push(...splitText(body, false, isText));
        return `${sameLine}\n`;
      });

  const { commands, open, live } = scan(visible, powershell);
  // A quote that never closes would hide everything behind it.
  if (open) found.push(...splitCommands(open, powershell, isText));

  // Braces end a command, so .e{nv,x} is torn apart. This reading keeps it in one piece.
  if (!powershell && CHOICES.test(visible)) {
    for (const words of scan(visible, false, true).commands) found.push({ words, isText });
  }

  for (const words of commands) {
    found.push({ words, isText });
    const runsText = words.some((word) => SHELL.test(program(word)));
    for (const word of words) {
      if (word === text) continue;
      if (runsText) {
        if (/\s/.test(word)) found.push(...splitCommands(word, powershell, isText));
      } else if (live.has(word)) {
        found.push(...splitText(word, powershell, isText));
      } else if (/\$\(|`/.test(word)) {
        found.push(...splitCommands(word, powershell, true));
      }
    }
  }
  return found;
}

/**
 * A text with $(...) or `...` in it. Only these parts run, the rest is really text.
 * @param {string} text
 * @param {boolean} powershell
 * @param {boolean} isText
 */
function splitText(text, powershell, isText) {
  const found = splitCommands(text, powershell, true);
  for (const [, round, ticks] of text.matchAll(RUNS_INSIDE)) {
    found.push(...splitCommands(round ?? ticks ?? "", powershell, isText));
  }
  return found;
}

/**
 * @param {string} text
 * @param {boolean} powershell
 * @param {boolean} [keepBraces] true when a brace is a sign like any other
 */
function scan(text, powershell, keepBraces = false) {
  const escapeSign = powershell ? "`" : "\\";
  /** @type {string[][]} */
  const commands = [];
  /** @type {string[]} */
  let words = [];
  let word = "";
  let quote = "";
  // The words in which the shell runs a part. In single quotes or escaped it doesn't.
  /** @type {Set<string>} */
  const live = new Set();
  let runs = false;
  const endWord = () => {
    if (word) words.push(word);
    if (runs) live.add(word);
    word = "";
    runs = false;
  };
  const endCommand = () => {
    endWord();
    if (words.length > 0) commands.push(words);
    words = [];
  };

  for (let index = 0; index < text.length; index++) {
    const char = text[index] ?? "";
    const next = text[index + 1] ?? "";
    if (char === escapeSign && quote !== "'") {
      // An escaped line end continues the line. Inside quotes, Bash escapes only a few signs.
      index += next === "\r" ? 2 : 1;
      if (/[\r\n]/.test(next)) endWord();
      else word += quote && !/["\\$`]/.test(next) ? char + next : next;
    } else if (quote) {
      if (char === quote) quote = "";
      else word += char;
      if (quote === '"' && (char === "`" || (char === "$" && next === "("))) runs = true;
    } else if (char === '"' || char === "'") {
      quote = char;
    } else if (char === "#" && word === "") {
      const end = text.indexOf("\n", index);
      index = end === -1 ? text.length : end - 1;
    } else if (keepBraces && /[{}]/.test(char)) {
      word += char;
    } else if (/[;|\n(){}`]/.test(char) || (char === "&" && text[index - 1] !== ">")) {
      endCommand();
    } else if (/\s/.test(char)) {
      endWord();
    } else {
      word += char;
    }
  }
  const open = quote ? word : "";
  endCommand();
  return { commands, open, live };
}
