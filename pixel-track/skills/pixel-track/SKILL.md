---
name: pixel-track
description: Reference for the plan_progress bars (tool ops, /progress commands). The working rules are already in the system prompt; load only when the user asks about the bars or a call was refused.
---

# plan_progress

Most of the time no call is needed: a bar follows the task list kept with TodoWrite, TaskCreate and TaskUpdate, or the desktop app's update_plan (option `followLists`). Call the tool only when the person asks for a bar of its own; it then stands in for the list's.

Create once with the whole plan, then move it with short ops.

Create: `{id, title, stages:[{name, steps:[{title}]}]}`; `kind:"todo"` for one flat list. 2-7 stages, titles of at most 4 words, in the user's language, one `id` per task. A step's `status` defaults to `pending`; the first open step becomes active.

Ops:
- `{id, next:true}` — active step done, next one active (past the last step, the first one left open)
- `{id, done:["A"], active:"B"}` — mark done, pick current; steps active before B count as done
- `{id, failed:"B", note}` — error
- `{id, state:"needs_input", note}` — before asking the user
- `{id, state:"done"}` — finish

The plan changed: resend `stages` under the same `id` and `title`. Steps sent without a status keep their done by title; send `status:"active"` on a later step, or `{id, active:"..."}`, to redo one. Short ops sent along apply on top. To a finished bar, the same plan sent again with no statuses (or only its first step active) starts a new run; one under another title, or without a step it finished, is the next task and starts from zero.

A title the bar does not have is refused with the bar's step list. A title used twice means the one still open.

A plan approved in plan mode lands on the bar `plan`; move that one.

The result says `done/total, state, active step`; no need to check the bar.

User commands: `/progress` toggles the bars, `/progress-clear` removes them, `/progress-agents` folds or shows the agent strips (on the desktop and in the fullscreen terminal each bar with strips also has a fold button), `/pixel-track-autoclose` turns on (or off again) a finished bar leaving on its own after `doneBarSeconds` (10 minutes by default) or as the next message is sent; it is on by default. The `twinkle` option in `/config` (on by default) animates the dots of the fill and the agent strips; off, they are drawn still. The footer shows the main conversation's speed, `⚡ N tok/s`. `/pixel-track-settings`, or the ⚙ beside that figure (on the desktop and in the fullscreen terminal), opens a settings window: the effects (`twinkle`), auto-close and its seconds, the sounds, whether the footer shows its speed, and the mod's version with an update check. Pressed, the version looks for a newer release, and Update installs it and reloads the mod in place. Once every 6 hours the mod also checks by itself (one request to `api.github.com/repos/Sumitroxx/gearbox-pixel-track/releases`) and marks the ⚙ with 🔹 (● in the terminal) when a new version is out; the window's Check for updates switch or `CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC` turns that off.

No `plan_progress` tool in the session has two causes. Most often an antivirus web filter (AVG Web Shield, for one) or a proxy blocks 127.0.0.1, where the tool reaches the session; the mod then says so once in the transcript and a toast. The fix: add 127.0.0.1 to the filter's exceptions, or set `NO_PROXY=127.0.0.1,localhost`, then restart Claude Code. Otherwise the mod's hooks module did not load: the mod needs Claude Code 2.1.295 or newer (`claude --version`).

Also, each with its own option in `/config`: `stuckAlarm` (the same command or edit failing 3 times the same way, or a step far over its usual time, is said under the bar, with a ready message for the prompt box), `chatsBoard` (`/all-chats`, or Chats in the footer: every open chat with its bar, the ones waiting for the person on top), `callMe` (a desktop notification when a task of over 2 minutes ends or asks while the person is elsewhere), `receipt` (a finished bar names its slowest step) and `proof` (it says "checked", "not checked" or "check failed" when files were changed).
