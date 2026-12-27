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

One rule is one function. It gets the copy of the game, the inputs and the seconds, and it changes the copy.

## 2. Write the test first

Every point under "Done when" gets three kinds of tests: the normal case, the border and the case that must not work.

- Read every number from `CONFIG`. Then tuning a number breaks no test.
- Use a fixed seed for `createGame` and `createRandom`. Pass the time in as seconds.
- Test through `step`, so the test also notices when the rule is missing from the list.

```
npx vitest run test/game/rules/<rule>.test.ts
```

Look at the test fail. The reason must be the missing behaviour, and not a wrong import or a typing mistake.

## 3. Write the rule

- The rule is pure. No clock, no `Math.random`, no browser, no Colyseus. `scripts/purity-rules.mjs` knows what is allowed.
- The time comes in as `seconds`. The result must be right for every length of a step, also for a very long one.
- A number that changes how the game feels goes to `src/game/config.ts`, never into the rule.
- Think about frozen players, players without an input and a step of 0 seconds.

## 4. Put it into the list

Add one line to `RULES` in `src/game/step.ts`. The order matters, because every rule sees what the rules before it changed. If the place in the list matters, say why in a comment.

## 5. Break it on purpose

Break the rule in two or three places, one after the other. A test must fail each time. If none does, a test is missing. Then repair the rule and run `npm run check`.

## 6. Leave the browser out

A rule is ready when the tests prove it. If browsers should see new state, `src/server/room-state.ts` has to copy it. That is a separate decision: do it only when the issue asks for it.
