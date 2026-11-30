---
status: active
scope: apps/hub
owner: limineol
last_verified: 2026-11-30
review_by: 2027-02-28
supersedes: []
code:
  - apps/hub/src/modules/tasks
  - apps/hub/src/hub.ts
  - apps/hub/src/api.ts
  - apps/hub/src/modules/request-log/03-domain/activity.ts
  - apps/cli/src/03-domain/tasks.ts
  - apps/cli/src/01-presentation/command-line.ts
  - skills/cota-tasks/SKILL.md
  - apps/hub/src/modules/request-log/02-application/queries/list-sessions.query.ts
  - apps/web/src/shared/domain/board.ts
  - apps/web/src/screens/board
---

# Tasks

What the hub keeps of the owner's work: tasks and their subtasks, their todos and links, the sessions filed under them, and every change made to them and by whom. And how a session shows what it is waiting for, which the board puts beside its task. ADR-0030 gives the reasons. How agents should use tasks is the tasks skill's, not this spec's.

**What is built.** The module `tasks` (`apps/hub/src/modules/tasks`) over the hub store (`docs/specs/hub-store/spec.md`, its tables `tasks`, `task_todos`, `task_links`, `task_filings` and `task_changes`): the values, the changes and the history, with no IO, in its `03-domain` (`task.ts`, `rank.ts`, `link.ts`, `change.ts`, which applies changes to a state, `request.ts`, which decides the changes one call makes, `history.ts` and `listing.ts`); the command `ChangeTasks` and the queries `ListTasks`, `ReadTask`, `ReadHistory` and `ReadBoard` over the port `TasksRepository`, its SQLite adapter and its in-memory fake; and the `tasks` group of the API (`docs/specs/api/spec.md`, Tasks), open to the reader key but for removing a task or subtask; with the laws TK1 to TK6. Activity: its rules in the request log's domain (`apps/hub/src/modules/request-log/03-domain/activity.ts`), read by the sessions' queries over both readers, and `activity` in the sessions' endpoints (`docs/specs/api/spec.md`), with TK7 and TK8. What the board reads: `GET /api/board` (`docs/specs/api/spec.md`, Tasks), whose query `ReadBoard` lists the tasks and reads their sessions, and the waiting sessions filed nowhere, through the request log's query `ListSessions` (`sessionsOf` and `startedIn`), and whose contract test is in `apps/hub/src/modules/tasks/01-presentation/tasks.contract.test.ts`. The board's screen: `/board` and a task's page, `/board/{number}`, in the dashboard (`docs/specs/dashboard/spec.md`, The board), whose own rules are `apps/web/src/shared/domain/board.ts` with the laws V48 to V51. `cota tasks` and the tasks skill (`cota tasks` and the tasks skill, below).

## Values

- **Number**: a whole number from 1, given by the hub to each task and subtask in one sequence for both, in the order they are made, and never given again, even to replace one removed.
- **Task**: `{ number, title, notes, status, rank }`. Its **rank** is its place in the owner's order of every task.
- **Rank**: a text of base-36 digits (`0` to `9`, then `a` to `z`) that never ends in `0`, ordered by code point, so that another always fits between two and before the first. One list's ranks are all different. Placing a task, subtask or todo first, last or after a sibling gives it a rank strictly between its new neighbours' (`rank.ts`), so a move is one change of one rank; placing it where it already is changes nothing. A new one goes last in its list unless its maker places it.
- **Subtask**: `{ number, task, title, notes, status, rank }`, where `task` is the number of a task, never of a subtask, and `rank` is its place among its task's subtasks.
- **Title**: 1 to 200 characters (code points) after trimming. **Notes**: 0 to 20,000 characters, kept as given. Each made well-formed, a lone surrogate U+FFFD, as display names are (`docs/specs/display-names/spec.md`), and so are a todo's text and a link's URL and label.
- **Status**: `to do`, `in progress`, `done` or `dropped`, written in the API `todo`, `in-progress`, `done`, `dropped`. A new task or subtask is `to do` unless its maker gives another.
- **Todo**: `{ id, of, text, ticked, rank }`, where `of` is the number of a task or subtask, `text` 1 to 500 characters after trimming, and `rank` its place among the todos of `of`. Its `id` is the hub's, opaque to a caller: it is the `id` of the change that added it, as text.
- **Task link**: `{ id, of, url, label, kind }`, where `url` is an absolute `http` or `https` URL of at most 2,000 characters, `label` 0 to 200 characters after trimming (empty is no label), and `kind` read from the URL (Links). Its `id` is given as a todo's is.
- **Filing**: `{ session, under }`: the session id as the request log has it and the number of a task or subtask. A session has at most one filing.
- **Change**: `{ id, at, by, machine, session, of, what, before, after }`. `at` is the hub's clock when it was stored; `by` is either the owner or a hub key by its name, two cases of one tagged value (as the API's caller is), never one text compared with another, so a hub key named `owner` is still a hub key; `machine` the `x-cota-machine` tag of the request that made it, or none when it has none or an empty one; `session` the session the caller says it made the change in, in the request's `x-cota-session` header (1 to 255 characters), or none, so the owner can ask that agent why; `of` the number of the task or subtask it changed; `what` names the field, the todo, the link or the filing it changed; `before` and `after` its value either side, none where it did not exist. `id` counts from 1 in the order changes are stored.

| `what` | Names | `before` and `after` |
| --- | --- | --- |
| `task` | making or removing it | `{ task, title, notes, status, rank }`, `task` its task's number for a subtask and none for a task; `before` none when made, `after` none when removed |
| `title`, `notes`, `status`, `rank` | that field | its value, both always there |
| `todo`, with `todo` its id | adding, editing, ticking, unticking, reordering or removing one todo | `{ text, ticked, rank }`; one change for each call, whatever fields it changed |
| `link`, with `link` its id | attaching, editing or removing one link | `{ url, label }` |
| `filing`, with `filing` the session | filing, moving or unfiling one session | the number it is filed under |
- **Activity** of a session: `asked you`, `your turn`, `working`, `stalled` or `idle`, written in the API `asked`, `your-turn`, `working`, `stalled`, `idle` (Activity).

## Changes

Every change to a task or subtask is stored as a change, in the same transaction as the state it makes, and no change is ever altered or deleted. What belongs to a task or subtask, and so is a change of it: its title, notes, status and rank; making it and removing it; adding, editing, ticking, unticking, reordering and removing its todos; attaching, editing and removing its links; filing a session under it or moving one to it, whose `before` is where the session was filed, or nowhere; and unfiling one from it. A move is a change of the task or subtask it moves the session to, never of the one it leaves: its `before` says where the session came from. A task's subtasks are tasks of their own: a change to a subtask is not a change of its task.

The state of every task, subtask, todo, link and filing is the result of applying its changes in order of `id`, and the hub never keeps a state no change leads to. One call of a tasks' endpoint makes all its changes in one transaction, with one `at`, `by`, `machine` and `session`, and consecutive ids; a call refused makes none, and a call that would set what is already there (a title to itself, a session under the task it is filed under) makes none and is answered as a success. The hub store refuses to update or delete a stored change.

**Who may change what.** The owner and hub keys make the same changes, with two exceptions: removing a task or subtask is the owner's alone (an agent sets `dropped`), and a session filed elsewhere is moved only when the change says `move`, and is otherwise refused with `urn:cota:session-filed-elsewhere`, whoever sends it.

Removing a task removes its subtasks, their todos, links and filings, as changes of each; its changes stay. Each subtask, in rank order, then the task itself, goes as its todos' removals, its links', its filings' and its own, in that order, so no change leaves a todo, link, filing or subtask under nothing. A session filed under a removed task or subtask is filed nowhere. A number removed is never given again: the next number is one past the highest any change names.

A subtask is made under a task, never under a subtask (`urn:cota:subtask-of-subtask`), and stays under that task: there is no change that moves it to another. A place after a sibling names another of the same list, the tasks, one task's subtasks or one task's or subtask's todos (`urn:cota:not-a-sibling` otherwise).

The hub never makes a change by itself: every change is the owner's or a hub key's, sent through the tasks' endpoints.

## History

A task's **history** is its changes and its subtasks', with every move whose `before` names it or one of its subtasks, so a session that left shows where it went, newest first; the hub's is every change. Both can be narrowed to one author, machine or session, and to a stretch of time `[from, to)` of `at`, and are read a page at a time, the next page being the changes below the last `id` given. The history of a removed task is still read, from its changes, and a number no change made has none (`urn:cota:no-such-task`). The owner reads them on the board and agents through `cota tasks`. Nothing is undone by the hub: to put something back, the owner or an agent changes it again, which is one more change.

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

A session's activity is a reading of the request log, over both readers (`docs/specs/request-log/spec.md`), from the session's requests and the hub's clock. With `m` the session's latest request whose request role is `main` (`docs/specs/sessions/spec.md`), and `r` its latest request of any role, among its latest 10,000 requests as every session rule reads them (`docs/specs/sessions/spec.md`, Values), ordered by when each ended (`started_at` plus `duration_ms`), then by `started_at`, then by `id` (as text), it is the first of these that holds:

1. **Idle**: `r` ended 24 hours ago or more, or the session has no request.
2. **Asked you**: `m` is `ok`, and the last tool call of its output is a call to an asking tool of its protocol (`docs/specs/sessions/spec.md`, Asking tools).
3. **Your turn**: `m` is `ok`, and its output ended the turn (the same table).
4. **Working**: `r` ended less than 10 minutes ago.
5. **Stalled**: anything else.

A request that ends after the hub's clock, as a reported one may, ended less than 10 minutes ago.

The asking tools, and what ends a turn, are the sessions spec's, per protocol (Asking tools), each marked as recorded, seen in the owner's request log or constructed; each name not yet recorded is to be recorded, as an exchange of `shared/05-tests/replay/exchanges`, before this spec is active. Any other protocol, and every source and record form, has neither, and its sessions are working, stalled or idle by time alone. A rule reads a tool's name and the fields the table names, never the wording of a prompt or a reply.

Reading activity reads one output item of each session listed, `m`'s last (the reader's `lastOutputs`), and two columns more of each request the sessions' rules read: `duration_ms` and `stop_reason`.

## The board

The board lists every task that is not removed, in rank order, done and dropped ones after the rest unless the owner shows them in place, each with:

- its number, title and status;
- its subtasks in rank order, each with the same;
- its todos' progress, ticked of all, its own and its subtasks' counted apart;
- its links;
- its sessions, its own and its subtasks', each with its activity, title, client, machine and project, and the number of them in each activity;
- its dates: when the first of its sessions' requests started and when the last started, or none.

Who changed a task last, and every change before, is its history, on the task's own page.

**Waiting on you** is the board's first view: every task with a session, its own or a subtask's, whose activity is asked you or stalled, in rank order, with those sessions shown first; then **filed nowhere**, the sessions filed under no task or subtask with a traffic request started in the last 25 hours whose activity is asked you or stalled, latest first. A session whose latest request ended 24 hours ago or more is idle (Activity), so a longer window would only read more sessions to keep none of them. A task's place in the view is its rank, never when its session began waiting.

Where every subtask of a task, and every todo of it and its subtasks, is done, dropped or ticked, and it has at least one, the board offers to set the task `done`. It sets nothing until the owner or an agent does.

## Backfill

A backfill is an agent's run, under the tasks skill, that makes the tasks of the owner's past sessions. It changes tasks only through the tasks' endpoints, as any agent does, so everything it made is in the history under its hub key and session. Since filing a filed session without `move` is refused, a backfill run again files only what the runs before left unfiled. It spends the subscription of the client that runs it and is run on the owner's go.

## `cota tasks` and the tasks skill

An agent changes tasks through `cota tasks`, which sends the machine's reader key (`docs/specs/memory-skill/spec.md`, `cota memory`), and learns when and how from the **tasks skill**, `skills/cota-tasks/SKILL.md`. It is the owner's endpoints, unchanged, with the key, the machine and the session filled in by `cota`, so that the agent never handles the key and never types its session.

| Subcommand | Does |
| --- | --- |
| `cota tasks get <path> [<name>=<value>…]` | `GET <hub><path>`, its parameters as `cota memory get` sends them. Prints the answer's body as the hub gave it, with a line break after it when it has none. |
| `cota tasks send <method> <path>` | Sends `<method>` (`POST`, `PATCH`, `PUT` or `DELETE`, in any case) to `<hub><path>`, with standard input, trimmed, as its JSON body, or none when it is empty or a terminal. Prints the answer's body as `get` does, or nothing when it is empty (a removal's 204). |
| `cota tasks session` | Prints the session it names (below), or says that the client gave none and exits 1. |

`<path>` is a path `cota memory get` takes, of a tasks' endpoint: `/api/tasks`, `/api/tasks/<n>`, `/api/tasks/<n>/todos`, `/api/tasks/<n>/links`, `/api/todos/<id>`, `/api/task-links/<id>`, `/api/filings/<session>` or `/api/task-changes`; any other is used wrongly, as is a method that changes nothing (`GET`). A path holding a backslash or a control character is used wrongly too, since a URL would read it as another path. Every ask of `cota tasks`, and of `cota memory get` and `sql`, sends the machine's name from `config.toml` in `x-cota-machine`, and `send` the session in `x-cota-session` when it has one, each only when every character of it is at most U+00FF, which a header can carry: a change from a machine named `東京` names no machine. Exits, waits and problems are `cota memory`'s, the reader key in none of them: 0 on the hub's success, 1 otherwise, 2 when used wrongly. A refusal of the hub's, a hub key removing a task among them, is `cota: the hub answered <status>: <its body>`, and so is a redirect, which `cota` never follows, for any call to the hub, so a hub key goes to the hub's address and nowhere else.

**The session** is what the client running the command says it is, the first of these variables that is set and not blank:

| Variable | Client | Seen |
| --- | --- | --- |
| `CLAUDE_CODE_SESSION_ID` | Claude Code, in the commands it runs | seen: in the owner's request log on 2026-11-30, each command's output that printed it (five sessions read) showed the id of the session it ran in, as the request log has it (`x-claude-code-session-id`); a subagent's commands not yet seen |
| `CODEX_SESSION_ID` | Codex, in every command it runs | read in Codex's source (`codex-rs/core/src/exec_env.rs`, the same id Codex sends as `session-id`, which the request log reads first); not yet seen from a real client |

OpenCode and Pi give none that is known, so a change made from them names no session, and `cota tasks session` says so.

**The tasks skill** begins with front matter, `name: cota-tasks` and a `description` that says when to use it: starting, continuing or finishing a piece of the owner's work, or being asked to make, change, file or backfill tasks, or who changed one and why. Then, in this order, it says: what tasks are and that every change is kept and attributed; the check before anything (`cota tasks get /api/tasks`), and that without a reader key the agent says so once and works on without tasks; what a task is, in the API's shape; when it starts a piece of work, finding its task, making one only for a piece of work, setting it in progress and filing its session, moving one filed elsewhere only when sure, and telling an agent it starts the task's number; while it works, todos the owner would want ticked, links as soon as they exist, notes kept current, and places in a list, the owner's order of tasks left to the owner; when it finishes, `done` only when the work is finished as the owner asked, `dropped` only on the owner's word; the history and how to ask a change's session why; the backfill, as the steps below; and what it never does: handle the reader key or call the hub another way, move a filed session without being sure, write a secret into a task, or stop its work over tasks.

**A backfill's steps**, as the skill gives them: read the tasks there are; list the sessions of the stretch the owner gave, a week at a time; find the pull requests and Linear issues each session's model wrote of, in SQL over the request log's items (the memory skill's); group sessions into pieces of work, a stack of pull requests for one aim being one task with a subtask each, and leave unfiled a session it cannot place; make each task, or use the one there is, with the status its work has now, attach its links and file its sessions without `move`; and tell the owner what it made and what it left.

The skill is copied as the memory skill is (`docs/specs/memory-skill/spec.md`, Installing it), onto the machines whose agents keep a reader key, from a checkout with `cp -R skills/cota-tasks ~/.claude/skills/`. No release holds `cota tasks` yet, so the install prompt and `docs/operating.md`, which describe the latest release (ADR-0028), name the skill with the release that ships it. Its commands are held by a contract test against the harness's hub (`apps/cli/src/01-presentation/tasks.contract.test.ts`): making, changing, filing, ticking and removing a todo as the reader key, each change named by the hub key, the machine and the session the client gave, Claude Code's before Codex's; the history read back; a removal refused; a path or method used wrongly, a backslash among them; a machine without a reader key; a machine whose name a header cannot carry; a hub that redirects, whose redirect reaches no other address with the key, for `cota tasks` and `cota memory` alike; and the key in nothing printed.

## Laws

| Id | Law | Held by |
| --- | --- | --- |
| TK1 | **One place per session.** After any sequence of changes, a session is filed under at most one task or subtask, and never under one that is removed. | property |
| TK2 | **Two levels.** After any sequence of changes, a subtask's task is a task, never a subtask, and a subtask has no subtasks. | property |
| TK3 | **The state is its changes.** Applying every stored change in order of `id` to nothing gives exactly the state the hub answers, over the in-memory and the SQLite repository alike. No change is altered or removed. | property |
| TK4 | **No silent move.** A filing of a session filed elsewhere, without `move`, is refused and changes nothing. | property, contract |
| TK5 | **A link's kind is its URL's.** Two links with the same URL have the same kind, whatever their labels and wherever they are attached. | property |
| TK6 | **Only someone changes a task.** Every stored change names the owner or a hub key, and is the result of one call of a tasks' endpoint; a hub key never removes a task or subtask. | property, contract |
| TK7 | **Activity is a function.** A session's activity is a function of its requests and the time, the first rule of Activity that holds, and both readers give the same. | property |
| TK8 | **Asking is by name.** A session is asked you only when its latest main request's last tool call names an asking tool of its protocol. | property |

TK1 to TK6 are property tests in `apps/hub/src/modules/tasks/tasks.laws.test.ts`: generated sequences of calls of the command `ChangeTasks`, by the owner, a hub key and a hub key named `owner`, from two machines and none, each starting with two tasks, a subtask, a filed session, a todo and a link, run over the in-memory repository and over SQLite in a scratch store, and the state and the changes read before and after each call. TK3 replays every stored change onto nothing after each call and compares it with the state each repository answers, checks each call's changes extend the ones before it, compares the two repositories' changes and states, and checks the store refuses to update or delete a change. TK5 attaches every URL of a table of each kind's matches and near misses, with and without a label, and reads each link's kind and what it is shown as. The contract half of TK4 and TK6, beside the group's literal answers, is `apps/hub/src/modules/tasks/01-presentation/tasks.contract.test.ts`; the walker (`apps/hub/src/api.contract.test.ts`) holds who may call each endpoint.

TK7 runs `ListSessions` and `ReadSession` over the in-memory reader on generated logs whose requests start within 40 minutes and often end out of their order (`activityLog`, `apps/hub/src/modules/request-log/05-tests/sessions.ts`), in each protocol's shapes: an asking tool last, before another call and after one, near misses of the names (case, a letter more, another protocol's name, an `mcp_tool_use` block, a name in a text), final answers and commentary, and every stop reason; with the clock before a request's end, and just under, at and just over 10 minutes and 24 hours after it. Each session's activity is compared with the one this section's rules give, restated in the test, the roles taken from `rolesOf` (the sessions spec's T1 to T3). It also gives the same activity for a session's requests in any order, over generated sessions of every role, protocol and outcome (`activeSession`). TK8 compares, over those sessions, whether each is asked you with this section's rule read from the sessions spec's table, each output's last item in its own protocol's shapes or another's, a message of a string, and JSON that does not parse. That both readers give the same is H9 (`docs/specs/api/spec.md`): it compares every session's requests, their durations and stop reasons among the rest, and the last output item of every request.

## Not built, on purpose

- **A third level.** A subtask is broken down into todos, never into subtasks.
- **Inferring a task.** The hub never files a session, nor sets a status, by itself (ADR-0030, Considered).
- **A task tag on requests.** `x-cota-task` is left for later (ADR-0030, Considered).
- **Fetching links.** A Linear issue's title or state, a pull request's checks: a link is what was attached.
- **Syncing with Linear, Notion or Board.**
- **Tasks in SQL.** They are in the hub store (ADR-0013, ADR-0030).
- **Agents claiming work.** No lease and no holder: who works on a task is the sessions filed under it.
- **Reviewing agents' changes.** No change waits for the owner: the history says who changed what, and anything can be changed again (ADR-0030, Considered).
- **Undo.** Putting something back is a change like any other.
