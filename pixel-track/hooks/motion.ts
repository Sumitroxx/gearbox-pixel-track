// The pixel pill's motion, the same file in pixel-track and effortless. A pulse of light runs along the pixels into the
// pill, the pill glints, and sparks fly out ahead of it; a step done throws a burst; a question sends rings out; the end
// throws confetti. Everything is 2 px pixels on the 3 px grid. The pixels stand still and the light glides over them: one
// gradient, moved at the screen's own rate, fills them, so there is no step to see and no mask to pay for. It is all CSS
// with a start given from outside, so a picture drawn anew goes on where it was.

export type Moment = 'flow' | 'ask' | 'done' | 'fail' | 'rest'
export type Motion = {
  W: number; H: number
  /** where the fill ends, the pill's middle and its width */
  reach: number; x: number; kw: number
  /** the pixels' light on a dark app, and the full colour on a light one */
  glow: string; deep: string
  kind: Moment
  /** seconds from one pulse to the next, and how many sparks it throws */
  every: number; sparks: number
  /** seconds since the pulses began, and since the last step or change (null: none to show): numbers or {{T:ms}} marks */
  beat: string; since: string | null
  /** set where the app's mode is known; else the picture asks */
  isLight?: boolean
}
export const BURST_MS = 1500

const rnd = (a: number, b: number) => {
  let x = (Math.imul(a + 7, 374761393) + Math.imul(b + 3, 668265263)) | 0
  x = Math.imul(x ^ (x >>> 13), 1274126177)
  return ((x ^ (x >>> 16)) >>> 0) / 4294967296
}
const n1 = (v: number) => +v.toFixed(1)
const COMET = 96
/** The seven rows of pixels from the left edge to x, as dashed lines (GRID): a path of a few words, filled by one gradient. */
export const gridRows = (to: number) => Array.from({ length: 7 }, (_, r) => `M0 ${r * 3 + 2}H${n1(to)}`).join('')
export const GRID = 'fill="none" stroke-width="2" stroke-dasharray="2 1"'
/** The stops of a wave that rolls without an end: one strength for each step along it, the first once more at its end. */
export const waveStops = (levels: readonly number[], paint: string) =>
  [...levels, levels[0] ?? 1].map((o, i) => `<stop offset="${+(i / levels.length).toFixed(4)}" ${paint} stop-opacity="${+o.toFixed(2)}"/>`).join('')
const CONFETTI = ['#FF5FA2', '#FFD23F', '#4FD27F', '#7FA9FF', '#FF9257', '#A994FF']

export function motion(m: Motion): { defs: string; under: string; over: string; pill: string; css: string } {
  const { W, H, reach, x, kw } = m
  const right = x + kw / 2
  const css: string[] = []
  let defs = '', under = '', over = '', pill = ''
  const isFlow = m.kind === 'flow'
  const run = isFlow && reach > 12 // no light to run through before the first step is done; the pill still glints and throws sparks
  const hit = 46 // percent of the cycle: the pulse meets the pill
  const tone = (cls: string, what: string) =>
    m.isLight === undefined ? `.${cls}{${what}:${m.glow}}@media (prefers-color-scheme:light){.${cls}{${what}:${m.deep}}}` : `.${cls}{${what}:${m.isLight ? m.deep : m.glow}}`
  css.push(tone('mg', 'stop-color'), tone('ms', 'fill'))
  if (run) {
    // the light: it starts left of the track and is gone under the pill as they meet
    const far = n1(reach + COMET)
    defs += `<linearGradient id="mc" class="mk" x1="${-COMET}" x2="0" gradientUnits="userSpaceOnUse"><stop class="mg" offset="0" stop-opacity="0"/><stop class="mg" offset=".72" stop-opacity=".95"/><stop class="mg" offset=".9" stop-opacity="1"/><stop class="mg" offset="1" stop-opacity="0"/></linearGradient>`
    under += `<path class="mo" ${GRID} stroke="url(#mc)" d="${gridRows(reach)}"/>`
    css.push(`.mk{animation:mk ${m.every}s linear infinite;animation-delay:-${m.beat}s}@keyframes mk{0%{transform:translateX(0)}${hit}%,100%{transform:translateX(${far}px)}}`)
  }
  if (isFlow) {
    // what leaves the pill again, pixel by pixel
    const room = W - right
    if (room > 18)
      for (let i = 0; i < m.sparks; i++) {
        const row = ((i * 5 + 2) % 7) * 3 + 1
        const go = Math.min(room - 4, 24 + rnd(i, 2) * 96)
        const from = hit + 2 + rnd(i, 3) * 12
        const to = Math.min(99, from + 22 + rnd(i, 4) * 12)
        over += `<rect class="mo ms mz${i}" x="${n1(right + 1)}" y="${Math.min(H - 3, row)}" width="2" height="2"/>`
        css.push(`.mz${i}{fill-opacity:0;animation:mz${i} ${m.every}s linear infinite;animation-delay:-${m.beat}s}@keyframes mz${i}{0%,${n1(from)}%{fill-opacity:0;transform:none}${n1(from + 0.2)}%{fill-opacity:1;transform:translateX(3px);animation-timing-function:cubic-bezier(.3,.5,.6,1)}${n1(to)}%,100%{fill-opacity:0;transform:translateX(${n1(go)}px)}}`)
      }
  }
  const glint = (cycle: string, from: number, to: number) => {
    // a slanted light in the pill's own shape: the gradient moves, the shape stands
    defs += `<linearGradient id="mi" class="my" gradientUnits="userSpaceOnUse" x1="${n1(-kw / 2 - 40)}" x2="${n1(-kw / 2 - 6)}"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset=".5" stop-color="#fff" stop-opacity=".5"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>`
    pill += `<rect class="mo" x="${n1(-kw / 2)}" width="${n1(kw)}" height="${H}" rx="${H / 2}" fill="url(#mi)"/>`
    css.push(`.my{animation:my ${cycle}}@keyframes my{0%,${from}%{transform:translateX(0) skewX(-18deg)}${to}%,100%{transform:translateX(${n1(kw + 90)}px) skewX(-18deg)}}`)
  }
  if (isFlow) glint(`${m.every}s linear infinite;animation-delay:-${m.beat}s`, hit - 3, hit + 20)
  if (m.kind === 'ask') {
    // a question may wait for hours, so its rings, slow enough to take a pixel a step, are drawn 20 times a second
    for (const i of [0, 1]) {
      under += `<rect class="mo mw mw${i}" x="${n1(x - kw / 2)}" width="${n1(kw)}" height="${H}" rx="${H / 2}" fill="none" stroke-width="2"/>`
      css.push(`.mw${i}{animation:mw 2.4s steps(48) infinite;animation-delay:calc(-${m.beat}s - ${i * 1.2}s)}`)
    }
    const s = n1((kw + 90) / kw)
    css.push(tone('mw', 'stroke'), `.mw{transform-origin:${n1(x)}px ${H / 2}px;stroke-opacity:0}@keyframes mw{0%{stroke-opacity:.9;transform:scale(1)}100%{stroke-opacity:0;transform:scale(${s},1.25)}}`)
    glint(`2.4s linear infinite;animation-delay:-${m.beat}s`, 4, 44)
  }
  if (m.since !== null && m.kind !== 'rest') {
    const once = (s: number, curve = 'cubic-bezier(.15,.7,.3,1)') => `${s}s ${curve} 1 both;animation-delay:-${m.since}s`
    if (m.kind === 'fail') {
      css.push(`.mq{animation:mq ${once(0.5, 'linear')}}@keyframes mq{0%,100%{transform:none}15%{transform:translateX(-5px)}35%{transform:translateX(5px)}55%{transform:translateX(-4px)}75%{transform:translateX(3px)}}`)
    } else {
      const isDone = m.kind === 'done'
      const count = isDone ? 54 : 22
      for (let i = 0; i < count; i++) {
        const a = rnd(i, 11), b = rnd(i, 12), c = rnd(i, 13)
        const sx = isDone ? a * (W - kw - 8) : i % 4 === 0 ? x - kw / 2 - 2 : right
        const dir = isDone ? (c - 0.5) * 60 : i % 4 === 0 ? -(14 + b * 46) : 16 + b * 110
        const top = ((i * 5 + 1) % 7) * 3 + 1
        const size = isDone ? 3 : 2
        over += `<rect class="mo mb${i}${isDone ? '' : ' ms'}" x="${n1(sx)}" y="${Math.min(H - size, top)}" width="${size}" height="${size}"${isDone ? ` fill="${CONFETTI[i % CONFETTI.length]}"` : ''}/>`
        css.push(`.mb${i}{animation:mb${i} ${once(isDone ? n1(0.9 + c * 0.5) : n1(0.6 + c * 0.5), isDone ? 'linear' : undefined)}}@keyframes mb${i}{0%{opacity:0;transform:${isDone ? `translateY(${n1(-8 - b * 14)}px)` : 'none'}}10%{opacity:1}${isDone ? 65 : 30}%{opacity:1}100%{opacity:0;transform:translate(${n1(dir)}px,${n1((b - 0.5) * (isDone ? 26 : 16))}px)}}`)
      }
      if (isDone) glint(once(0.9), 20, 90)
      css.push(`.mq{transform-box:fill-box;transform-origin:50% 50%;animation:mq ${once(0.55, 'ease-out')}}@keyframes mq{0%{transform:scale(1)}30%{transform:scale(1.06,.9)}60%{transform:scale(.98,1.03)}100%{transform:none}}`)
    }
  }
  css.push('@media (prefers-reduced-motion:reduce){.mo{display:none}.mq,.mk,.my{animation:none}}')
  return { defs, under, over, pill, css: css.join('') }
}
