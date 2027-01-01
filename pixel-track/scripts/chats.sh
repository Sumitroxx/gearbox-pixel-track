#!/bin/sh
# Prints three lines of JSON for the All chats panel: the chats that are open on this computer (from their session
# files), which of their processes still live, and the names the desktop app gives them. Reads only.
jq=$(command -v jq || echo /usr/bin/jq)
dir="${CHATS_SESSIONS:-$HOME/.claude/sessions}"
apps="${CHATS_APPS:-$HOME/Library/Application Support}"
set -- "$dir"/*.json
[ -f "$1" ] || { printf '[]\n[]\n[]\n'; exit 0; }
open=$("$jq" -nc '[inputs | select(.sessionId and .kind == "interactive") | {pid, id: .sessionId, name: (.name // ""), cwd: ((.cwd // "") | split("/") | last), isBusy: (.status == "busy")}]' "$@") || exit 1
printf '%s\n' "$open"
pids=$(printf '%s' "$open" | "$jq" -r 'map(.pid) | join(",")')
ps -o pid= -p "${pids:-0}" 2>/dev/null | "$jq" -sc '.'
ids=$(printf '%s' "$open" | "$jq" -c 'map(.id)')
set -- "$apps"/Claude*/claude-code-sessions/*/*/local_*.json
[ -f "$1" ] || { echo '[]'; exit 0; }
"$jq" -nc --argjson ids "$ids" '[inputs | select(.isArchived != true and ((.cliSessionId // "") as $c | $ids | index($c))) | {
  id: .cliSessionId, link: .sessionId, title: (.title // ""), app: (input_filename | split("/claude-code-sessions/") | first),
  waits: (.postTurnSummary.status_category == "blocked"), asks: (.postTurnSummary.asks_user == true), at: (.lastActivityAt // 0), seen: (.lastFocusedAt // 0)}]' "$@"
