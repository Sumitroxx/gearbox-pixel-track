# Gearbox and Pixel Track

Two mods for Claude Code. **Gearbox** picks the right effort for every job and keeps long chats cheap. **Pixel Track** shows what Claude and its agents are doing, in every open chat.

![The Gearbox bar: the effort, the cache time and Keep warm](pictures/gearbox-bar.png)

## Install

```
/plugin marketplace add Sumitroxx/gearbox-pixel-track
/plugin install gearbox@sumitroxx
/plugin install pixel-track@sumitroxx
```

Restart Claude Code once. Each mod also works without the other. Made and tested on the macOS desktop app.

## Gearbox

**Right effort for every job.** A small Haiku judge reads each message and picks Low to Max. One goal sets the chat and its agents: *Save more*, *Balanced* or *Best results*.

![One goal for the chat and its agents](pictures/settings.png)

**Keep warm.** Claude keeps a chat in its cache for an hour. After that, the next message pays to load everything again. Gearbox shows the time left and can warm the chat with one tiny hidden question: a click in the last 15 minutes, or by itself up to 5 times while you are away. In one test on Opus 5.6 with 58k tokens, a warm-up cost $0.012, and loading the chat had cost $0.46.

**Says when a fresh chat is cheaper.** At a natural break it tells you what each step rereads, with Compact and Start fresh next to it.

![A long chat, and a limit that would run out early](pictures/long-chat.png)

**Waiting agents keep their cache.** Agents only get a 5-minute cache. When a big agent runs a slow command, Gearbox moves the command to the background in time. The command keeps running and the agent waits for it.

**An honest receipt.** `/gearbox receipt`, or a click on the context ring: what this chat, today and the last 7 days cost, split by part, and how fast your limits fill. It counts a cold start as avoided only when you really came back after the hour. The picture shows sample figures.

<img src="pictures/receipt.png" alt="The receipt, with sample figures" width="720">

## Pixel Track

**Bars that draw themselves.** They follow the task list Claude already keeps, so they need no extra tool calls. Agents stand beside the bar.

![Stuck alarm and a finished bar](pictures/pixel-track-bar.png)

- **Stuck alarm:** the same command fails 3 times the same way, and the bar says so, with a ready message for your prompt box. Nothing is sent for you.
- **Checked or not:** a finished bar says whether a test or build ran after the last changed file, how long it took, and which step was slowest.
- **All chats:** `/all-chats` shows every open chat, with the ones that need you on top.
- **Call me:** a notification when a task of over 2 minutes ends while you look elsewhere.

![All open chats, the ones that need you first](pictures/board.png)

## Does it save anything?

It depends on how you work, so look at the receipt instead of a promise.

- **Effort alone saved nothing measurable** in a small test: 11 runs with and 11 without, on a Medium baseline, all answers right both ways.
- **Long chats and cold caches are where the money goes.** In the author's own 12 days of heavy use, chats over 400k tokens were about 30% of the cost.

Figures are at API prices. How they count towards a subscription limit is not published.

## What leaves your computer

- The judge, warm-ups and summaries go to Claude through your own login.
- If you add a key for Jev, a second judge, your message and a little of the chat also go to TypeSafe. Without a key, nothing does.
- Pixel Track asks GitHub for a new version every 6 hours. You can switch this off in its settings.
- Receipts and the board stay on your computer.

## Good to know

- Needs a recent Claude Code with mods (2.1.295 or newer).
- The All chats board needs macOS and `jq`, which newer macOS versions include.
- Tests: run `claude plugin test gearbox` and `claude plugin test pixel-track`. Some tests from the original are parked, and the test file says why.

## Credits

Gearbox is based on [effortless](https://github.com/HeyCubit/effortless) by HeyCubit. Pixel Track is based on [plan-progress](https://github.com/zycck/claude-mods) by Kirill Serditov. Both are MIT, and their licences are kept in each folder. The new design and the features above that the originals do not have are by Sumit Kumar, built with Claude.

MIT licence.
