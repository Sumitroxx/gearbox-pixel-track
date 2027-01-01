import type { EngineInterface } from 'claude-code'

// What the chat costs, counted from what every reply reports, and three things that come of it: agents that do not lose
// their cache while they wait on a slow command, a word when the chat has grown dear, and when a limit would run out.
// Nothing here calls a model. What was not measured is not claimed.

// --- Settings --------------------------------------------------------------------------------------------------------

export const FRESH_STEPS = ['off', '200', '300', '400', '500'] as const
export type SaverConfig = {
  /** Agents get their answer before their 5-minute cache runs out. */
  waitGuard: 'on' | 'off'
  /** The band that says what a step costs now comes from this many thousand tokens on. */
  freshStart: (typeof FRESH_STEPS)[number]
  /** Counting what the chats cost. */
  receipt: 'on' | 'off'
  /** When a limit would be full at this pace. */
  forecast: 'on' | 'off'
}
export const SAVER_DEFAULTS: SaverConfig = { waitGuard: 'on', freshStart: '300', receipt: 'on', forecast: 'on' }
export const SAVER_FIELDS = { waitGuard: 'waitGuard', freshStart: 'freshStart', receipt: 'receipt', forecast: 'forecast' } as const
export function readSaver(o: Record<string, unknown>): SaverConfig {
  const off = (v: unknown) => (String(v ?? '').trim() === 'off' ? 'off' : 'on')
  return { waitGuard: off(o.waitGuard), receipt: off(o.receipt), forecast: off(o.forecast), freshStart: FRESH_STEPS.find(s => s === String(o.freshStart ?? '').trim()) ?? SAVER_DEFAULTS.freshStart }
}
export const saverRaw = (c: SaverConfig): SaverConfig => ({ waitGuard: c.waitGuard, freshStart: c.freshStart, receipt: c.receipt, forecast: c.forecast })

// --- Prices ----------------------------------------------------------------------------------------------------------

export type Usage = {
  input_tokens?: number | null
  output_tokens?: number | null
  cache_read_input_tokens?: number | null
  cache_creation_input_tokens?: number | null
  cache_creation?: { ephemeral_1h_input_tokens?: number | null; ephemeral_5m_input_tokens?: number | null } | null
  ephemeral_1h_input_tokens?: number | null
  ephemeral_5m_input_tokens?: number | null
}
type Ttl = '5m' | '1h'
const TTL_MS = { '5m': 5 * 60_000, '1h': 60 * 60_000 } as const

/** Dollars a million input tokens, and a reread's share of it. Checked 1 Jan 2027 against what Claude Code itself reports
 * for Opus 5.6 and Haiku 5.5. A model that is not here is counted in tokens and never priced. */
export function priceOf(model: string, context: number): { input: number; read: number } | null {
  const m = /(opus|sonnet|haiku)-(\d+)-(\d{1,2})(?!\d)/.exec(model)
  if (!m || Number(m[2]) !== 5 || Number(m[3]) < 5) return null
  if (m[1] === 'opus') return { input: 4, read: 0.05 }
  if (m[1] === 'sonnet') return { input: 2, read: 0.05 }
  return { input: context > 100_000 ? 0.5 : 0.1, read: 0.1 }
}
const WRITE = { '5m': 1.25, '1h': 2 } as const

/** A reply's tokens by kind. `ttl` is the cache lifetime to go by where the reply does not say. */
export function partsOf(u: Usage, ttl: Ttl) {
  const n = (v: number | null | undefined) => v ?? 0
  const write = n(u.cache_creation_input_tokens)
  const h1 = n(u.cache_creation?.ephemeral_1h_input_tokens ?? u.ephemeral_1h_input_tokens)
  const m5 = n(u.cache_creation?.ephemeral_5m_input_tokens ?? u.ephemeral_5m_input_tokens)
  const rest = Math.max(0, write - h1 - m5)
  return { input: n(u.input_tokens), out: n(u.output_tokens), read: n(u.cache_read_input_tokens), write, h1: h1 + (ttl === '1h' ? rest : 0), m5: m5 + (ttl === '5m' ? rest : 0) }
}
/** What a reply costs in dollars at API prices, or null for a model whose price is not known here. */
export function dollars(model: string, u: Usage, ttl: Ttl): number | null {
  const t = partsOf(u, ttl)
  const p = priceOf(model, t.input + t.read + t.write)
  return p && ((t.input + t.h1 * WRITE['1h'] + t.m5 * WRITE['5m'] + t.read * p.read + t.out * 5) * p.input) / 1e6
}

// --- The receipt -----------------------------------------------------------------------------------------------------

export type Part = 'main' | 'agents' | 'judge' | 'warm'
export const PARTS: readonly Part[] = ['main', 'agents', 'judge', 'warm']
export type Bit = { n: number; usd: number; input: number; out: number; read: number; write: number; /** replies of a model with no known price */ unpriced: number }
/** One chat on one day. Each chat writes only its own, so two open chats never write over each other. */
export type Receipt = {
  v: 1
  day: string
  chat: string
  at: number
  parts: Record<Part, Bit>
  /** The chat had gone cold and a message wrote it all anew: how often, and what that cost over rereading it. */
  cold: { n: number; usd: number }
  /** A message came after the old hour was over and still found the cache, since a warm-up had gone out: how often, and
   * what writing it anew would have cost over rereading it. */
  avoided: { n: number; usd: number }
  /** Agents' commands answered before their cache ran out, and how often the next step did find the cache. */
  waits: { n: number; held: number }
  /** The chat's last own request: what the two counts above go by. Kept so that a reload knows it. */
  mark?: { at: number; ttl: Ttl; context: number; isWarmed: boolean }
  /** The context of this chat's first request: what a fresh chat starts with. */
  start?: number
}
const bit = (): Bit => ({ n: 0, usd: 0, input: 0, out: 0, read: 0, write: 0, unpriced: 0 })
export const dayOf = (at: number) => { const d = new Date(at); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }
const KEY = 'receipt:'
const keyOf = (day: string, chat: string) => `${KEY}${day}:${chat}`
const blank = (day: string, chat: string): Receipt => ({ v: 1, day, chat, at: 0, parts: { main: bit(), agents: bit(), judge: bit(), warm: bit() }, cold: { n: 0, usd: 0 }, avoided: { n: 0, usd: 0 }, waits: { n: 0, held: 0 } })
const isReceipt = (r: unknown): r is Receipt => Boolean(r) && (r as Receipt).v === 1 && Boolean((r as Receipt).parts)
const KEEP_DAYS = 60

let mine: Receipt | null = null
let opening: Promise<Receipt> | null = null
let isDirty = false
/** What a fresh chat starts with, from this chat or the newest one that saw its own start. */
let freshBase: number | null = null
export const freshStartTokens = () => freshBase

/** This chat's receipt for today, opened once. */
async function open($: EngineInterface): Promise<Receipt> {
  const day = dayOf(await $.clock.now())
  // A /clear goes on under a new id: that is a new chat.
  const chat = String(await $.session.id().catch(() => '')).slice(0, 8) || (mine?.chat ?? 'chat')
  if (mine && mine.day === day && mine.chat === chat) return mine
  if (opening) return opening
  opening = (async () => {
    const before = mine
    if (before && isDirty) await $.store.set(keyOf(before.day, before.chat), before).catch(() => undefined)
    const held = await $.store.get(keyOf(day, chat)).catch(() => null)
    const next = isReceipt(held) ? (structuredCopy(held)) : blank(day, chat)
    const keys = ((await $.store.keys().catch(() => [])) as string[]).filter(k => k.startsWith(KEY)).sort()
    if (!next.mark) {
      const last = before?.chat === chat ? before : (await $.store.get(keys.filter(k => k.endsWith(`:${chat}`)).pop() ?? `${KEY}none`).catch(() => null))
      if (isReceipt(last)) { next.mark = last.mark; next.start = next.start ?? last.start }
    }
    for (const k of keys.slice(-12).reverse()) {
      if (freshBase !== null || next.start) break
      const r = await $.store.get(k).catch(() => null)
      if (isReceipt(r) && r.start) freshBase = r.start
    }
    if (next.start) freshBase = next.start
    const oldest = dayOf((await $.clock.now()) - KEEP_DAYS * 86_400_000)
    for (const k of keys) if (k.slice(KEY.length, KEY.length + 10) < oldest) await $.store.delete(k).catch(() => undefined)
    mine = next
    return next
  })()
  try { return await opening } finally { opening = null }
}
const structuredCopy = (r: Receipt): Receipt => JSON.parse(JSON.stringify(r)) as Receipt

/** Writes this chat's receipt if it has changed. Called at a turn's end and by the session's timer. */
export async function saveReceipt($: EngineInterface) {
  if (!mine || !isDirty) return
  isDirty = false
  await $.store.set(keyOf(mine.day, mine.chat), structuredCopy(mine)).catch(() => { isDirty = true })
}

/** Counts one reply under its part. */
export async function spend($: EngineInterface, c: SaverConfig, part: Part, model: string, usage: Usage | null | undefined) {
  if (c.receipt === 'off' || !usage) return
  const ttl: Ttl = part === 'agents' ? '5m' : '1h'
  const t = partsOf(usage, ttl)
  const usd = dollars(model, usage, ttl)
  const r = await open($)
  const b = r.parts[part]
  b.n++
  b.input += t.input
  b.out += t.out
  b.read += t.read
  b.write += t.write
  if (usd === null) b.unpriced++
  else b.usd += usd
  r.at = await $.clock.now()
  isDirty = true
}

let startAsked = ''
/** Whether the chat begins with the request about to go out: nothing was answered in it before. Asked once a chat. */
export async function isFresh($: EngineInterface, c: SaverConfig): Promise<boolean> {
  if (c.receipt === 'off') return false
  const r = await open($)
  if (r.start || startAsked === r.chat) return false
  startAsked = r.chat
  const said = await $.session.messages().catch(() => null)
  return said !== null && !said.some(m => m.role === 'assistant')
}

/** The chat's own request was answered: counts it, and says whether it found the cache after a pause. `sentAt` is when it
 * went out, `isFirst` whether the chat began with it. */
export async function spendMain($: EngineInterface, c: SaverConfig, model: string, usage: Usage | null | undefined, sentAt: number, isFirst: boolean) {
  if (c.receipt === 'off' || !usage) return
  await spend($, c, 'main', model, usage)
  const r = await open($)
  const t = partsOf(usage, '1h')
  const context = t.input + t.read + t.write
  const was = r.mark
  const p = priceOf(model, context)
  if (was && sentAt - was.at > TTL_MS[was.ttl]) {
    // Only what was there before counts: the new message is written either way.
    const extra = (tokens: number) => (p ? (Math.min(tokens, was.context) * (WRITE[was.ttl] - p.read) * p.input) / 1e6 : 0)
    if (was.isWarmed && t.read > t.write) {
      r.avoided.n++
      r.avoided.usd += extra(t.read)
    } else if (t.write > t.read && t.write > 20_000) {
      r.cold.n++
      r.cold.usd += extra(t.write)
    }
  }
  r.mark = { at: sentAt, ttl: t.m5 > 0 && t.h1 === 0 && was?.ttl !== '1h' ? '5m' : '1h', context, isWarmed: false }
  if (isFirst && context > 0) {
    r.start = context
    freshBase = context
  }
  isDirty = true
}

/** A warm-up got its answer. */
export async function spendWarm($: EngineInterface, c: SaverConfig, model: string, usage: Usage | null | undefined) {
  if (c.receipt === 'off' || !usage) return
  await spend($, c, 'warm', model, usage)
  const r = await open($)
  if (r.mark) r.mark.isWarmed = true
  isDirty = true
}

export type Sum = { usd: number; parts: Record<Part, Bit>; cold: { n: number; usd: number }; avoided: { n: number; usd: number }; waits: { n: number; held: number }; chats: number }
export function sumOf(list: readonly Receipt[]): Sum {
  const s: Sum = { usd: 0, parts: { main: bit(), agents: bit(), judge: bit(), warm: bit() }, cold: { n: 0, usd: 0 }, avoided: { n: 0, usd: 0 }, waits: { n: 0, held: 0 }, chats: new Set(list.map(r => r.chat)).size }
  for (const r of list) {
    for (const p of PARTS) {
      const to = s.parts[p]
      const from = r.parts[p] ?? bit()
      for (const k of Object.keys(to) as (keyof Bit)[]) to[k] += from[k] ?? 0
      s.usd += from.usd ?? 0
    }
    s.cold.n += r.cold.n; s.cold.usd += r.cold.usd
    s.avoided.n += r.avoided.n; s.avoided.usd += r.avoided.usd
    s.waits.n += r.waits.n; s.waits.held += r.waits.held
  }
  return s
}

export type ReceiptView = { chat: Sum; today: Sum; week: Sum; days: { day: string; usd: number }[] }
/** This chat, today and the last seven days, over every chat on this computer. */
export async function readReceipts($: EngineInterface): Promise<ReceiptView> {
  const now = await $.clock.now()
  const me = await open($)
  await saveReceipt($)
  const days = Array.from({ length: 7 }, (_, i) => dayOf(now - (6 - i) * 86_400_000))
  const keys = ((await $.store.keys().catch(() => [])) as string[]).filter(k => k.startsWith(KEY))
  const all: Receipt[] = []
  for (const k of keys) {
    if (!days.includes(k.slice(KEY.length, KEY.length + 10)) && !k.endsWith(`:${me.chat}`)) continue
    const r = k === keyOf(me.day, me.chat) ? me : await $.store.get(k).catch(() => null)
    if (isReceipt(r)) all.push(r)
  }
  if (!all.includes(me)) all.push(me)
  const week = all.filter(r => days.includes(r.day))
  return {
    chat: sumOf(all.filter(r => r.chat === me.chat)),
    today: sumOf(week.filter(r => r.day === days[6])),
    week: sumOf(week),
    days: days.map(day => ({ day, usd: sumOf(week.filter(r => r.day === day)).usd })),
  }
}

/** "$3.20", "$0.04", "under 1 cent". */
export const money = (usd: number) => (usd <= 0 ? '$0' : usd < 0.01 ? 'under 1 cent' : usd < 100 ? `$${usd.toFixed(2)}` : `$${Math.round(usd)}`)
export const PART_NAMES: Record<Part, string> = { main: 'Main chats', agents: 'Agents', judge: 'Judge and summaries', warm: 'Warm-ups' }

/** The receipt in words, for /gearbox receipt. */
export function receiptText(v: ReceiptView, limits: readonly Forecast[], now: number): string {
  const line = (name: string, s: Sum) => `${name}: about ${money(s.usd)} at API prices (${PARTS.filter(p => s.parts[p].n).map(p => `${PART_NAMES[p].toLowerCase()} ${money(s.parts[p].usd)}`).join(', ') || 'nothing yet'})`
  const w = v.week
  const unpriced = PARTS.reduce((n, p) => n + w.parts[p].unpriced, 0)
  return [
    line('This chat', v.chat),
    line('Today, all chats', v.today),
    line('Last 7 days', v.week),
    w.avoided.n ? `Cold starts avoided by warm-ups: ${w.avoided.n}, worth about ${money(w.avoided.usd)}; the warm-ups cost ${money(w.parts.warm.usd)}.` : w.parts.warm.n ? `Warm-ups: ${w.parts.warm.n}, ${money(w.parts.warm.usd)}. None has paid off yet.` : '',
    w.cold.n ? `Cold starts: ${w.cold.n}, about ${money(w.cold.usd)} more than in a warm chat.` : '',
    w.waits.n ? `Agents' slow commands answered in time: ${w.waits.n}; the next step found the cache ${w.waits.held} times.` : '',
    unpriced ? `${unpriced} replies came from a model with no known price and are not in the sums.` : '',
    ...limits.map(f => `${limitName(f.kind)}: ${Math.round(f.percent)}% used, ${forecastWords(f, now)}.`),
    'Counted from what each reply reports, since this was installed. Not your bill.',
  ].filter(Boolean).join('\n')
}

// --- Agents that wait ------------------------------------------------------------------------------------------------

/** An agent's cache lasts 5 minutes from its last request. */
const AGENT_TTL_MS = TTL_MS['5m']
/** Room for the answer to travel and the next request to go out. */
const GUARD_MARGIN_MS = 35_000
/** Under this much time left the cache is lost either way, and a cut command would only add a step. */
const GUARD_LEAST_MS = 15_000
/** A smaller agent's rewrite costs less than the extra step. */
export const GUARD_TOKENS = 80_000
/** Bash's own limit where the call names none. */
const BASH_TIMEOUT_MS = 120_000

type AgentSeen = { sentAt: number; context: number; ttl: Ttl; /** a command of this step, or of the one before, was cut short */ isCut: boolean; wasCut: boolean }
const agentsSeen = new Map<string, AgentSeen>()

/** The time limit to give an agent's command so that its answer comes before the cache runs out, or null to leave it as it
 * is. At its limit Claude Code moves a command to the background and it runs on (proved 1 Jan 2027, 2.1.358). */
export function guardedTimeout(seen: { sentAt: number; context: number; ttl: Ttl } | undefined, asked: unknown, now: number): number | null {
  if (!seen || seen.ttl !== '5m' || seen.context < GUARD_TOKENS) return null
  const left = Math.floor(seen.sentAt + AGENT_TTL_MS - GUARD_MARGIN_MS - now)
  const wants = typeof asked === 'number' && asked > 0 ? asked : BASH_TIMEOUT_MS
  return left < GUARD_LEAST_MS || wants <= left ? null : left
}

/** An agent's request goes out. Its tools start while the reply still streams in, before its figures are known: they go by
 * this time and the size of the request before (so a first request's own command is left alone). */
export function agentSends(id: string, sentAt: number) {
  const was = agentsSeen.get(id)
  if (!was && agentsSeen.size > 200) agentsSeen.clear()
  agentsSeen.set(id, { sentAt, context: was?.context ?? 0, ttl: was?.ttl ?? '5m', wasCut: was?.isCut ?? false, isCut: false })
}

/** An agent's request came back. */
export async function agentStepped($: EngineInterface, c: SaverConfig, id: string, model: string, usage: Usage | null | undefined, sentAt: number) {
  if (!usage) return
  const t = partsOf(usage, '5m')
  const was = agentsSeen.get(id)
  if (was?.wasCut && c.receipt !== 'off' && t.read > t.write) {
    (await open($)).waits.held++
    isDirty = true
  }
  const ttl: Ttl = t.h1 > 0 ? '1h' : t.m5 > 0 ? '5m' : (was?.ttl ?? '5m')
  // A command of this step may be cut already.
  agentsSeen.set(id, { sentAt, context: t.input + t.read + t.write, ttl, wasCut: false, isCut: was?.isCut ?? false })
  await spend($, c, 'agents', model, usage)
}
export const agentGone = (id: string) => void agentsSeen.delete(id)
export const agentSeen = (id: string) => agentsSeen.get(id)

/** The start of the waiting command below, which Claude Code runs without asking: it only sleeps and reads. */
const WAIT_START = "until grep -q '^\\[exited with code' "
/** What the agent reads after the engine's own note, which tells it to end its turn and be woken: by then the cache is gone.
 * A command to wait with, ready to run, is what it follows; it ends as soon as the output file says the command did. */
export function waitWords(outputPath: string | undefined, command: unknown): string {
  const again = 'That wait is over its time and the command still runs: nothing was stopped. Run the same waiting command again (timeout 240000), rather than end your turn.'
  if (typeof command === 'string' && command.startsWith(WAIT_START)) return again
  const file = outputPath ? `'${outputPath.replace(/'/g, "'\\''")}'` : "'<the output file named above>'"
  return `From gearbox, a plugin the user installed to save usage: it shortened this command's time limit on purpose, because your context leaves the cache after 5 minutes and reading it anew is expensive. The command was not stopped and runs on. The user wants you to keep waiting for it here, in pieces, rather than end your turn: ending it, or being woken later, loses the cache too. To wait, run exactly this with Bash (timeout 240000):\n${WAIT_START}${file}; do sleep 2; done; tail -c 4000 ${file}`
}

/** An agent's command was answered: notes one that went on in the background because its limit was shortened. */
export async function waitCut($: EngineInterface, c: SaverConfig, id: string) {
  const seen = agentsSeen.get(id)
  if (seen) seen.isCut = true
  if (c.receipt === 'off') return
  (await open($)).waits.n++
  isDirty = true
}

// --- A chat grown dear -----------------------------------------------------------------------------------------------

/** The band comes back only once the chat has grown by this much since it was seen. */
export const FRESH_REGROW = 150_000
/** Whether the chat is big enough to say so, and has grown enough since it was last said. */
export function freshDue(c: SaverConfig, context: number, hiddenAt: number | null): boolean {
  if (c.freshStart === 'off' || context < Number(c.freshStart) * 1000) return false
  if (freshBase !== null && context < freshBase * 2) return false
  return hiddenAt === null || context >= hiddenAt + FRESH_REGROW
}
const kilo = (n: number) => `${Math.round(n / 1000)}k`
/** What a step rereads now against a fresh chat, longest first; what matters stands between stars. */
export function freshLines(context: number, base: number | null): string[] {
  const times = base ? Math.floor(context / base) : 0
  return [
    ...(times >= 2 ? [`Each step rereads *${kilo(context)} tokens*, ${times}x a fresh chat`, `Each step costs *${times}x* a fresh chat`] : []),
    `Each step rereads *${kilo(context)} tokens*`,
    `*${kilo(context)} tokens* a step`,
  ]
}

// --- Limits ----------------------------------------------------------------------------------------------------------

export type Limit = { kind: string; percentUsed: number; resetsAt?: string }
export type Forecast = { kind: string; percent: number; resetsAt: number; /** when it would be full at this pace; null: not before it resets, or no pace yet */ fullAt: number | null; isPaceKnown: boolean; /** worth a word on the bar */ isShort: boolean }
const WINDOW = { five_hour: 5 * 3_600_000, seven_day: 7 * 86_400_000 } as const
/** The pace is read over this long, and not from less than that. */
const PACE = { five_hour: { over: 60 * 60_000, least: 20 * 60_000 }, seven_day: { over: 24 * 3_600_000, least: 6 * 3_600_000 } } as const
type Sample = { at: number; percent: number; resetsAt: number }
const samples: Record<string, Sample[]> = {}

/** Notes where a limit stands now. */
export function noteLimits(limits: readonly Limit[], now: number) {
  for (const l of limits) {
    if (!(l.kind in WINDOW) || !l.resetsAt) continue
    const resetsAt = Date.parse(l.resetsAt)
    const list = (samples[l.kind] = (samples[l.kind] ?? []).filter(s => Math.abs(s.resetsAt - resetsAt) < 5 * 60_000 && s.percent <= l.percentUsed && now - s.at < WINDOW[l.kind as keyof typeof WINDOW]))
    const last = list[list.length - 1]
    if (!last || last.percent !== l.percentUsed || now - last.at > 5 * 60_000) list.push({ at: now, percent: l.percentUsed, resetsAt })
    if (list.length > 400) list.splice(0, list.length - 400)
  }
}
/** When a limit would be full: at the pace of the last hour (the last day for the week), or the window's own so far. */
export function forecastOf(l: Limit, seen: readonly Sample[], now: number): Forecast | null {
  if (!(l.kind in WINDOW) || !l.resetsAt) return null
  const kind = l.kind as keyof typeof WINDOW
  const resetsAt = Date.parse(l.resetsAt)
  if (!Number.isFinite(resetsAt) || resetsAt <= now) return null
  const elapsed = now - (resetsAt - WINDOW[kind])
  const whole = elapsed >= PACE[kind].least ? l.percentUsed / elapsed : null
  const from = seen.find(s => now - s.at <= PACE[kind].over)
  const recent = from && now - from.at >= PACE[kind].least ? (l.percentUsed - from.percent) / (now - from.at) : null
  const pace = recent ?? whole
  const fullBy = (rate: number | null) => (rate !== null && rate > 0 ? now + (100 - l.percentUsed) / rate : Infinity)
  const at = fullBy(pace)
  const margin = kind === 'five_hour' ? 10 * 60_000 : 6 * 3_600_000
  const isOut = (when: number) => when < resetsAt - margin
  return { kind: l.kind, percent: l.percentUsed, resetsAt, fullAt: isOut(at) ? at : null, isPaceKnown: pace !== null,
    // A burst in a window hardly used is no news: half used, or the whole window's pace says the same.
    isShort: isOut(at) && l.percentUsed >= 25 && (l.percentUsed >= 50 || isOut(fullBy(whole))) }
}
export const forecasts = (c: SaverConfig, limits: readonly Limit[], now: number): Forecast[] =>
  c.forecast === 'off' ? [] : limits.map(l => forecastOf(l, samples[l.kind] ?? [], now)).filter((f): f is Forecast => f !== null)

export const limitName = (kind: string) => (kind === 'five_hour' ? '5-hour limit' : 'Weekly limit')
/** "14:20" within the day, "Mon 14:20" further out. */
export function clockWords(at: number, now: number): string {
  const d = new Date(at)
  const hm = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
  return at - now < 20 * 3_600_000 ? hm : `${['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][d.getDay()]} ${hm}`
}
/** A time nobody can know to the minute: to the next five, or to the hour further out. */
const about = (at: number, now: number) => { const step = at - now < 20 * 3_600_000 ? 5 * 60_000 : 3_600_000; return clockWords(Math.round(at / step) * step, now) }
export const forecastWords = (f: Forecast, now: number) =>
  f.fullAt !== null ? `full at about ${about(f.fullAt, now)}, resets ${clockWords(f.resetsAt, now)}` : f.isPaceKnown ? `lasts until it resets at ${clockWords(f.resetsAt, now)}` : `resets ${clockWords(f.resetsAt, now)}`
/** The bar's short line, or '' while every limit lasts. It has room for some 22 letters; the receipt says the rest. */
export function forecastNote(list: readonly Forecast[], now: number): string {
  const f = list.filter(x => x.isShort && x.fullAt !== null).sort((a, b) => (a.fullAt ?? 0) - (b.fullAt ?? 0))[0]
  return f ? `${f.kind === 'five_hour' ? '5h' : 'Week'} limit full ~${about(f.fullAt ?? now, now)}` : ''
}
