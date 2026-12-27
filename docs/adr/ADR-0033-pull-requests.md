---
status: accepted
scope: repository
owner: limineol
last_verified: 2026-12-26
review_by: 2027-03-26
supersedes: []
code:
  - apps/hub/src/modules/pull-requests
---

# ADR-0033: The hub reads the owner's open pull requests from GitHub, on demand, with a token the owner gives it

## Context

The owner runs many agents, and most of their work ends as a pull request. On 2026-12-26 the owner had 100 open, in repositories of nine owners. GitHub lists them by time, and marks many red that have not failed: a check run cancelled because a newer one replaced it fails the whole. Nothing says which of them wait for the owner, which for an agent and which for a reviewer.

The board (ADR-0030) shows tasks, and a task link is only a URL: nothing is fetched through it. Until now the hub called nobody but the owner's providers.

**What reading them costs**, measured on 2026-12-26 against those 100:

- One GraphQL query for everything is refused: 50 pull requests with their checks answered 502 after 11 seconds, and 100 "Resource limits for this query exceeded". 25 took 4 seconds, so pages of 25, each needing the last one's cursor, take about 17.
- Listing the 100 ids takes 2 seconds, and five batches of 20 by id, sent together, 4.5. Each request costs one point of the 5,000 an hour.
- Four pull requests had more than 100 checks, which is GraphQL's page. Several had checks of the same name in different workflows.

**What a token can be.** GitHub's documentation, read on 2026-12-26:

- A fine-grained token is "limited to access resources owned by a single user or organization", cannot reach repositories where the user is an outside collaborator, and cannot "call the Checks API". It can be read-only.
- A classic token reaches every repository the user does. Private repositories need its `repo` scope, which also writes: there is no read-only one.
- A GitHub App can be read-only and read checks, but only where an owner of each organisation installs it.

## Decision

- **The hub reads GitHub itself.** The owner chose this on 2026-12-26 over a machine's `cota` reporting what its `gh` reads, which would keep the token off the hub but leave the list as old as the last machine awake. This amends the README's promise: the hub calls nobody but the owner's providers and, when the owner configures it, GitHub.
- **It is off until configured.** `[github] token` names a secret as every other is named (ADR-0009). Without the table the hub never calls GitHub, and the screen says how to turn it on.
- **Any kind of token works**, and the hub asks nothing about its kind. A classic token with `repo` and `read:org` is the one that covers several owners with their checks; the second is for the names of the teams asked to review. With a fine-grained one GitHub withholds the checks: the hub says so of each pull request, and never calls one ready whose checks it could not read. The owner's documentation says plainly that it can also write.
- **The hub only ever queries.** It sends its token to `https://api.github.com/graphql` and nowhere else, with one of the queries written in the adapter, none of them a mutation, and follows no redirect. The endpoint is a constant, replaced only by tests. The token is a `Redacted`, is never logged, and is in no answer, failure or stored row.
- **Reading is on demand, and never makes the owner wait twice.** A reading is good for 2 minutes. Asked after that, the hub answers the reading it has, with when it was taken, and takes the next one behind it; only the first since it started is waited for. Failures back off as the quota readings do (ADR-0016). Nothing is read while nobody looks, and readings are kept in memory only.
- **The hub says whose move it is.** The group and the reason are the hub's, by rules in its domain, so the dashboard and every agent agree (`docs/specs/pull-requests/spec.md`). The dashboard writes the words.
- **A check counts by its latest run**, known by its workflow and its name, and a superseded run counts for nothing.
- **Some checks wait for a person**, such as one that goes green on approval. They would show as running for ever, so the owner names them in `[github] waiting_checks`.
- **It is its own screen, not the board's.** The board is what the owner keeps, in the owner's order; this is what GitHub says, grouped by whose move it is. A task link stays a URL nothing is fetched through.

## Alternatives weighed

- **A reporter on each machine.** Above. No new secret on the hub, and no write power in it. The owner preferred a list that is right with every machine asleep.
- **One fine-grained token per owner.** Read-only, but nine tokens, some needing an organisation's approval, and no checks.
- **A GitHub App.** The least power for the same reading, and the way to drop the classic token later. It needs an owner of each organisation to install it, which is not the owner's to do in most of them. Nothing here stands in its way: its user token is a token.
- **Webhooks.** Fresh at once, but they need the hub reachable from the internet and an administrator of each repository.
- **Keeping readings in the hub store.** It would survive a restart, at the price of private titles on disk, for a list that takes 7 seconds to read again.
- **Merging from the screen.** Reading first. A merge is a write, and its own decision.

## Consequences

- The hub's machine holds a token that can write to every repository the owner can. The hub directory was already guarded as its secrets are; this raises what it is worth.
- The names of private repositories and the titles of their pull requests are in the API's answer, for the owner and for a reader key, which already reads every conversation.
- GitHub works out whether a branch merges only when asked, and a first reading after a quiet spell does not know of many: 13 of 98 on 2026-12-26, 7 of which conflicted. As the hub reads only when someone looks, that would be every morning's reading, so it asks again for those before it keeps one, which can make a reading 6 seconds longer and more. One GitHub still does not know of then waits, and says so, until the next.
- The dashboard's tokens gain a link's blue and a diff's green and red (`packages/ui/src/styles/tokens.css`).
