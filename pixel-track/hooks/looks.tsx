// Three looks for the bars above the prompt, chosen with the option "design": pixel (the original, calmer), poster (flat
// colour blocks) and island (a black capsule with a ring). Each takes the plans and answers a tree; the presses are
// handed in, so nothing here touches the engine. At rest a row shows what matters, the rest comes with the pointer.
import { BURST_MS, motion, type Moment } from './motion'
import type { AgentRun, Plan, PlanState } from '../types'
import {
  atHead, canFold, clusters, CLOCK_CSS, elapsed, esc, glideEnd, hex, isFinished, liveClock, liveSource, mix, percent, plural, receiptOf, rgb, SEE_THROUGH,
  STILL_CSS, STILL_REDUCED, stateColor, steadySource, stripBudget, timesAlt, toolWord, trackSvg, visibleAgents, where, withStill,
} from './register'

export type Look = {
  list: readonly Plan[]
  total: number // the row's width in px
  now: number
  isTwinkling: boolean
  isLive?: boolean // Claude is at work: only then, or while a helper runs, do the pulses run
  ui: any // the surface's elements
  close: (id: string) => unknown
  fold: (id: string) => unknown
}
// ends: when a glide drawn here is over, so the band is drawn once more standing
export type Looked = { tree: any; ends: number[] }

// ---------- colours and words ----------

const FILL: Record<PlanState, string> = { running: '#7A5AE0', needs_input: '#B45F00', error: '#D1343C', done: '#14833B' } // white on each reads at 4.5:1
const LIGHT: Record<PlanState, string> = { running: '#A994FF', needs_input: '#FFB340', error: '#FF7B7B', done: '#4FD27F' } // words on dark
const fillOf = (s: PlanState) => (s === 'running' ? ownAccent() ?? FILL.running : FILL[s])
// an Omarchy theme's accent still colours a running bar, as in the full look
const ownAccent = () => (stateColor('running') === '#7858CA' ? null : stateColor('running'))
const STATE_OF: Record<AgentRun['state'], PlanState> = { running: 'running', waiting: 'needs_input', error: 'error', done: 'done' }

const UI = "system-ui,-apple-system,'Segoe UI',sans-serif"
const DIN = "'DIN Condensed','Avenir Next Condensed','Arial Narrow',sans-serif"

// letter widths in thousandths of an em, space to ~ and then … • · ’ – — ✓ é ü: SF Pro at 13 px in three weights and DIN
// Condensed, as macOS measures them. A sum lands within a pixel of the drawn words, so what stands beside them keeps its gap
const LETTERS = [...Array.from({ length: 95 }, (_, i) => String.fromCharCode(32 + i)), ...'…•·’–—✓éü']
const table = (w: string) => new Map(w.split(' ').map((n, i) => [LETTERS[i] ?? '', Number(n)]))
const FACE = {
  400: table('275 305 472 624 624 919 706 291 376 376 466 624 291 466 291 299 624 458 598 621 638 612 631 563 633 631 291 291 624 624 624 507 912 668 651 710 721 590 566 741 736 262 532 653 562 868 736 766 629 766 647 631 628 731 668 962 673 649 656 376 299 376 624 578 494 546 608 554 608 565 356 604 583 241 241 537 247 864 578 585 604 604 375 518 357 578 536 769 519 537 533 376 253 376 624 799 466 291 291 578 868 860 565 578'),
  500: table('267 322 505 639 639 960 718 310 393 393 470 639 310 470 310 310 644 476 612 636 654 629 648 576 653 648 310 310 639 639 639 523 915 689 665 719 728 599 576 746 751 280 555 671 572 880 746 771 643 771 663 645 638 740 685 977 691 669 661 393 310 393 639 594 494 560 622 564 622 576 373 617 599 256 255 559 262 887 594 596 618 617 395 533 376 594 551 795 539 557 543 393 268 393 639 854 470 310 310 594 880 877 576 594'),
  600: table('261 334 530 650 650 989 726 323 406 406 474 650 323 474 323 318 659 488 623 648 665 641 661 586 668 661 323 323 650 650 650 535 918 705 674 726 734 606 582 749 762 294 572 685 579 889 753 775 654 775 673 655 645 746 698 988 705 683 665 406 318 406 650 605 494 570 632 571 632 584 385 626 610 267 266 574 274 904 605 603 628 628 409 545 389 605 562 815 554 571 551 406 279 406 650 893 474 323 323 605 889 889 584 605'),
  din: table('186 240 278 372 372 352 481 186 222 222 370 600 186 389 186 222 372 372 372 372 372 372 372 372 372 372 186 186 600 600 600 370 800 407 426 407 426 370 370 426 426 204 333 426 370 556 444 426 407 426 426 406 332 426 407 593 389 388 333 222 222 222 600 500 186 370 389 370 389 370 222 389 389 186 186 389 186 592 389 370 389 389 278 352 204 389 352 536 332 352 315 222 222 222 600 1000 500 186 186 500 1000 764 370 389'),
}
type Face = keyof typeof FACE
// a letter the table does not know: nothing for an accent or joiner, an em for Chinese and emoji, a wide letter otherwise
const other = (ch: string, face: Face) =>
  /[\u0300-\u036F\u200B-\u200D\uFE00-\uFE0F]/.test(ch) ? 0 : ch.length > 1 ? 1300 : /[\u1100-\u11FF\u2E80-\uD7FF\uFF00-\uFF60]/.test(ch) ? 1000 : face === 'din' ? 430 : 680
export const wide = (s: string, face: Face, size = 13) => {
  const t = FACE[face]
  // the system face sets small sizes a touch wider
  return [...s].reduce((w, ch) => w + (t.get(ch) ?? other(ch, face)) + (face !== 'din' && size < 13 ? 6 : 0), 0) * size / 1000
}
export const cut = (s: string, room: number, face: Face, size = 13) => {
  if (wide(s, face, size) <= room) return s
  const parts = clusters(s)
  // DIN Condensed sets its ellipsis an em wide, three full stops stand closer
  const tail = face === 'din' ? '...' : '…'
  let w = wide(s, face, size) + wide(tail, face, size)
  while (parts.length > 1 && w > room) w -= wide(parts.pop() ?? '', face, size)
  return parts.join('').trimEnd() + tail
}

const current = (p: Plan) => {
  const steps = p.stages.flatMap(s => s.steps)
  return steps.find(s => s.status === 'active') ?? steps.find(s => !isFinished(s.status))
}
// where the words on the bar come from: lead says what state it is in, rest what it is about
export function say(p: Plan): { lead: string; rest: string } {
  if (p.state === 'done') return { lead: p.endedAt ? elapsed(p.endedAt - p.startedAt) : 'Done', rest: receiptOf(p).map(r => r.text).join(' · ') }
  if (p.state === 'needs_input') return { lead: 'Needs you', rest: p.note ?? current(p)?.title ?? '' }
  if (p.state === 'error') return { lead: 'Stopped', rest: [p.stages.flatMap(s => s.steps).find(s => s.status === 'error')?.title, p.note].filter(Boolean).join(': ') || (current(p)?.title ?? '') }
  const w = where(p)
  const stage = p.stages[w.stage]?.name ?? ''
  const step = current(p)?.title ?? ''
  // a flat list takes its title as its one stage's name: said once is enough
  return p.stages.length === 1 && stage === p.title && step ? { lead: step, rest: '' } : { lead: stage, rest: step }
}
const altOf = (p: Plan, isAlone = false) => {
  const w = where(p)
  const s = say(p)
  const agents = (isAlone ? [] : p.agents ?? []).map(a => `${a.title} ${a.state}`).join(', ')
  if (p.state === 'done') return `${p.title}: done, ${plural(w.total, 'step')}${p.endedAt ? ` in ${s.lead}` : ''}`
  return `${p.title}: ${p.state === 'running' ? '' : `${s.lead}, `}${s.rest}, step ${Math.min(w.total, w.pos + 1)} of ${w.total}, ${percent(p, w)}%${p.note && p.note !== s.rest ? ` — ${p.note}` : ''}${agents ? `; agents: ${agents}` : ''}`
}

const INK_CSS = `.in{fill:#F5F5F7}.di{fill:#A1A1A6}@media (prefers-color-scheme:light){.in{fill:#1D1D1F}.di{fill:#6E6E73}}`
const svg = (W: number, H: number, body: string) => `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">${body}</svg>`
// the helpers a bar shows, none once the batch is over: one that waits or failed is never among the "+2 more"
const URGENT: AgentRun['state'][] = ['waiting', 'error', 'running', 'done']
function pick(p: Plan, now: number, max: number): { shown: AgentRun[]; more: number } | null {
  const all = p.agents ?? []
  if (!visibleAgents(p, now, max)) return null
  if (all.length <= max) return { shown: all, more: 0 }
  const first = new Set(URGENT.flatMap(s => all.filter(a => a.state === s)).slice(0, max - 1))
  return { shown: all.filter(a => first.has(a)), more: all.length - max + 1 }
}
// a helper's word at the right: the tool while it works, its state when that matters
const helperWord = (a: AgentRun) => (a.state === 'running' ? toolWord(a.tool) : a.state === 'waiting' ? 'needs you' : a.state === 'error' ? 'failed' : '')
const helperTone = (a: AgentRun) => (a.state === 'waiting' ? 'hw' : a.state === 'error' ? 'he' : 'di')
const TONE_CSS = `.hw{fill:${LIGHT.needs_input}}.he{fill:${LIGHT.error}}@media (prefers-color-scheme:light){.hw{fill:#9A5200}.he{fill:#B9252D}}`
const clockOf = (a: AgentRun, right: number, top: number, cls: string) =>
  a.endedAt === null ? liveClock(right - 48, top, a.startedAt, 'ck', cls) : `<text x="${right}" y="${top + 12}" text-anchor="end" class="${cls}">${elapsed(a.endedAt - a.startedAt)}</text>`

// the word before a clock that runs moves up to it while it shows seconds alone (22 px and not 48), by the clock's own time
const WORD_CSS = '.wd{animation:wd 60s steps(1,end) var(--d) both}@keyframes wd{from{transform:translateX(25px)}to{transform:none}}'
const beforeClock = (a: AgentRun, right: number, y: number, cls: string, word: string) =>
  !word ? ''
  : a.endedAt === null ? `<g class="wd" style="--d:-{{T:${Math.round(a.startedAt)}}}s"><text x="${right - 48 - 12}" y="${y}" text-anchor="end" class="${cls}">${esc(word)}</text></g>`
  : `<text x="${(right - wide(elapsed(a.endedAt - a.startedAt), 400, 12) - 14).toFixed(1)}" y="${y}" text-anchor="end" class="${cls}">${esc(word)}</text>`

// the helpers at rest: one phrase at the right end of the row, in what room there is. One helper by its name and clock,
// more by their number and the longest clock, then "1 helper" alone; null when even that has no room (then a dot and the
// number stand after the title, tuck). The lines themselves open with the switch that comes with the pointer
type Phrase = { w: number; html: (right: number, y: number, cls: string, isDark?: boolean) => string }
function helpersOf(p: Plan, now: number) {
  const agents = visibleAgents(p, now, 4) ? p.agents ?? [] : []
  if (agents.length === 0) return null
  const of = (s: AgentRun['state']) => agents.filter(a => a.state === s)
  const lead = (['waiting', 'error', 'running', 'done'] as const).find(s => of(s).length > 0) ?? 'done'
  return { agents, lead, those: of(lead) }
}
const dotCss = (s: PlanState) => `.pd{fill:${LIGHT[s]}}.up{fill:${LIGHT[s]}}@media (prefers-color-scheme:light){.pd{fill:${fillOf(s)}}.up{fill:${DEEP[s]}}}`
// how long it will still take, from the steps done so far: none before two are done, or once a step runs far over
export function leftOf(p: Plan, now: number): string | null {
  if (p.state !== 'running') return null
  const steps = p.stages.flatMap(s => s.steps)
  const ends = steps.flatMap(s => (s.status === 'done' && s.doneAt ? [s.doneAt] : [])).sort((a, b) => a - b)
  const open = steps.filter(s => !isFinished(s.status)).length
  if (ends.length < 2 || open === 0) return null
  const last = ends[ends.length - 1]!
  const gaps = ends.map((t, i) => t - (ends[i - 1] ?? p.startedAt)).sort((a, b) => a - b)
  const each = Math.min((last - p.startedAt) / ends.length, 2 * (gaps[(gaps.length - 1) >> 1] || Infinity))
  const left = each * open - (now - last)
  if (!(each > 0) || left < each * (open - 1) - each) return null
  const min = Math.round(left / 60_000)
  return left < 45_000 ? 'under 1 min left' : min < 60 ? `about ${Math.max(1, min)} min left` : `about ${(min / 60).toFixed(1).replace('.0', '')} h left`
}
function phraseOf(p: Plan, now: number, room: number, isLive: boolean): Phrase | null {
  const x = helpersOf(p, now)
  const left = x || !isLive ? null : leftOf(p, now)
  if (left) {
    const w = wide(left, 400, 12)
    return w > room ? null : { w, html: (right, y, cls) => `<text x="${right}" y="${y}" text-anchor="end" class="${cls}" style="font:400 12px ${UI}">${left}</text>` }
  }
  if (!x) return null
  const n = x.those.length
  const isUrgent = x.lead === 'waiting' || x.lead === 'error'
  const tail = x.lead === 'waiting' ? (n === 1 ? ' needs you' : ' need you') : x.lead === 'error' ? ' failed' : x.lead === 'done' ? ' done' : ''
  const isRunning = x.lead === 'running'
  const since = Math.min(...x.those.map(a => a.startedAt))
  const clockW = isRunning ? 56 : 0
  const tries: [string, number][] = [
    [x.agents.length === 1 && isRunning ? x.those[0]!.title : plural(n, 'helper') + tail, clockW],
    [plural(n, 'helper') + tail, 0],
    [plural(n, 'helper'), 0],
  ]
  const fits = tries.find(([t, c]) => 12 + wide(t, 400, 12) + c <= room)
  if (!fits) return null
  const [words, c] = fits
  const ww = wide(words, 400, 12)
  const w = 12 + ww + c
  return {
    w,
    html: (right, y, cls, isDark = false) => {
      const at = right - c - ww
      const tone = isUrgent ? (isDark ? `style="fill:${LIGHT[STATE_OF[x.lead]]}"` : 'class="up"') : `class="${cls}"`
      const body = `<circle cx="${(at - 9).toFixed(1)}" cy="${(y - 4.2).toFixed(1)}" r="3" class="pu${isDark ? '' : ' pd'}"${isDark ? ` style="fill:${LIGHT[STATE_OF[x.lead]]}"` : ''}/><text x="${at.toFixed(1)}" y="${y}" ${tone} style="font:400 12px ${UI}${isUrgent && isDark ? `;fill:${LIGHT[STATE_OF[x.lead]]}` : ''}">${esc(words)}</text>`
        .replace(/ style="fill:[^"]*" style="/, ' style="')
      return c === 0 ? body : `<g class="wd" style="--d:-{{T:${Math.round(since)}}}s">${body}</g>${liveClock(right - 48, y - 12, since, 'ck', `pc ${cls}`)}`
    },
  }
}
const PHRASE_CSS = `.pc{font:400 12px ${UI}}.pu{animation:pu 2.4s ease-in-out infinite}@keyframes pu{50%{opacity:.5}}@media (prefers-reduced-motion:reduce){.pu{animation:none}}`
// the dot and the number after a title, in a row too full for the phrase
const tuckW = (p: Plan, now: number) => { const x = helpersOf(p, now); return x ? 11 + wide(String(x.those.length), 500, 12) : 0 }
const tuck = (p: Plan, now: number, x: number, mid: number, cls: string, dot: string) =>
  `<circle cx="${(x + 3).toFixed(1)}" cy="${mid}" r="3" class="${dot}"/><text x="${(x + 11).toFixed(1)}" y="${mid + 4.2}" class="${cls}" style="font:500 12px ${UI}">${helpersOf(p, now)?.those.length ?? ''}</text>`

// ---------- glides ----------

// where each fill stood last, so a step done slides on from there; a picture drawn again on the way takes up the slide
// where its time has got to ({{T:at}}, as the pixel track does)
const heads = new Map<string, { W: number; x: number; from: number; at: number }>()
const GLIDE_MS = 300
const STAND_MS = 250 // from here on it is drawn standing (see PICTURE_STAND_MS in register.tsx)
function slide(key: string, W: number, x: number, now: number) {
  const last = heads.get(key)
  const isOn = last?.W === W && Math.abs(last.x - x) < 0.5 && now < last.at + STAND_MS
  const from = isOn ? last.from : last?.W === W ? last.x : x
  const at = isOn ? last.at : now
  heads.set(key, { W, x, from, at })
  const isMoving = Math.abs(from - x) > 0.5
  const run = (attr: string, a: number, b: number) =>
    isMoving ? `<animate attributeName="${attr}" from="${a.toFixed(1)}" to="${b.toFixed(1)}" dur="${GLIDE_MS / 1000}s" begin="-{{T:${Math.round(at)}}}s" calcMode="spline" keyTimes="0;1" keySplines=".2 .8 .2 1" fill="freeze"/>` : ''
  return { from, run, end: isMoving ? at + STAND_MS : 0 }
}

// ---------- the controls that come with the pointer ----------

const ICON = { close: 'M-3.5-3.5 3.5 3.5M3.5-3.5-3.5 3.5', fold: 'M-4 2 0-2 4 2', unfold: 'M-4-2 0 2 4-2' }
const icon = (name: keyof typeof ICON, x: number, y: number, cls: string) =>
  `<path d="${ICON[name]}" transform="translate(${x} ${y})" class="${cls}" fill="none" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>`
const ICON_W = 24

// shown while the pointer is over the row's keyed Box, at its right edge: a picture of the controls and, over it, one
// blank Button a control. Placed by its right edge alone, so the marks' layer beside it still takes the pointer
function controls(l: Look, p: Plan, o: { H: number; W: number; picture: string; hasFold: boolean; pad: number }) {
  const { Box, Button, Svg } = l.ui
  const blank = (w: number) => svg(w, o.H, '')
  return (
    <Box position="absolute" top={0} right={0}>
      <Box display="none" hover={{ display: 'flex' }}>
        <Svg source={liveSource(o.picture, l.now)} alt={`${percent(p, where(p))}%, ${elapsed((p.endedAt ?? l.now) - p.startedAt)}`} width={o.W} height={o.H} />
        <Box position="absolute" top={0} right={0} flexDirection="row">
          {o.hasFold ? (
            <Button key={`fold-${p.id}`} plain label="Show or fold the helpers" onPress={() => l.fold(p.id)}>
              <Svg source={blank(ICON_W)} alt="fold" width={ICON_W} height={o.H} />
            </Button>
          ) : null}
          <Button key={`close-${p.id}`} plain label="Close the bar" onPress={() => l.close(p.id)}>
            <Svg source={blank(ICON_W)} alt="close" width={ICON_W} height={o.H} />
          </Button>
          {o.pad > 0 ? <Svg source={blank(o.pad)} alt="space" width={o.pad} height={o.H} /> : null}
        </Box>
      </Box>
    </Box>
  )
}

// ---------- A: pixel ----------

const TRACK = 22
// on a light page the pixels take the full colour, or they fade into it
const PILL_CSS = `.pl{font:600 12px ${UI};fill:#fff}.ps{font-weight:400}.pw{fill:#FFD98A;font-weight:500}`
// the pill's words sit on their own middle, whatever the face's real widths; the stage gives way first, then the step
export function pixelPill(p: Plan, W: number): { knob: string; kw: number } {
  const color = fillOf(p.state)
  const { lead, rest } = say(p)
  // a question and a failure may take nearly the whole track: they are what the person has to read
  const isUrgent = p.state === 'needs_input' || p.state === 'error'
  const isDone = p.state === 'done'
  const most = Math.max(96, isUrgent || isDone ? Math.min(W * 0.92, 700) : Math.min(W * 0.62, 380)) - 24
  const SEP = 17
  const CHECK = isDone ? 14 : 0
  let first = lead
  let second = rest
  // a finished bar: where its slowest step has no room, whether it was checked still stands
  const said = receiptOf(p)
  const proof = said.find(r => /check/.test(r.text) && !r.text.startsWith('slowest'))
  if (proof && wide(first, 600, 12) + SEP + wide(second, 400, 12) + 14 > most) second = proof.text
  let w = wide(first, 600, 12) + (second ? SEP + wide(second, 400, 12) : 0) + CHECK
  if (w > most && second) {
    const room = most - wide(first, 600, 12) - SEP
    if (room >= 64) second = cut(second, room, 400, 12)
    else if (p.state === 'running') {
      // the step says more than its stage
      first = cut(second, most, 600, 12)
      second = ''
    } else second = ''
  }
  first = cut(first, most - CHECK, 600, 12)
  w = wide(first, 600, 12) + (second ? SEP + wide(second, 400, 12) : 0) + CHECK
  const kw = Math.round(w + 24)
  const y = TRACK / 2 + 4.2
  const check = isDone ? `<path d="M${(-w / 2 + 0.8).toFixed(1)} 11.3l2.9 2.9 5.4-6.2" fill="none" stroke="#fff" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>` : ''
  const dot = (x: number) => `<circle cx="${x.toFixed(1)}" cy="${TRACK / 2}" r="1.5" fill="#fff" fill-opacity=".65"/>`
  const mid = -w / 2 + CHECK + wide(first, 600, 12)
  const words = second
    ? `<text x="${mid.toFixed(1)}" y="${y}" text-anchor="end" class="pl">${esc(first)}</text>${dot(mid + SEP / 2)}<text x="${(mid + SEP).toFixed(1)}" y="${y}" class="pl ps">${proof?.isWarning && second.endsWith(proof.text) ? `${esc(second.slice(0, -proof.text.length))}<tspan class="pw">${esc(proof.text)}</tspan>` : esc(second)}</text>`
    : `<text x="${(CHECK / 2).toFixed(1)}" y="${y}" text-anchor="middle" class="pl">${esc(first)}</text>`
  return { kw, knob: `<rect x="${-kw / 2}" width="${kw}" height="${TRACK}" rx="${TRACK / 2}" fill="${color}"/>${check}${words}` }
}

// when a bar last moved on or changed its state, for the burst, the confetti and the shake; the first sight of a bar is no
// event. Once one is over the bar is drawn again without it, so no later redraw can play it a second time
const moments = new Map<string, { state: PlanState; pos: number; startedAt: number; at: number }>()
export const forgetLook = (id: string) => { moments.delete(id); heads.delete(id) }
export const lookedAt = () => new Set([...moments.keys(), ...heads.keys()])
function momentOf(p: Plan, now: number): { at: number; kind: Moment } | null {
  const pos = where(p).pos
  const last = moments.get(p.id)
  const isSame = last?.startedAt === p.startedAt
  const kind: Moment = p.state === 'done' ? 'done' : p.state === 'error' ? 'fail' : p.state === 'needs_input' ? 'ask' : 'flow'
  if (!isSame || last.state !== p.state || last.pos !== pos) {
    // a step done, or a new state: a step opened again or a bar under an old name is no event
    const isEvent = isSame && (last.state !== p.state ? last.state !== 'done' && p.state !== 'running' : pos > last.pos)
    moments.set(p.id, { state: p.state, pos, startedAt: p.startedAt, at: isEvent ? now : -Infinity })
  }
  const m = moments.get(p.id)!
  return now - m.at < BURST_MS ? { at: m.at, kind } : null
}
const KIND: Record<PlanState, Moment> = { running: 'flow', needs_input: 'ask', error: 'fail', done: 'done' }

// the helpers of all bars in one column at the right, so they use the room beside the bars instead of lines under them:
// those that wait or failed first, then the working ones, and the finished ones as one number
const SIDE_MIN = 560
const SIDE_LINES = 4
const CLOCK_AGE = 10_000 // a clock's picture is set right again after this long (steadySource)
function helpersBeside(l: Look, bars: readonly Plan[]) {
  const { Box, Svg, Text } = l.ui
  const all = bars.flatMap(p => (visibleAgents(p, l.now, 99) ? p.agents ?? [] : []))
  const open = URGENT.slice(0, 3).flatMap(s => all.filter(a => a.state === s))
  const done = all.length - open.length
  const most = open.length + (done > 0 ? 1 : 0) > SIDE_LINES ? SIDE_LINES - 1 : SIDE_LINES
  const shown = open.slice(0, most)
  const more = open.length - shown.length
  const tail = [more > 0 ? `+${more} more` : '', done > 0 ? `${done} done` : ''].filter(Boolean).join(', ')
  const dot = (s: PlanState, isLive: boolean) =>
    svg(8, TRACK - 4, `<style>${dotCss(s)}${PHRASE_CSS}</style><circle cx="4" cy="9" r="3" class="pd${isLive ? ' pu' : ''}"/>`)
  return (
    <Box key="helpers" flexDirection="column" flexGrow={1} flexShrink={1} minWidth={0} marginLeft={2}>
      {shown.map(a => (
        <Box key={`helper-${a.id}`} flexDirection="row" alignItems="center" gap={0.75}>
          <Svg source={dot(STATE_OF[a.state], a.state === 'running')} alt={a.state} width={8} height={TRACK - 4} />
          <Box flexShrink={1} flexGrow={1} minWidth={0}>
            <Text size="footnote" wrap="truncate-end">{a.title}</Text>
          </Box>
          <Box flexShrink={0}>
            <Text size="footnote" {...(a.state === 'waiting' ? { color: 'warning' } : a.state === 'error' ? { color: 'error' } : { dimColor: true })}>{cut(helperWord(a), 90, 400, 12)}</Text>
          </Box>
          {a.endedAt === null ? (
            <Svg source={steadySource(`clock-${a.id}`, svg(50, TRACK - 4, `<style>.hn{font:400 12px ${UI}}${INK_CSS}${CLOCK_CSS}</style>${clockOf(a, 50, 1, 'hn di')}`), l.now, CLOCK_AGE)} alt="time so far" width={50} height={TRACK - 4} />
          ) : null}
        </Box>
      ))}
      {tail ? (
        <Box key="helpers-rest" flexDirection="row" alignItems="center" gap={0.75}>
          <Svg source={dot(done > 0 && more === 0 ? 'done' : 'running', false)} alt="the rest" width={8} height={TRACK - 4} />
          <Text size="footnote" dimColor>{tail}</Text>
        </Box>
      ) : null}
    </Box>
  )
}

export function pixel(l: Look): Looked {
  const { Box, Svg } = l.ui
  const ends: number[] = []
  const isWide = l.total >= SIDE_MIN
  const beside = isWide ? l.list.filter(p => !p.isFolded && visibleAgents(p, l.now, 99)) : []
  const isBeside = (p: Plan) => beside.includes(p)
  // the row is a little wider than its columns say (by how much depends on the font), so its right end is left to the layout
  const total = beside.length > 0 ? Math.round(l.total * 0.56) : l.total - (isWide ? 48 : 0)
  const most = Math.round(total / 3)
  const titles = l.list.map(p => cut(p.title, most, 500))
  const titleW = Math.ceil(Math.max(...titles.map(t => wide(t, 500))))
  const plain = Math.max(120, total - titleW - 12)
  // the time left, or the helpers a person folded away, stand in the empty end of the track, past the pill
  const phrases = (W: number) => l.list.map(p => phraseOf(isBeside(p) ? { ...p, agents: [] } : p, l.now, W - pillEnd(p, W) - 25, l.isLive !== false))
  const needs = phrases(plain)
  const fitted = (without: readonly unknown[]) => {
    const tucks = l.list.map((p, i) => (isBeside(p) || without[i] ? 0 : tuckW(p, l.now)))
    const left = Math.ceil(Math.max(...titles.map((t, i) => wide(t, 500) + (tucks[i] ? 8 + (tucks[i] ?? 0) : 0)))) + 12
    const W = Math.max(120, total - left)
    return { tucks, left, W, said: phrases(W) }
  }
  // the number after one title narrows every track, which may push out a phrase that fitted before: look once more
  const once = fitted(needs)
  const { tucks, left, W, said } = once.said.some((x, i) => !x && needs[i]) ? fitted(once.said) : once
  const budget = Math.min(4, stripBudget(l.list.length))
  const bars = l.list.map((p, i) => {
    const hasFold = isWide && canFold(p, l.now, budget)
    const moment = momentOf(p, l.now)
    const isBusy = l.isLive !== false || helpersOf(p, l.now)?.lead === 'running'
    if (moment) ends.push(moment.at + BURST_MS)
    const move = (at: { reach: number; x: number; kw: number }) =>
      motion({ W, H: TRACK, ...at, glow: rgb(mix(hex(LIGHT[p.state]), [255, 255, 255], 0.35)), deep: fillOf(p.state), kind: isBusy || p.state !== 'running' ? KIND[p.state] : 'rest', every: 3.2, sparks: 10, beat: `{{T:${Math.round(p.startedAt)}}}`, since: moment ? `{{T:${Math.round(moment.at)}}}` : null })
    const track = trackSvg(p, W, l.now, { color: fillOf(p.state), isStill: !isBusy || p.state !== 'running', words: `${say(p).rest}|${hasFold}|${said[i]?.w ?? 0}|${moment?.at ?? ''}|${isBusy}`, move, pill: pixelPill, css: PILL_CSS, clear: pill => room(p, W, pill, hasFold, said[i]?.w ?? 0).clear })
    ends.push(glideEnd(p.id))
    if (isBusy && leftOf(p, l.now)) ends.push(l.now + 30_000)
    const title = svg(left, TRACK, `<style>.ti{font:500 13px ${UI}}${INK_CSS}${dotCss(STATE_OF[helpersOf(p, l.now)?.lead ?? 'running'])}</style><text y="15.6" class="ti in">${esc(titles[i] ?? '')}</text>${tucks[i] && !said[i] ? tuck(p, l.now, wide(titles[i] ?? '', 500) + 8, 11, 'di', 'pd') : ''}`)
    const phrase = said[i]
    const phraseW = phrase ? Math.ceil(phrase.w) + 12 : 0
    return (
      <Box key={`bar-${p.id}`} flexDirection="row" alignItems="flex-start">
        <Svg source={title} alt={p.title} width={left} height={TRACK} />
        <Box flexShrink={0}>
          {/* the helpers say how they are themselves: in the track's description each of their events would rebuild it */}
          <Svg source={steadySource(`track-${p.id}-${W}`, track.base, l.now)} alt={altOf(p, true)} width={W} height={TRACK} />
          {phrase ? (
            <Box position="absolute" top={0} right={0}>
              <Svg
                source={steadySource(`phrase-${p.id}`, svg(phraseW, TRACK, `<style>${INK_CSS}@media (prefers-color-scheme:light){.di{fill:#58585D}}${dotCss(STATE_OF[helpersOf(p, l.now)?.lead ?? 'running'])}${PHRASE_CSS}${CLOCK_CSS}${WORD_CSS}</style>${phrase.html(phraseW - 11, 15.2, 'di')}`), l.now, CLOCK_AGE)}
                alt={p.agents?.length && !isBeside(p) ? plural(p.agents.length, 'helper') : 'time left'}
                width={phraseW}
                height={TRACK}
              />
            </Box>
          ) : null}
          <Box position="absolute" top={0} left={0}>
            <Box display="none" hover={{ display: 'flex' }}>
              <Svg source={track.marks} alt="the steps" width={W} height={TRACK} />
            </Box>
          </Box>
          <Box position="absolute" top={0} left={0}>
            <Svg source={liveSource(track.overlay, l.now)} alt={timesAlt(p)} width={W} height={TRACK} isInteractive />
          </Box>
          {pixelControls(l, p, W, track.pill, hasFold, phrase?.w ?? 0)}
        </Box>
      </Box>
    )
  })
  const stack = <Box key="bars" flexDirection="column" gap={0.5} flexShrink={0}>{bars}</Box>
  const tree = beside.length > 0 ? (
    <Box flexDirection="row" alignItems="flex-start">
      {stack}
      {helpersBeside(l, beside)}
    </Box>
  ) : !isWide ? stack : (
    <Box flexDirection="row" alignItems="flex-start">
      {stack}
      <Box key="counts" flexDirection="column" flexGrow={1} gap={0.5} alignItems="flex-end">
        {l.list.map(p => {
          const w = where(p)
          const text = `${Math.min(w.total, p.state === 'done' ? w.total : w.pos)} of ${w.total}`
          const cw = wide(text, 400, 12) + 2
          return <Svg key={`count-${p.id}`} source={svg(cw, TRACK, `<style>.hn{font:400 12px ${UI};font-variant-numeric:tabular-nums}${INK_CSS}</style><text x="${cw}" y="15.2" text-anchor="end" class="hn di">${text}</text>`)} alt={text} width={cw} height={TRACK} />
        })}
      </Box>
    </Box>
  )
  return { tree, ends }
}

// where the controls go: in the empty end of the track when there is one, else just before the pill on a small plate of
// their own. clear is the stretch they take, so no mark is drawn under them
type Pill = { left: number; right: number }
const pillEnd = (p: Plan, W: number) => {
  const { kw } = pixelPill(p, W)
  const w = atHead(p)
  const x = p.state === 'done' ? W : (w.pos / Math.max(1, w.total)) * W
  return Math.max(kw / 2, Math.min(W - kw / 2, x)) + kw / 2
}
function room(p: Plan, W: number, pill: Pill, hasFold: boolean, phraseW: number) {
  const icons = ICON_W + (hasFold ? ICON_W : 0)
  const pct = `${percent(p, where(p))}%`
  const pctW = wide(pct, 500, 12)
  const words = pctW + 12 + 48 + 6
  const free = W - pill.right - 10
  const isEnd = free >= icons
  const hasWords = p.state !== 'done' && free >= words + icons + 10
  const pad = isEnd ? 2 : Math.round(W - pill.left + 5)
  const w = Math.ceil(Math.max(phraseW > 0 ? phraseW + 20 : 0, icons + pad + (hasWords ? words + 8 : 2)))
  return { icons, pct, pctW, isEnd, hasWords, pad, w, clear: [W - w - 2, W - pad + 2] as [number, number] }
}
function pixelControls(l: Look, p: Plan, W: number, pill: Pill, hasFold: boolean, phraseW: number) {
  const { icons, pct, pctW, isEnd, hasWords, pad, w } = room(p, W, pill, hasFold, phraseW)
  const from = w - pad - icons - (pctW + 12 + 48 + 6)
  const y = TRACK / 2
  const xClose = w - pad - ICON_W / 2
  const body =
    `<style>.cw{font:500 12px ${UI};font-variant-numeric:tabular-nums}.ic{stroke:#D8D8DC}.pt{fill:#2C2C2E}.tr{fill:#323232}${INK_CSS}${CLOCK_CSS}@media (prefers-color-scheme:light){.ic{stroke:#3A3A3C}.pt{fill:#fff}.tr{fill:#E2E2E2}.di{fill:#58585D}}</style>` +
    (isEnd && phraseW > 0 ? `<rect class="tr" width="${w}" height="${TRACK}" rx="11"/>` : '') +
    (isEnd ? '' : `<rect class="pt" x="${w - pad - icons - 1}" y="2" width="${icons + 2}" height="18" rx="9"/>`) +
    (hasWords ? `<text x="${from + pctW}" y="15.2" text-anchor="end" class="cw in">${pct}</text>${liveClock(from + pctW + 12, 3, p.startedAt, 'ck', 'cw di')}` : '') +
    (hasFold ? icon(p.isFolded ? 'unfold' : 'fold', xClose - ICON_W, y, 'ic') : '') +
    icon('close', xClose, y, 'ic')
  return controls(l, p, { H: TRACK, W: w, picture: svg(w, TRACK, body), hasFold, pad })
}

// ---------- B: poster ----------

const BLOCK = 28
const DEEP: Record<PlanState, string> = { running: '#4A2DB0', needs_input: '#7A3F00', error: '#9E1D25', done: '#0C5A28' } // words on the tint, light
const PALE: Record<PlanState, string> = { running: '#CBBEFF', needs_input: '#FFC978', error: '#FFA9A9', done: '#8FE5AE' } // and dark
const STRIP = 20
// flat colour needs its amber bright: white words would force it down to a brown, so this one block carries black ones,
// as the yellow and orange blocks of My Chats do
const AMBER = '#FFB224'
const posterFill = (s: PlanState) => (s === 'needs_input' ? AMBER : fillOf(s))
const posterInk = (s: PlanState) => (s === 'needs_input' ? '#1A1204' : '#fff')

export function poster(l: Look): Looked {
  const { Box, Svg } = l.ui
  const ends: number[] = []
  const T = l.total
  const budget = Math.min(4, stripBudget(l.list.length))
  const tree = (
    <Box flexDirection="column" gap={0.4}>
      {l.list.map(p => {
        const w = where(p)
        const isDone = p.state === 'done'
        const x = isDone ? T : Math.round((w.pos / Math.max(1, w.total)) * T)
        const go = slide(`poster-${p.id}`, T, x, l.now)
        ends.push(go.end)
        const { lead, rest } = say(p)
        const c = posterFill(p.state)
        const right = isDone ? lead : `${w.pos}/${w.total}`
        const rightW = wide(right, 'din', 19)
        const title = cut(p.title, (T - rightW) * 0.5, 'din', 19)
        const titleEnd = 12 + wide(title, 'din', 19)
        const has = !p.isFolded && helpersOf(p, l.now) !== null
        const head = (isDone ? 40 : wide(rest, 400) + (p.state === 'running' ? 0 : wide(lead, 600) + 7)) + titleEnd + 10
        const phrase = has ? phraseOf(p, l.now, T - 12 - rightW - 14 - Math.max(x, Math.min(head, T)) - 14, l.isLive !== false) : null
        const tucked = has && !phrase ? 9 + tuckW(p, l.now) : 0
        const at = titleEnd + tucked + 10
        const room = T - 12 - rightW - 16 - at - (phrase ? phrase.w + 14 : 0)
        const strong = p.state === 'running' ? '' : isDone ? '' : lead
        const strongW = strong ? wide(strong, 600) + 7 : 0
        const words = isDone ? 'Done' : rest
        const B = 20.8
        const text = (cls: string) =>
          `<g class="${cls}"><text x="12" y="${B}" class="dn">${esc(title)}</text>${tucked ? tuck(p, l.now, titleEnd + 9, BLOCK / 2, 'tk', 'tk') : ''}` +
          `<text x="${at.toFixed(1)}" y="${B}" class="st">${strong ? `<tspan class="sb">${esc(strong)}</tspan>` : ''}${strong && room > strongW + 30 ? `<tspan x="${(at + strongW).toFixed(1)}">${esc(cut(words, room - strongW, 400))}</tspan>` : strong ? '' : room > 24 ? esc(cut(words, room, 400)) : ''}</text>` +
          `<text x="${T - 12}" y="${B}" text-anchor="end" class="dn">${esc(right)}</text></g>`
        const active = isDone || w.pos >= w.total ? '' : `<rect class="br" x="${x}" width="${(T / w.total).toFixed(1)}" height="${BLOCK}" fill="${c}"/>`
        const body =
          `<style>.dn{font:700 19px ${DIN}}.st{font:400 13px ${UI}}.sb{font-weight:600}.on{fill:${posterInk(p.state)}}.of{fill:${PALE[p.state]}}@media (prefers-color-scheme:light){.of{fill:${DEEP[p.state]}}}` +
          `${dotCss(STATE_OF[helpersOf(p, l.now)?.lead ?? 'running'])}${PHRASE_CSS}${CLOCK_CSS}${WORD_CSS}.br{opacity:0;animation:br 3.2s ease-in-out infinite;animation-delay:-{{T:${Math.round(p.startedAt)}}}s}@keyframes br{50%{opacity:.12}}${STILL_CSS}@media (prefers-reduced-motion:reduce){.br{animation:none}${STILL_REDUCED}}</style>` +
          `<defs><clipPath id="c"><rect width="${T}" height="${BLOCK}" rx="6"/></clipPath>` +
          `<clipPath id="a">${withStill((anim, cls) => `<rect${cls ? ` class="${cls}"` : ''} width="${x}" height="${BLOCK}">${anim}</rect>`, go.run('width', go.from, x))}</clipPath>` +
          `<clipPath id="b">${withStill((anim, cls) => `<rect${cls ? ` class="${cls}"` : ''} x="${x}" width="${T}" height="${BLOCK}">${anim}</rect>`, go.run('x', go.from, x))}</clipPath></defs>` +
          `<g clip-path="url(#c)"><rect width="${T}" height="${BLOCK}" fill="${c}" fill-opacity=".17"/>${p.state === 'running' && l.isTwinkling ? active : ''}<g clip-path="url(#a)"><rect width="${T}" height="${BLOCK}" fill="${c}"/></g></g>` +
          (isDone ? '' : `<g clip-path="url(#b)">${text('of')}</g>`) +
          `<g clip-path="url(#a)">${text('on')}</g>` +
          (phrase ? phrase.html(T - 12 - rightW - 14, 18.2, 'of') : '')
        const v = p.isFolded ? pick(p, l.now, budget) : null // closed until the person opens them
        const hasFold = canFold(p, l.now, budget)
        return (
          <Box key={`bar-${p.id}`} flexDirection="column">
            <Box>
              <Svg source={liveSource(svg(T, BLOCK, body), l.now)} alt={altOf(p)} width={T} height={BLOCK} />
              {blockControls(l, p, hasFold, Math.ceil(rightW) + 24, phrase)}
            </Box>
            {v ? v.shown.map(a => posterStrip(l, p, a)) : null}
            {v && v.more > 0 ? (
              <Svg
                source={svg(T, STRIP + 2, `<style>.hn{font:400 12px ${UI}}${INK_CSS}@media (prefers-color-scheme:light){.di{fill:#58585D}}</style><rect y="2" width="${T}" height="${STRIP}" rx="4" fill="#808080" fill-opacity=".12"/><text x="26" y="16.2" class="hn di">+${v.more} more</text>`)}
                alt={plural(v.more, 'more helper')}
                width={T}
                height={STRIP + 2}
              />
            ) : null}
          </Box>
        )
      })}
    </Box>
  )
  return { tree, ends }
}

// a solid block of ink over the count: the time so far, fold, close
function blockControls(l: Look, p: Plan, hasFold: boolean, least: number, phrase: Phrase | null) {
  const icons = ICON_W + (hasFold ? ICON_W : 0)
  const isDone = p.state === 'done'
  const took = isDone && p.endedAt ? elapsed(p.endedAt - p.startedAt) : ''
  const w = Math.ceil(Math.max(least, icons + 5 + (isDone ? (took ? wide(took, 500, 12) + 16 : 8) : phrase ? phrase.w + 20 : 56)))
  const xClose = w - 5 - ICON_W / 2
  const body =
    `<style>.bk{fill:#F5F5F7}.ic{stroke:#1D1D1F}.cw{font:500 12px ${UI};font-variant-numeric:tabular-nums;fill:#1D1D1F}@media (prefers-color-scheme:light){.bk{fill:#1D1D1F}.ic{stroke:#fff}.cw{fill:#fff}}.cw.pc{font-weight:400}.up,.pd{fill:currentColor}svg{color:#1D1D1F}@media (prefers-color-scheme:light){svg{color:#fff}}${PHRASE_CSS}${CLOCK_CSS}${WORD_CSS}</style>` +
    `<rect class="bk" width="${w}" height="${BLOCK}" rx="6"/>` +
    (isDone ? `<text x="${w - 5 - icons - 4}" y="18.2" text-anchor="end" class="cw">${took}</text>` : phrase ? phrase.html(w - 5 - icons - 4, 18.2, 'cw') : liveClock(w - 5 - icons - 51, 6.2, p.startedAt, 'ck', 'cw')) +
    (hasFold ? icon(p.isFolded ? 'fold' : 'unfold', xClose - ICON_W, BLOCK / 2, 'ic') : '') +
    icon('close', xClose, BLOCK / 2, 'ic')
  return controls(l, p, { H: BLOCK, W: w, picture: svg(w, BLOCK, body), hasFold, pad: 5 })
}

function posterStrip(l: Look, p: Plan, a: AgentRun) {
  const { Svg } = l.ui
  const T = l.total
  const s = STATE_OF[a.state]
  const x = 12 + (a.depth > 0 ? 10 : 0)
  const word = cut(helperWord(a), T * 0.25, 400, 12)
  const room = T - 12 - 48 - 14 - (word ? wide(word, 400, 12) + 16 : 0) - (x + 14)
  const body =
    `<style>.hn{font:400 12px ${UI}}.hx{fill:${PALE[s]}}${INK_CSS}@media (prefers-color-scheme:light){.hx{fill:${DEEP[s]}}}${CLOCK_CSS}${WORD_CSS}.pu{animation:pu 2.4s steps(2,jump-none) infinite;animation-delay:-{{T:${Math.round(a.startedAt)}}}s}@keyframes pu{from{opacity:1}to{opacity:.5}}.dt{fill:${LIGHT[s]}}@media (prefers-color-scheme:light){.dt{fill:${fillOf(s)}}}@media (prefers-reduced-motion:reduce){.pu{animation:none}}</style>` +
    `<rect y="2" width="${T}" height="${STRIP}" rx="4" fill="${posterFill(s)}" fill-opacity=".1"/>` +
    `<rect x="${x}" y="9" width="6" height="6" class="dt${a.state === 'running' ? ' pu' : ''}"/>` +
    `<text x="${x + 14}" y="16.2" class="hn in">${esc(cut(a.title, room, 400, 12))}</text>` +
    beforeClock(a, T - 12, 16.2, 'hn hx', word) +
    clockOf(a, T - 12, 4.2, 'hn hx')
  return <Svg key={`helper-${p.id}-${a.id}`} source={liveSource(svg(T, STRIP + 2, body), l.now)} alt={`helper ${a.title}: ${a.state}, ${toolWord(a.tool)}`} width={T} height={STRIP + 2} />
}

// ---------- C: island ----------

const PILL = 30
const SWEEP: Record<PlanState, [string, string]> = {
  running: ['#7A5AE0', '#FF7AC6'],
  needs_input: ['#FF8A1F', '#FFD166'],
  error: ['#D1343C', '#FF8F8F'],
  done: ['#1E9E4C', '#7BE8A2'],
}
const R = 7.5
const ROUND = 2 * Math.PI * R
// a ring that runs from one colour into the other along the share that is done: an Svg has no such gradient, so it is
// laid in short pieces under a mask with round ends
function ring(p: Plan, now: number): { html: string; end: number } {
  const w = where(p)
  const share = p.state === 'done' ? 1 : w.pos / Math.max(1, w.total)
  const go = slide(`island-${p.id}`, ROUND, share * ROUND, now)
  const [a, b] = SWEEP[p.state].map(hex) as [number[], number[]]
  const N = 48
  const at = (deg: number) => {
    const t = ((deg - 90) * Math.PI) / 180
    return `${(R * Math.cos(t)).toFixed(2)} ${(R * Math.sin(t)).toFixed(2)}`
  }
  const isWhole = share >= 1
  const pieces = Array.from({ length: N }, (_, i) => {
    const from = (i / N) * 360
    // a whole ring runs there and back, so its ends meet in one colour
    const t = isWhole ? 1 - Math.abs((i / N) * 2 - 1) : Math.min(1, i / Math.max(1, N * share))
    // the round end before twelve o'clock belongs to the start
    const m = !isWhole && from > 330 ? 0 : t
    return `<path d="M${at(from - 0.6)}A${R} ${R} 0 0 1 ${at(from + 360 / N + 0.6)}" stroke="${rgb(mix(a, b, m))}"/>`
  }).join('')
  const arc = withStill(
    (anim, cls) =>
      `<circle${cls ? ` class="${cls}"` : ''} r="${R}" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" transform="rotate(-90)" stroke-dasharray="${(share * ROUND).toFixed(1)} ${ROUND.toFixed(1)}">${anim}</circle>`,
    go.end ? `<animate attributeName="stroke-dasharray" from="${go.from.toFixed(1)} ${ROUND.toFixed(1)}" to="${(share * ROUND).toFixed(1)} ${ROUND.toFixed(1)}" dur="${GLIDE_MS / 1000}s" begin="-{{T:${Math.round(heads.get(`island-${p.id}`)?.at ?? now)}}}s" calcMode="spline" keyTimes="0;1" keySplines=".2 .8 .2 1" fill="freeze"/>` : '',
  )
  const c = SWEEP[p.state]
  const mark =
    p.state === 'done' ? '<path d="M-3.6.2-1 2.8 3.8-2.6" fill="none" stroke="#7BE8A2" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>'
    : p.state === 'error' ? '<path d="M-2.4-2.4 2.4 2.4M2.4-2.4-2.4 2.4" fill="none" stroke="#FF8F8F" stroke-width="2" stroke-linecap="round"/>'
    : p.state === 'needs_input' ? '<circle class="bb" r="2.5" fill="#FFC24D"/>'
    : ''
  return {
    end: go.end,
    html:
      `<defs><mask id="m" maskUnits="userSpaceOnUse" x="-13" y="-13" width="26" height="26">${arc}</mask><filter id="gl" x="-100%" y="-100%" width="300%" height="300%"><feGaussianBlur stdDeviation="4"/></filter>` +
      `<g id="rg" mask="url(#m)" fill="none" stroke-width="3">${pieces}</g><radialGradient id="ha"><stop offset="0" stop-color="${c[0]}" stop-opacity=".5"/><stop offset="1" stop-color="${c[0]}" stop-opacity="0"/></radialGradient></defs>` +
      `<g transform="translate(15 15)"><g class="bg"><circle r="26" fill="url(#ha)"/><use href="#rg" filter="url(#gl)"/></g><circle r="${R}" fill="none" stroke="#fff" stroke-opacity=".13" stroke-width="3"/><use href="#rg"/><g transform="scale(.82)">${mark}</g></g>`,
  }
}

export function island(l: Look): Looked {
  const { Box, Svg } = l.ui
  const ends: number[] = []
  const T = l.total
  const budget = Math.min(4, stripBudget(l.list.length))
  const tree = (
    <Box flexDirection="column" gap={0.4}>
      {l.list.map(p => {
        const w = where(p)
        const isDone = p.state === 'done'
        const r = ring(p, l.now)
        ends.push(r.end)
        const { lead, rest } = say(p)
        const v = pick(p, l.now, budget)
        // the island keeps its helpers to one phrase; the same switch that folds them elsewhere opens it here
        const isOpen = !!p.isFolded && v !== null
        const has = !isOpen && v !== null
        const count = isDone ? plural(w.total, 'step') : `${w.pos} of ${w.total}`
        const countW = wide(count, 500)
        const title = cut(p.title, (T - 34 - countW - 30) * 0.5, 600)
        const titleEnd = 34 + wide(title, 600)
        const strong = p.state === 'running' ? '' : isDone ? (p.endedAt ? `Done in ${lead}` : 'Done') : lead
        const strongW = strong ? wide(strong, 600) + 7 : 0
        const words = isDone ? '' : rest
        const phrase = has ? phraseOf(p, l.now, T - 16 - countW - 16 - (titleEnd + 8 + strongW + wide(words, 400) + 16), l.isLive !== false) : null
        const tucked = has && !phrase ? 9 + tuckW(p, l.now) : 0
        const at = titleEnd + tucked + 8
        const phraseW = phrase ? phrase.w + 16 : 0
        const room = T - 16 - countW - 16 - phraseW - at - strongW
        const Y = 19.6
        const H = PILL + (isOpen && v ? (v.shown.length + (v.more ? 1 : 0)) * 20 + 9 : 0)
        const body =
          `<style>.t{font:600 13px ${UI};fill:#fff}.s{font:400 13px ${UI};fill:#A1A1A6}.q{fill:#fff}.k{font:600 13px ${UI};fill:${LIGHT[p.state]}}.c{font:500 13px ${UI};font-variant-numeric:tabular-nums;fill:${p.state === 'running' ? LIGHT.running : '#A1A1A6'}}` +
          `.hn{font:400 12px ${UI}}.hi{fill:#E8E8EC}.hd{fill:#A1A1A6}.hw{fill:${LIGHT.needs_input}}.he{fill:${LIGHT.error}}.hl{display:block;stroke:#2E2E33}@media (prefers-color-scheme:light){.hl{display:none}}` +
          `.bg{opacity:.6}${l.isTwinkling || p.state === 'needs_input' ? '.bg{animation:bg 3.6s ease-in-out infinite;animation-delay:var(--s)}' : ''}svg{--s:-{{T:${Math.round(p.startedAt)}}}s}.bb{animation:bb 1.8s ease-in-out infinite;animation-delay:-{{T:${Math.round(p.startedAt)}}}s}.pu{animation:bb 2.4s ease-in-out infinite;animation-delay:-{{T:${Math.round(p.startedAt)}}}s}` +
          `@keyframes bg{50%{opacity:${p.state === 'needs_input' ? 1 : 0.85}}}@keyframes bb{50%{opacity:.5}}${CLOCK_CSS}${WORD_CSS}.pc{font:400 12px ${UI}}.cc0{fill:currentColor}${STILL_CSS}@media (prefers-reduced-motion:reduce){.bg,.bb,.pu{animation:none}${STILL_REDUCED}}</style>` +
          `<defs><clipPath id="cp"><rect width="${T}" height="${H}" rx="15"/></clipPath></defs>` +
          `<rect width="${T}" height="${H}" rx="15" fill="#0B0B0C"/><g clip-path="url(#cp)">${r.html}</g><rect class="hl" x=".5" y=".5" width="${T - 1}" height="${H - 1}" rx="14.5" fill="none"/>` +
          `<text x="34" y="${Y}" class="t">${esc(title)}</text>` +
          (strong ? `<text x="${at.toFixed(1)}" y="${Y}" class="k">${esc(strong)}</text>` : '') +
          (words && room > 24 ? `<text x="${(at + strongW).toFixed(1)}" y="${Y}" class="s${strong ? ' q' : ''}">${esc(cut(words, room, 400))}</text>` : '') +
          (phrase ? phrase.html(T - 16 - countW - 16, 19.2, 'hd', true) : '') +
          (tucked ? `<g style="color:${LIGHT[STATE_OF[helpersOf(p, l.now)?.lead ?? 'running']]}">${tuck(p, l.now, titleEnd + 9, 15, 'hd', 'cc0')}</g>` : '') +
          `<text x="${T - 16}" y="${Y}" text-anchor="end" class="c">${count}</text>` +
          (isOpen && v ? v.shown.map((a, i) => islandLine(a, T, PILL + i * 20)).join('') + (v.more ? `<text x="34" y="${PILL + v.shown.length * 20 + 12}" class="hn hd">+${v.more} more</text>` : '') : '')
        return (
          <Box key={`bar-${p.id}`} flexDirection="column">
            <Svg source={liveSource(svg(T, H, body), l.now)} alt={altOf(p)} width={T} height={H} />
            {islandControls(l, p, v !== null, isOpen, Math.ceil(countW + 16 + phraseW))}
          </Box>
        )
      })}
    </Box>
  )
  return { tree, ends }
}

function islandLine(a: AgentRun, T: number, y: number) {
  const word = cut(helperWord(a), T * 0.25, 400, 12)
  const room = T - 16 - 48 - 14 - (word ? wide(word, 400, 12) + 16 : 0) - 34
  const color = LIGHT[STATE_OF[a.state]]
  return (
    `<circle cx="15" cy="${y + 7.8}" r="3" fill="${color}"${a.state === 'running' ? ' class="pu"' : ''}/><text x="34" y="${y + 12}" class="hn hi">${esc(cut(a.title, room, 400, 12))}</text>` +
    beforeClock(a, T - 16, y + 12, `hn ${a.state === 'waiting' ? 'hw' : a.state === 'error' ? 'he' : 'hd'}`, word) +
    clockOf(a, T - 16, y, 'hn hd')
  )
}

// the count gives way to the time so far and the controls, on the island's own black
function islandControls(l: Look, p: Plan, hasFold: boolean, isOpen: boolean, least: number) {
  const icons = ICON_W + (hasFold ? ICON_W : 0)
  const isDone = p.state === 'done'
  const w = Math.max(least, icons + 8 + (isDone ? 0 : 58)) + 28
  const xClose = w - 8 - ICON_W / 2
  const body =
    `<style>.cw{font:500 12px ${UI};font-variant-numeric:tabular-nums;fill:#A1A1A6}.ic{stroke:#E8E8EC}${CLOCK_CSS}</style><defs><linearGradient id="f"><stop offset="0" stop-color="#0B0B0C" stop-opacity="0"/><stop offset="${(24 / w).toFixed(3)}" stop-color="#0B0B0C"/></linearGradient></defs>` +
    `<path d="M0 1H${w - 15}a14 14 0 0 1 0 28H0z" fill="url(#f)"/>` +
    (isDone ? '' : liveClock(w - 8 - icons - 54, 7.2, p.startedAt, 'ck', 'cw')) +
    (hasFold ? icon(isOpen ? 'fold' : 'unfold', xClose - ICON_W, PILL / 2, 'ic') : '') +
    icon('close', xClose, PILL / 2, 'ic')
  return controls(l, p, { H: PILL, W: w, picture: svg(w, PILL, body), hasFold, pad: 8 })
}

export const LOOKS: Record<string, (l: Look) => Looked> = { pixel, poster, island }
