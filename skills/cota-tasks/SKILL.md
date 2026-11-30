---
name: cota-tasks
description: Use when you start, continue or finish a piece of the owner's work (a feature, a fix, a pull request, an issue), so that the owner's board shows it, and when the owner asks you to make, change, file or backfill tasks, or asks who changed a task and why. It keeps the owner's tasks on their hub through `cota tasks`.
---

# Cota tasks

The owner runs a hub, Cota, that every coding agent on their machines sends its model requests through. The hub also keeps the owner's work as **tasks**: each a piece of work the owner would accept as one thing, about one issue or one pull request, in the owner's order of priority, with a status, notes, a checklist of **todos**, **links** (a pull request, a Linear issue, a Notion page) and the **sessions** of agents that served it. A task can have **subtasks**, parts of it done on their own; a subtask has no subtasks. The owner's board shows every task with what its sessions are doing, so the owner sees which work waits on them.

You change tasks as the owner does, without asking: every change is kept with who made it (your machine's hub key), from which machine and in which session, and the owner reads that history. Anything can be changed back, by one more change.

This works only on a machine that has joined the hub and keeps a reader key. When `cota` is not on `PATH`, it is `~/.local/bin/cota`; on Windows it is `Programs\cota\cota.exe` under the user's local application data folder (`$env:LOCALAPPDATA` in PowerShell, `$LOCALAPPDATA` in Git Bash, `%LOCALAPPDATA%` in cmd), in quotes when that path holds a space. Run it by that path wherever a command here says `cota`.

## Before you start

```sh
cota tasks get /api/tasks
```

It answers `{"tasks":[…]}`. If it says `cota: this machine keeps no reader key`, or `has not joined a hub`, or `does not know this machine's reader key`, tell the owner once that tasks are not kept from this machine (they give it a reader key with `cota memory key`), and go on with your work without them.

`cota tasks get <path> [<name>=<value>…]` reads, and `cota tasks send <POST|PATCH|PUT|DELETE> <path>` changes, with the JSON body on standard input. Both print the hub's answer (JSON, as the hub gave it, or nothing for a removal) on standard output and every problem on stderr as a line starting `cota: `, and exit 0 when the hub answered with success, 1 otherwise, and 2 when the command was used wrongly (a path that is not a tasks' endpoint, a method that changes nothing). A problem of the hub's is `cota: the hub answered <status>: <its problem>`, whose `type` and `detail` say what was wrong. `cota tasks send` names the session you run in on each change, which your client tells it; `cota tasks session` prints that id.

## What a task is

`GET /api/tasks` lists every task in the owner's order, and `GET /api/tasks/<number>` one task or subtask:

```json
{ "number": 12, "task": null, "title": "Retry failed webhooks", "notes": "", "status": "in-progress", "rank": "i",
  "todos": [{ "id": "41", "of": 12, "text": "Back off exponentially", "ticked": false, "rank": "i" }],
  "links": [{ "id": "43", "of": 12, "url": "https://github.com/acme/api/pull/88", "label": "", "kind": "github-pull", "shown": "api#88" }],
  "sessions": ["0194a1c0-…"],
  "subtasks": [] }
```

- `number` is the hub's, one sequence for tasks and subtasks. `task` is `null` for a task and the task's number for a subtask.
- `status` is `todo`, `in-progress`, `done` or `dropped`.
- `todos` and `subtasks` are in their order; `links` in the order they were attached; `sessions` are the ids of the sessions filed under it, the request log's.
- A title is 1 to 200 characters, notes up to 20,000, a todo's text 1 to 500, a link's label up to 200.

## When you start a piece of work

1. **Find its task.** When the owner names one (its number, its title, a pull request or an issue linked to it), that is it. Otherwise read the list and look for the task this work serves, by its title, its notes and its links. A task the owner set `done` or `dropped` is not reopened unless the owner says so.
2. **Make it when there is none**, and only for a piece of work: a feature, a fix, a pull request, an investigation the owner asked for. A question answered in the conversation is not a task. Write the title as the owner would say the work, not as your first step:

   ```sh
   cota tasks send POST /api/tasks <<'JSON'
   { "title": "Retry failed webhooks", "notes": "The sender drops events on ECONNRESET; asked in acme/api.", "status": "in-progress" }
   JSON
   ```

   A new task goes last in the owner's order: leave its place to the owner. A part of a task done on its own, such as one pull request of a stack, is a subtask: give `"task": <its task's number>`.
3. **Set it in progress**, if it is not:

   ```sh
   cota tasks send PATCH /api/tasks/12 <<'JSON'
   { "status": "in-progress" }
   JSON
   ```

4. **File your session under it**, or under its subtask:

   ```sh
   cota tasks send PUT "/api/filings/$(cota tasks session)" <<'JSON'
   { "under": 12 }
   JSON
   ```

   If `cota tasks session` says the client gave no session, tell the owner and file nothing. A `409` (`session-filed-elsewhere`) means your session is filed under another task: move it only when you are sure it serves this one, by adding `"move": true`.

When you start another agent for the work (a subagent of your own, or a delegated thread), tell it the task's number, so that it files its own session there.

## While you work

- **Todos** are the task's checklist: add one for each step the owner would want to see ticked, and tick it when done. Do not mirror your own private plan into them.

  ```sh
  cota tasks send POST /api/tasks/12/todos <<'JSON'
  { "text": "Back off exponentially" }
  JSON
  cota tasks send PATCH /api/todos/41 <<'JSON'
  { "ticked": true }
  JSON
  ```

- **Links**: attach what you make or work from, as soon as it exists: the pull request you open, the issue you fix. The hub reads a link's kind from its URL and fetches nothing.

  ```sh
  cota tasks send POST /api/tasks/12/links <<'JSON'
  { "url": "https://github.com/acme/api/pull/88" }
  JSON
  ```

- **Notes** say what the owner needs to pick the work up: what was decided, what is left, what blocks it. Keep them short and current; replace what is stale rather than appending a log.
- `after` places a task, subtask or todo in its list: a number (or a todo's id) to come right after, or `null` for first. The owner orders tasks; you may order a task's subtasks and todos.
- `DELETE /api/todos/<id>`, `PATCH` and `DELETE /api/task-links/<id>`, and `DELETE /api/filings/<session>` take back what you added in error.

## When you finish

Set `done` when the work is finished as the owner asked: the pull request is merged, or the owner said it is done. A pull request waiting for review is still `in-progress`. Set `dropped` only when the owner says the work will not be done. You cannot remove a task: only the owner can.

```sh
cota tasks send PATCH /api/tasks/12 <<'JSON'
{ "status": "done" }
JSON
```

## Who changed what

Every change is kept: what changed, its value before and after, when, by whom, on which machine and in which session. A task's history holds its subtasks' changes too, newest first, 100 at a time:

```sh
cota tasks get /api/task-changes task=12
```

Narrow it with `machine=<name>`, `session=<id>`, `by=owner` or `hub_key=<name>`, and `from` and `to` (UTC, `2026-11-02T00:00:00Z`); give `before=<the last id you read>` for the next page. To ask why a change was made, read its session with the memory skill (`cota memory transcript <session>`).

## A backfill

A backfill makes the tasks of the owner's past work from the request log, so the board holds it too. Run one only when the owner asks: it spends their subscription. It needs the memory skill (`cota memory`) as well.

1. **Read the tasks there are**, so that you add to them rather than repeat them: `cota tasks get /api/tasks`.
2. **List the sessions of the stretch the owner gave**, a day or a week at a time, with their titles and first prompts:

   ```sh
   cota memory get /api/sessions from=2026-11-02T00:00:00Z to=2026-11-09T00:00:00Z limit=200
   ```

   The answer's `total` says how many there are; while you have read fewer, read on with `offset` (`offset=200`, then `offset=400`), or split the stretch into days.

3. **Find the pull requests and issues each session wrote of**, in what its model wrote (a link in the owner's instructions or a prompt is in every session):

   ```sh
   cota memory sql <<'SQL'
   SELECT session, arrayDistinct(arrayFlatten(groupArray(extractAll(text, 'https://(?:github\\.com/[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+/(?:pull|issues)/[0-9]+|linear\\.app/[A-Za-z0-9_-]+/issue/[A-Za-z0-9_]+-[0-9]+)')))) AS links
   FROM items
   WHERE part = 'output' AND first_seen >= '2026-11-02 00:00:00' AND first_seen < '2026-11-09 00:00:00'
     AND (position(text, 'github.com/') > 0 OR position(text, 'linear.app/') > 0)
   GROUP BY session
   HAVING length(links) > 0
   SQL
   ```

   Read a session's transcript (`cota memory transcript <session>`) when its title, first prompt and links do not say what it was for.
4. **Group the sessions into pieces of work**: sessions that served one pull request or one issue are one task; a stack of pull requests for one aim is one task with a subtask each. Sessions that only asked questions are no task. Where you cannot tell, leave the session unfiled.
5. **Make each task**, or use the one that exists, with the status the work has now: `done` for merged or finished work, `in-progress` for work still open. Attach each of its links that it does not have already (the hub keeps a second copy of a URL attached twice), then file each of its sessions **without** `move`: a `409` means it is filed already, by the owner or a backfill before you, and stays where it is.
6. **Tell the owner what you made**: the numbers and titles of the tasks, how many sessions you filed, and the sessions you left unfiled and why. They read the rest in the history, under your session.

## What you must never do

- **Never print, read, copy or ask for the reader key.** It stays in its file, and `cota tasks` sends it for you. Do not call the hub any other way (`curl`, a browser, another tool).
- **Never move a session filed elsewhere without being sure**, and never set a task the owner finished back in progress unless the owner says so.
- **Never write a secret into a task**: a key, a token, a password, a connection string. Name it instead (`the DATABASE_URL in .env`).
- **Never stop your work over tasks.** When the hub cannot be reached or refuses, say so once and go on.
