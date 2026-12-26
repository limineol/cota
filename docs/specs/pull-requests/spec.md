---
status: active
scope: repository
owner: limineol
last_verified: 2026-12-26
review_by: 2027-03-26
supersedes: []
code:
  - apps/hub/src/modules/pull-requests
  - apps/web/src/screens/pull-requests
---

# Pull requests

The owner's open pull requests, read from GitHub and grouped by whose move it is. ADR-0033 gives the reasons.

## Configuration

```toml
[github]
token = { file = "/etc/cota/secrets/github" }
waiting_checks = ["approval-gate", "license/cla"]
```

`token` is a secret by reference. `waiting_checks`, optional, names the checks that wait for a person. Without the table nothing is read.

## Reading

- **Which.** Every open pull request the token's user wrote, in repositories that are not archived: `is:pr is:open author:@me archived:false`, newest change first. GitHub's search gives at most 1,000; when it counts more, the answer says it is partial.
- **How.** The ids first, 100 a page. Then their details by id, in batches of 20, at most 5 at once. A pull request with more than 100 checks has the rest read, page by page, before it is judged.
- **All or nothing.** One failed request fails the reading: a part is never shown as the whole. A pull request that is gone when its details are asked for (`null`) is left out.
- **Each request** is a `POST` to `https://api.github.com/graphql` with `Authorization: Bearer <token>` and `User-Agent: cota/<version>`, abandoned after 30 seconds. No redirect is followed.
- **An answer with `errors`** is a failure, whatever its status, but for a `NOT_FOUND` of an id that is gone.

| Answer | Failure |
| --- | --- |
| 401 | `refused` |
| 429, a 403 or an error of type `RATE_LIMITED` with no quota left, or a `retry-after` | `rate-limited`, until `retry-after`, else `x-ratelimit-reset`, at most an hour |
| any other status, or `errors` | `failed` |
| no answer in time, or no connection | `unreachable` |
| an answer that does not decode | `unreadable` |

A failure's `detail` is one sentence the hub writes. It never holds a body, a value from it, a header or the token.

- **When.** A reading is good for 2 minutes from its end. Asked while it is good, the hub answers it. Asked later, it answers the one it has at once and takes another behind it. With none, the caller waits for the first. One reading runs at a time, and callers share it. After a failure the last good reading stays, and the next waits 2 minutes, doubled after each further failure up to 15, and never before a rate limit ends.

## Checks

A pull request's checks are those of its last commit.

- A check run is known by its workflow's name and its own; a commit status by its context.
- Of several with one identity, the one started last counts, alone.
- It is **failed** when it ended `FAILURE`, `TIMED_OUT`, `STARTUP_FAILURE` or `ACTION_REQUIRED`, or is a status `FAILURE` or `ERROR`; **running** when it has not ended, or is a status `PENDING` or `EXPECTED`; **passed** when it ended `SUCCESS` or `NEUTRAL`. `SKIPPED`, `CANCELLED` and `STALE` count for nothing.
- One named in `waiting_checks` never counts as running. It counts as failed or passed as any other.

Together they are `failed` with one failed, else `running` with one running, else `passed` with one passed, else `none`.

## Whose move it is

The **reason** is the first of these that holds:

| Reason | Holds when | Group |
| --- | --- | --- |
| `conflicts` | GitHub says it conflicts with its base | `fix` |
| `checks-failed` | its checks are `failed` | `fix` |
| `changes-requested` | a reviewer asked for changes and has not been asked again since | `fix` |
| `maintainer` | the token's user may not merge there (`READ` or `TRIAGE`, or no permission) | `others` |
| `merging` | it is in a merge queue, or set to merge by itself | `others` |
| `checks-running` | its checks are `running` | `others` |
| `merge-unknown` | GitHub has not worked out whether it merges | `others` |
| `review` | a review is required or was asked for again, and someone is asked | `others` |
| `no-reviewer` | a review is required, and nobody is asked | `you` |
| `behind` | GitHub says its branch must be brought up to its base | `you` |
| `blocked` | GitHub blocks it for a reason it does not give | `you` |
| `ready` | none of these | `you` |

A reviewer asked for changes when GitHub's decision is `CHANGES_REQUESTED`, or, where the repository requires no review and GitHub decides nothing, when a reviewer's latest opinion is that. They have been asked again when each of them is among those asked.

Two groups are set aside before that, keeping the reason:

- **`stale`**: nothing changed on it for 14 days, by GitHub's `updatedAt`.
- **`draft`**: it is a draft and not stale. Its reason is `draft` unless it is in the group `fix` or `checks-running` by the table.

## Stacks

A pull request is **stacked on** another when both are of one repository, the other is in the reading, and its base is the other's branch. A branch of a fork is never a base.

## The API

`GET /api/pull-requests`, for the owner and the reader key: `configured`; `readAt`, or null before the first good reading; `failure` (`kind`, `detail`, `at`), or null; `partial`; and `pullRequests`, newest change first. Each has its `repository`, `number`, `title`, `url`, `base`, `group`, `reason`, `checks`, `failedChecks` (their names), `reviewers` (those asked), `reviewAskedAt`, `changesRequestedBy`, `additions`, `deletions`, `updatedAt` and `stackedOn` (a number, or null). A failure of GitHub's is in the answer, never the endpoint's own.

## The screen

`/pull-requests`, after the Board. Its view (`now`, `drafts`, `stale`) and the owners chosen are in the URL.

- **Now** holds the groups `you`, `fix` and `others`, in that order, each newest change first. A pull request stacked on one in its group is drawn under it.
- **Four figures**: your move, needs fixing, waiting on others, and drafts, each with how long the one left longest has been left.
- **A row**: the title; the repository and number, a blue link to GitHub; the reason in words, with who is asked and since when while it waits for a review; one dot for its checks (green passed, amber running, red failed, an empty ring for none), whose words and failed checks are its tooltip; lines added in green and removed in red; and its last change.
- **What is cut off is shown whole** on hover and on keyboard focus.
- **It asks again every minute**, and says when what it shows was read. A failure is shown over the last good reading, never in its place.
- **Not configured**, it says how to turn it on.

## Laws

- **PR1**: every pull request is in exactly one group, and its group and reason are the table's.
- **PR2**: a run superseded by a later one of the same workflow and name never changes the answer; one of another workflow with the same name does.
- **PR3**: the order GitHub gives checks, reviewers and pull requests in changes no group, reason or checks.
- **PR4**: a check in `waiting_checks` never makes the checks `running`.
- **PR5**: stacking has no cycle in what is drawn: every pull request in a view is drawn once.
- **PR6**: however many ask at once, one reading runs; no reading starts before the last one's 2 minutes, its backoff or its rate limit end.
- **PR7**: once there is a good reading, asking never waits, and a failure never removes it.
- **PR8**: no answer, failure or log line holds the token, and every request goes to the one endpoint with a query, never a mutation.
