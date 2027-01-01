// When work goes in circles: the same command or edit failing the same way again and again, or one step taking far longer
// than steps usually take. Plain values only: no $ here.
import type { Stuck } from '../types'

export const FAILS = 3
const MIN = 60_000
type Raw = Record<string, unknown>
const str = (v: unknown) => (typeof v === 'string' ? v : '')

/** The command without what does not change what it does: the folder it runs in, its error stream, a tail at the end. */
export const coreOf = (command: string) =>
  command
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^cd [^&;|]+(?:&&|;) ?/, '')
    .replace(/( 2>&1| 2>\/dev\/null| \|& ?cat| \| (?:tail|head)(?: -[\w= ]+)?)+$/g, '')
    .trim()

/** What is being tried, or null for a call that says nothing about being stuck. */
export function tryOf(tool: string, input: unknown): { key: string; name: string; isEdit: boolean } | null {
  const e = (input ?? {}) as Raw
  if (tool === 'Bash' || tool === 'PowerShell') {
    const core = coreOf(str(e.command))
    if (!core) return null
    const last = core.split(/&&|;|\|/).map(s => s.trim()).filter(Boolean)[0] ?? core
    const name = last.split(' ').filter(w => !/^\w+=/.test(w)).slice(0, 3).map(w => w.split('/').at(-1)).join(' ')
    return { key: `run ${core}`, name: name.slice(0, 40), isEdit: false }
  }
  const path = str(e.file_path) || str(e.notebook_path)
  if (!path || !['Edit', 'MultiEdit', 'Write', 'NotebookEdit'].includes(tool)) return null
  return { key: `edit ${path}`, name: path.split(/[\\/]/).at(-1) ?? path, isEdit: true }
}

/** A failure's mark: its telling lines without times, addresses and scratch names. Counts stay: "5 failed" then "2 failed" is progress. */
export function markOf(output: string): string {
  const lines = output.split('\n').map(l => l.trim()).filter(Boolean)
  const telling = lines.filter(l => /error|fail|cannot|can't|not found|denied|refused|no such|expected|exception|fatal|undefined/i.test(l))
  return (telling.length > 0 ? telling.slice(0, 4) : lines.slice(-2))
    .join('\n')
    .toLowerCase()
    .replace(/\d+(?:\.\d+)?\s*(?:ms|µs|s|sec|secs|seconds|min|minutes)\b/g, '#')
    .replace(/0x[0-9a-f]+|\b[0-9a-f]{8,}\b|\d{4}-\d\d-\d\dt?|\d\d?:\d\d(?::\d\d)?(?:\.\d+)?/g, '#')
    .replace(/(?:\/private)?\/(?:tmp|var\/folders)\/\S+/g, '#')
    .slice(0, 400)
}

export type Tries = Map<string, { mark: string; n: number }>
/** Counts a try; answers how often in a row it has failed the same way. Another error is progress and counts from one. */
export function count(tries: Tries, key: string, isFailed: boolean, output: string): number {
  if (!isFailed) return void tries.delete(key) ?? 0
  const mark = markOf(output)
  const was = tries.get(key)
  const n = was?.mark === mark ? was.n + 1 : 1
  tries.delete(key)
  tries.set(key, { mark, n })
  for (const k of tries.keys()) if (tries.size > 60) tries.delete(k)
  return n
}

export const stuckOn = (t: { key: string; name: string; isEdit: boolean }, n: number): Stuck => ({
  key: t.key,
  words: t.isEdit ? `Editing ${t.name} failed ${n} times` : `${t.name} failed ${n} times the same way`,
  action: 'Ask for another way',
  prompt: t.isEdit
    ? `Editing ${t.name} has failed ${n} times. Stop and read the file again first. Then tell me in one line what was wrong, and try it another way.`
    : `"${t.name}" has failed ${n} times with the same error. Stop repeating it. Find the real cause first, tell me in one line what you think it is, then try a different way.`,
})

/** How long a step may be worked on before it counts as stuck: five times the usual one, at least ten minutes; twenty while little is known. */
export function limitOf(times: readonly number[]): { limit: number; usual: number | null } {
  if (times.length < 5) return { limit: 20 * MIN, usual: null }
  const usual = [...times].sort((a, b) => a - b)[times.length >> 1] ?? 0
  return { limit: Math.max(10 * MIN, 5 * usual), usual }
}
const mins = (ms: number) => `${Math.max(1, Math.round(ms / MIN))} min`
export const slowOn = (step: string, worked: number, usual: number | null): Stuck => ({
  key: `step ${step}`,
  words: `"${step}" is taking long: ${mins(worked)}${usual ? `, usually ${mins(usual)}` : ''}`,
  action: 'Ask where it stands',
  prompt: `The step "${step}" has taken ${mins(worked)}${usual ? ` and steps usually take ${mins(usual)}` : ''}. Tell me in two lines where you are and what is in the way. If there is a simpler way, take it.`,
})
