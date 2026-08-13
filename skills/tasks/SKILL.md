---
name: tasks
description: Show, add, start, pause and finish project tasks with time tracking. Use when the user mentions tasks, asks what is left to do, says they started or finished something, or wants to log time.
allowed-tools: Bash(node *)
---

# Project tasks

Current list:

!`node "${CLAUDE_PLUGIN_ROOT}/bin/tasks.mjs" list`

Arguments given: $ARGUMENTS

## What to do

If arguments are empty, the list above is the answer — present it plainly and
offer to continue the running task.

Otherwise map the arguments to a command and run it with Bash:

`node "${CLAUDE_PLUGIN_ROOT}/bin/tasks.mjs" <command>`

| Arguments | Command |
| --- | --- |
| `add <text>` | `add "<text>"` |
| `create @name <text>` | `create @name "<text>"` |
| `start <id>` | `start <id>` |
| `pause` | `pause` |
| `continue [id]` | `continue [id]` |
| `finish [id]` | `finish [id]` |
| `fix <id> [time]` | `fix <id> [time]` |
| `me <name>` | `me <name>` |
| `manager @name` | `manager @name` |
| `publish` | `publish` |

Report what the command printed. Never edit the tasks file yourself: the script
is the only writer, because it knows the current time and computes durations.

## Recognising intent in plain language

| The user says | Run |
| --- | --- |
| "I started working on the pagination" | `start <matching id>` |
| "done" / "finished that" | `finish` |
| "taking a break" | `pause` |
| "back to it" | `continue` |
| "remember to update the README" | `add "Update the README"` |
| "give Maria the auth refactor" | `create @maria "Refactor auth"` |

When you finish work that matches an open task, offer to close it: name the
task, say how many will remain, and wait for the user to confirm.
