---
status: draft
scope: apps/hub
owner: limineol
last_verified: 2026-11-29
review_by: 2027-02-28
supersedes: []
code: []
---

# Tasks

What the hub keeps of the owner's work: tasks and their subtasks, their todos and links, the sessions filed under them, every change made to them and by whom, and the owner's review of the changes agents make. And how a session shows what it is waiting for, which the board puts beside its task. ADR-0030 gives the reasons. Nothing here is built yet: it is to be the module `tasks` (`apps/hub/src/modules/tasks`) over the hub store (`docs/specs/hub-store/spec.md`), a reading query of the request log for activity, `cota tasks`, a skill, and the board and review queue in the dashboard.

## Values

- **Number**: a whole number from 1, given by the hub to each task and subtask in one sequence for both, in the order they are made, and never given again, even to replace one removed.
- **Task**: `{ number, title, notes, status, rank }`. Its **rank** is its place in the owner's order of every task.
- **Subtask**: `{ number, task, title, notes, status, rank }`, where `task` is the number of a task, never of a subtask, and `rank` is its place among its task's subtasks.
- **Title**: 1 to 200 characters (code points) after trimming. **Notes**: 0 to 20,000 characters. Each made well-formed, a lone surrogate U+FFFD, as display names are (`docs/specs/display-names/spec.md`).
- **Status**: `to do`, `in progress`, `done` or `dropped`, written in the API `todo`, `in-progress`, `done`, `dropped`. A new task or subtask is `to do` unless its maker gives another.
- **Todo**: `{ id, of, text, ticked, rank }`, where `of` is the number of a task or subtask, `text` 1 to 500 characters after trimming, and `rank` its place among the todos of `of`. Its `id` is the hub's, opaque.
- **Task link**: `{ id, of, url, label, kind }`, where `url` is an absolute `http` or `https` URL of at most 2,000 characters, `label` 0 to 200 characters, and `kind` read from the URL (Links).
- **Filing**: `{ session, under }`: the session id as the request log has it and the number of a task or subtask. A session has at most one filing.
- **Change**: `{ id, at, by, machine, of, what, before, after }`. `at` is the hub's clock when it was stored; `by` is either the owner or a hub key by its name, two cases of one tagged value (as the API's caller is), never one text compared with another, so a hub key named `owner` is still a hub key; `machine` the `x-cota-machine` tag of the request that made it, or none; `of` the number of the task or subtask it changed; `what` names the field, the todo, the link or the filing it changed, or `review`; `before` and `after` its value either side, none where it did not exist.
- **Review state** of a task or subtask: `reviewed` or `to review` (Review).
- **Activity** of a session: `asked you`, `your turn`, `working`, `stalled` or `idle`, written in the API `asked`, `your-turn`, `working`, `stalled`, `idle` (Activity).

## Changes

Every change to a task or subtask is stored as a change, in the same transaction as the state it makes, and no change is ever altered or deleted. What belongs to a task or subtask, and so is a change of it: its title, notes, status and rank; making it and removing it; adding, editing, ticking, unticking, reordering and removing its todos; attaching, editing and removing its links; filing a session under it or moving one to it, whose `before` is where the session was filed, or nowhere; and unfiling one from it. A move is a change of the task or subtask it moves the session to, never of the one it leaves: the review queue shows where the session came from. A task's subtasks are tasks of their own: a change to a subtask is not a change of its task.

The state of every task, subtask, todo, link and filing is the result of applying its changes in order of `id`, and the hub never keeps a state no change leads to.

**Who may change what.**

| Change | Owner | A hub key (an agent) |
| --- | --- | --- |
| Make a task or subtask; change its title, notes, status or rank | yes | yes |
| Remove a task or subtask | yes | no: it sets `dropped` |
| Todos and links: add, edit, tick, reorder, remove | yes | yes |
| File, move or unfile a session | yes | yes; a session filed elsewhere is moved only when the change says `move`, and is otherwise refused with `urn:cota:session-filed-elsewhere` |
| Accept or reject | yes | no |

Removing a task removes its subtasks, their todos, links and filings, as changes of each; its changes stay. A session filed under a removed task or subtask is filed nowhere.

The hub never makes a change by itself: every change is the owner's or a hub key's, sent through the tasks' endpoints.

## Review

A task or subtask's **reviews** are the owner's changes of it: accepting it, rejecting it and every change the owner makes of it, but the changes a reject of another one makes of it (below). It is **to review** when it has a change by a hub key whose `id` is greater than that of its latest review; otherwise it is **reviewed**. One a hub key made and the owner never reviewed is to review. Review is read from the changes, never stored apart from them.

- **Accepting** a task or subtask stores a change of the owner's, `review`, that changes nothing else. It is then reviewed until a hub key changes it again.
- **Rejecting** one stores, as the owner's changes and in one transaction, the reverse of each change a hub key made of it since its latest review: its title, notes, status, rank, todos and links put back as they were then. A task or subtask a hub key made and the owner never reviewed is removed instead, its subtasks with it; when the owner has ever made, changed or accepted one of those subtasks, whether or not it is to review now, rejecting the task is refused with `urn:cota:task-has-reviewed-subtasks`, and changes nothing: the owner accepts the task, or removes or rejects those subtasks first. Its sessions, and a removed one's subtasks' sessions, are put back by these rules:
  - a session a hub key filed under it since its latest review, and still filed under it, goes back to where the latest **standing** change of its filing before that change left it: under the task or subtask it names, when that one is not removed, or nowhere. A change of a session's filing (filing it under one, moving it to one, or unfiling it from one) stands when it was the owner's, or is older than an acceptance of the one it changed or than a change the owner made of that one outside a reject. A hub key's change the owner rejected, or never reviewed, does not stand. With no standing change before it, the session is filed nowhere;
  - a session a hub key unfiled from it since its latest review is filed under it again when it is filed nowhere and the reject does not remove it; a session since filed elsewhere stays there, which is that one's to review or not.

  The changes a reject makes of another task or subtask, putting a session back under it, are not reviews of that one: what agents changed there stays to review. Rejecting several, as the review queue offers, is rejecting each in turn in order of number, each starting from what the one before left, and one refused is left to review; every rule above keeps a session in at most one place.
- **Editing** one is a review too: the owner who edits what an agent wrote has read it.

The review queue lists every task and subtask to review, oldest first, each with the changes by hub keys since its latest review, and, for each session a hub key filed, the session's title, first prompt, project, machine and dates (`docs/specs/sessions/spec.md`). It offers accepting or rejecting one, a task with all its subtasks, or every one shown.

## Links

A link's kind is read from its URL alone, by the first of these that matches, the host compared without case:

| Kind | URL | Shown as |
| --- | --- | --- |
| `linear-issue` | host `linear.app`, path `/<workspace>/issue/<identifier>` or `/<workspace>/issue/<identifier>/<anything>`, the identifier letters, digits and `_`, a `-`, then digits | the identifier, upper case (`LIN-123`) |
| `github-pull` | host `github.com`, path `/<owner>/<repository>/pull/<n>`, optionally followed by `/` and anything | `<repository>#<n>` |
| `github-issue` | host `github.com`, path `/<owner>/<repository>/issues/<n>`, optionally followed by `/` and anything | `<repository>#<n>` |
| `notion-page` | host `notion.so`, `www.notion.so` or one ending `.notion.site` | its label, else "Notion page" |
| `link` | anything else | its label, else its host |

A label, when given, is shown in place of the kind's text. No link is fetched: the hub keeps what it was given and reads nothing from Linear, GitHub or Notion.

## Activity

A session's activity is a reading of the request log, over both readers (`docs/specs/request-log/spec.md`), from the session's requests and the time. With `m` the session's latest request whose request role is `main` (`docs/specs/sessions/spec.md`), and `r` its latest request of any role, ordered by when each ended (`started_at` plus `duration_ms`), then by `started_at`, then by `id` (as text), it is the first of these that holds:

1. **Idle**: `r` ended 24 hours ago or more, or the session has no request.
2. **Asked you**: `m` is `ok`, and the last tool call of its output is a call to an asking tool of its protocol (below).
3. **Your turn**: `m` is `ok`, and its output ended the turn (below).
4. **Working**: `r` ended less than 10 minutes ago.
5. **Stalled**: anything else.

| Protocol | An asking tool | Ended the turn |
| --- | --- | --- |
| `anthropic-messages` | the last `tool_use` block of its output item is named `AskUserQuestion`, `ExitPlanMode` or `mcp__t3-code__request_secret` | `stop_reason` is `end_turn` |
| `chatgpt-codex` | its last output item is a `function_call` named `request_user_input` | its last output item is a `message` whose `phase` is `final_answer` |

Any other protocol, and every source and record form, has neither, and its sessions are working, stalled or idle by time alone. The names come from the owner's request log on 2026-11-29 (ADR-0030, Context): `AskUserQuestion`, `mcp__t3-code__request_secret` and `request_user_input` seen there, `ExitPlanMode` (constructed); each is to be recorded, as an exchange of `shared/05-tests/replay/exchanges`, before this spec is active. A rule reads a tool's name and the fields above, never the wording of a prompt or a reply.

Reading activity reads one output item of each session listed, `m`'s, beside the columns the sessions' rules read.

## The board

The board lists every task that is not removed, in rank order, done and dropped ones after the rest unless the owner shows them in place, each with:

- its number, title, status and review state;
- its subtasks in rank order, each with the same;
- its todos' progress, ticked of all, its own and its subtasks' counted apart;
- its links;
- its sessions, its own and its subtasks', each with its activity, title, client, machine and project, and the number of them in each activity;
- its dates: the first start and the last end of its sessions' requests, or none.

**Waiting on you** is the board's first view: every task with a session, its own or a subtask's, whose activity is asked you or stalled, in rank order, with those sessions shown first; then **filed nowhere**, the sessions of the last 7 days filed under no task or subtask whose activity is asked you or stalled, latest first. A task's place in the view is its rank, never when its session began waiting.

Where every subtask of a task, and every todo of it and its subtasks, is done, dropped or ticked, and it has at least one, the board offers to set the task `done`. It sets nothing until the owner or an agent does.

## Backfill

A backfill is an agent following the tasks skill to propose, from the owner's past sessions, the tasks they served. The skill tells it to:

- read sessions only through `cota memory`, by project and time, with their titles, first prompts and transcripts;
- skip every session already filed;
- group the rest into tasks and subtasks of the size this spec gives, by what the sessions worked on;
- make each task and subtask with a status of `done` or `dropped` when its work is over, file its sessions under it, and attach each pull request and Linear issue whose URL appears in their transcripts as a link;
- write every change through `cota tasks`, never in the store;
- stop and say so at the first refusal it does not understand.

Every task a backfill proposes is to review, because a hub key made it. A backfill run again over the same sessions proposes only what the first left unfiled, since each of its filings of a filed session is refused. It spends the subscription of the client that runs it and is run on the owner's go.

## Laws

| Id | Law | Held by |
| --- | --- | --- |
| TK1 | **One place per session.** After any sequence of changes, a session is filed under at most one task or subtask, and never under one that is removed. | property |
| TK2 | **Two levels.** After any sequence of changes, a subtask's task is a task, never a subtask, and a subtask has no subtasks. | property |
| TK3 | **The state is its changes.** Applying every stored change in order of `id` to nothing gives exactly the state the hub answers, over the in-memory and the SQLite repository alike. No change is altered or removed. | property |
| TK4 | **Review is read from the changes.** A task or subtask is to review exactly when a hub key's change of it is newer than its latest review. | property |
| TK5 | **Rejecting restores.** Rejecting a task or subtask gives it exactly the title, notes, status, rank, todos and links it had at its latest review, or removes it when it was never reviewed; its sessions go where Review's rules say, never to a filing the owner rejected, and every session is still filed in at most one place, whatever was rejected before. A reject never removes a subtask the owner has made, changed or accepted. | property |
| TK6 | **The owner's word wins.** A task or subtask whose latest change is a review is reviewed, and no change by a hub key accepts, rejects or removes one. | property and contract |
| TK7 | **No silent move.** A hub key's filing of a session filed elsewhere, without `move`, is refused and changes nothing. | property and contract |
| TK8 | **A link's kind is its URL's.** Two links with the same URL have the same kind, whatever their labels and wherever they are attached. | property |
| TK9 | **Only someone changes a task.** Every stored change names the owner or a hub key, and is the result of one call of a tasks' endpoint. | contract |
| TK10 | **Activity is a function.** A session's activity is a function of its requests and the time, the first rule of Activity that holds, and both readers give the same. | property |
| TK11 | **Asking is by name.** A session is asked you only when its latest main request's last tool call names an asking tool of its protocol. | property |

## Not built, on purpose

- **A third level.** A subtask is broken down into todos, never into subtasks.
- **Inferring a task.** The hub never files a session, nor sets a status, by itself (ADR-0030, Considered).
- **A task tag on requests.** `x-cota-task` is left for later (ADR-0030, Considered).
- **Fetching links.** A Linear issue's title or state, a pull request's checks: a link is what was attached.
- **Syncing with Linear, Notion or Board.**
- **Tasks in SQL.** They are in the hub store (ADR-0013, ADR-0030).
- **Agents claiming work.** No lease and no holder: who works on a task is the sessions filed under it.
- **Undoing a reject.** A reject is the owner's changes; what it put back can be changed again, and its changes are in the history.
