import { cross, type Frame, icon, ink, pill, row, soft, solid } from './bands'
import { type DashEls, f, type Ink, svg, type Tone, TONES, word } from './dash'
import { type Forecast, forecastWords, freshLines, limitName, money, type Part, PART_NAMES, PARTS, type ReceiptView } from './saver'

type Act = () => unknown

/** The chat has grown dear: what a step costs now against a fresh chat, with the two ways out. The full-context band's
 * shape, in amber: nothing is wrong yet. */
export function freshRow(els: DashEls, v: Frame, o: { context: number; base: number | null; isHanding: boolean }, act: { compact: Act; handoff: Act; close: Act }) {
  const k = ink(v)
  return row(els, v, k, {
    key: 'fresh', head: pill('Long chat', TONES.amber, v), alt: 'Long chat', lines: freshLines(o.context, o.base),
    right: [
      soft(els, k, 'fresh-compact', 'Compact', act.compact),
      solid(els, k, 'fresh-handoff', o.isHanding ? 'Handing off…' : 'Start fresh', act.handoff),
      icon(els, k, 'fresh-close', 'Not now', cross, act.close),
    ],
  })
}

// --- The receipt pane ------------------------------------------------------------------------------------------------

const PART_TONES: Record<Part, Tone> = {
  main: TONES.run,
  agents: TONES.medium,
  judge: TONES.low,
  warm: TONES.amber,
}
const say = (t: Tone, k: Ink) => (k.isLight ? t.fill : t.dark)
/** 2 px dots on the 3 px grid, as on the bars. */
const dots = (id: string, color: string) => `<pattern id="${id}" width="3" height="3" patternUnits="userSpaceOnUse"><rect width="2" height="2" fill="${color}"/></pattern>`
const grid = (n: number) => Math.round(n / 3) * 3
const ground = (k: Ink) => `fill="#808080" fill-opacity="${k.isLight ? 0.13 : 0.18}"`

/** One bar split by part: a soft ground in the part's colour, its dots over it. */
function splitBar(k: Ink, W: number, parts: { part: Part; usd: number }[]): string {
  const H = 21
  const total = parts.reduce((n, p) => n + p.usd, 0)
  // Under a hundredth there is no dot to show; the list beneath names it all the same.
  const shown = parts.filter(p => p.usd >= total / 100)
  let x = 0
  const room = W - (shown.length - 1) * 3
  const art = shown.map((p, i) => {
    const w = i === shown.length - 1 ? W - x : Math.max(6, grid((room * p.usd) / total))
    const at = x
    x += w + 3
    const c = say(PART_TONES[p.part], k)
    return `<rect x="${f(at)}" width="${f(Math.max(0, w))}" height="${H}" fill="${c}" fill-opacity="${k.isLight ? 0.2 : 0.24}"/><rect x="${f(at)}" width="${f(Math.max(0, w))}" height="${H}" fill="url(#p-${p.part})"/>`
  }).join('')
  return svg(W, H, `<defs><clipPath id="c"><rect width="${W}" height="${H}" rx="${H / 2}"/></clipPath>${shown.map(p => dots(`p-${p.part}`, say(PART_TONES[p.part], k))).join('')}</defs><g clip-path="url(#c)"><rect width="${W}" height="${H}" ${ground(k)}/>${art}</g>`)
}
/** A part: its colour, its name, its money and its share. */
function partLine(k: Ink, W: number, name: string, tone: Tone, usd: number, share: number): string {
  const H = 21
  const c = say(tone, k)
  return svg(W, H, `<defs>${dots('d', c)}</defs><rect y="6" width="8" height="8" fill="url(#d)"/>` + word(name, 18, H / 2, { fill: k.ink }) +
    word(money(usd), W - 44, H / 2, { fill: k.ink, anchor: 'end' }) + word(share < 0.005 ? '<1%' : `${Math.round(share * 100)}%`, W, H / 2, { fill: k.dim, anchor: 'end' }))
}
/** Seven days as columns of dots, today in full colour. */
function weekArt(k: Ink, W: number, days: { day: string; usd: number }[]): string {
  const TALL = 42
  const H = TALL + 18
  const top = Math.max(...days.map(d => d.usd), 0.01)
  const step = W / days.length
  const w = grid(Math.min(step - 9, 36))
  const on = say(TONES.run, k)
  return svg(W, H, `<defs>${dots('a', on)}</defs>` + days.map((d, i) => {
    const x = f(i * step + (step - w) / 2)
    const up = d.usd > 0 ? Math.max(3, grid((TALL * d.usd) / top)) : 0
    const isToday = i === days.length - 1
    return `<rect x="${x}" y="${TALL - 1}" width="${w - 1}" height="1" ${ground(k)}/>` +
      (up ? `<g transform="translate(${x} ${TALL - up})"${isToday ? '' : ' opacity=".5"'}><rect width="${w - 1}" height="${up - 1}" fill="${on}" fill-opacity=".2"/><rect width="${w - 1}" height="${up - 1}" fill="url(#a)"/></g>` : '') +
      word(new Date(`${d.day}T12:00:00`).toLocaleDateString('en', { weekday: 'short' }), f(i * step + step / 2), TALL + 11, { size: 11, fill: isToday ? k.ink : k.dim, weight: isToday ? 600 : 400, anchor: 'middle' })
  }).join(''))
}
/** A limit: how full, and a mark where it will stand when it resets, or a red end where it fills up first. */
function limitArt(k: Ink, W: number, l: Forecast, now: number): string {
  const tone = l.fullAt !== null ? TONES.red : l.percent >= 80 ? TONES.amber : TONES.medium
  const c = say(tone, k)
  const H = 46
  const fill = grid((W * Math.min(100, l.percent)) / 100)
  return svg(W, H, `<defs><clipPath id="c"><rect y="20" width="${W}" height="9" rx="4.5"/></clipPath>${dots('d', c)}</defs>` +
    word(limitName(l.kind), 0, 9, { fill: k.ink, weight: 600 }) + word(`${Math.round(l.percent)}%`, W, 9, { fill: k.ink, weight: 600, anchor: 'end' }) +
    `<g clip-path="url(#c)"><rect y="20" width="${W}" height="9" ${ground(k)}/><rect y="20" width="${fill}" height="9" fill="${c}" fill-opacity=".25"/><g transform="translate(0 20)"><rect width="${fill}" height="9" fill="url(#d)"/></g></g>` +
    word(forecastWords(l, now).replace(/^./, s => s.toUpperCase()), 0, 39, { size: 12, fill: l.fullAt !== null ? c : k.dim }))
}

export type PaneView = { light: boolean; width: number; now: number; data: ReceiptView; limits: readonly Forecast[] }
/** What the chats cost: three sums, today by part, the week, what the warm-ups brought, and the limits. */
export function receiptPane({ Box, Svg }: DashEls, v: PaneView) {
  const k = ink({ light: v.light } as Frame)
  const W = v.width
  const { chat, today, week, days } = v.data
  const art = (key: string, source: string, tall: number, alt: string) => <Svg key={key} source={source} alt={alt} width={W} height={tall} />
  const third = Math.floor(W / 3)
  const sums = [['This chat', chat.usd], ['Today', today.usd], ['7 days', week.usd]] as const
  const split = PARTS.map(part => ({ part, usd: today.parts[part].usd }))
  const head = (label: string, note = '') => art(`h-${label}`, svg(W, 18, word(label, 0, 9, { fill: k.ink, weight: 600 }) + (note ? word(note, W, 9, { size: 12, fill: k.dim, anchor: 'end' }) : '')), 18, label)
  const facts: [string, string][] = [
    ...(week.avoided.n ? [[`${week.avoided.n} cold ${week.avoided.n === 1 ? 'start' : 'starts'} avoided`, `about ${money(week.avoided.usd)}`] as [string, string]] : []),
    ...(week.parts.warm.n ? [[`${week.parts.warm.n} ${week.parts.warm.n === 1 ? 'warm-up' : 'warm-ups'} sent`, `cost ${money(week.parts.warm.usd)}`] as [string, string]] : []),
    ...(week.cold.n ? [[`${week.cold.n} cold ${week.cold.n === 1 ? 'start' : 'starts'}`, `cost ${money(week.cold.usd)} extra`] as [string, string]] : []),
    ...(week.waits.n ? [[`${week.waits.n} slow agent ${week.waits.n === 1 ? 'command' : 'commands'} cut short`, `cache held ${week.waits.held}x`] as [string, string]] : []),
  ]
  const unpriced = PARTS.reduce((n, p) => n + week.parts[p].unpriced, 0)
  return (
    <Box key="receipt" flexDirection="column" gap={0.8} paddingX={1} paddingY={0.5}>
      {art('sums', svg(W, 50, sums.map(([name, usd], i) => word(name, i * third, 9, { size: 12, fill: k.dim }) + word(money(usd), i * third, 32, { size: i === 1 ? 24 : 18, weight: 600, fill: k.ink })).join('')), 50, sums.map(([n, u]) => `${n}: about ${money(u)}`).join(', '))}
      {head('Today by part', 'about, at API prices')}
      {today.usd > 0 ? art('split', splitBar(k, W, split), 21, 'Today by part') : art('none', svg(W, 21, word('Nothing counted yet today', 0, 10, { fill: k.dim })), 21, 'Nothing counted yet today')}
      <Box key="parts" flexDirection="column">
        {split.filter(p => p.usd > 0).map(p => art(`part-${p.part}`, partLine(k, W, PART_NAMES[p.part], PART_TONES[p.part], p.usd, p.usd / today.usd), 21, `${PART_NAMES[p.part]}: ${money(p.usd)}`))}
      </Box>
      {head('Last 7 days')}
      {art('week', weekArt(k, W, days), 60, days.map(d => `${d.day}: ${money(d.usd)}`).join(', '))}
      {facts.length ? (
        <Box key="facts" flexDirection="column">
          {facts.map(([a, b]) => art(`f-${a}`, svg(W, 21, word(a, 0, 10.5, { fill: k.ink }) + word(b, W, 10.5, { fill: k.dim, anchor: 'end' })), 21, `${a}, ${b}`))}
        </Box>
      ) : null}
      {v.limits.map(l => art(`l-${l.kind}`, limitArt(k, W, l, v.now), 46, `${limitName(l.kind)}: ${Math.round(l.percent)}%, ${forecastWords(l, v.now)}`))}
      {art('foot', svg(W, unpriced ? 32 : 16, word('Counted from every reply. Not your bill.', 0, 8, { size: 11, fill: k.dim }) + (unpriced ? word(`${unpriced} replies had no known price and are left out.`, 0, 24, { size: 11, fill: k.dim }) : '')), unpriced ? 32 : 16, 'Counted from every reply. Not your bill.')}
    </Box>
  )
}
/** The pane's drawing width for a pane this many cells wide. */
export const paneWidth = (columns: number | undefined) => Math.max(240, Math.min(420, Math.floor((columns ?? 46) * 7.8) - 20))
