# How a change gets made

Every change follows these steps, whoever or whatever makes it.

## 1. Start in a worktree

One change, one worktree, one branch, one pull request.

```bash
git fetch origin
main="$(dirname "$(git rev-parse --path-format=absolute --git-common-dir)")"
git worktree add --no-track -b <name> "$main/.claude/worktrees/<name>" origin/main
```

`$main` is the main checkout, wherever you run this from. Never put a worktree inside another one: removing the outer one deletes the inner one and its unsaved work without a warning. `--no-track` keeps Git from suggesting a push to `main`, which would deploy.

Claude Code can also make one for you. Before starting, look at the open pull requests (`gh pr list`). If one touches the same files, tell the owner, and build on its branch or wait.

Each worktree has its own local database. Dev servers pick a free port, so several can run at once.

## 2. Build it

Follow the conventions in [CLAUDE.md](../CLAUDE.md). Add or update tests for any behavior you change. If two open branches add a migration with the same number, the second to merge renumbers its own, then deletes `.dev.db` in its own worktree, because the local database would run the renamed file again.

## 3. Test it by hand

Run `npm test`, then `npm run dev` **from your worktree**, and check that the address you open is the one your server printed. Then use the change the way a person would, in a browser:

- Do the thing you built, start to finish. Then try to break it: empty, wrong and repeated input.
- For anything visible, look at a phone width (375 px) and a desktop width.
- Try the states it could affect. `?preview=on`, `off`, `pending` and `error` show a ride day, a no-ride day, before the call and no forecast.
- Look for errors in the browser console and the server's output.

If there's nothing to run, as with a documentation change, say so in the pull request. Stop your server when you're done.

## 4. Open the pull request

Commit, push with `git push -u origin <name>`, and fill in the template. Never push to `main`, even if Git suggests it. Write down what you did and what you saw, not just that it works. Include a screenshot of anything visible, or describe it if you can't attach one.

## 5. Get it reviewed

Start the `reviewer` agent ([.claude/agents/reviewer.md](../.claude/agents/reviewer.md)) with the pull request number and nothing else. Don't explain or defend the change: a reviewer who hears your reasoning tends to agree with it.

**Review in rounds, not per commit.** Finish the change and test it, then ask for one review. Fix everything it finds, test again, push it all together, and ask for one more. A follow-up review covers only what changed since the last one, not the whole pull request.

If you think a finding is wrong, say why in the pull request and ask the owner to decide. Don't merge in the meantime.

**Small changes don't need another review** once the pull request has been approved:

- Comments, typos, formatting, and wording in the README or on the page that doesn't change what it says.
- Bringing in `main`, if there were no conflicts and the tests still pass.

Anything that changes what runs isn't small, even one line: code, SQL, workflows and settings. Neither are the rules in `CLAUDE.md`, this file or `.claude/agents/`. If you're not sure, get the review.

Approval is a status called `agent-review` on one commit. After a small change, read the difference from the approved commit yourself, then carry the approval over to the new one:

```bash
git diff <approved commit> HEAD
gh api "repos/{owner}/{repo}/statuses/$(git rev-parse HEAD)" -f context=agent-review -f state=success -f description="Carried over from <approved commit>: <what changed>"
```

That's the only time you set `agent-review` yourself.

## 6. Merge it

Merging puts the change live, so all of these must be true at the same time:

- The tests have **passed** on GitHub for the latest commit. Queued, skipped or missing isn't passed, and passing on your computer doesn't replace it.
- `agent-review` is `success` on that same commit, from the reviewer or carried over as in step 5.
- The branch has everything that's on `main`. If `main` has moved, merge it into your branch and test again. That needs a new review only if there were conflicts.
- The pull request goes into `main`. If it builds on another one, that one merges first.

Some changes also need the owner's yes, in their own words, for that change:

- Deleting or rewriting saved data, or removing a table or column.
- Anything that adds a cost, a dependency, an outside service or a secret.
- `wrangler.jsonc`, which sets the domain, the live database and the schedule. Local testing doesn't cover it.
- Changes to these rules or what enforces them: the Rules in `CLAUDE.md`, this file, `.claude/agents/`, `.github/`, or the repository's settings. The rest of `CLAUDE.md` is yours to keep up to date.

Check, then merge that exact commit:

```bash
gh pr checks <number>
gh pr merge <number> --merge --match-head-commit <full commit ID>
```

`gh pr checks` doesn't mention a missing review, so look for `agent-review` yourself. If GitHub refuses the merge, find out why. Never use `--admin` or any other way around it.

If the tests are still queued after 30 minutes, tell the owner and stop there. Don't merge without them.

## 7. Check that it's live

Watch the deploy of your own merge, not just the newest one, which may be another agent's:

```bash
gh pr view <number> --json mergeCommit --jq .mergeCommit.oid
gh run list --workflow deploy.yml --commit <that ID>
gh run watch <run ID> --exit-status
```

The run can take a minute to appear. If yours was cancelled, or warns that `main` has moved on, that isn't a failure: a newer deploy includes your change, so watch that one instead. If it's still queued after 30 minutes, tell the owner that the change isn't live yet.

When it's done, open https://highlow.bike and look at what you changed. Don't sign up, RSVP or send anything there: those are real riders and real emails.

If the deploy failed or the site is broken, tell the owner right away. If the site is broken, include that running `npx wrangler rollback` themselves is the fastest fix. Then open a pull request that reverts the change, following the same steps. Keep any migration file it added, because that has already run. After a rollback, nothing else should merge until the revert has, because the next deploy would bring the bad code back. Say so on the other open pull requests.

If all is well, tell the owner in a few plain sentences what went live and where to see it.

Afterwards, remove your own worktree, and only yours. First run `git worktree list` and make sure no other worktree is inside it. Then, from the main checkout:

```bash
git worktree remove .claude/worktrees/<name>
```

If Git refuses because it has uncommitted work, look at that work first; don't force it.
