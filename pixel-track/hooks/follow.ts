// The bar that needs no call: it follows the task list Claude keeps anyway (TodoWrite, TaskCreate and TaskUpdate, or the
// desktop app's own plan under the message). Plain values in, plain values out: no $ here.
import type { Followed, FollowedItem, Plan, PlanStep } from '../types'

/** The followed list's bar. A bar's id from the model never holds a ':', so none can take it. */
export const LIST = 'list:auto'
const APP_PLAN = 'mcp__ccd_turn__update_plan'
const APP_END = 'mcp__ccd_turn__wrap_up'
export const LIST_TOOLS: ReadonlySet<string> = new Set(['TodoWrite', 'TaskCreate', 'TaskUpdate', APP_PLAN, APP_END])
/** The tools that make a list; the app's closing call alone makes none. */
export const makesLists = (name: string) => name !== APP_END && LIST_TOOLS.has(name)

type Raw = Record<string, unknown>
const isRaw = (v: unknown): v is Raw => typeof v === 'object' && v !== null && !Array.isArray(v)
const rows = (v: unknown): Raw[] => (Array.isArray(v) ? v.filter(isRaw) : [])
const text = (v: unknown, max = 120) => (typeof v === 'string' ? v.replace(/[\u0000-\u001F\u007F-\u009F]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max) : '')
const statusOf = (v: unknown): FollowedItem['status'] => (v === 'completed' ? 'done' : v === 'in_progress' ? 'active' : 'pending')
const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase()

const SMALL = new Set(['a', 'an', 'the', 'and', 'or', 'of', 'to', 'for', 'with', 'in', 'on', 'at', 'by', 'from', 'into', 'your', 'my', 'its', 'so', 'that', 'this', 'is', 'are', 'really', 'if', 'how', 'what', 'where', 'then'])
const SAYS = /(?:^|\s)(?:I['’]m going to|I am going to|I['’]m|I am|I['’]ll|I will|let me|we['’]ll|we['’]re)\s+(?:(?:now|also|just|first|then)\s+)*/i
/** A bar's name out of the sentence the app shows over its plan: "I'm redesigning the settings panel, so it…" → "Redesigning the settings panel". */
export function nameOf(intro: string): string {
  const said = intro.split(/(?<=[.!?])\s+/)
  const sentence = said.find(s => SAYS.test(s)) ?? said[0] ?? ''
  const at = SAYS.exec(sentence)
  const rest = at ? sentence.slice(at.index + at[0].length) : sentence
  const clause = rest.split(/[,;:.!?(]|\s(?:so|while|because|and then|then|and)\s/)[0] ?? ''
  const words = clause.trim().split(' ').slice(0, 5)
  while (words.length > 1 && SMALL.has((words.at(-1) ?? '').toLowerCase())) words.pop()
  const name = words.join(' ')
  return name.charAt(0).toUpperCase() + name.slice(1)
}

const isOver = (l: Followed) => l.items.every(i => i.status === 'done')
/** Whether a new list goes on with the one before: it was still open and they share a step. */
const goesOn = (was: Followed | null, items: readonly FollowedItem[]) => !!was && !isOver(was) && items.some(i => was.items.some(w => same(w.title, i.title)))

/** The list after one of Claude's calls, or null when the call says nothing about it. `result` is the tool's own record. */
export function follow(was: Followed | null, tool: string, input: unknown, result?: unknown): Followed | null {
  if (!isRaw(input)) return null
  if (tool === 'TodoWrite') {
    const items = rows(input.todos).map((t, i): FollowedItem => ({ key: String(i + 1), title: text(t.content) || 'Step', status: statusOf(t.status) }))
    if (items.length === 0) return null
    const isSame = goesOn(was, items) || (!!was && items.every(i => i.status === 'done') && items.some(i => was.items.some(w => same(w.title, i.title))))
    return { title: 'Tasks', items, run: (was?.run ?? 0) + (isSame ? 0 : 1), ask: null }
  }
  if (tool === 'TaskCreate') {
    const task = isRaw(result) && isRaw(result.task) ? result.task : null
    const key = text(task?.id, 40)
    if (!key) return null
    const made: FollowedItem = { key, title: text(input.subject) || 'Step', status: 'pending' }
    // a task added to a list that is finished starts the next one
    if (!was || isOver(was)) return { title: 'Tasks', items: [made], run: (was?.run ?? 0) + 1, ask: null }
    return was.items.some(i => i.key === key) ? null : { ...was, items: [...was.items, made] }
  }
  if (tool === 'TaskUpdate') {
    const key = text(input.taskId, 40)
    if (!was?.items.some(i => i.key === key)) return null
    if (isRaw(result) && result.success === false) return null
    if (input.status === 'deleted') return { ...was, items: was.items.filter(i => i.key !== key) }
    const title = text(input.subject)
    if (!title && typeof input.status !== 'string') return null
    return { ...was, items: was.items.map(i => (i.key === key ? { ...i, ...(title ? { title } : {}), ...(typeof input.status === 'string' ? { status: statusOf(input.status) } : {}) } : i)) }
  }
  if (tool === APP_PLAN) {
    const sent = rows(input.items).map((t, i): FollowedItem => ({ key: String(i + 1), title: text(t.content) || 'Step', status: statusOf(t.status) }))
    let now = was
    if (sent.length > 0) {
      const isSame = goesOn(was, sent)
      now = { title: nameOf(text(input.intro, 300)) || (isSame && was ? was.title : 'Tasks'), items: sent, run: (was?.run ?? 0) + (isSame ? 0 : 1), ask: null }
    }
    if (!now) return null
    const items = now.items.map(i => ({ ...i }))
    const open = (i: number) => items[i]?.status === 'pending'
    // the ops count from 1
    for (const n of Array.isArray(input.done) ? input.done : []) {
      const item = items[Number(n) - 1]
      if (item) item.status = 'done'
    }
    if (input.advance === true) {
      const at = items.findIndex(i => i.status === 'active')
      if (items[at]) items[at]!.status = 'done'
      const after = items.findIndex((_, i) => i > at && open(i))
      const to = after >= 0 ? after : items.findIndex((_, i) => open(i))
      if (items[to]) items[to]!.status = 'active'
    }
    const start = items[Number(input.start) - 1]
    if (start) for (const i of items) if (i === start) i.status = 'active'; else if (i.status === 'active') i.status = 'pending'
    return { ...now, items, ask: null }
  }
  // the app's closing call checks the list off; with a question in it, the chat now waits for the person
  if (tool === APP_END && was) return { ...was, items: was.items.map(i => ({ ...i, status: 'done' as const })), ask: text(input.ask, 160) || null }
  return null
}

/** The list a bar shows, for a chat opened again: the list itself went with the process, its bar was kept. */
export const listOf = (p: Plan | undefined): Followed | null =>
  p ? { title: p.title, run: 0, ask: null, items: p.stages.flatMap(s => s.steps).map((s, i) => ({ key: String(i + 1), title: s.title, status: s.status === 'done' || s.status === 'skipped' ? 'done' : s.status === 'active' ? 'active' : 'pending' })) } : null

/** The bar for a list. One that goes on keeps its clock and when each step was finished. */
export function barOf(list: Followed, prev: Plan | null, now: number): Plan {
  const isSame = prev !== null && (prev.run ?? 0) === list.run
  const was = isSame ? prev.stages.flatMap(s => s.steps) : []
  const isAllDone = list.items.length > 0 && list.items.every(i => i.status === 'done')
  const current = list.items.find(i => i.status === 'active') ?? list.items.find(i => i.status === 'pending')
  const steps = list.items.map((i): PlanStep => {
    const before = was.find(s => same(s.title, i.title))
    if (i.status === 'done') return { title: i.title, status: 'done', substeps: [], doneAt: before?.doneAt ?? now }
    return { title: i.title, status: i === current ? 'active' : 'pending', substeps: [] }
  })
  const state = list.ask ? 'needs_input' : isAllDone ? 'done' : 'running'
  return {
    id: LIST, title: list.title, kind: 'todo', run: list.run, state, note: list.ask,
    // a flat list takes its title as its one stage's name (see say in looks.tsx)
    stages: [{ name: list.title, steps }],
    startedAt: isSame ? prev.startedAt : now,
    endedAt: isAllDone ? ((isSame ? prev.endedAt : null) ?? now) : null,
  }
}
