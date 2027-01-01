import type { Effort } from '../types'
import { GRID, gridRows, motion, waveStops } from './motion'

// The dashboard band in its three new looks, drawn from plain values: nothing here reads or writes the chat (no $).
//   pixel   a small capsule track with the progress bar's pixel stream and a pill riding on it
//   poster  flat blocks of colour, the sister of the My Chats panel
//   island  a black capsule with a phone's signal bars, like a live activity
// One rule for all: quiet until it matters. At rest the level leads in colour and at most four things show; the cache
// time, Compact and settings come while the pointer is over the row (always to the left of what rests, so nothing moves);
// the cache time and Handoff come by themselves when they matter.
//
// Every shape and word is an Svg of a known size, so the spacing is exact; the presses are blank Buttons laid over them.

export type Design = 'pixel' | 'poster' | 'island' | 'classic'
export const DESIGNS: readonly Design[] = ['pixel', 'poster', 'island', 'classic']

export type DashView = {
  design: Exclude<Design, 'classic'>
  light: boolean
  /** The effort in use, or undefined where none is known (a new chat) or there is none (Haiku). */
  level: Effort | undefined
  /** The level before this one and how long ago it changed, for the pill's glide. */
  was: Effort | undefined
  since: number
  auto: boolean
  /** Auto waits: an effort change would rewrite this model's cache. */
  paused: boolean
  judging: boolean
  /** A level can be picked though none is in use yet (a new chat). */
  canPick?: boolean
  model: string | null
  context: { percent: number; tokens: number; window: number } | null
  /** Minutes the prompt cache stays warm (0: under a minute), or null where there is none to show. */
  cache: number | null
  /** Milliseconds left, for the last minutes' ticking figure. */
  cacheMs: number
  /** Whether Handoff stands in the row, and whether it was advised just now. */
  handoff: 'none' | 'quiet' | 'advised'
  /** Why a handoff would suit. */
  advice: string
  canCompact: boolean
  /** The cache's last minutes: a warm-up can be sent (offer), is on its way, or was done a moment ago. */
  warm?: 'offer' | 'busy' | 'done' | null
  /** How often the chat will still warm itself without a message. */
  warmsLeft?: number
  /** The judge's line, where it is switched on. */
  note: string
  /** A reply is running: the pixels stream faster. */
  isWorking: boolean
  now: number
  /** The band's width in cells, or undefined where the surface does not say. */
  columns: number | undefined
}
export type DashActs = { level?: (level: Effort) => unknown; auto: () => unknown; compact: () => unknown; warm?: () => unknown; receipt?: () => unknown; handoff: () => unknown; settings: () => unknown }

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Part = any
export type DashEls = { Box: Part; Button: Part; Svg: Part; Text?: Part }

// --- Colours ---------------------------------------------------------------------------------------------------------

const LEVELS: readonly Effort[] = ['low', 'medium', 'high', 'xhigh', 'max']
const NAMES: Record<Effort, string> = { low: 'Low', medium: 'Medium', high: 'High', xhigh: 'XHigh', max: 'Max' }
/** A colour three ways: a fill under white words, words on a dark app, words on a light one (4.5:1 on its own tint). */
type Tone = { fill: string; dark: string; light: string }
const TONES: Record<Effort | 'run' | 'amber' | 'red', Tone> = {
  low: { fill: '#0B7C9E', dark: '#4CC9F0', light: '#096682' },
  medium: { fill: '#2B6BF3', dark: '#7FA9FF', light: '#2358C7' },
  high: { fill: '#7A5AE0', dark: '#A994FF', light: '#644AB8' },
  xhigh: { fill: '#D1480D', dark: '#FF9257', light: '#A73A0A' },
  max: { fill: '#D92662', dark: '#FF7DA3', light: '#AE1E4E' },
  run: { fill: '#7A5AE0', dark: '#A994FF', light: '#644AB8' },
  amber: { fill: '#B45F00', dark: '#FFB340', light: '#904C00' },
  red: { fill: '#D1343C', dark: '#FF7B7B', light: '#AB2B31' },
}
type Ink = { ink: string; dim: string; dimOnTint: string; paper: string; grey: string; isLight: boolean }
const LIGHT: Ink = { ink: '#1D1D1F', dim: '#66666B', dimOnTint: '#545459', paper: '#FFFFFF', grey: '#5C5C61', isLight: true }
const DARK: Ink = { ink: '#F5F5F7', dim: '#A1A1A6', dimOnTint: '#BCBCC1', paper: '#1D1D1F', grey: '#6A6A70', isLight: false }
/** The same, once more: words over their own colour where it stands thicker (the poster's tank). */
const DEEP = { red: { dark: '#FFC2C2', light: '#8F1F26' }, amber: { dark: '#FFD08A', light: '#7A3F00' } }
const say = (t: Tone, k: Ink) => (k.isLight ? t.light : t.dark)
/** Context used: ink up to 60%, amber to 80%, red above. */
const contextTone = (percent: number): Tone | null => (percent > 80 ? TONES.red : percent > 60 ? TONES.amber : null)
const cacheTone = (minutes: number): Tone | null => (minutes > 20 ? null : minutes > 5 ? TONES.amber : TONES.red)

// --- Words -----------------------------------------------------------------------------------------------------------

const SANS = "system-ui,-apple-system,'Segoe UI',sans-serif"
const DIN = "'DIN Condensed','Avenir Next Condensed',sans-serif"
/** Widths of one letter in hundredths of the size, measured in Chromium on a Mac (SF Pro 600 and 400, DIN Condensed). */
const WIDE: Record<'bold' | 'plain' | 'din', Record<string, number>> = {
  bold: { M: 85, m: 84, W: 95, w: 77, i: 23, l: 23, j: 23, t: 34, f: 34, r: 35, I: 25, ' ': 20, '%': 86, ':': 23, '·': 23, '.': 23, '1': 47, O: 75, C: 70, D: 69, H: 72, A: 67, X: 67, s: 50, c: 53, x: 51, k: 52, S: 62 },
  plain: { M: 83, m: 80, W: 92, w: 72, i: 21, l: 20, j: 21, t: 30, f: 30, r: 31, I: 23, ' ': 21, '%': 81, ':': 22, '·': 22, '.': 22, '1': 44, O: 73, C: 69, D: 68, H: 70, A: 64, X: 64, s: 47, c: 50, x: 47, k: 49, S: 59 },
  din: { M: 56, m: 59, W: 59, w: 54, i: 19, l: 19, j: 19, t: 20, f: 22, r: 28, I: 20, ' ': 19, '%': 35, ':': 19, '·': 19, '.': 19, '1': 37, O: 43, C: 41, D: 43, H: 43, A: 41, X: 39, s: 35, c: 37, x: 33, k: 39, S: 41 },
}
const REST = { bold: [56, 64], plain: [54, 61], din: [38, 38] } as const
function wide(text: string, size: number, face: keyof typeof WIDE): number {
  let w = 0
  for (const ch of text) w += WIDE[face][ch] ?? (/[A-Z0-9]/.test(ch) ? REST[face][1] : REST[face][0])
  // SF is set a little looser at text sizes than at the size it was measured at.
  return Math.ceil((w * size) / 100 + (face === 'din' ? 0 : [...text].length * 0.55))
}
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
/** A word whose capitals are centred on `cy`. `at` is its left edge, its middle or its right edge, as `anchor` says. */
function word(text: string, at: number | string, cy: number, o: { size?: number; weight?: number; fill: string; anchor?: 'middle' | 'end'; din?: boolean; cls?: string }): string {
  const size = o.size ?? 13
  const y = cy + size * (o.din ? 0.356 : 0.3525)
  return `<text${o.cls ? ` class="${o.cls}"` : ''} x="${at}" y="${y.toFixed(2)}" font-family="${o.din ? DIN : SANS}" font-size="${size}" font-weight="${o.din ? 700 : (o.weight ?? 400)}" fill="${o.fill}"${o.anchor ? ` text-anchor="${o.anchor}"` : ''} style="font-variant-numeric:tabular-nums">${esc(text)}</text>`
}
const f = (n: number) => +n.toFixed(2)
const svg = (w: number | string, h: number, body: string) => `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"${typeof w === 'number' ? ` viewBox="0 0 ${w} ${h}"` : ''}>${body}</svg>`
const STILL = '@media (prefers-reduced-motion:reduce){*{animation:none!important}}'

// --- Shared drawings -------------------------------------------------------------------------------------------------

/** The context ring, 16 px. */
function ring(x: number, cy: number, percent: number, color: string, rest: string): string {
  const r = 6.5
  const c = 2 * Math.PI * r
  const p = Math.max(0, Math.min(100, percent))
  const on = p <= 0 ? '' : `<circle cx="${x + 8}" cy="${cy}" r="${r}" fill="none" stroke="${color}" stroke-width="2.6" stroke-linecap="round" stroke-dasharray="${f((c * p) / 100)} ${f(c)}" transform="rotate(-90 ${x + 8} ${cy})"/>`
  return `<circle cx="${x + 8}" cy="${cy}" r="${r}" fill="none" stroke="${rest}" stroke-width="2.6"/>${on}`
}
/** Settings as two sliders, 14 px: the shape of what it opens, and lighter than a cog at this size. */
function sliders(cx: number, cy: number, color: string): string {
  const row = (y: number, knob: number) =>
    `<path d="M${f(cx - 6.5)} ${y}H${f(cx + knob - 2.1)}M${f(cx + knob + 2.1)} ${y}H${f(cx + 6.5)}"/><circle cx="${f(cx + knob)}" cy="${y}" r="2.1"/>`
  return `<g fill="none" stroke="${color}" stroke-width="1.5" stroke-linecap="round">${row(cy - 3.5, 2.6)}${row(cy + 3.5, -2.6)}</g>`
}
/** Compact as two arrows meeting, 14 px, for a narrow row. */
function squeeze(cx: number, cy: number, color: string): string {
  return `<path d="M${cx} ${cy - 7}V${cy - 2.2}M${cx - 2.8} ${f(cy - 4.6)}L${cx} ${f(cy - 1.8)}L${cx + 2.8} ${f(cy - 4.6)}M${cx} ${cy + 7}V${cy + 2.2}M${cx - 2.8} ${f(cy + 4.6)}L${cx} ${f(cy + 1.8)}L${cx + 2.8} ${f(cy + 4.6)}" fill="none" stroke="${color}" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>`
}
/** The cache's words: whole minutes while there is time, to the second in the last five (one frame a second, so the
 * row is not redrawn for it). */
function cacheWords(v: DashView): { text: string; frames: string[] | null } {
  const m = v.cache ?? 0
  if (m > 5) return { text: `${m} min`, frames: null }
  const start = Math.max(0, Math.ceil(v.cacheMs / 1000))
  const at = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
  return { text: '0:00', frames: Array.from({ length: Math.min(75, start + 1) }, (_, j) => at(start - j)) }
}
function cacheText(v: DashView, x: number, cy: number, o: Parameters<typeof word>[3]): string {
  const c = cacheWords(v)
  if (!c.frames) return word(c.text, x, cy, o)
  const last = c.frames.length - 1
  return (
    `<style>.t{opacity:0;animation:t 1s step-end 1}@keyframes t{0%{opacity:1}100%{opacity:0}}</style>` +
    c.frames.map((s, j) => word(s, x, cy, { ...o, cls: 't' }).replace('style="', `style="animation-delay:${j}s;${j === last ? 'animation-duration:100000s;' : ''}`)).join('')
  )
}
const kilo = (n: number) => (n >= 1_000_000 ? `${+(n / 1_000_000).toFixed(1)}M` : `${Math.round(n / 1000)}k`)
/** What the ring and the cache time mean, in one line. */
function tipWords(v: DashView, isShort: boolean): string {
  const ctx = v.context ? `${kilo(v.context.tokens)} of ${kilo(v.context.window)} tokens` : ''
  const m = v.cache
  const warm = m === null ? '' : m > 20 ? `cache warm for ${m} min, so the next message is cheap` : `cache cools in ${m > 0 ? `${m} min` : 'under a minute'}: send soon, or it rereads everything`
  const line = (isShort ? [ctx || warm] : [ctx, warm]).filter(Boolean).join(' · ')
  return line.charAt(0).toUpperCase() + line.slice(1)
}

// --- The row's pieces ------------------------------------------------------------------------------------------------

/** One cell of the band in px: offsets are given in cells. */
const CELL = 7.9
const ROW = 'dash-row'
const CLEAR = '#00000000'

type Cell = {
  key: string
  w: number
  h: number
  art: string
  alt: string
  /** Drawn over the art while the pointer is on it. */
  over?: string
  press?: () => unknown
  /** A line that shows to its left while the pointer is on it. */
  tip?: { w: number; art: string } | null
  /** Shows only while the pointer is over the row. */
  onHover?: boolean
}

/** A piece of the row: its art, the art under the pointer, its tip, and a blank button over all of it. */
function cell({ Box, Button, Svg }: DashEls, c: Cell) {
  const scope = `dash-at-${c.key}`
  const layer = { position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, alignItems: 'center', justifyContent: 'center' } as const
  return (
    <Box key={`${c.key}-cell`} position="relative" flexShrink={0} flexDirection="row" alignItems="center"
      {...(c.onHover ? { display: 'none', hover: { scope: ROW, display: 'flex' } } : {})}>
      <Box key={`${c.key}-at`} position="relative" flexShrink={0} flexDirection="row" alignItems="center" hover={{ scope }}>
        <Svg source={c.art} alt={c.alt} width={c.w} height={c.h} />
        {c.over ? (
          <Box {...layer} display="none" hover={{ scope, display: 'flex' }}>
            <Svg source={c.over} alt="" width={c.w} height={c.h} />
          </Box>
        ) : null}
        {c.tip ? (
          <Box position="absolute" top={0} bottom={0} right={f((c.w + 4) / CELL)} alignItems="center" display="none" hover={{ scope, display: 'flex' }}>
            <Svg source={c.tip.art} alt="" width={c.tip.w} height={c.h} />
          </Box>
        ) : null}
        {c.press ? (
          <Box {...layer} overflow="hidden">
            <Button key={c.key} plain label={'\u00a0'.repeat(Math.max(1, Math.floor((c.w - 20) / 4)))} hover={{ backgroundColor: CLEAR }} onPress={c.press} />
          </Box>
        ) : null}
      </Box>
    </Box>
  )
}
const gap = ({ Svg }: DashEls, key: string, w: number) => <Svg key={key} source={svg(w, 1, '')} alt="" width={w} height={1} />
/** The room that is left. The pointer over the row brings the judge's line into it, fading out at its end. */
function middle({ Box, Svg }: DashEls, v: DashView, tall: number, color: string) {
  if (!v.note || isNarrow(v)) return <Box key="dash-middle" flexGrow={1} />
  const art = `<defs><linearGradient id="e" x1="0" x2="1"><stop offset=".86" stop-color="#fff"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient><mask id="m"><rect width="100%" height="${tall}" fill="url(#e)"/></mask></defs><g mask="url(#m)">${word(v.note, 14, tall / 2, { size: 12, fill: color })}</g>`
  return (
    <Box key="dash-middle" flexGrow={1} flexShrink={1} minWidth={0} overflow="hidden">
      <Box key="dash-note" flexGrow={1} flexShrink={1} minWidth={0} display="none" hover={{ scope: ROW, display: 'flex' }}>
        <Svg source={svg('100%', tall, art)} alt={v.note} width={1600} height={tall} />
      </Box>
    </Box>
  )
}
// Under this the pointer's extra pieces would push Auto off the right edge.
const isNarrow = (v: DashView) => v.columns !== undefined && v.columns < (v.handoff !== 'none' ? 84 : 76)
/** Nothing but the needed when a narrow row has more to say. */
const isTight = (v: DashView) => isNarrow(v) && (v.handoff !== 'none' || (v.cache !== null && cacheTone(v.cache) !== null))
const autoWord = (v: DashView) => (v.auto && v.paused ? 'Auto paused' : v.design !== 'pixel' ? 'Auto' : v.auto ? 'Auto on' : 'Auto off')

// --- A: the pixel pill -----------------------------------------------------------------------------------------------

/** The progress bar's stream in small: a grid of 2 px dots, 3 px apart in 7 rows, that stands still; a wave of light rolls
 * over it from the pill to the start, one gradient that glides at the screen's own rate, and some dots flicker on their
 * own on a slow beat. */
const COLS = 89
const DOT_COLS = 56 // the widest track's
const FLICKERS = 12
const hash = (a: number, b: number, k: number) => {
  let x = (Math.imul(a, 374761393) + Math.imul(b, 668265263) + Math.imul(k, 1442695041)) | 0
  x = Math.imul(x ^ (x >>> 13), 1274126177)
  return ((x ^ (x >>> 16)) >>> 0) / 4294967296
}
const WAVE = (() => {
  const raw = Array.from({ length: COLS }, (_, i) => hash(i, 0, 5))
  const soft = raw.map((_, i) => {
    let sum = 0
    let weight = 0
    for (let d = -5; d <= 5; d++) {
      const k = Math.exp(-(d * d) / 9)
      sum += raw[(i + d + COLS) % COLS] * k
      weight += k
    }
    return sum / weight
  })
  const lo = Math.min(...soft)
  const hi = Math.max(...soft)
  return soft.map(s => 0.42 + (0.44 * (s - lo)) / (hi - lo)).filter((_, i) => i % 3 === 0)
})()
const DOTS = Array.from({ length: FLICKERS }, (_, k) => {
  let d = ''
  for (let r = 0; r < 7; r++) for (let c = 0; c < DOT_COLS; c++) if (Math.floor(hash(c, r, 302) * FLICKERS) === k) d += `M${c * 3} ${r * 3 + 1}h2v2h-2z`
  return d
})
const BEAT = 0.1
const FLICKER_CSS = DOTS.map((_, k) => {
  const ticks = 24 + Math.round(hash(k, 1, 11) * 24)
  const frames: string[] = []
  let level = 0
  for (let t = 0, i = 0; t < ticks - 1; i++) {
    frames.push(`${f((t / ticks) * 100)}%{fill-opacity:${[0, 0.35, 0.65, 0.95][level]}}`)
    t += 1 + Math.round(hash(k, i, 13) * 2)
    const u = hash(k, i, 15)
    level = u < 0.4 ? Math.max(0, level - 1) : u < 0.8 ? Math.min(3, level + 1) : 0
  }
  return { css: `@keyframes q${k}{${frames.join('')}}`, ticks }
})

const TRACK_H = 22
const PILL_PAD = 11
/** The last track drawn at each width. The app keeps a picture that comes again letter for letter, and what moves in it runs
 * on; with one letter changed it builds it anew and the stream stutters. The band is drawn about twice a second while
 * Claude works, so the time is written into the picture only when something it shows has changed. */
const standing = new Map<string, { shows: string; art: string }>()
function pixelTrack(v: DashView, k: Ink, W: number): string {
  const shows = JSON.stringify([v.level, v.judging, v.canPick, v.isWorking, v.was !== v.level && v.since < 1600 ? v.was : null])
  const at = `${W} ${k.isLight}`
  const last = standing.get(at)
  if (last?.shows === shows) return last.art
  const art = drawTrack(v, k, W)
  standing.set(at, { shows, art })
  return art
}
function drawTrack(v: DashView, k: Ink, W: number): string {
  const H = TRACK_H
  const level = v.judging ? undefined : v.level
  const tone = v.judging ? TONES.run : level ? TONES[level] : null
  const name = v.judging ? 'Deciding' : level ? NAMES[level] : v.canPick ? 'Ready' : 'No levels'
  const pw = wide(name, 13, 'bold') + PILL_PAD * 2
  const put = (i: number, w: number) => w / 2 + ((W - w) * i) / 4
  const at = level ? LEVELS.indexOf(level) : 2
  const x = put(at, pw)
  // A new level: the pill glides over from the old one, the fill with it.
  const from = level && v.was && v.was !== level && v.since < 1600 ? put(LEVELS.indexOf(v.was), pw) : x
  const glide = (what: string) => `animation:${what} .7s cubic-bezier(.2,.8,.2,1) ${f(-v.since / 1000)}s both`
  const color = tone ? tone.fill : k.grey
  const reach = v.judging ? W : x
  // On a dark app the dots are the colour lifted towards white; on a light one the colour itself, which stands out more.
  const dot = tone ? (k.isLight ? tone.fill : tone.dark) : color
  const speed = v.judging ? 20 : v.isWorking ? 10 : 5
  const T = COLS / speed
  const lag = (s: number) => f(-((v.now / 1000) % s))
  const live = v.judging || v.isWorking
  const css =
    (live ? `.w{animation:w ${f(T)}s linear ${lag(T)}s infinite}@keyframes w{to{transform:translateX(-${COLS * 3}px)}}` : '') +
    (live ? FLICKER_CSS.map((q, i) => `${q.css}.q${i}{fill-opacity:0;animation:q${i} ${f(q.ticks * BEAT)}s step-end ${lag(q.ticks * BEAT)}s infinite}`).join('') : '') +
    (from !== x ? `.g{${glide('g')}}@keyframes g{from{transform:translateX(${f(from - x)}px)}}` : '') +
    STILL
  // The harder Claude thinks, the faster the pulses come and the more sparks they throw; at rest there are none.
  const heat = v.judging ? 2 : at
  const moving = tone
    ? motion({ W, H, reach, x, kw: pw, glow: tone.dark, deep: tone.fill, kind: live || from !== x ? 'flow' : 'rest', every: [4.4, 3.6, 2.8, 2.1, 1.5][heat] ?? 2.8, sparks: [3, 4, 6, 8, 11][heat] ?? 6, beat: f((v.now / 1000) % 1000).toString(), since: from !== x ? f(v.since / 1000).toString() : null, isLight: k.isLight })
    : null
  const stream = tone
    ? `<g clip-path="url(#p)"><g class="g"><g clip-path="url(#r)"><rect x="-${W}" width="${f(reach + W)}" height="${H}" fill="url(#b)"/>` +
      `<path ${GRID} stroke="url(#wv)" mask="url(#f)" d="${gridRows(reach)}"/>` +
      (live ? DOTS.map((d, i) => `<path class="q${i}" fill="url(#kf)" d="${d}"/>`).join('') : '') +
      `</g></g></g>`
    : ''
  // A dot for each level still ahead, evenly over the track that is left.
  const end = x + pw / 2
  const left = level ? LEVELS.length - 1 - at : 0
  const spots = tone ? Array.from({ length: left }, (_, i) => end + ((W - 4 - end) * (i + 0.5)) / left) : [-2, -1, 1, 2].map(i => W / 2 + Math.sign(i) * (pw / 2 + (((W - pw) / 2 - 4) * (Math.abs(i) - 0.5)) / 2))
  const stops = spots.map(c => `<circle cx="${f(c)}" cy="${H / 2}" r="1.5" fill="${k.isLight ? '#7C7C82' : '#8E8E93'}"/>`).join('')
  return svg(W, H,
    `<style>${css}${moving?.css ?? ''}</style><defs>${moving?.defs ?? ''}<clipPath id="p"><rect width="${W}" height="${H}" rx="${H / 2}"/></clipPath><clipPath id="r"><rect x="-${W}" width="${f(reach + W)}" height="${H}"/></clipPath>` +
    `<linearGradient id="b" gradientUnits="userSpaceOnUse" x1="0" x2="${f(reach)}"><stop offset="0" stop-color="${color}" stop-opacity=".1"/><stop offset="1" stop-color="${color}" stop-opacity="${k.isLight ? 0.3 : 0.42}"/></linearGradient>` +
    `<linearGradient id="fg" gradientUnits="userSpaceOnUse" x1="0" x2="${f(reach)}"><stop offset="0" stop-color="#fff" stop-opacity="${v.judging ? 0.6 : 0.3}"/><stop offset=".7" stop-color="#fff"/></linearGradient><mask id="f" maskUnits="userSpaceOnUse" x="0" y="0" width="${W}" height="${H}"><rect width="${W}" height="${H}" fill="url(#fg)"/></mask>` +
    `<linearGradient id="wv" class="w" gradientUnits="userSpaceOnUse" x1="0" x2="${COLS * 3}" spreadMethod="repeat">${waveStops(WAVE, `stop-color="${dot}"`)}</linearGradient>` +
    (live ? `<linearGradient id="kf" gradientUnits="userSpaceOnUse" x1="0" x2="${f(reach)}"><stop offset="0" stop-color="${k.isLight ? color : '#fff'}" stop-opacity="${v.judging ? 0.6 : 0.3}"/><stop offset=".7" stop-color="${k.isLight ? color : '#fff'}"/></linearGradient>` : '') +
    `</defs><rect width="${W}" height="${H}" rx="${H / 2}" fill="#808080" fill-opacity="${k.isLight ? 0.15 : 0.2}"/>${stream}${stops}<g clip-path="url(#p)">${moving?.under ?? ''}${moving?.over ?? ''}</g>` +
    `<g class="g"><g class="mq"><rect x="${f(x - pw / 2)}" width="${pw}" height="${H}" rx="${H / 2}" fill="${color}"/>${word(name, f(x), H / 2, { weight: 600, fill: '#FFFFFF', anchor: 'middle' })}<g transform="translate(${f(x)} 0)">${moving?.pill ?? ''}</g></g></g>`)
}

/** A chip: a capsule with one word. */
function chip(label: string, h: number, o: { ground: string; opacity?: number; edge?: string; color: string; weight?: number; pad?: number }): { w: number; h: number; art: string } {
  const w = wide(label, 13, 'bold') + (o.pad ?? 11) * 2
  const e = o.edge ? 0.5 : 0
  return {
    w, h,
    art: svg(w, h, `<rect x="${e}" y="${e}" width="${w - 2 * e}" height="${h - 2 * e}" rx="${h / 2 - e}" fill="${o.ground}" fill-opacity="${o.opacity ?? 1}"${o.edge ? ` stroke="${o.edge}"` : ''}/>${word(label, w / 2, h / 2, { weight: o.weight ?? 600, fill: o.color, anchor: 'middle' })}`),
  }
}
const veil = (w: number, h: number, r: number, color: string, opacity: number) => svg(w, h, `<rect width="${w}" height="${h}" rx="${r}" fill="${color}" fill-opacity="${opacity}"/>`)
/** A tip: a dark capsule with one line. */
function tipPill(text: string, h: number, r: number, ground: string): { w: number; art: string } {
  const w = wide(text, 12, 'plain') + 22
  return { w, art: svg(w, h, `<rect width="${w}" height="${h}" rx="${r}" fill="${ground}"/>${word(text, 11, h / 2, { size: 12, fill: '#F5F5F7' })}`) }
}

/** The pieces A and C share: what comes on hover, the cache, the ring, Handoff and Auto, left to right. */
function tools(els: DashEls, v: DashView, k: Ink, act: DashActs, o: { h: number; space: number; tip: string; chips: { auto: ReturnType<typeof chip>; handoff: ReturnType<typeof chip> } }) {
  const { h, space } = o
  const narrow = isNarrow(v)
  const mid = h / 2
  const hot = v.cache === null ? null : cacheTone(v.cache)
  const tip = tipWords(v, narrow)
  const out: unknown[] = []
  // The pixel bar keeps every control in sight where there is room; the others bring them with the pointer.
  const isOpen = v.design === 'pixel' && !narrow
  const push = (cellOf: Cell, after = space) => pushed(isOpen ? { ...cellOf, onHover: false } : cellOf, after)
  const pushed = (c: Cell, after: number) => out.push(cell(els, c), ...(after > 0 ? [c.onHover ? cell(els, { key: `${c.key}-gap`, w: after, h: 1, art: svg(after, 1, ''), alt: '', onHover: true }) : gap(els, `${c.key}-gap`, after)] : []))
  // A round place for an icon, as wide as the row is tall.
  const icon = (draw: typeof sliders, color: string, back = '') => svg(h, h, `${back}${draw(h / 2, mid, color)}`)
  const round = `<circle cx="${h / 2}" cy="${mid}" r="${h / 2}" fill="${k.ink}" fill-opacity=".1"/>`
  push({ key: 'dash-settings', w: h, h, art: icon(sliders, k.dim), over: icon(sliders, k.ink, round), alt: 'Settings', press: act.settings, onHover: true }, narrow ? 2 : 4)
  if (v.canCompact) {
    if (narrow) push({ key: 'dash-compact', w: h, h, art: icon(squeeze, k.dim), over: icon(squeeze, k.ink, round), alt: 'Compact', press: act.compact, onHover: true }, 8)
    else {
      const c = chip('Compact', h, { ground: k.ink, opacity: 0, color: k.dim, weight: 400, pad: 9 })
      const over = chip('Compact', h, { ground: k.ink, opacity: 0.1, color: k.ink, weight: 400, pad: 9 })
      push({ key: 'dash-compact', ...c, over: over.art, alt: 'Compact', press: act.compact, onHover: true }, 8)
    }
  }
  if (v.cache !== null && !(narrow && !hot)) {
    const color = hot ? say(hot, k) : k.dim
    const words = cacheWords(v).text
    const lead = !narrow
    const lw = lead ? wide('Cache', 13, 'plain') + 4 : 0
    const w = lw + wide(words, 13, hot ? 'bold' : 'plain') + 1
    push({
      key: 'dash-cache', w, h, alt: `Cache ${words}`, onHover: !hot, tip: tip ? tipPill(tip, h, h / 2, o.tip) : null,
      art: svg(w, h, (lead ? word('Cache', 0, mid, { fill: color }) : '') + cacheText(v, lw, mid, { fill: color, weight: hot ? 600 : 400 })),
    }, v.warm ? 6 : space)
  }
  // The cache's last minutes: one press starts its hour again.
  if (v.warm && act.warm) {
    const color = say(v.warm === 'done' ? TONES.low : TONES.amber, k)
    const label = narrow ? (v.warm === 'done' ? 'Warm' : v.warm === 'busy' ? '…' : 'Warm up') : v.warm === 'done' ? 'Kept warm' : v.warm === 'busy' ? 'Warming…' : 'Keep warm'
    const plain = chip(label, h, { ground: color, opacity: 0.14, color, pad: 9 })
    const n = v.warmsLeft ?? 0
    const why = v.warm === 'offer' && !narrow ? tipPill(n > 0 ? `One more hour for a small price. It does this by itself too, ${n} more ${n === 1 ? 'time' : 'times'}` : 'One more hour for a small price, or the next message rereads everything', h, h / 2, o.tip) : null
    push({ key: 'dash-warm', ...plain, ...(v.warm === 'offer' ? { over: chip(label, h, { ground: color, opacity: 0.3, color, pad: 9 }).art, press: act.warm } : {}), alt: label, tip: why }, space)
  }
  if (v.context) {
    const p = Math.round(v.context.percent)
    const t = contextTone(p)
    const color = t ? say(t, k) : k.ink
    const label = `${p}%`
    const w = 16 + 6 + wide(label, 13, t ? 'bold' : 'plain') + 4
    push({ key: 'dash-ring', w, h, press: act.receipt, alt: `${p}% of context used`, tip: tip ? tipPill(tip, h, h / 2, o.tip) : null,
      art: svg(w, h, ring(0, mid, p, color, `${k.ink}26`) + word(label, 22, mid, { fill: color, weight: t ? 600 : 400 })) }, space)
  }
  if (v.handoff !== 'none') {
    const why = v.advice && !narrow ? tipPill(`A fresh chat would suit: ${v.advice}`, h, h / 2, o.tip) : null
    push({ key: 'dash-handoff', ...o.chips.handoff, over: veil(o.chips.handoff.w, h, h / 2, k.isLight ? '#FFFFFF' : '#000000', 0.16), alt: 'Handoff', press: act.handoff, tip: why }, 8)
  }
  push({ key: 'dash-auto', ...o.chips.auto, over: veil(o.chips.auto.w, h, h / 2, k.ink, 0.08), alt: v.auto ? 'Auto on' : 'Auto off', press: act.auto }, 0)
  return out
}

/** The track as a picker while the pointer is on it: the five levels by name, the one in use as a pill. */
const SHORT: Record<Effort, string> = { low: 'Low', medium: 'Med', high: 'High', xhigh: 'XHigh', max: 'Max' }
const PICKER_W = 208 // wide enough for the five names in a narrow row too, where it lies over the model's name
function picker(v: DashView, k: Ink, W: number): string {
  const H = TRACK_H
  const seg = W / LEVELS.length
  const words = LEVELS.map((l, i) => {
    const isOn = l === v.level
    const pill = isOn ? `<rect x="${f(i * seg + 1)}" y="1" width="${f(seg - 2)}" height="${H - 2}" rx="${(H - 2) / 2}" fill="${TONES[l].fill}"/>` : ''
    return pill + word(SHORT[l], f((i + 0.5) * seg), H / 2, { size: 11.5, weight: 600, fill: isOn ? '#FFFFFF' : say(TONES[l], k), anchor: 'middle' })
  })
  return svg(W, H, `<rect width="${W}" height="${H}" rx="${H / 2}" fill="${k.isLight ? '#E6E6E8' : '#343437'}"/>${words.join('')}`)
}
/** The track, and over it the picker with a blank button for each level. */
function track(els: DashEls, v: DashView, k: Ink, act: DashActs, W: number) {
  const { Box, Button, Svg } = els
  const H = TRACK_H
  const art = <Svg source={pixelTrack(v, k, W)} alt={`Effort: ${v.judging ? 'deciding' : v.level ? NAMES[v.level] : 'none yet'}`} width={W} height={H} />
  const choose = act.level
  if (!choose || !(v.level || v.canPick) || v.judging || v.paused || isTight(v)) return art
  const seg = PICKER_W / LEVELS.length
  const scope = 'dash-at-level'
  return (
    <Box key="dash-level" position="relative" flexShrink={0} flexDirection="row" alignItems="center" hover={{ scope }}>
      {art}
      <Box position="absolute" top={0} bottom={0} left={0} width={f(PICKER_W / CELL)} alignItems="center" display="none" hover={{ scope, display: 'flex' }}>
        <Svg source={picker(v, k, PICKER_W)} alt="Pick the effort yourself" width={PICKER_W} height={H} />
        <Box position="absolute" top={0} bottom={0} left={0} right={0} flexDirection="row" alignItems="center" overflow="hidden">
        {LEVELS.map(l => (
          <Box key={`level-${l}-at`} width={f(seg / CELL)} flexShrink={0} justifyContent="center" overflow="hidden">
            <Button key={`level-${l}`} plain label={'\u00a0'.repeat(Math.floor((seg - 14) / 4))} hover={{ backgroundColor: CLEAR }} onPress={() => choose(l)} />
          </Box>
        ))}
        </Box>
      </Box>
    </Box>
  )
}

function pixelRow(els: DashEls, v: DashView, act: DashActs) {
  const { Box, Svg } = els
  const k = v.light ? LIGHT : DARK
  const H = TRACK_H
  const narrow = isNarrow(v)
  const W = isTight(v) ? 108 : narrow ? 152 : 168
  const on = v.auto && !v.paused
  const auto = on
    ? chip('Auto on', H, { ground: TONES.run.fill, color: '#FFFFFF' })
    // Off is said in amber: then nothing sorts the jobs, and that must not be missed.
    : chip(autoWord(v), H, { ground: '#00000000', edge: say(TONES.amber, k), color: say(TONES.amber, k) })
  const handoff = v.handoff === 'advised'
    ? chip('Handoff', H, { ground: k.ink, color: k.paper })
    : chip('Handoff', H, { ground: k.ink, opacity: 0.1, color: k.ink, weight: 500 })
  const mw = v.model ? wide(v.model, 13, 'plain') : 0
  return (
    <Box key="dash" position="relative" flexDirection="row" alignItems="center" overflow="hidden" hover={{ scope: ROW }}>
      {track(els, v, k, act, W)}
      {v.model && !isTight(v) ? <Svg source={svg(mw + 10, H, word(v.model, 10, H / 2, { fill: k.dim }))} alt={v.model} width={mw + 10} height={H} /> : null}
      {/* While the warm-up is offered there is no room for the reason but a few letters, so it waits. */}
      {els.Text && v.note && !narrow && !(v.warm && (v.columns ?? 100) < 100) ? (
        <Box key="dash-why" flexGrow={1} flexShrink={1} minWidth={0} marginLeft={1.5} marginRight={1.5}>
          <els.Text key="dash-note" color={k.dim} wrap="truncate-end">{v.note}</els.Text>
        </Box>
      ) : <Box key="dash-middle" flexGrow={1} />}
      {tools(els, v, k, act, { h: H, space: 12, tip: '#1F1E1D', chips: { auto, handoff } })}
    </Box>
  )
}

// --- B: the poster ---------------------------------------------------------------------------------------------------

const BLOCK = 28
const BIG = 19
const CORNER = 6
const SPLIT = 6
/** Handoff wears My Chats' orange, with its dark words, so it never reads as the XHigh block. */
const ORANGE = { ground: '#FF5B2E', word: '#15120E' }
function block(label: string, o: { ground: string; opacity?: number; color: string; pad?: number; size?: number; h?: number; r?: number }): { w: number; h: number; art: string } {
  const size = o.size ?? BIG
  const h = o.h ?? BLOCK
  const w = wide(label, size, 'din') + (o.pad ?? 11) * 2
  return { w, h, art: svg(w, h, `<rect width="${w}" height="${h}" rx="${o.r ?? CORNER}" fill="${o.ground}" fill-opacity="${o.opacity ?? 1}"/>${word(label, w / 2, h / 2, { size, din: true, fill: o.color, anchor: 'middle' })}`) }
}
function posterLevel(v: DashView, k: Ink, isSmall: boolean): { w: number; h: number; art: string } {
  const level = v.judging ? undefined : v.level
  const tone = v.judging ? TONES.run : level ? TONES[level] : null
  const name = v.judging ? 'Deciding' : level ? NAMES[level] : v.auto ? 'Auto' : 'Off'
  const size = 6
  const step = 9
  const w = isSmall ? wide(name, BIG, 'din') + 24 : 126
  const mid = BLOCK / 2
  const lit = level ? LEVELS.indexOf(level) + 1 : 0
  const x0 = w - 13 - (4 * step + size)
  const squares = isSmall ? '' : LEVELS.map((_, i) => `<rect class="s${i}" x="${x0 + i * step}" y="${mid - size / 2}" width="${size}" height="${size}" rx="1" fill="#FFFFFF" fill-opacity="${i < lit || v.judging ? 1 : 0.32}"/>`).join('')
  const css = v.judging ? `<style>${LEVELS.map((_, i) => `.s${i}{animation:s 1.5s ease-in-out ${f(-((v.now / 1000) % 1.5) + i * 0.15 - 1.5)}s infinite}`).join('')}@keyframes s{0%,60%,100%{opacity:.35}25%{opacity:1}}${STILL}</style>` : ''
  return { w, h: BLOCK, art: svg(w, BLOCK, `${css}<rect width="${w}" height="${BLOCK}" rx="${CORNER}" fill="${tone ? tone.fill : k.grey}"/>${word(name, 13, mid, { size: BIG, din: true, fill: '#FFFFFF' })}${squares}`) }
}
/** The context as a tank over the free width: it stretches by itself, so its water is a share of whatever it gets. */
function tank(v: DashView, k: Ink): { art: string; label: number } {
  const p = v.context ? Math.round(v.context.percent) : null
  const t = p === null ? null : contextTone(p)
  const water = t ? t.fill : k.ink
  const mid = BLOCK / 2
  const text = p === null ? '' : `${p}%`
  const tw = wide(text, BIG, 'din')
  const deep = t ? DEEP[t === TONES.red ? 'red' : 'amber'] : null
  const label = deep ? (k.isLight ? deep.light : deep.dark) : k.ink
  return {
    label: 13 + tw + 6 + wide('context', 12, 'plain'),
    art: svg('100%', BLOCK,
      `<defs><clipPath id="c"><rect width="100%" height="${BLOCK}" rx="${CORNER}"/></clipPath></defs><g clip-path="url(#c)"><rect width="100%" height="${BLOCK}" fill="${k.ink}" fill-opacity=".07"/>` +
      (p === null ? '' : `<rect width="${Math.max(0, Math.min(100, p))}%" height="${BLOCK}" fill="${water}" fill-opacity="${t ? (k.isLight ? 0.2 : 0.45) : k.isLight ? 0.11 : 0.14}"/>`) +
      `</g>${p === null ? '' : word(text, 13, mid, { size: BIG, din: true, fill: label }) + `<text x="${13 + tw + 6}" y="${f(mid + BIG * 0.356)}" font-family="${SANS}" font-size="12" fill="${t ? label : k.dimOnTint}">context</text>`}`),
  }
}
function posterRow(els: DashEls, v: DashView, act: DashActs) {
  const { Box, Svg } = els
  const k = v.light ? LIGHT : DARK
  const narrow = isNarrow(v)
  const tight = isTight(v)
  const space = (key: string) => gap(els, key, SPLIT)
  const level = posterLevel(v, k, tight)
  const model = v.model && !tight ? block(v.model, { ground: k.ink, opacity: 0.08, color: k.ink, pad: 11 }) : null
  const on = v.auto && !v.paused
  const auto = on ? block('Auto', { ground: k.ink, color: k.paper, pad: 11 }) : block(autoWord(v), { ground: k.ink, opacity: 0.08, color: k.dimOnTint, pad: 11 })
  const hot = v.cache === null ? null : cacheTone(v.cache)
  const t = tank(v, k)
  const tip = tipWords(v, narrow)
  // What hover brings stands inside the tank, on plates of its own: the blocks keep their places.
  const PLATE = 20
  const plate = k.isLight ? '#FFFFFF' : '#47474B'
  const small = (label: string, color = k.ink) => block(label, { ground: plate, color, size: 14, h: PLATE, r: 3, pad: 8 })
  const face = (draw: typeof sliders, color: string) => svg(PLATE, PLATE, `<rect width="${PLATE}" height="${PLATE}" rx="3" fill="${plate}"/>${draw(PLATE / 2, PLATE / 2, color)}`)
  const plates: Cell[] = [
    { key: 'dash-settings', w: PLATE, h: PLATE, art: face(sliders, k.dimOnTint), over: face(sliders, k.ink), alt: 'Settings', press: act.settings },
    ...(v.canCompact
      ? [narrow
          ? { key: 'dash-compact', w: PLATE, h: PLATE, art: face(squeeze, k.dimOnTint), over: face(squeeze, k.ink), alt: 'Compact', press: act.compact }
          : { key: 'dash-compact', ...small('Compact', k.dimOnTint), over: small('Compact').art, alt: 'Compact', press: act.compact }]
      : []),
    ...(v.cache !== null && !hot && !narrow
      ? [{ key: 'dash-cache', ...small(`Cache ${cacheWords(v).text}`, k.dimOnTint), alt: 'Cache', tip: tip ? tipPill(tip, PLATE, 3, '#1F1E1D') : null }]
      : []),
  ]
  const clock = hot && v.cache !== null ? say(hot, k) : ''
  const cw = hot ? wide(cacheWords(v).text, BIG, 'din') : 0
  return (
    <Box key="dash" position="relative" flexDirection="row" alignItems="center" overflow="hidden" hover={{ scope: ROW }}>
      <Svg source={level.art} alt={`Effort: ${v.judging ? 'deciding' : v.level ? NAMES[v.level] : 'none yet'}`} width={level.w} height={BLOCK} />
      {space('dash-s1')}
      {model ? <Svg source={model.art} alt={v.model ?? ''} width={model.w} height={BLOCK} /> : null}
      {model ? space('dash-s2') : null}
      <Box key="dash-tank" position="relative" flexGrow={1} flexShrink={1} minWidth={0}>
        <Svg source={t.art} alt={v.context ? `${Math.round(v.context.percent)}% of context used` : 'Context'} width={4000} height={BLOCK} />
        {v.note && !narrow ? (
          <Box position="absolute" top={0} bottom={0} left={f((t.label + 2) / CELL)} right={f((plates.reduce((sum, p) => sum + p.w + 4, 0) + 4) / CELL)} alignItems="center">{middle(els, v, BLOCK, k.dimOnTint)}</Box>
        ) : null}
        <Box key="dash-plates" position="absolute" top={0} bottom={0} right={f(4 / CELL)} flexDirection="row" alignItems="center" display="none" hover={{ scope: ROW, display: 'flex' }}>
          {plates.map((p, i) => [cell(els, p), i < plates.length - 1 ? gap(els, `${p.key}-gap`, 4) : null])}
        </Box>
      </Box>
      {hot ? space('dash-s3') : null}
      {hot ? cell(els, { key: 'dash-cache', w: cw + 24 + (narrow ? 0 : 36), h: BLOCK, alt: `Cache ${cacheWords(v).text}`, tip: tip ? tipPill(tip, BLOCK, CORNER, '#1F1E1D') : null,
        art: svg(cw + 24 + (narrow ? 0 : 36), BLOCK, `<rect width="100%" height="${BLOCK}" rx="${CORNER}" fill="${k.isLight ? hot.fill : hot.dark}" fill-opacity="${k.isLight ? 0.16 : 0.2}"/>${cacheText(v, 12, BLOCK / 2, { size: BIG, din: true, fill: clock })}${narrow ? '' : `<text x="${12 + cw + 5}" y="${f(BLOCK / 2 + BIG * 0.356)}" font-family="${SANS}" font-size="12" fill="${clock}">cache</text>`}`) }) : null}
      {v.handoff !== 'none' ? space('dash-s4') : null}
      {v.handoff !== 'none'
        ? (() => {
            const b = v.handoff === 'advised' ? block('Handoff', { ground: ORANGE.ground, color: ORANGE.word, pad: 11 }) : block('Handoff', { ground: k.ink, opacity: 0.08, color: k.ink, pad: 11 })
            return cell(els, { key: 'dash-handoff', ...b, over: veil(b.w, BLOCK, CORNER, v.handoff === 'advised' ? '#FFFFFF' : k.ink, v.handoff === 'advised' ? 0.2 : 0.08), alt: 'Handoff', press: act.handoff,
              tip: v.advice && !narrow ? tipPill(`A fresh chat would suit: ${v.advice}`, BLOCK, CORNER, '#1F1E1D') : null })
          })()
        : null}
      {space('dash-s5')}
      {cell(els, { key: 'dash-auto', ...auto, over: veil(auto.w, BLOCK, CORNER, on ? k.paper : k.ink, on ? 0.16 : 0.08), alt: v.auto ? 'Auto on' : 'Auto off', press: act.auto })}
    </Box>
  )
}

// --- C: the island ---------------------------------------------------------------------------------------------------

const ISLAND = 30
const ISLE: Ink = { ink: '#FFFFFF', dim: '#A1A1A6', dimOnTint: '#AEAEB3', paper: '#0B0B0C', grey: '#6A6A70', isLight: false }
/** The phone's signal bars, each in its own colour of the cool-to-hot scale, with the level's light under them. */
function signal(v: DashView): { w: number; art: string } {
  const level = v.judging ? undefined : v.level
  const at = level ? LEVELS.indexOf(level) : -1
  const name = v.judging ? 'Deciding' : level ? NAMES[level] : v.auto ? 'Auto' : 'Off'
  const mid = ISLAND / 2
  const nw = wide(name, 13, 'bold')
  const showModel = v.model && !isTight(v)
  const mw = showModel ? wide(v.model as string, 13, 'plain') : 0
  const x0 = 14
  const base = mid + 7
  const bars = LEVELS.map((l, i) => {
    const h = 5 + i * 2.25
    const on = v.judging || i <= at
    return `<rect class="b${i}" x="${x0 + i * 5.5}" y="${f(base - h)}" width="3.5" height="${h}" rx="1.75" fill="${on ? (v.judging ? TONES.run.dark : TONES[l].dark) : '#FFFFFF'}"${on ? '' : ' fill-opacity=".2"'}/>`
  }).join('')
  const glow = v.judging ? TONES.run.dark : level ? TONES[level].dark : null
  const tx = x0 + 4 * 5.5 + 3.5 + 11
  const w = tx + nw + (showModel ? 8 + mw : 0)
  const css = v.judging ? `<style>${LEVELS.map((_, i) => `.b${i}{transform-origin:0 ${base}px;animation:b 1.1s ease-in-out ${f(-((v.now / 1000) % 1.1) + i * 0.12 - 1.1)}s infinite}`).join('')}@keyframes b{0%,100%{transform:scaleY(.55);opacity:.5}45%{transform:scaleY(1);opacity:1}}${STILL}</style>` : ''
  return {
    w,
    art: svg(w, ISLAND,
      `${css}<defs>${glow ? `<radialGradient id="g" gradientUnits="userSpaceOnUse" cx="${x0 + 13}" cy="${mid + 5}" r="52" gradientTransform="translate(0 ${f((mid + 5) * 0.45)}) scale(1 .55)"><stop offset="0" stop-color="${glow}" stop-opacity=".42"/><stop offset=".5" stop-color="${glow}" stop-opacity=".13"/><stop offset="1" stop-color="${glow}" stop-opacity="0"/></radialGradient>` : ''}` +
      `<clipPath id="c"><path d="M${w} 1H${ISLAND / 2}A${ISLAND / 2 - 1} ${ISLAND / 2 - 1} 0 0 0 ${ISLAND / 2} ${ISLAND - 1}H${w}Z"/></clipPath></defs>` +
      (glow ? `<rect width="${w}" height="${ISLAND}" fill="url(#g)" clip-path="url(#c)"/>` : '') +
      bars + word(name, tx, mid, { weight: 600, fill: '#FFFFFF' }) + (showModel ? word(v.model as string, tx + nw + 8, mid, { fill: ISLE.dim }) : '')),
  }
}
function islandRow(els: DashEls, v: DashView, act: DashActs) {
  const { Box, Svg } = els
  const k = ISLE
  const H = 22
  const s = signal(v)
  const on = v.auto && !v.paused
  const auto = on ? chip('Auto', H, { ground: '#FFFFFF', opacity: 0.17, color: '#FFFFFF' }) : chip(autoWord(v), H, { ground: '#FFFFFF', opacity: 0, edge: '#48484D', color: k.dim, weight: 500 })
  const handoff = v.handoff === 'advised' ? chip('Handoff', H, { ground: '#FFFFFF', color: '#0B0B0C' }) : chip('Handoff', H, { ground: '#FFFFFF', opacity: 0.1, color: '#FFFFFF', weight: 500 })
  const shell = v.light
    ? svg('100%', ISLAND, `<rect width="100%" height="${ISLAND}" rx="${ISLAND / 2}" fill="#0B0B0C"/>`)
    : svg('100%', ISLAND, `<rect x=".5" y=".5" style="width:calc(100% - 1px)" height="${ISLAND - 1}" rx="${(ISLAND - 1) / 2}" fill="#0B0B0C" stroke="#2E2E33"/>`)
  return (
    <Box key="dash" position="relative" flexDirection="row" alignItems="center" overflow="hidden" hover={{ scope: ROW }}>
      <Box key="dash-shell" position="absolute" top={0} left={0} right={0} bottom={0}>
        <Svg source={shell} alt="" width={4000} height={ISLAND} />
      </Box>
      <Box key="dash-signal" position="relative" flexShrink={0}>
        <Box position="absolute" top={0} left={0} />
        <Svg source={s.art} alt={`Effort: ${v.judging ? 'deciding' : v.level ? NAMES[v.level] : 'none yet'}${v.model ? `, ${v.model}` : ''}`} width={s.w} height={ISLAND} />
      </Box>
      {middle(els, v, H, k.dim)}
      <Box key="dash-tools" position="relative" flexShrink={0} flexDirection="row" alignItems="center">
        <Box position="absolute" top={0} left={0} />
        {tools(els, v, k, act, { h: H, space: 14, tip: '#3A3A3E', chips: { auto, handoff } })}
        {gap(els, 'dash-end', 4)}
      </Box>
    </Box>
  )
}

/** The dashboard band in the picked look. */
export function dashTree(els: DashEls, v: DashView, act: DashActs) {
  return v.design === 'pixel' ? pixelRow(els, v, act) : v.design === 'poster' ? posterRow(els, v, act) : islandRow(els, v, act)
}

// For the bands that take the dashboard's place (bands.tsx), so both are drawn with the same pieces.
export { CELL, chip, CLEAR, DARK, f, LIGHT, squeeze, STILL, svg, TONES, veil, wide, word }
export type { Ink, Tone }
