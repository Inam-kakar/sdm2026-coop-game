---

name: open-pr
description: Finish the issue of the current branch. Runs the check, fills in the pull request template, opens the pull request, moves the issue to QA and stops. Use it when the work for an issue is ready.
---

# Open the pull request for this branch

Do the steps in this order. Run each command on its own and read its result before the next one. Never put the check, the commit and the push into one command: then a red check gets pushed too.

## 1. Compare with the issue

Read the issue again. For every point under "Done when", name the proof you have seen. A point without proof is work to do now, or it goes into the pull request under "Not tested, and open".

## 2. Check

```
npm run format
npm run check
```

The exit code must be 0. If not, repair the cause. Never weaken a test or a rule to get there.

If the change adds a folder, a command or a rule, `CLAUDE.md` and `README.md` must say so.

## 3. Commit and push

Commit now, with the commit rules in `CLAUDE.md`. Then:

```
git status --short
git fetch origin
node scripts/check-commits.mjs origin/main HEAD <branch>
git push -u origin <branch>
```

- `git status` must show nothing. If it shows files, commit or remove them and repeat step 2.
- A git hook runs the check again before the push, so give `git push` a time limit of 5 minutes. When it says "Nothing was pushed", do what it says and repeat step 2.
- If `origin/main` has new commits, merge it into the branch and repeat step 2. Never rebase a branch that is already pushed.

## 4. Open the pull request

Write the description to a file outside the repository. Keep every heading of `.github/pull_request_template.md`.

- `Closes #<number>` is the first line, with exactly one issue.
- "What I ran" has only commands you ran on this branch, with their real result. Say first what failed.
- "What to try" has two or three steps with exact commands, for a person with five minutes. Start with `git fetch origin` and `git switch --detach origin/<branch>`, because `git switch <branch>` fails while a worktree uses the branch. End with `git switch main`. Run the steps yourself first.
- "Not tested, and open" is honest. Name every point that has no proof.

```
gh pr create --base main --head <branch> --title "<header of the commit>" --body-file <file>
```

## 5. Look at the jobs

```
gh pr checks <pull request>
```

Right after step 4 it says that there are no checks, so wait about a minute. Read the lines and not the exit code, which is never 0 here. `check`, `security` and `commits` must be green. If one is red, repair the cause. `issue-accepted` stays red until the human accepts the issue. That is correct, so leave it alone.

## 6. Hand over and stop

```
npm run board -- <number> QA
```

Tell the human the link, what changed and why, what to try and what was not tested. Then stop. Never merge, review, comment on or approve the pull request, and never move the issue any further.
