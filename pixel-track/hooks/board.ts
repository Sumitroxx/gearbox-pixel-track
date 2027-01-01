// The All chats panel: what each chat tells the others about its bar, and the rows made of it. Plain values: no $ here.
import type { BoardEntry, BoardRow, Plan, PlanState } from '../types'

export const BOARD = 'board:'
/** A chat's bar for the others: the one that waits, else one at work, else the last to finish. Null with no bar. */
export function entryOf(bars: readonly Plan[], asks: string | null, now: number): BoardEntry | null {
  const rank: PlanState[] = ['needs_input', 'error', 'running', 'done']
  const p = [...bars].reverse().sort((a, b) => rank.indexOf(a.state) - rank.indexOf(b.state))[0]
  if (!p) return null
  const steps = p.stages.flatMap(s => s.steps)
  const done = steps.filter(s => s.status === 'done' || s.status === 'skipped').length
  const step = steps.find(s => s.status === 'error') ?? steps.find(s => s.status === 'active') ?? steps.find(s => s.status === 'pending')
  const isAsked = asks !== null && p.state !== 'done'
  return { title: p.title, state: isAsked ? 'needs_input' : p.state, done: p.state === 'done' ? steps.length : done, total: steps.length, step: step?.title ?? '', note: isAsked ? asks : p.note, at: p.state === 'done' ? (p.endedAt ?? now) : now, startedAt: p.startedAt }
}
/** What makes an entry worth writing again: the time alone does not. */
export const signOf = (e: BoardEntry | null) => (e ? JSON.stringify([e.title, e.state, e.done, e.total, e.step, e.note]) : '')

type Raw = Record<string, unknown>
const isRaw = (v: unknown): v is Raw => typeof v === 'object' && v !== null && !Array.isArray(v)
const STATES: readonly string[] = ['running', 'needs_input', 'error', 'done']
/** An entry as the store hands it back, or null for one written by hand or cut short. */
export function readEntry(v: unknown): BoardEntry | null {
  if (!isRaw(v) || typeof v.title !== 'string' || !STATES.includes(String(v.state)) || !Number.isFinite(v.at)) return null
  const n = (x: unknown) => (typeof x === 'number' && Number.isFinite(x) ? x : 0)
  return { title: v.title, state: v.state as PlanState, done: n(v.done), total: n(v.total), step: typeof v.step === 'string' ? v.step : '', note: typeof v.note === 'string' ? v.note : null, at: n(v.at), startedAt: n(v.startedAt) }
}

type Open = { pid: number; id: string; name: string; cwd: string; isBusy: boolean }
type App = { id: string; link: string; title: string; app: string; waits: boolean; asks: boolean; at: number; seen: number }
const lines = <T>(text: string | undefined): T[] => {
  const v: unknown = JSON.parse(text || '[]')
  return Array.isArray(v) ? (v as T[]) : []
}
/** The rows: open chats with a bar, at work or waiting. What waits comes first, the newest on top; then work, then what is done. */
export function rowsOf(stdout: string, entries: ReadonlyMap<string, BoardEntry>, here: string): { rows: BoardRow[]; open: Set<string> } {
  const [one, two, three] = stdout.trim().split('\n')
  const live = new Set(lines<number>(two))
  const open = lines<Open>(one).filter(o => live.has(o.pid))
  const apps = lines<App>(three)
  const home = apps.find(a => a.id === here)?.app
  const rows = open.flatMap((o): BoardRow[] => {
    const app = apps.filter(a => a.id === o.id).sort((a, b) => Number(b.app === home) - Number(a.app === home) || b.at - a.at)[0]
    const e = entries.get(o.id)
    // as the app marks its own rows: a chat that stopped on something waits until it has been looked at; a question stays
    const waits = !o.isBusy && !!app?.waits && (app.asks || app.seen <= app.at)
    if (!e && !waits && !o.isBusy) return []
    // a bar left open in a chat that rests says nothing true about work
    const state: PlanState = e?.state === 'done' && !waits ? 'done' : waits || (e?.state === 'needs_input' && !(o.isBusy && e.note === null)) ? 'needs_input' : e?.state === 'error' ? 'error' : o.isBusy ? 'running' : 'done'
    const isRest = state === 'done' && e !== undefined && e.state !== 'done'
    if (isRest && o.id !== here) return []
    return [{
      ...(e ?? { title: '', done: 0, total: 0, step: '', note: null, at: app?.at ?? 0, startedAt: 0 }), state,
      id: o.id, name: app?.title || o.name || o.cwd || 'Chat', hasBar: e !== undefined && e.total > 0, isHere: o.id === here,
      // the app opens its own chats alone: one of another account's app has no link here
      link: app && (home === undefined || app.app === home) ? app.link : null,
    }]
  })
  const rank: PlanState[] = ['needs_input', 'error', 'running', 'done']
  return { rows: rows.sort((a, b) => rank.indexOf(a.state) - rank.indexOf(b.state) || b.at - a.at), open: new Set(open.map(o => o.id)) }
}
/** Without the session files (another system): the entries alone, a day back. */
export const rowsAlone = (entries: ReadonlyMap<string, BoardEntry>, here: string, now: number): BoardRow[] =>
  [...entries].filter(([, e]) => now - e.at < 86_400_000).map(([id, e]): BoardRow => ({ ...e, id, name: e.title, link: null, isHere: id === here, hasBar: e.total > 0 })).sort((a, b) => Number(b.state === 'needs_input') - Number(a.state === 'needs_input') || b.at - a.at)

export const ago = (ms: number) => {
  const min = Math.floor(ms / 60_000)
  return min < 1 ? 'now' : min < 60 ? `${min}m` : min < 1440 ? `${Math.floor(min / 60)}h` : `${Math.floor(min / 1440)}d`
}
