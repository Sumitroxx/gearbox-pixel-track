import { expect, test } from 'claude-code/testing'
import { minimal } from '../hooks/register'

const S = (title: string, status: string) => ({ title, status, substeps: [] })
const plan = (over: object = {}) => ({
  id: 'a', title: 'Three fixes', kind: 'plan', note: null, startedAt: 0, state: 'running',
  stages: [{ name: 'Look', steps: [S('Read the code', 'done')] }, { name: 'Fix', steps: [S('Theme in every chat', 'done'), S('Effortless in light', 'active'), S('Minimal bar', 'pending')] }, { name: 'Test', steps: [S('Light and dark', 'pending'), S('Load in Claude', 'pending')] }],
  ...over,
}) as any
const agent = (id: string, title: string, state: string, tool = 'Bash') => ({ id, title, state, tool, startedAt: 0, endedAt: null, depth: 0 })

test('the words, the count and a piece of line for each step', () => {
  const m = minimal(plan(), 1000)
  expect([m.words, m.count, m.parts.length]).toEqual(['Effortless in light', '2 of 6', 6])
  expect(m.parts.map(p => p.color)).toEqual(['#0A84FF', '#0A84FF', '#0A84FF73', 'promptBorder', 'promptBorder', 'promptBorder'])
  expect(m.parts.map(p => p.isStage)).toEqual([true, true, false, false, true, false])
})
test('waiting, failed and done say so in words and colour', () => {
  expect(minimal(plan({ state: 'needs_input', note: 'Blue or green?' }), 0)).toMatchObject({ words: 'Needs you: Blue or green?', tone: 'warning' })
  const failed = plan({ state: 'error', note: 'no space' }); failed.stages[1].steps[1].status = 'error'
  expect(minimal(failed, 0)).toMatchObject({ words: 'Stopped at Effortless in light: no space', tone: 'error' })
  const done = minimal(plan({ state: 'done', endedAt: 200_000 }), 0)
  expect([done.words, done.count]).toEqual(['Done in 3m 20s', '6 of 6'])
  expect(new Set(done.parts.map(p => p.color))).toEqual(new Set(['#30D158']))
})
test('a long plan is one piece a stage, and helpers get a line each', () => {
  const long = plan({ stages: [{ name: 'A', steps: Array.from({ length: 30 }, (_, i) => S(`s${i}`, i < 10 ? 'done' : 'pending')) }] })
  expect(minimal(long, 0).parts.map(p => p.size)).toEqual([10, 20])
  const m = minimal(plan({ agents: [agent('1', 'Check light mode', 'running', 'mcp__x__look'), agent('2', 'Test two chats', 'done')] }), 0)
  expect(m.helpers.map(h => h.words)).toEqual(['↳ Check light mode, look', '↳ Test two chats, done'])
  expect(minimal(plan({ agents: [agent('1', 'Check', 'running')], isFolded: true }), 0).helpers).toEqual([])
})
test('the bar is drawn in the desktop app, over what others draw', { options: { design: 'minimal' } }, async ($, on) => {
  const held: Record<string, unknown> = { plans: [plan({ agents: [agent('1', 'Check light mode', 'running')] }), plan({ id: 'b', title: 'Colours', state: 'needs_input', note: 'Blue or green?' }), plan({ id: 'c', title: 'Heatmap', state: 'done', endedAt: 200_000 })] }
  on('state.get', (_: any, e: any) => ({ value: { value: held[e.key], version: e.key in held ? 1 : 0 } }) as any)
  on('clock.now', () => ({ value: 1000 }))
  on('ui.render', ($: any, e: any) => $.ui.resolve(e).Text({ children: 'band below' }))
  const ui: any = await $.ui.mount({ plugin: 'pixel-track', component: 'AbovePrompt', surface: 'desktop', props: { hasSurvey: false, isWorking: true, maxRows: 10, bodyColumns: 96 } } as any)
  expect(await ui.find({ type: 'Text', text: 'Effortless in light' })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: 'band below' })).toBeDefined()
})
