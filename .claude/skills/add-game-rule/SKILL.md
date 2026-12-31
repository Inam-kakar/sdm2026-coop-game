---

name: add-game-rule
description: Add or change one rule of the game in src/game. Says where the rule, its numbers, its line in the list and its test go, and asks for a failing test first. Use it for every issue with the label game-rules.
---

# Add a rule to the game

Do the steps in this order, inside the branch of the issue. `start-issue` comes before this skill and `open-pr` comes after it.

## 1. Know the places

| What                      | Where                                                                             |
| ------------------------- | --------------------------------------------------------------------------------- |
| The rule                  | A file of its own in `src/game/rules/`, for example `src/game/rules/pass-time.ts` |
| Its numbers               | `src/game/config.ts`, with a comment that says what the number means              |
| Its place in the order    | One line of its own in the list `RULES` in `src/game/step.ts`                     |
| Its test                  | The same name in `test/game/rules/`, for example `pass-time.test.ts`              |
| New state, if it needs it | `src/game/state.ts`, with a start value in `createGame`                           |
| A question about the map  | `src/game/island.ts`, for example `isSolid`                                       |

One rule is one function. It gets the copy of the game, the inputs and the seconds, and it changes the copy. It imports `Inputs` and `direction` from `src/game/input.ts` and never from `step.ts`, because `step.ts` imports the rules and that would be a circle.

## 2. Put the numbers and the new state in first

Add them to `config.ts` and `state.ts` before the test. Without them the test compares with `NaN` and fails for the wrong reason.

## 3. Write the test and see it fail

Every point under "Done when" gets the normal case, the border and the case that must not work.

- Call `step` and not the rule, so the test also notices when the rule is missing from the list.
- Read every number from `CONFIG`. Then tuning a number breaks no test.
- Use a fixed seed and pass the time in as seconds.
- When the place matters, put a small map and the positions into the game by hand. On an island from a seed nobody sees why the test fails.
- A test over many islands collects the problems and has one `expect` for each island. One `expect` for each step takes longer than the five seconds that a test has.

```
npx vitest run test/game/rules/<rule>.test.ts
```

Read the reason of every failure. It must be the missing behaviour, and not `NaN`, a wrong import or a typing mistake. A test for something that must not happen can pass already. Step 6 shows if it is worth something.

## 4. Write the rule

- The rule is pure. No clock, no `Math.random`, no browser, no Colyseus. `scripts/purity-rules.mjs` knows what is allowed.
- The time comes in as `seconds`. The result must be right for every length of a step, also for a very long one.
- A number that changes how the game feels goes to `src/game/config.ts`, never into the rule.
- Think about frozen players, players without an input and a step of 0 seconds.

## 5. Put it into the list

Add one line to `RULES` in `src/game/step.ts`. The order matters, because every rule sees what the rules before it changed. If the place in the list matters, say why in a comment. Leave the comment behind `passTime` there: without it the formatter puts a short list into one line, and then two new rules always change the same line.

## 6. Break it on purpose

- Break the rule in two or three places, one after the other. A test must fail each time. If none does, a test is missing.
- Change its numbers in `config.ts`. No test may fail now.

Put everything back and run `npm run check`.

## 7. Leave the browser out

A rule is ready when the tests prove it. If browsers should see new state, `src/server/room-state.ts` has to copy it. That is a separate decision: do it only when the issue asks for it.
