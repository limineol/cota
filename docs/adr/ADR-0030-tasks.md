---
status: accepted
scope: repository
owner: limineol
last_verified: 2026-11-29
review_by: 2027-02-28
supersedes: []
code: []
---

# ADR-0030: The owner's work is tasks and subtasks the hub keeps, which agents change as freely as the owner with every change kept, and each session shows what it is waiting for

## Context

The request log shows what every client sent: sessions, their threads, each request's role, cost and transcript. It never shows what the work was for. The owner runs many agents at once, on several machines and through several clients, and wants one view of all of it: which pieces of work are open, which are done, and which are waiting on the owner, ordered by how much each piece matters rather than by when it last changed. T3 Code, where most of the agents run, sorts its threads by time and filters them by project, which answers neither question.

**Where the owner's work is tracked today.** Linear holds part of it, most of it as sub-issues of a larger issue the owner prioritises by. Personal work is not in Linear, and some is tracked in Notion. No one tracker holds all of it.

**What the request log already holds**, read from the owner's request log with `cota memory sql` on 2026-11-29, over the 7 and 30 days before:

1. **Claude Code's subagents are in their parent's session.** Each of their requests carries the session id of the main conversation and a kept header `x-claude-code-agent-id`. In 7 days, 16 sessions had such requests, one of them from 13 agents. The sessions spec reads the header as a `subagent` role; nothing groups a session's requests by agent.
2. **A delegation through T3 Code is a session of its own.** A child thread that T3 Code starts for a parent thread is a new session of its client, and none of its requests names the thread that started it. Codex's only requests with `x-openai-subagent` in the log (`guardian`, 112 requests) carry their parent's own session id in `x-codex-parent-thread-id`; no Codex subagent with a session of its own was seen.
3. **A reply's tool calls are stored by name.** An `anthropic-messages` output item holds `tool_use` blocks with their `name`; a `chatgpt-codex` output holds `function_call` items with theirs. In 30 days a Claude Code reply ended with a call to `AskUserQuestion` 25 times in 5 sessions and to `mcp__t3-code__request_secret` 4 times in 2. The answer comes back as that call's result in the session's next request.
4. **Codex asks with `request_user_input`.** A throwaway T3 Code thread on 2026-11-29 (Codex, gpt-6.2-astra, in plan mode) was told to ask the owner to pick between two options. Its first request's output ends with a `function_call` named `request_user_input`, whose arguments hold the question, a header and the options; the next request's input holds the `function_call_output` with the owner's choice, and its output a `message` whose `phase` is `final_answer`. Both requests have the `stop_reason` `completed`. This was read from the log; it is not yet a recorded exchange.
5. **Claude Code's `stop_reason`** is `tool_use` or `end_turn` on all but a few hundred of 42,718 requests in 7 days.
6. **No agent kept its own todo list through the hub.** No call to Claude Code's `TodoWrite` or Codex's `update_plan` appears in 30 days.

**Vercel's Board.** `@vercel/board` (Apache-2.0, released 2026-11-18) is a headless message board for people and coding agents, of channels, threads and tasks, which can run on a machine of the owner's (`npx @vercel/board serve`) or on any backend that answers its protocol. A Board task is "a thread with a state the board keeps: who holds it, what it waits for, and how it ended", and claiming one gives an agent a lease, "so two agents never hold one task". It was the starting point of this decision.

## Decision

### Two levels: tasks and subtasks

A **task** is a piece of the owner's work: something the owner would accept as one thing, roughly the size of one issue or one pull request. A **subtask** is a part of one task, done on its own. There are exactly two levels: a subtask belongs to one task, and a subtask has no subtasks. Most tasks have none.

The words are task and subtask, not issue and sub-issue, because the Linear and GitHub issues a task links to are issues, and the hub's own item would make "this issue links to an issue" ambiguous.

Each task and subtask has a **number**, the hub's, from one sequence for both, never reused; a title; notes; a **status**; and a place in an order. A task's order is the owner's priority across the board; a subtask's is its order within its task.

### Status is said, never inferred

A status is one of `to do`, `in progress`, `done` and `dropped`. The owner or an agent sets it; the hub never does. Where every subtask and todo of a task is done or dropped, the board offers to mark it done, and leaves it as it is until someone does. Waiting on the owner is not a status: it is what a task's sessions are doing (below), so it can never be left set by mistake.

### Todos are a checklist

A **todo** is a line of text with a tick, on a task or a subtask, in an order. It has no status beyond ticked, no sessions, no links and no number. It is not a third level: a subtask cannot be broken into subtasks, only into todos.

### Links are attachments

A **task link** is a URL attached to a task or subtask, with an optional label. Its kind is read from the URL alone: a Linear issue (shown by its identifier, `LIN-123`), a Notion page, a GitHub pull request or issue, or a plain link. Nothing is fetched from Linear, Notion or GitHub: a link is what the owner or an agent attached, and the hub stays the one place the board reads.

### Sessions are filed under a task or subtask

A session is **filed** under at most one task or subtask, by the owner or an agent, and can be moved or unfiled. A task's sessions are its own and its subtasks'. A session is never filed under a todo. The hub never files a session by itself: two agents started side by side in one repository look the same whether they serve one task or two, so only whoever started them can say.

### Agents change tasks freely, and every change is kept

Agents create and change tasks as the owner does, without asking: an agent starting its work sets its task in progress, ticks its todos and files its session. Every change to a task or subtask, its todos, links and filed sessions included, is a row that is only ever added: what changed, its value before and after, when, by whom (the owner, or a hub key by name), on which machine, and in which session when the caller says. The state of every task is what its changes add up to. The owner audits agents by reading that history, and asks the session behind a change why it was made; anything wrong is changed back, which is one more change. An agent cannot remove a task or subtask, only drop it.

How agents should use tasks (when to make one, what to file, when to leave a task alone) is the tasks skill's and the repositories' agent instructions, not the hub's: the hub keeps what it is told and who told it.

### Agents write with the reader key

The tasks' endpoints admit the **reader key** and the owner. The reader key, which an agent sends through `cota` to read the request log, also changes tasks, every change named by its key. A separate scope was the alternative; it would give the owner one more key to hand each machine, for a power whose every use is attributed and can be undone. `cota tasks` sends it, as `cota memory` does, and a skill teaches agents to use it.

### Each session shows what it is waiting for

A session's **activity** is read from the request log, by rules in the request log's domain, from its latest main request, the latest request of any role, and the time:

- **asked you**: the latest main request's reply ends with a call to an **asking tool**, a tool that waits for the owner's answer, named in the sessions spec per protocol: for `anthropic-messages`, `AskUserQuestion`, `ExitPlanMode` and `mcp__t3-code__request_secret`; for `chatgpt-codex`, `request_user_input`;
- **your turn**: its reply ended the turn (`end_turn` for `anthropic-messages`; for `chatgpt-codex`, a last output item that is a `message` whose `phase` is `final_answer`);
- **working**: otherwise, while the session's latest request ended less than 10 minutes ago;
- **stalled**: otherwise: a tool call with nothing after it, which is an approval the client is waiting for, or a long command;
- **idle**: whatever the above, once its latest request ended 24 hours ago or more.

A rule reads a tool's name, never the wording of a prompt or a reply. A session in a client the hub cannot see asking (a permission prompt, an asking tool not yet named) shows as stalled, never as asked you.

### The board and the backfill

The **board** is a dashboard screen: the tasks in the owner's order, each with its subtasks, todos' progress, links and sessions, and how many of its sessions are asked you, your turn, working or stalled. Its first view lists every task with a session waiting on the owner (asked you or stalled), in the owner's order, so the owner unblocks the work that matters first; sessions filed nowhere are listed together after the tasks, so nothing waiting is hidden.

A **backfill** is an agent's run, under the tasks skill, that reads the owner's past sessions through `cota memory` and makes the tasks they served: tasks and subtasks marked done, with the sessions filed under them and the links found in their transcripts (pull requests, Linear issues). It changes nothing but through the tasks' endpoints, so the owner audits it in the history, under its key and session. Filing a session already filed elsewhere is refused unless the change says to move it, so a backfill run again files only what is new. A task's dates on the board are its sessions' (its first request to its last), not when an agent created it, so past work stands where it happened. A backfill spends the subscription of the client that runs it, and runs on the owner's go.

### Where it is kept

Tasks, subtasks, todos, links, filings and their changes are in the hub store, in a module of their own, `tasks`. ADR-0013's test puts them there: they are the owner's state, changed one at a time, whose history must be exact, not facts about what a client sent. A session's activity is the request log's, a reading query over both readers, which the tasks module asks through the request log's queries.

## Considered

- **Board as the store of tasks.** Board's task is a lease one agent holds at a time, made to hand work to agents; the owner's task is a piece of work many sessions serve at once, often with no agent claiming anything. Building on Board would make the owner's task a channel or a label, add a service each machine must reach (its own server listens on `127.0.0.1` and is shared through Tailscale), and depend on a package two weeks old. Tasks can carry a Board task as a plain link today; Board's leases stay open for when agents should claim work themselves.
- **Linear as the store.** It holds part of the owner's work, and nothing personal.
- **Nesting of any depth.** The owner's Linear uses two levels; a third would need rules for what a status means three deep. Todos cover breaking a subtask down.
- **Inferring tasks from traffic.** The same project, overlapping times or similar prompts are as common in unrelated work as in one task. The hub would guess, and a wrong guess would put a session's cost on the wrong task with no one having said so.
- **A task tag on every request** (`COTA_TASK`, sent as `x-cota-task`, as the project is). It files a session from the moment it starts, and its subagents with it. It is left for later: it needs whoever starts an agent to know the task first, and a client T3 Code started did not always get its own tags right (`fix(hub): record a Codex request with the project of the repository its turn works in`, #26). Filing through the API serves every session now, a reported one included.
- **A scope for writing tasks**, beside the reader's. Above.
- **The owner's review of every agent's change.** Each change by a hub key would wait as to review until the owner accepted or rejected it, and rejecting would put the agents' changes back. It was drawn in full and dropped: tasks are not critical, agents change them only as their instructions and the owner say, and an agent that thought its change waited on the owner would stop to ask before setting a task in progress. Putting back a rejected change while each session stays filed in one place took more rules than the rest of the design together. The history gives the audit, and changing a task back gives the undo.

## Consequences

- The reader key is no longer read-only but for what any hub key reports: it changes tasks. `CONTEXT.md`'s reader key, the sign-in spec's table of who may call what and its I3 change with the pull request that adds the tasks' endpoints.
- Tasks are not in SQL. An agent asks the tasks' endpoints, and cost per task is a reading of the tasks module, not of ClickHouse.
- A session's activity depends on the names clients give their asking tools, which any version can change. Each name is taken from a recording, and a name not yet recorded is in the sessions spec as constructed.
- Linking a T3 Code delegation to the thread that started it is not decided here. A child session is filed on its own, by the agent that started it or by the owner.

## Facts to confirm when built

- `request_user_input` and its answer, as a recorded exchange of Codex, and whether Codex offers it outside plan mode.
- What Claude Code's `ExitPlanMode` call and its answer look like on the wire.
- What a Claude Code permission prompt leaves in the request log: from fact 3, nothing but the pause before the next request.
- Whether 10 minutes and 24 hours draw stalled and idle where the owner would.
- Whether each client tells the commands it runs its own session id, so `cota tasks` can name the session of a change without the agent typing it.
