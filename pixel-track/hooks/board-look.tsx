// How the All chats panel looks: a line a chat, its bar in small beside what it is about. Drawn from plain rows: no $ here.
import { ago } from './board'
import { clusters, esc } from './register'
import type { BoardRow, PlanState } from '../types'

const UI = "system-ui,-apple-system,'Segoe UI',sans-serif"
const FILL: Record<PlanState, string> = { running: '#7A5AE0', needs_input: '#B45F00', error: '#D1343C', done: '#14833B' }
const GLOW: Record<PlanState, string> = { running: '#A994FF', needs_input: '#FFB340', error: '#FF7B7B', done: '#4FD27F' }
const SAYS: Record<PlanState, string> = { running: 'Working', needs_input: 'Needs you', error: 'Stopped', done: 'Done' }
const W = 112
const H = 14

/** A bar in small: the pixel grid up to where it stands, and the count. */
export function trackOf(r: Pick<BoardRow, 'state' | 'done' | 'total'>): string {
  const reach = r.total > 0 ? Math.max(8, Math.round((Math.min(r.done, r.total) / r.total) * W)) : 0
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><style>.d{fill:${GLOW[r.state]}}@media (prefers-color-scheme:light){.d{fill:${FILL[r.state]}}}</style>` +
    `<defs><clipPath id="c"><rect width="${W}" height="${H}" rx="7"/></clipPath><pattern id="p" width="3" height="3" y="1" patternUnits="userSpaceOnUse"><rect width="2" height="2" class="d"/></pattern>` +
    `<linearGradient id="f"><stop offset="0" stop-color="#fff" stop-opacity=".35"/><stop offset="1" stop-color="#fff"/></linearGradient><mask id="m"><rect width="${reach}" height="${H}" fill="url(#f)"/></mask></defs>` +
    `<g clip-path="url(#c)"><rect width="${W}" height="${H}" fill="#808080" fill-opacity=".18"/><rect width="${reach}" height="${H}" fill="${FILL[r.state]}" fill-opacity=".28"/><rect width="${reach}" height="${H}" fill="url(#p)" mask="url(#m)"/></g></svg>`
}
/** The state as a small solid capsule, for the chats that want something; the others say it in quiet words. */
const capsule = (words: string, state: PlanState) => {
  const w = Math.round(clusters(words).length * 6.3 + 16)
  return { w, source: `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="18" viewBox="0 0 ${w} 18"><rect width="${w}" height="18" rx="9" fill="${FILL[state]}"/><text x="${w / 2}" y="13" text-anchor="middle" style="font:600 11px ${UI}" fill="#fff">${esc(words)}</text></svg>` }
}

/** A press as tall as a bar, readable on dark and light. */
export const actionChip = (words: string) => {
  const w = Math.round(clusters(words).length * 6.7 + 22)
  return { w, source: `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="22" viewBox="0 0 ${w} 22"><style>.b{fill:#F5F5F7;fill-opacity:.14}.t{fill:#F5F5F7;font:600 12px ${UI}}@media (prefers-color-scheme:light){.b{fill:#1D1D1F;fill-opacity:.09}.t{fill:#1D1D1F}}</style><rect width="${w}" height="22" rx="11" class="b"/><text x="${w / 2}" y="15.2" text-anchor="middle" class="t">${esc(words)}</text></svg>` }
}

/** What a chat is about, in one line: its question, the step at hand, or how it ended. */
export const aboutOf = (r: BoardRow) =>
  r.state === 'needs_input' ? (r.note ?? 'Waits for your answer') : r.state === 'error' ? [r.step, r.note].filter(Boolean).join(': ') : r.state === 'done' ? r.title : r.step || r.title || 'At work'

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function boardTree(o: { ui: any; rows: readonly BoardRow[] | null; error: string; now: number; columns: number; open: (r: BoardRow) => unknown }) {
  const { Box, Button, Text } = o.ui
  const Svg = 'Svg' in o.ui ? o.ui.Svg : null
  if (o.error) return <Text color="error" wrap="wrap">{`The chats could not be read: ${o.error}`}</Text>
  if (!o.rows) return <Text dimColor>Reading your chats…</Text>
  const need = o.rows.filter(r => r.state === 'needs_input' || r.state === 'error').length
  const busy = o.rows.filter(r => r.state === 'running').length
  return (
    <Box key="chats" flexDirection="column" paddingX={1} paddingY={0.5} gap={0.75}>
      <Text bold>{need > 0 ? `${need} ${need === 1 ? 'chat needs' : 'chats need'} you` : busy > 0 ? 'Nothing needs you' : 'All quiet'}{busy > 0 ? <Text dimColor>{` · ${busy} working`}</Text> : null}</Text>
      {o.rows.map(r => {
        const isLoud = r.state === 'needs_input' || r.state === 'error'
        const badge = capsule(SAYS[r.state], r.state)
        return (
          <Button key={`chat-${r.id}`} plain label={`${r.name}: ${SAYS[r.state]}`} onPress={() => void o.open(r)}>
            <Box key={`row-${r.id}`} flexDirection="column" width="100%" gap={0.25} paddingX={0.8} paddingY={0.25} backgroundColor="userMessageBackground" borderStyle="round" borderColor="userMessageBackground" {...(r.isHere ? {} : { hover: { backgroundColor: 'userMessageBackgroundHover' } })}>
              <Box flexDirection="row" alignItems="center" gap={1}>
                <Box flexGrow={1} flexShrink={1} minWidth={0}>
                  <Text bold={isLoud} wrap="truncate-end">{r.name}</Text>
                </Box>
                {r.isHere ? <Text dimColor size="footnote">this chat</Text> : null}
                {isLoud && Svg ? <Svg source={badge.source} alt={SAYS[r.state]} width={badge.w} height={18} /> : <Text dimColor size="footnote">{r.state === 'done' && r.at > 0 && o.now - r.at >= 60_000 ? `Done ${ago(o.now - r.at)} ago` : SAYS[r.state]}</Text>}
              </Box>
              <Box flexDirection="row" alignItems="center" gap={1}>
                {Svg && r.hasBar ? <Svg source={trackOf(r)} alt={`${r.done} of ${r.total}`} width={W} height={H} /> : null}
                {r.hasBar ? <Box flexShrink={0}><Text dimColor size="footnote" tabular>{`${r.done}/${r.total}`}</Text></Box> : null}
                <Box flexGrow={1} flexShrink={1} minWidth={0}>
                  <Text dimColor={!isLoud} size="footnote" wrap="truncate-end">{aboutOf(r)}</Text>
                </Box>
              </Box>
            </Box>
          </Button>
        )
      })}
      {o.rows.length === 0 ? <Text dimColor wrap="wrap">Chats at work, or waiting for you, show here.</Text> : null}
    </Box>
  )
}
