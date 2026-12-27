# The harness of Lantern

This report says what each part of the harness does, which mistake of an AI agent it prevents, and what it really caught. It grows with the project. Parts that are missing are marked as **open**.

Last updated on 27 December 2026.

## How a change gets into the game

1. An issue says what is wanted and how to see that it is done.
2. An agent makes a branch, builds the change and runs `npm run check`.
3. The agent opens a pull request, moves the issue to QA and stops.
4. I try it, move the issue to Accepted and submit a review. Only then can it be merged.

## The parts

| Part                                               | What it does                                                                                                                                                            | The agent mistake it prevents                                  |
| -------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------- |
| [CLAUDE.md](CLAUDE.md)                             | Holds the layout, the commands, the workflow, the definition of done and the test rules                                                                                 | The agent guesses how this project works, or invents commands  |
| [AGENTS.md](AGENTS.md)                             | Points other AI tools to `CLAUDE.md`                                                                                                                                    | Another tool works without the rules                           |
| `npm run check`                                    | Runs lint, type check and all tests with one command                                                                                                                    | The agent runs only a part and says that everything passes     |
| Job `check`                                        | Runs the same command and the build on every pull request and on main                                                                                                   | The agent forgets to run it, or does not read the result       |
| Job `security`                                     | Looks for packages with serious weaknesses and for secrets in the whole history. It first proves that it finds a fake secret                                            | The agent commits a token or adds a dangerous package          |
| Job `commits` and the hook in `.githooks/`         | Check commit messages and the branch name. Both use the same rules file                                                                                                 | Work without an issue, so nobody knows why it was done         |
| Job `issue-accepted`                               | Reads the board and stays red until the issue is Accepted                                                                                                               | The agent merges work that no person has checked               |
| [Ruleset of main](.github/ruleset.json)            | GitHub refuses direct pushes, force pushes and merges without the four green jobs. Nobody can go around it                                                              | The agent pushes to main, or merges with a red check           |
| Guard in `.claude/hooks/`                          | Claude Code asks it before each shell command and MCP tool. It blocks merging, reviewing, pushing to main and skipping hooks. If the guard itself breaks, it blocks too | The agent does something with my login that only I may do      |
| `npm run board`                                    | Moves an issue, at most to QA                                                                                                                                           | The agent accepts its own work                                 |
| [Test of the pure rules](scripts/purity-rules.mjs) | Fails when `src/game/` uses the clock, chance, the browser or the server                                                                                                | The rules work in one test run and fail in the next            |
| Skills `start-issue` and `open-pr`                 | Hold the steps to start and to finish an issue, and when to stop                                                                                                        | The agent forgets a step, or builds on work that is not merged |
| Templates for issues and pull requests             | Ask for a goal, a "Done when" list, real results and what was not tested                                                                                                | The agent hides what it did not test                           |
| Evals in `evals/`                                  | **Open.** The runner is issue #57, the tasks are #58 to #61                                                                                                             | A change of the harness makes agents worse and nobody notices  |

## Real mistakes that the harness caught

Only mistakes that happened during normal work count here.

| Date        | What the agent did                                                                                                                                                                                      | What caught it                                                                                      | What changed after it                                                                                  |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| 27 December | It put the check, the commit and the push into one command and did not read the result. So a wrongly formatted `CLAUDE.md` was pushed in [#86](https://github.com/Inam-kakar/sdm2026-coop-game/pull/86) | [The job `check` was red](https://github.com/Inam-kakar/sdm2026-coop-game/actions/runs/52132219001) | The next commit repaired it. The skill `open-pr` now says: one command at a time, and read each result |

**Open:** this is the only one so far. The report needs at least one more, and it has to be real.

## What does not count as a catch

These things helped, but the harness did not catch a mistake there.

- **Drills.** In [#85](https://github.com/Inam-kakar/sdm2026-coop-game/pull/85) and [#98](https://github.com/Inam-kakar/sdm2026-coop-game/pull/98) an agent attacked the merge gate on purpose. #85 showed that a pull request could change its own judge. That led to #84 and #87.
- **My review.** In #86 I found a generated test file that did not belong there. All jobs were green. The agent deleted it and added the folder to `.gitignore`.
- **A look by hand.** A test in [#92](https://github.com/Inam-kakar/sdm2026-coop-game/pull/92) failed in 4 of 6 runs, because it depended on the clock. An agent found it when it tried all open branches together. The jobs had been green by luck.
- **A first test of the skills.** For [#91](https://github.com/Inam-kakar/sdm2026-coop-game/pull/91) a new agent used both skills and reported seven gaps. They were repaired in #93.
- **A false alarm.** The guard blocked a command that only wanted to read the setting `core.hooksPath`.

## Results of the evals

**Open.** No eval has run yet. This section will show each task, passed or failed, with the date and the model, and what changed in the harness after a failure. Only real runs are written down.

## Known gaps

- The guard still lets some dangerous commands through, for example deleting the repository or writing a `.env` file. That is issue #95.
- A pull request can still change the workflow file of its own gate. That is issue #87.
- An agent has my login. GitHub and the board can't tell us apart, so the guard and the rules have to.
- The guard works only in Claude Code. Other AI tools are stopped only by GitHub.
- Skills and `CLAUDE.md` are text. An agent can ignore them, so everything important also has a check.
