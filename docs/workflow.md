# How a change gets made

Every change follows these steps, whoever or whatever makes it.

## 1. Start in a worktree

One change, one worktree, one branch, one pull request.

```bash
git fetch origin
git worktree add .claude/worktrees/<name> -b <name> origin/main
```

Claude Code can also make one for you. Before starting, look at the open pull requests (`gh pr list`). If one touches the same files, tell the owner, and build on its branch or wait.

Each worktree has its own local database. Dev servers pick a free port, so several can run at once.

## 2. Build it

Follow the conventions in [CLAUDE.md](../CLAUDE.md). Add or update tests for any behavior you change. If two open branches add a migration with the same number, the second to merge renumbers its own.

## 3. Test it by hand

Run `npm test`, then `npm run dev` **from your worktree**, and check that the address you open is the one your server printed. Then use the change the way a person would, in a browser:

- Do the thing you built, start to finish. Then try to break it: empty, wrong and repeated input.
- For anything visible, look at a phone width (375 px) and a desktop width.
- Try the states it could affect. `?preview=on`, `off`, `pending` and `error` show a ride day, a no-ride day, before the call and no forecast.
- Look for errors in the browser console and the server's output.

If there's nothing to run, as with a documentation change, say so in the pull request. Stop your server when you're done.

## 4. Open the pull request

Commit, push the branch, and fill in the template. Write down what you did and what you saw, not just that it works. Include a screenshot of anything visible, or describe it if you can't attach one.

## 5. Get it reviewed

Start the `reviewer` agent ([.claude/agents/reviewer.md](../.claude/agents/reviewer.md)) with the pull request number and nothing else. Don't explain or defend the change: a reviewer who hears your reasoning tends to agree with it.

Fix what it finds, test again, push, and have it review again. If you think a finding is wrong, say why in the pull request and let the owner decide. Never set the `agent-review` status yourself.

Approval is a status called `agent-review` on one commit. Any new commit, even a small one, needs a new review.

## 6. Hand it to the owner

Tell the owner it's ready, with the link and exactly how to try it. They try it and merge it. The merge deploys the site.

Afterwards, remove your own worktree with `git worktree remove .claude/worktrees/<name>`. If Git refuses because it has uncommitted work, look at that work first; don't force it.
