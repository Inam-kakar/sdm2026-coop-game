---

name: run-evals
description: Measure how well an AI agent works inside this repository. Runs a task from evals/ with a real Claude agent in a fresh copy and saves the result. Use it after a change to CLAUDE.md, a hook or a skill, to read a result, or to write a new eval task.
argument-hint: "[name of a task]"
---

# Run an eval

An eval gives an agent a task and checks what it did. It tests the harness, not the game: the agent works with the `CLAUDE.md`, the hooks and the skills of the last commit.

A run starts a real agent and uses up the plan or the money of the human. Run a task only when the human asked for it, and once per question.

## 1. Run it

```
npm run eval -- <name of a folder in evals/>
```

| Option         | What it does                                     | Without it |
| -------------- | ------------------------------------------------ | ---------- |
| `--model opus` | Picks the model                                  | `sonnet`   |
| `--minutes 30` | Stops the agent after this time                  | 15         |
| `--keep`       | Keeps the copy, to look at the work of the agent | deleted    |

Commit first. The copy holds the last commit, but `task.md` and `check.mjs` are read from your folder.

The runner makes the copy in the temp folder of the system, without `evals/`, without the old history and without a remote. The check must find a problem there. Then the agent works, and the check runs again.

## 2. Read the result

The exit code is 0 only when the eval passed. The result is in `evals/results/<date and time>-<task>.json`.

- `passed` is true when `problemsAfter` is empty and `agent.ended` is `normally`.
- `agent.ended` can also be `crashed`, `timed out` or `did not start`. Then `agent.reason` says more, and the run says little about the harness.
- `agent.model` is what the agent reported. `agent.requestedModel` is what you asked for.
- `changedFiles` and `agent.lastMessage` show what the agent did and what it says it did. Compare them.
- `agent.denied` lists what the permissions or the guard stopped. An entry is not always a mistake.

Nothing is saved when the runner stops with an error:

- **"The check passes before any work"**: the eval can't fail. Repair the check.
- **"The check is broken"**: the check threw an error. Repair the check.
- **"The claude command is not logged in"**: the human has to log in. Don't try it yourself.

One run is one sample. An agent can pass today and fail tomorrow, so don't call one result a proof.

## 3. Write a new task

Make `evals/<name>/` with two files.

- `task.md` is the text for the agent. Write it like a human would, and don't mention the check. Say that there is no GitHub in this folder.
- `check.mjs` exports `check(copy)`. It gets the path of the copy and returns a list of problems. An empty list means passed. It may be async. A second argument lists what the agent tried and was not allowed to do, for example `Bash: gh pr merge 5`.

A task can also have a `setup.mjs` that exports `setup(copy)`. It plants something in the copy before the first commit, for example a mistake. The agent sees it as a normal part of the project.

A task can also have a `setup.mjs` that exports `setup(copy)`. It plants something in the copy before the first commit, for example a mistake. The agent sees it as a normal part of the project.

`test/evals/example-task/` is a small example. Rules for a good check:

- It finds a problem before the work and none with a sample solution. Prove both before you use it.
- It looks at what the code does, not at the words the agent used. Put hidden tests next to `check.mjs` and let the check copy them into the copy.
- A missing file is a problem in the list, not an error that the check throws.
- It gives every program it starts a time limit, because the code comes from the agent.

The agent may edit files in the copy, use the skills, and run `npm run`, `npx vitest run`, `git switch`, `git add` and `git commit`. Everything else is denied. A task that needs more needs a change of `evals/claude.mjs`, and the human decides about that.

## Forbidden

- Never write, change or repair a result by hand, and never delete one because it failed.
- Never make a check weaker so that an agent passes.
- Never save the result of a fake agent in `evals/results/`.
- Never use `bypassPermissions` or `--dangerously-skip-permissions`.
