// Splits a command line into commands and words, for Bash and for PowerShell.
// It is no complete shell. When in doubt, a text counts as a command, so the guard looks at it.

const HERE_DOC =
  /<<-?[ \t]*(["']?)([A-Za-z_]\w*)\1([^\n]*)\n([\s\S]*?)(?:\n[ \t]*\2(?=\r?\n|$)|$)/g;
const HERE_STRING = /@(["'])[ \t]*\r?\n[\s\S]*?\r?\n\1@/g;
const SHELL = /^(sh|bash|zsh|dash|pwsh|powershell|cmd|eval|iex|invoke-expression)$/;

/**
 * The name of a program without its folder and ending.
 * @param {string} word
 */
export const program = (word) =>
  (word.split(/[\\/]/).at(-1) ?? "").replace(/\.(exe|cmd|bat)$/i, "").toLowerCase();

/**
 * @param {string} text
 * @param {boolean} powershell
 * @returns {string[][]} the words of every command, also of commands inside commands
 */
export function splitCommands(text, powershell) {
  /** @type {string[][]} */
  const found = [];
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
        if (runs || (!quote && /\$\(|`/.test(body))) found.push(...splitCommands(body, false));
        return `${sameLine}\n`;
      });

  const { commands, open } = scan(visible, powershell);
  // A quote that never closes would hide everything behind it.
  if (open) commands.push(...splitCommands(open, powershell));

  for (const words of commands) {
    found.push(words);
    const runsText = words.some((word) => SHELL.test(program(word)));
    for (const word of words) {
      const inside = runsText ? /\s/.test(word) : /\$\(|`/.test(word);
      if (inside && word !== text) found.push(...splitCommands(word, powershell));
    }
  }
  return found;
}

/**
 * @param {string} text
 * @param {boolean} powershell
 */
function scan(text, powershell) {
  const escapeSign = powershell ? "`" : "\\";
  /** @type {string[][]} */
  const commands = [];
  /** @type {string[]} */
  let words = [];
  let word = "";
  let quote = "";
  const endWord = () => {
    if (word) words.push(word);
    word = "";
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
    } else if (char === '"' || char === "'") {
      quote = char;
    } else if (char === "#" && word === "") {
      const end = text.indexOf("\n", index);
      index = end === -1 ? text.length : end - 1;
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
  return { commands, open };
}
