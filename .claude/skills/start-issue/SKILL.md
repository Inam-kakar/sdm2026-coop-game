---

name: start-issue
description: Start work on one issue of this repository. Reads the issue, checks its "Done when" list, makes the branch from the latest main and moves the issue to In progress. Use it before the first change for an issue.
argument-hint: "[issue number]"
---

# Start issue $ARGUMENTS

Do the steps in this order. When a step says stop, tell the human why and change nothing more.

## 1. Read the issue

```
gh issue view <number> --json number,title,state,labels,body,projectItems
gh pr list --state open --json number,title,headRefName,files
git ls-remote --heads origin "*/<number>-*"
git branch --list "*/<number>-*"
```

Stop when one of these is true:

- The issue is closed, or an open pull request already belongs to it.
- One of the last two commands shows a branch. Somebody already started this issue, on GitHub or on this computer. Ask the human what to do with that branch.
- It is in Backlog on the board, and the human did not name it. Only the human takes issues out of there.
- It has no label, no goal or no "Done when" list.
- A point under "Done when" can't be checked. Suggest better words for it.
- It needs work that is not on main yet. Never build on the branch of another issue.
- As many pull requests wait for the human as `CLAUDE.md` or the human allows.

Look at the files of the open pull requests too. If you will change the same lines, tell the human first.

## 2. Check who you are

```
gh api user --jq .login
git config user.name
git config user.email
```

All three must belong to the human who owns the repository. If one shows an AI or somebody else, stop. Never copy the email address into a text.

## 3. Claim the issue

```
npm run board -- <number> "In progress"
```

Do this before you make the branch. If the board says that the issue is already In progress, stop and ask the human, because another agent may work on it.

## 4. Make the branch

Look at `git worktree list` and `git status --short` first. Then pick one way.

Nothing else is in work, and `git status` shows nothing:

```
git fetch origin
git switch --no-track -c <type>/<number>-<short-description> origin/main
```

Another issue is in work. Use a folder of its own, and run every later command inside it:

```
git fetch origin
git worktree add --no-track -b <type>/<number>-<short-description> <folder> origin/main
```

Then run `npm ci`.

- Changes that you did not make belong to the human. Leave them alone and use the second way.
- The type is one of feat, fix, docs, style, refactor, perf, test, build, ci or chore.

## 5. Say how you will prove it

Write one line for every point under "Done when": the test, the command or the thing a person can look at. Then build only what these points ask for. Write down other ideas for the human, and don't build them.
