import { leftOf, say } from '../hooks/looks'
import { steadySource } from '../hooks/register'
import { motion } from '../hooks/motion'
import { expect, test } from 'claude-code/testing'

// the same words in every picture (see the looks in hooks/looks.tsx)
const S = (title: string, status: string, doneAt?: number) => ({ title, status, substeps: [], ...(doneAt ? { doneAt } : {}) })
const NOW = 1_000_000
const reel = (done: number, over: object = {}) => {
  const names = [['Script', ['Hook', 'Final script']], ['Pictures', ['Storyboard', 'Render scenes']], ['Sound', ['Voice', 'Mix']]] as const
  let k = 0
  return {
    id: 'a', title: 'Elevator reel', kind: 'plan', note: null, startedAt: NOW - 252_000, state: 'running',
    stages: names.map(([name, steps]) => ({ name, steps: steps.map(t => { const i = k++; return S(t, i < done ? 'done' : i === done ? 'active' : 'pending', i < done ? NOW - 200_000 + i * 40_000 : undefined) }) })),
    ...over,
  }
}
const helper = (id: string, title: string, state = 'running', tool = 'Read', ago = 32_000) => ({ id, title, state, tool, startedAt: NOW - ago, endedAt: state === 'running' || state === 'waiting' ? null : NOW - 2000, depth: 0 })
const heat = { id: 'c', title: 'Heatmap', kind: 'plan', note: null, state: 'done', startedAt: NOW - 260_000, endedAt: NOW - 60_000, stages: [{ name: 'Build', steps: ['Data', 'Grid', 'Colours', 'Labels', 'Test'].map(t => S(t, 'done')) }] }
const failed = () => { const p: any = reel(2, { id: 'e', title: 'A much longer title that needs to be cut somewhere', state: 'error', note: 'no space' }); p.stages[1].steps[0].status = 'error'; return p }

const draw = async ($: any, on: any, plans: any[], columns = 94) => {
  const held: Record<string, unknown> = { plans }
  const at: Record<string, number> = { plans: 1 }
  on('state.get', (_: any, e: any) => ({ value: { value: held[e.key], version: at[e.key] ?? 0 } }) as any)
  on('state.set', (_: any, e: any) => { held[e.key] = e.value; at[e.key] = (at[e.key] ?? 0) + 1; return { value: { isSet: true, version: at[e.key] } } as any })
  on('clock.now', () => ({ value: NOW }))
  on('ui.render', ($: any, e: any) => $.ui.resolve(e).Box({}))
  return $.ui.mount({ plugin: 'pixel-track', component: 'AbovePrompt', surface: 'desktop', props: { hasSurvey: false, isWorking: true, maxRows: 10, bodyColumns: columns } } as any)
}
const dump = async (name: string, ui: any) => (globalThis as any).console?.log(`DUMP-TREE ${name} ${JSON.stringify(await ui.drawn())}`)

const CASES: Record<string, [any[], number?]> = {
  normal: [[reel(3, { agents: [helper('1', 'Check the captions')] })]],
  alert: [[reel(4, { state: 'needs_input', note: 'Which voice do you like?' })]],
  done: [[heat]],
  many: [[reel(3, { agents: [helper('1', 'Check the captions'), helper('2', 'Find the music', 'waiting', 'Bash'), helper('3', 'Count the frames', 'done'), helper('4', 'Read the brief', 'error'), helper('5', 'Look for a font')] }), reel(4, { id: 'b', title: 'Colours', state: 'needs_input', note: 'Which voice do you like?' }), heat]],
  tight: [[reel(5, { agents: [helper('1', 'Check the captions')] }), reel(4, { id: 'b', agents: [helper('1', 'Check the captions', 'running', 'Read', 300_000), helper('2', 'Music')], state: 'needs_input', note: 'Which voice do you like best for this one?' })], 55],
  narrow: [[reel(3, { agents: [helper('1', 'Check the captions in all of the twelve scenes')], isFolded: true }), failed(), reel(0, { id: 'd', title: 'Fresh' })], 55],
}
for (const [letter, design] of [['A', 'pixel'], ['B', 'poster'], ['C', 'island']] as const)
  for (const [name, [plans, columns]] of Object.entries(CASES))
    test(`${design}: ${name}`, { options: { design } } as any, async ($: any, on: any) => {
      const ui: any = await draw($, on, plans, columns)
      await dump(`pp-${letter}-${name}`, ui)
      for (const p of plans) expect(await ui.find({ type: 'Button', key: `close-${p.id}` })).toBeDefined()
    })

const pictures = async (ui: any) => { const out: string[] = []; const go = (n: any) => { if (!n || typeof n !== 'object') return; if (n.type === 'Svg') out.push(n.props.source); (n.children ?? []).forEach(go) }; go(await ui.drawn()); return out }
for (const design of ['pixel', 'poster', 'island'] as const) {
  test(`${design}: helpers show and hide, and the bar closes`, { options: { design } } as any, async ($: any, on: any) => {
    let ui: any = await draw($, on, [reel(3, { agents: [helper('1', 'Check the captions')] })])
    // the held state is a stand-in that announces no change, so the band is mounted anew after each press
    const again = () => $.ui.mount({ plugin: 'pixel-track', component: 'AbovePrompt', surface: 'desktop', props: { hasSurvey: false, isWorking: true, maxRows: 10, bodyColumns: 94 } } as any)
    const lines = async () => JSON.stringify(await ui.drawn()).includes('"key":"helpers"') || JSON.stringify(await ui.drawn()).includes('helper Check the captions: running') || (await pictures(ui)).some(s => /width="752" height="59"/.test(s))
    const seen = [await lines()]
    for (const _ of [1, 2]) {
      await ui.press({ key: 'fold-a' })
      ui = await again()
      seen.push(await lines())
    }
    expect(seen).toEqual(design === 'pixel' ? [true, false, true] : [false, true, false]) // pixel: beside the bars until folded away
    await ui.press({ key: 'close-a' })
    ui = await again()
    expect(JSON.stringify(await ui.drawn())).not.toContain('Elevator reel')
  })
  test(`${design}: each state says itself`, { options: { design } } as any, async ($: any, on: any) => {
    const all = await pictures(await draw($, on, [reel(4, { state: 'needs_input', note: 'Which <voice>?' }), failed(), heat]))
    for (const word of ['Needs you', 'Which &lt;voice&gt;?', 'Stopped', 'Storyboard', '3m 20s']) expect(all.join('')).toContain(word)
    for (const s of all) expect(s.length < 131072 && !s.includes('NaN') && !s.includes('undefined') && !s.includes('{{')).toBe(true)
  })
}
test('the original can still be had', { options: { design: 'full' } } as any, async ($: any, on: any) => {
  const ui: any = await draw($, on, CASES.many![0])
  await dump('full-many', ui)
  expect((await pictures(ui)).join('')).toContain('fill-opacity=".16"')
})

test('motion: pulses while it runs, a burst once after a step, rings on a question, and all of it stops on request', () => {
  const base = { W: 600, H: 22, reach: 300, x: 300, kw: 120, glow: '#fff', deep: '#000', every: 3, sparks: 5, beat: '0' }
  const flow = motion({ ...base, kind: 'flow', since: null })
  expect(flow.defs).toContain('class="mk"') // the light is a gradient that moves, over pixels that stand still
  expect(flow.css).toContain('mk 3s linear')
  expect(flow.css).not.toContain('.mb0')
  expect(motion({ ...base, kind: 'flow', since: '0' }).css).toContain('.mb0')
  expect(motion({ ...base, kind: 'ask', since: null }).under).toContain('mw1')
  expect(motion({ ...base, kind: 'done', since: null }).over).toBe('')
  expect(motion({ ...base, kind: 'rest', since: '0' }).css).not.toContain('animation:m')
  for (const kind of ['flow', 'ask', 'done', 'fail'] as const) expect(motion({ ...base, kind, since: '0' }).css).toContain('prefers-reduced-motion')
})
test('a picture drawn again with nothing new in it is the very same, so the desktop lets its motion run on', () => {
  const a = steadySource('k', '<svg>{{T:1000}}</svg>', 3000)
  expect(a).toBe('<svg>2.000</svg>')
  expect(steadySource('k', '<svg>{{T:1000}}</svg>', 9000)).toBe(a)
  expect(steadySource('k', '<svg>{{T:1000}}b</svg>', 9000)).toBe('<svg>8.000b</svg>')
  // a clock is set right again once its picture is old
  expect(steadySource('c', '{{T:0}}', 1000, 10_000)).toBe('1.000')
  expect(steadySource('c', '{{T:0}}', 10_999, 10_000)).toBe('1.000')
  expect(steadySource('c', '{{T:0}}', 11_000, 10_000)).toBe('11.000')
})
test('time left: from the steps done so far, and silent when it cannot know', () => {
  const min = 60_000
  const plan = (ends: number[], open: number) => ({ id: 'x', title: 'T', kind: 'plan', note: null, state: 'running', startedAt: 0, stages: [{ name: 'A', steps: [...ends.map(t => S('a', 'done', t)), ...Array.from({ length: open }, () => S('b', 'pending'))] }] }) as any
  expect(leftOf(plan([2 * min, 4 * min], 3), 5 * min)).toBe('about 5 min left')
  expect(leftOf(plan([2 * min], 3), 3 * min)).toBe(null)
  expect(leftOf(plan([2 * min, 4 * min], 1), 20 * min)).toBe(null)
  expect(leftOf(plan([20_000, 40_000], 1), 50_000)).toBe('under 1 min left')
})

test('time left takes no notice of a long pause, and a failure says why', () => {
  const min = 60_000
  const plan = { id: 'y', title: 'T', kind: 'plan', note: null, state: 'running', startedAt: 0, stages: [{ name: 'A', steps: [S('a', 'done', 5 * min), S('b', 'done', 485 * min), ...[1, 2, 3, 4].map(() => S('c', 'pending'))] }] } as any
  expect(leftOf(plan, 486 * min)).toBe('about 39 min left')
  expect(say({ ...plan, state: 'error', note: 'Disk is full' }).rest).toBe('Disk is full')
  expect(say({ ...plan, stages: [{ name: 'T', steps: [S('Pick', 'active')] }] })).toEqual({ lead: 'Pick', rest: '' })
})
