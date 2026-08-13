# tasksmd

Project tasks in your coding agent's context, with time tracking.

Before you type a single message, the agent already knows what's running and what's next:

```
<tasksmd>
Project: /path/to/project · you: @edward

Running:
  #23 Tests — since Aug 12 21:15, 1h 16m so far

Todo:
  #71 Fix pagination in /api/realty
  #5 Update README (unassigned)

How to use this: if the user's next message has no concrete task, show this
list and offer to continue; otherwise do what they ask and keep the list in
mind.
Never edit the tasks file directly; run `node ".../bin/tasks.mjs" <command>` instead.
</tasksmd>
```

That block is injected by a hook, with zero tool calls, before the model sees your first message. A project with no open tasks produces no output at all — nothing to see if you don't use tasksmd. Tasks live in a plain markdown file you can read and edit by hand.

## Install

```
/plugin marketplace add mazetezr/tasksmd
/plugin install tasksmd@tasksmd
```

Zero configuration after that.

## How it works

Three components, one rule.

| Component | Role |
| --- | --- |
| `hooks/session-start.mjs` | Injects the block above at the start of every session — no tool calls, deterministic. |
| `bin/tasks.mjs` | Writes `TASKS.md` for every command. It knows the current time and does the duration arithmetic. |
| `skills/tasks/SKILL.md` | Maps what you say to a CLI call. |

The rule: the agent never edits the tasks file by hand. Adding a task, starting the clock, pausing it — every explicit command goes through `bin/tasks.mjs`, so the timestamps in the file are always computed by the same code that renders them. A second hook, `hooks/session-end.mjs`, reuses that same code to pause your running task automatically when a session ends normally — see Limitations for when it can't.

Typing `/tasksmd:tasks` with no arguments reprints the list above on demand — that's the `list` command. Commands are namespaced as `/<plugin>:<skill>`; the bare `/tasks` is unavailable here because Claude Code's own UI already uses it. In practice you rarely type a command yourself: say what happened in plain language and the skill maps it — "I started the pagination fix" becomes `start 71`, "done" becomes `finish`, "taking a break" becomes `pause`. The examples below show the underlying `/tasksmd:tasks <command>` form and exactly what it prints and writes.

## The file format

```markdown
# Tasks

## Managers
@edward

## Unassigned
- [ ] `#5` Update README

## @edward
- [ ] `#71` Fix pagination in /api/realty
- [~] `#23` Tests — started Aug 12 14:30 · 1h 15m · 1 pause · running since 17:00
- [-] `#12` Refactor auth — started Aug 12 09:00 · 2h 10m · paused at 11:10
- [x] `#345` Migrate — Aug 10 09:00 → 14:20 · total 3h 10m · 2 pauses

## @maria
- [ ] `#43` Refactor auth serializers
```

Each task is `` - [<status>] `#<id>` <title>[ — <timing>] ``:

- `[ ]` not started — no timing.
- `[~]` running — `started <date> <time> · <accumulated>[ · N pauses] · running since <time>`.
- `[-]` paused — same shape, ending in `paused at <time>`.
- `[x]` done — `<start date> <time> → <end time> · total <duration>[ · N pauses]`.

`accumulated`/`total` is the sum of finished work segments — time spent paused doesn't count. The end date is only printed when it differs from the start date, and the year only when it differs from the current one. IDs are never reused: the next one is always the highest existing ID, finished tasks included, plus one.

Section headings:

- `## Managers` (case-insensitive) is reserved — it lists `@names`, not tasks.
- A heading starting with `@` belongs to that developer.
- Any other heading — and anything written before the first heading — is the shared pool. The name itself doesn't matter: `Unassigned`, `Backlog`, anything not reserved and not `@name` works the same way.

The parser only rewrites the lines a command actually changes. Comments, blank lines, section order, and anything else it doesn't understand survive untouched, byte for byte.

## Team use

tasksmd figures out who you are from `git config user.name` — as written, lowercased, and slugified — plus the local part of your git email. A candidate only counts if it matches exactly one `@section`; if none match, or more than one does, the filter turns off and you see every task, unfiltered.

Run `/tasksmd:tasks me <name>` to skip that and pin your identity directly:

```
$ /tasksmd:tasks me edward
You are @edward in this project.
```

This writes one line to `.claude/tasks-me` and adds that path to `.gitignore` if it isn't already there. The file is git-ignored on purpose — everyone on the team has their own — and it always wins over the git-based guess.

Add someone to the `## Managers` role with `/tasksmd:tasks manager @name`:

```
$ /tasksmd:tasks manager @nick
@nick is now a manager.
```

Anyone listed there can create tasks for someone else:

```
$ /tasksmd:tasks create @maria "Ship the migration"
Created #73 for @maria: Ship the migration
```

Anyone else gets refused:

```
$ /tasksmd:tasks create @maria "Should fail"
only managers can assign tasks to others; use `add` for yourself
```

Without a `## Managers` section at all, `create` refuses everyone — there's no one to check the assignment against yet. Declare yourself as the first manager to unblock it.

A manager's `/tasksmd:tasks` also looks different: instead of one person's running/todo list, it's a summary of the whole team:

```
@edward:
  #71 Fix pagination in /api/realty
@maria:
  #43 Refactor auth serializers
unassigned:
  #5 Update README
```

This is a convention, not a permission system — see Limitations.

By default, tasks live in a private file outside your repository, one per project — nothing shows up in `git status`. `/tasksmd:tasks publish` turns that into a shared, git-tracked `TASKS.md` at the project root:

```
$ /tasksmd:tasks publish
Published to /path/to/project/TASKS.md
```

Once `TASKS.md` exists at the git root, tasksmd always uses it; the private file is only ever a fallback for projects that don't have one yet.

## Time tracking

Commands: `add <text>`, `start <id>`, `pause`, `continue [id]`, `finish [id]`, `fix <id> [time]`.

A new task starts with `add`, which assigns the next free ID and puts it in your section:

```
$ /tasksmd:tasks add "Write the README"
Added #72: Write the README
```

From there, the same commands drive the lifecycle of any task, new or already on the list:

```
$ /tasksmd:tasks start 71
Started #71: Fix pagination in /api/realty
```

The file now has:

```
- [~] `#71` Fix pagination in /api/realty — started Aug 12 22:33 · 0m · running since 22:33
```

```
$ /tasksmd:tasks pause
Paused #71.
```

```
- [-] `#71` Fix pagination in /api/realty — started Aug 12 22:33 · 0m · 1 pause · paused at 22:33
```

```
$ /tasksmd:tasks continue
Continued #71: Fix pagination in /api/realty
$ /tasksmd:tasks finish
Finished #71: Fix pagination in /api/realty
```

```
- [x] `#71` Fix pagination in /api/realty — Aug 12 22:33 → 22:33 · total 0m · 1 pause
```

(This example ran start-to-finish in the same minute, hence the `0m` total — which is exactly the case `fix` is for.)

`start` on a shared task claims it into your section. `start`/`continue` auto-pause whatever else you have running — one active task per person. `continue` with no ID resumes your one paused task, and lists the candidates if more than one is paused; `finish` with no ID closes whatever's currently running.

`fix` corrects a task after the fact: you forgot to start tasksmd, or the auto-pause caught a task that kept running. It takes three shapes: a clock time (`fix 71 17:30`, moves the last mark), a relative correction (`fix 71 -40m`, subtracts from the total), or a flat total (`fix 71 2h15m`, replaces it outright):

```
$ /tasksmd:tasks fix 71 2h15m
Updated #71.
```

```
- [x] `#71` Fix pagination in /api/realty — Aug 12 22:33 → 22:33 · total 2h 15m · 1 pause
```

With no argument, `fix` falls back to the timestamp of the last recorded tasksmd activity in the project.

## Limitations

- **Auto-pause needs a process to run it.** `hooks/session-end.mjs` pauses your running task on a normal exit. It does not fire if Claude Code is killed, or the machine loses power or shuts down — there is no process left to run the hook. Nothing is lost: `running since` stays visible in the file, so a stuck task is obvious at a glance, and `fix` corrects the recorded time.
- **`Managers` is a convention, not a security boundary.** The file lives in git with the same write access as everything else in the repository; anyone can add themselves under `## Managers` in a text editor. It prevents accidental reassignment, not a determined one. Real accountability is `git blame` on `TASKS.md`.
- **Multiple sessions on one project share one "running" slot per person.** Closing one session pauses your task even if another session on the same project is still working on it.
- **No Node, no plugin.** If Node.js isn't on `PATH`, both hooks fail silently and the session starts with no task list. Every `/tasksmd:tasks` command fails too, because `bin/tasks.mjs` is a Node script. `TASKS.md` is still a plain markdown file: the agent can read it and you can edit it by hand, but no time is tracked and nothing gets written by the tool.

## Requirements

Node.js 20 or newer. No dependencies.

## License

GPL-3.0-or-later. See [LICENSE](LICENSE).

Copyright (C) 2026 Edward
