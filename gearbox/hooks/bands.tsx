import { chip, CLEAR, DARK, type DashEls, f, type Ink, LIGHT, squeeze, STILL, svg, type Tone, TONES, veil, wide, word } from './dash'

// The bands that take the dashboard's place for a while, in the pixel look: a cold cache, a full context, the handoff and
// compact bars, and the short cards (handing off, compacting, done). One 22 px row, flat on the app's own container: a
// solid pill says the state, a short line says what it means, the presses stand at the right as capsules, the main one
// solid. Drawn from plain values: nothing here reads or writes the chat (no $).
//
// The fields and pickers are the app's own, set into a capsule of the row's height.

const H = 22
/** One cell of the band in px: a zero of the app's 14 px font, measured on tools/render-band. */
const CH = 8.33
const GREEN: Tone = { fill: '#14833B', dark: '#4FD27F', light: '#106A30' }
export type Frame = {
  light: boolean
  /** The band's width in cells, or undefined where the surface does not say. */
  columns: number | undefined
  /** Milliseconds since this band took the place of another, or null once its entrance is over. */
  entered: number | null
  now: number
}
type Act = () => unknown
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Node = any

const isNarrow = (v: Frame) => v.columns !== undefined && v.columns < 76
/** The row in px, on the safe side: a cell is a little under 8 px. */
const room = (v: Frame) => (v.columns ?? 94) * 7.8

// --- Pieces ----------------------------------------------------------------------------------------------------------

/** The state's pill. `mark` puts a check before its word; as the band comes, the pill slides in and the check is drawn. */
function pill(label: string, tone: Tone, v: Frame, mark = false): { w: number; art: string } {
  const lead = mark ? 15 : 0
  // Figures run a little wider than their letters' average.
  const w = wide(label, 13, 'bold') + 22 + lead + (/\d/.test(label) ? 3 : 0)
  const at = v.entered === null ? null : f(-v.entered / 1000)
  const css = at === null ? '' :
    `<style>.p{animation:p .45s cubic-bezier(.2,.8,.2,1) ${at}s both}@keyframes p{from{opacity:0;transform:translateX(-8px)}}` +
    `.c{stroke-dasharray:14;animation:c .35s ease-out ${f(at + 0.3)}s both}@keyframes c{from{stroke-dashoffset:14}}${STILL}</style>`
  const check = mark ? `<path class="c" d="M11.5 ${H / 2 + 0.3}l3 3L20.3 ${H / 2 - 3.3}" fill="none" stroke="#FFFFFF" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/>` : ''
  return { w, art: svg(w, H, `${css}<g class="p"><rect width="${w}" height="${H}" rx="${H / 2}" fill="${tone.fill}"/>${check}${word(label, (w + lead) / 2, H / 2, { weight: 600, fill: '#FFFFFF', anchor: 'middle' })}</g>`) }
}
/** The pill at the head of a track, for work under way: pixels stream out of it, as on the dashboard's track. */
function stream(label: string, tone: Tone, v: Frame, k: Ink, W: number): { w: number; art: string } {
  const p = pill(label, tone, { ...v, entered: null })
  const from = p.w - H / 2
  const dot = k.isLight ? tone.fill : tone.dark
  const T = 2.4
  const far = W - from + 90
  return {
    w: W,
    art: svg(W, H,
      `<style>.s{animation:s ${T}s steps(${Math.round(far / 3)}) ${f(-((v.now / 1000) % T))}s infinite}@keyframes s{to{transform:translateX(${Math.round(far / 3) * 3}px)}}${STILL}</style>` +
      `<defs><clipPath id="c"><rect width="${W}" height="${H}" rx="${H / 2}"/></clipPath><pattern id="d" width="3" height="3" y="1" patternUnits="userSpaceOnUse"><rect width="2" height="2" fill="#fff"/></pattern>` +
      `<mask id="m" maskUnits="userSpaceOnUse" x="0" y="0" width="${W}" height="${H}"><rect width="${W}" height="${H}" fill="url(#d)"/></mask>` +
      `<linearGradient id="b" gradientUnits="userSpaceOnUse" x1="${from}" x2="${W}"><stop offset="0" stop-color="${dot}" stop-opacity=".62"/><stop offset="1" stop-color="${dot}" stop-opacity=".1"/></linearGradient>` +
      `<linearGradient id="t" x1="0" x2="1"><stop offset="0" stop-color="${dot}" stop-opacity="0"/><stop offset=".8" stop-color="${dot}"/><stop offset="1" stop-color="${dot}" stop-opacity="0"/></linearGradient></defs>` +
      `<g clip-path="url(#c)"><rect width="${W}" height="${H}" fill="#808080" fill-opacity="${k.isLight ? 0.15 : 0.2}"/><g mask="url(#m)"><rect x="${from}" width="${W - from}" height="${H}" fill="url(#b)"/><rect class="s" x="${f(from - 90)}" width="90" height="${H}" fill="url(#t)"/></g></g>` +
      p.art.replace(/^<svg[^>]*>|<\/svg>$/g, '')),
  }
}
/** Words, what matters between stars: "Rereads *620k tokens*". */
const bare = (s: string) => s.replace(/\*/g, '')
const lineWidth = (s: string) => wide(bare(s), 13, 'bold')
function lineArt(s: string, k: Ink): { w: number; art: string } {
  const w = lineWidth(s) + 2
  const [head, strong = '', rest = ''] = s.split('*')
  const esc = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  const open = word('', 0, H / 2, { fill: k.dim }).replace('</text>', '').replace('<text', '<text xml:space="preserve"')
  return { w, art: svg(w, H, `${open}${esc(head)}${strong ? `<tspan fill="${k.ink}" font-weight="600">${esc(strong)}</tspan>` : ''}${esc(rest)}</text>`) }
}

type Press = { key: string; w: number; art: string; over?: string; alt: string; press: Act; autoFocus?: boolean }
/** A drawn control, its look under the pointer, and a blank button over all of it. */
function press({ Box, Button, Svg }: DashEls, c: Press) {
  const scope = `band-at-${c.key}`
  const layer = { position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, alignItems: 'center', justifyContent: 'center' } as const
  return (
    <Box key={`${c.key}-at`} position="relative" flexShrink={0} flexDirection="row" alignItems="center" hover={{ scope }}>
      <Svg source={c.art} alt={c.alt} width={c.w} height={H} />
      {c.over ? (
        <Box {...layer} display="none" hover={{ scope, display: 'flex' }}>
          <Svg source={c.over} alt="" width={c.w} height={H} />
        </Box>
      ) : null}
      <Box {...layer} overflow="hidden">{blank(Button, c)}</Box>
    </Box>
  )
}
/** Its label is shorter than the control: one that does not fit gets the app's ellipsis, three dots over the art. */
const blank = (Button: Node, c: { key: string; w: number; press: Act; autoFocus?: boolean }) => (
  <Button key={c.key} plain {...(c.autoFocus ? { autoFocus: true } : {})} label={'\u00a0'.repeat(Math.max(1, Math.floor((c.w - 24) / 4)))} hover={{ backgroundColor: CLEAR }} onPress={c.press} />
)
/** `after`: a tighter gap to the next one, for a control whose own edge does not show. */
type Made = { w: number; node: Node; after?: number }
function solid(els: DashEls, k: Ink, key: string, label: string, act: Act, o: { autoFocus?: boolean; enter?: boolean } = {}): Made {
  const tail = o.enter ? 18 : 0
  const w = wide(label, 13, 'bold') + 22 + tail
  const arrow = o.enter ? `<path d="M${w - 12.5} 6.6v3.6a1.8 1.8 0 0 1-1.8 1.8h-6.9M${w - 18.6} 9.4 ${w - 21.2} 12l2.6 2.6" fill="none" stroke="${k.paper}" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>` : ''
  const art = svg(w, H, `<rect width="${w}" height="${H}" rx="${H / 2}" fill="${k.ink}"/>${word(label, (w - tail) / 2, H / 2, { weight: 600, fill: k.paper, anchor: 'middle' })}${arrow}`)
  return { w, node: press(els, { key, w, art, over: veil(w, H, H / 2, k.isLight ? '#FFFFFF' : '#000000', 0.16), alt: label, press: act, autoFocus: o.autoFocus }) }
}
function soft(els: DashEls, k: Ink, key: string, label: string, act: Act): Made {
  const c = chip(label, H, { ground: k.ink, opacity: 0.1, color: k.ink, weight: 500 })
  return { w: c.w, node: press(els, { key, w: c.w, art: c.art, over: veil(c.w, H, H / 2, k.ink, 0.08), alt: label, press: act }) }
}
/** A side way out: only words at rest, a capsule under the pointer. */
function ghost(els: DashEls, k: Ink, key: string, label: string, act: Act): Made {
  const c = chip(label, H, { ground: k.ink, opacity: 0, color: k.dim, weight: 400, pad: 9 })
  const over = chip(label, H, { ground: k.ink, opacity: 0.1, color: k.ink, weight: 400, pad: 9 })
  return { w: c.w, after: 2, node: press(els, { key, w: c.w, art: c.art, over: over.art, alt: label, press: act }) }
}
const cross = (cx: number, cy: number, color: string) => `<path d="M${cx - 3.75} ${cy - 3.75}l7.5 7.5m0-7.5l-7.5 7.5" fill="none" stroke="${color}" stroke-width="1.5" stroke-linecap="round"/>`
function icon(els: DashEls, k: Ink, key: string, alt: string, draw: typeof cross, act: Act): Made {
  const art = (color: string, back = '') => svg(H, H, `${back}${draw(H / 2, H / 2, color)}`)
  return { w: H, node: press(els, { key, w: H, art: art(k.dim), over: art(k.ink, `<circle cx="${H / 2}" cy="${H / 2}" r="${H / 2}" fill="${k.ink}" fill-opacity=".1"/>`), alt, press: act }) }
}

/** The row: the pill, the longest of the lines that fits, `field` right after it, the free room, the controls. */
function row(els: DashEls, v: Frame, k: Ink, o: { key: string; head: { w: number; art: string }; alt: string; lines: string[]; field?: Made; right: Made[]; space?: number }) {
  const { Box, Svg } = els
  const space = o.space ?? 8
  const gap = (key: string, w: number) => <Svg key={key} source={svg(w, 1, '')} alt="" width={w} height={1} />
  const taken = o.head.w + o.right.reduce((sum, c) => sum + c.w + space, 0) + (o.field ? o.field.w + 10 : 0)
  const text = o.lines.find(s => lineWidth(s) + 2 + 10 + taken <= room(v))
  const line = text ? lineArt(text, k) : null
  return (
    <Box key={o.key} position="relative" flexDirection="row" alignItems="center" overflow="hidden">
      <Svg source={o.head.art} alt={o.alt} width={o.head.w} height={H} />
      {line ? gap(`${o.key}-s0`, 10) : null}
      {line && text ? <Svg source={line.art} alt={bare(text)} width={line.w} height={H} /> : null}
      {o.field ? [gap(`${o.key}-sf`, 10), o.field.node] : null}
      <Box key={`${o.key}-free`} flexGrow={1} />
      {o.right.map((c, i) => [gap(`${o.key}-s${i + 1}`, o.right[i - 1]?.after ?? space), c.node])}
    </Box>
  )
}

/** The capsule an app control shows through: as tall as the row, it cuts the control's own corners off. The ground is
 * the control's own. */
const well = { height: f(H / 20), borderStyle: 'round', borderColor: CLEAR, overflow: 'hidden', paddingX: 0, paddingY: 0, position: 'relative', flexDirection: 'row', alignItems: 'center' } as const

// --- The bands -------------------------------------------------------------------------------------------------------

const ink = (v: Frame) => (v.light ? LIGHT : DARK)

/** The cache went cold: the next message rereads the chat at full price. */
export function coldRow(els: DashEls, v: Frame, tokens: string, act: { hide: Act; compact: Act; handoff: Act }) {
  const k = ink(v)
  const narrow = isNarrow(v)
  return row(els, v, k, {
    key: 'cold', head: pill('Cache cold', TONES.medium, v), alt: 'Cache cold',
    lines: [`The next message rereads *${tokens} tokens* at full price`, `Next message rereads *${tokens} tokens*`, `Rereads *${tokens} tokens*`, `*${tokens}* to reread`],
    right: [
      ...(narrow ? [] : [ghost(els, k, 'cold-hide', 'Not now', act.hide)]),
      soft(els, k, 'cold-compact', 'Compact', act.compact),
      solid(els, k, 'cold-handoff', 'Handoff', act.handoff),
      ...(narrow ? [icon(els, k, 'cold-hide', 'Not now', cross, act.hide)] : []),
    ],
  })
}

/** The context is nearly full: every message rereads all of it. */
export function fullRow(els: DashEls, v: Frame, o: { tokens: string; percent: number | null; isHanding: boolean }, act: { compact: Act; handoff: Act; close: Act }) {
  const k = ink(v)
  const label = o.percent === null ? 'Context full' : `Context full ${Math.round(o.percent)}%`
  return row(els, v, k, {
    key: 'swamp', head: pill(label, TONES.red, v), alt: label,
    lines: [`Every message rereads *${o.tokens} tokens*`, `Rereads *${o.tokens}* each time`, `*${o.tokens} tokens*`],
    right: [
      soft(els, k, 'swamp-handoff', o.isHanding ? 'Handing off…' : 'Handoff', act.handoff),
      solid(els, k, 'swamp-compact', 'Compact', act.compact),
      icon(els, k, 'swamp-close', 'Close', cross, act.close),
    ],
  })
}

type Kind = 'quick' | 'full'
/** Quick | Full: one capsule, the picked half raised. `flip` is how long ago it changed (it glides over) and when. */
function kindSwitch(els: DashEls, k: Ink, kind: Kind, flip: { since: number; at: number }, set: (kind: Kind) => Act): Made {
  const { Box, Button, Svg } = els
  const names = { quick: 'Quick', full: 'Full' } as const
  const ws = { quick: wide('Quick', 13, 'bold') + 20, full: wide('Full', 13, 'bold') + 20 }
  const w = ws.quick + ws.full
  const at = { quick: 0, full: ws.quick }
  const was: Kind = kind === 'quick' ? 'full' : 'quick'
  const isMoving = flip.since < 300
  const css = isMoving ? `<style>.k{animation:k .26s cubic-bezier(.3,.7,.2,1) ${f(-flip.since / 1000)}s both}@keyframes k{from{transform:translateX(${at[was] - at[kind]}px)}}${STILL}</style><!--${flip.at}-->` : ''
  const art = svg(w, H,
    `${css}<rect width="${w}" height="${H}" rx="${H / 2}" fill="#808080" fill-opacity="${k.isLight ? 0.15 : 0.2}"/><rect class="k" x="${at[kind] + 2}" y="2" width="${ws[kind] - 4}" height="${H - 4}" rx="${(H - 4) / 2}" fill="${k.isLight ? '#FFFFFF' : '#5A5A60'}"/>` +
    (['quick', 'full'] as const).map(n => word(names[n], at[n] + ws[n] / 2, H / 2, { weight: n === kind ? 600 : 400, fill: n === kind ? k.ink : k.dimOnTint, anchor: 'middle' })).join(''))
  return {
    w,
    node: (
      <Box key="handoff-kind" position="relative" flexShrink={0} flexDirection="row" alignItems="center">
        <Svg source={art} alt={kind === 'full' ? 'Full handoff' : 'Quick handoff'} width={w} height={H} />
        <Box position="absolute" top={0} bottom={0} left={0} right={0} flexDirection="row" alignItems="center" overflow="hidden">
          {(['quick', 'full'] as const).map(n => (
            <Box key={`handoff-kind-hit-${n}`} width={f(ws[n] / CH)} flexShrink={0} justifyContent="center" overflow="hidden">{blank(Button, { key: `handoff-${n}`, w: ws[n], press: set(n) })}</Box>
          ))}
        </Box>
      </Box>
    ),
  }
}

/** The handoff bar: quick or full, what follows, Go. `options` are the picker's, each with a shorter word for a narrow row. */
export function handoffRow(els: DashEls & { Select: Node }, v: Frame, o: { kind: Kind; flip: { since: number; at: number }; after: string; options: { value: string; label: string; short: string }[]; lines: string[] },
  act: { kind: (kind: Kind) => Act; after: (value: string) => unknown; go: Act; compact: Act; close: Act }) {
  const { Box, Select } = els
  const k = ink(v)
  const narrow = isNarrow(v)
  const options = o.options.map(p => ({ value: p.value, label: narrow ? p.short : p.label }))
  const now = options.find(p => p.value === o.after)?.label ?? ''
  const pick: Made = {
    w: wide(now, 14, 'plain') + 42,
    node: (
      <Box key="handoff-after-well" {...well} flexShrink={0} {...(k.isLight ? {} : { borderColor: '#FFFFFF0D', backgroundColor: '#FFFFFF0A' })}>
        <Select key="handoff-after" value={o.after} options={options} onSelect={(value: string) => act.after(value)} />
      </Box>
    ),
  }
  return row(els, v, k, {
    key: 'handoff-bar', head: pill('Handoff', TONES.run, v), alt: 'Handoff', lines: narrow ? [] : o.lines, space: narrow ? 6 : 8,
    right: [
      narrow ? icon(els, k, 'handoff-to-compact', 'Compact instead', squeeze, act.compact) : ghost(els, k, 'handoff-to-compact', 'Compact instead', act.compact),
      kindSwitch(els, k, o.kind, o.flip, act.kind),
      pick,
      solid(els, k, 'handoff-go', 'Go', act.go, { autoFocus: true }),
      icon(els, k, 'handoff-close', 'Close', cross, act.close),
    ],
  })
}

/** The compact bar: what the summary should keep, if anything, then Compact (or Enter). */
export function compactRow(els: DashEls & { Input: Node }, v: Frame, act: { note: (text: string) => void; go: Act; handoff: Act; close: Act }) {
  const { Box, Input } = els
  const k = ink(v)
  const narrow = isNarrow(v)
  // The question stands before the field; where there is no room for it, the field asks by itself.
  const isAsked = v.columns === undefined || v.columns >= 86
  const wells = narrow ? 110 : 180
  const field: Made = {
    w: wells,
    node: (
      <Box key="compact-field" {...well} width={f(wells / CH)} flexShrink={0} borderColor={k.isLight ? '#00000024' : '#FFFFFF2B'} backgroundColor={k.isLight ? '#FFFFFFE6' : '#000000B3'}>
        {/* A hairline says it is a field, and the ground under the app's own fill lifts its dim hint. */}
        {/* The field shrinks to the capsule; its own Enter hint (28 px with the gap before it) lies past the right edge, cut off. */}
        <Box position="absolute" top={0} bottom={0} left={0} right={f(-30 / CH)} flexDirection="row" alignItems="center">
          <Input key="compact-note" placeholder={isAsked ? '' : narrow ? 'What to keep' : 'What to keep (optional)'} submitLabel={'\u200b'}
            onInput={(text: string) => act.note(text)} onSubmit={(text: string) => { act.note(text); void act.go() }} />
        </Box>
      </Box>
    ),
  }
  return row(els, v, k, {
    key: 'compact-bar', head: pill('Compact', TONES.run, v), alt: 'Compact', lines: isAsked ? ['Anything to keep?'] : [], field,
    right: [
      narrow ? soft(els, k, 'compact-to-handoff', 'Handoff', act.handoff) : ghost(els, k, 'compact-to-handoff', 'Handoff instead', act.handoff),
      solid(els, k, 'compact-go', 'Compact', act.go, { enter: true }),
      icon(els, k, 'compact-close', 'Close', cross, act.close),
    ],
  })
}

/** The short cards: a handoff or compact under way, or just done. */
export function cardRow(els: DashEls, v: Frame, kind: 'writing' | 'done' | 'copied' | 'compacting' | 'compacted', isFull: boolean, close?: Act) {
  const k = ink(v)
  const said = {
    writing: { name: 'Handing off', lines: isFull ? ['Writing the full handoff, this takes a little while', 'This takes a little while'] : ['Writing a quick handoff, a few seconds', 'A few seconds'] },
    compacting: { name: 'Compacting', lines: ['Summing up the chat, about a minute', 'About a minute'] },
    done: { name: 'Done', lines: ['Carried on from the last chat, the old one is cleared', 'Carried on from the last chat'] },
    copied: { name: 'Copied', lines: ['Paste the handoff into a new chat, this one stays', 'Paste it into a new chat'] },
    compacted: { name: 'Done', lines: ['The chat is summed up, the next message reads far less', 'The chat is summed up'] },
  }[kind]
  const isRunning = kind === 'writing' || kind === 'compacting'
  return row(els, v, k, {
    key: 'reply-handoff', alt: said.name, lines: said.lines,
    head: isRunning ? stream(said.name, TONES.run, v, k, isNarrow(v) ? 152 : 208) : pill(said.name, GREEN, v, true),
    right: close ? [icon(els, k, 'card-close', 'Close', cross, close)] : [],
  })
}

// For the fresh-start band and the receipt (saver-view.tsx), drawn with the same pieces.
export { cross, icon, ink, pill, row, soft, solid }
