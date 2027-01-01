import { aboutOf, trackOf } from '../hooks/board-look'
import { entryOf, rowsOf, signOf } from '../hooks/board'
import { barOf, follow, nameOf } from '../hooks/follow'
import { isCheck, proofOf, see, START, writes } from '../hooks/proof'
import { coreOf, count, limitOf, markOf, slowOn, tryOf } from '../hooks/stuck'
import { describe, expect, mock, test } from 'claude-code/testing'

const PLAN = 'mcp__ccd_turn__update_plan'
const END = 'mcp__ccd_turn__wrap_up'
const OWN = 'mcp__pixel-track__plan_progress'
const MIN = 60_000
const items = (...all: [string, string][]) => all.map(([content, status]) => ({ content, status }))

describe('the followed list', () => {
  test('a name comes out of the sentence the app shows', () => {
    expect(nameOf("You're right, the title row runs into the cards. I'm redesigning the Effortless settings panel to be clean.")).toBe('Redesigning the Effortless settings panel')
    expect(nameOf("I'm making both mods yours: one clear settings panel, your own names.")).toBe('Making both mods yours')
    expect(nameOf("I'll read the repo first to see what it does.")).toBe('Read the repo first')
    expect(nameOf('Fix the login')).toBe('Fix the login')
    expect(nameOf('')).toBe('')
  })
  test('the app plan: shown, moved on, out of order, closed', () => {
    let l = follow(null, PLAN, { intro: "I'm building it.", items: items(['Read', 'in_progress'], ['Build', 'pending'], ['Test', 'pending']) })!
    expect(l.title).toBe('Building it')
    l = follow(l, PLAN, { advance: true })!
    expect(l.items.map(i => i.status)).toEqual(['done', 'active', 'pending'])
    l = follow(l, PLAN, { done: [2], start: 3 })!
    expect(l.items.map(i => i.status)).toEqual(['done', 'done', 'active'])
    const run = l.run
    expect(follow(l, PLAN, { items: items(['Test', 'in_progress'], ['Ship', 'pending']) })!.run).toBe(run) // the plan changed
    const over = follow(l, END, { recap: 'Done.' })!
    expect(over.items.every(i => i.status === 'done')).toBe(true)
    expect(over.ask).toBe(null)
    expect(follow(l, END, { recap: 'Done.', ask: 'Ship it?' })!.ask).toBe('Ship it?')
    expect(follow(over, PLAN, { items: items(['Test', 'in_progress']) })!.run).toBe(run + 1) // a finished list is over
    expect(follow(null, END, { recap: 'x' })).toBe(null)
    expect(follow(null, PLAN, { advance: true })).toBe(null)
  })
  test('TodoWrite and the task tools', () => {
    const t = follow(null, 'TodoWrite', { todos: items(['A', 'completed'], ['B', 'in_progress']) })!
    expect(t.items.map(i => i.status)).toEqual(['done', 'active'])
    expect(follow(t, 'TodoWrite', { todos: items(['A', 'completed'], ['B', 'completed']) })!.run).toBe(t.run)
    let l = follow(null, 'TaskCreate', { subject: 'A', description: '' }, { task: { id: '1', subject: 'A' } })!
    l = follow(l, 'TaskCreate', { subject: 'B', description: '' }, { task: { id: '2', subject: 'B' } })!
    l = follow(l, 'TaskUpdate', { taskId: '1', status: 'completed' }, { success: true })!
    expect(l.items).toEqual([{ key: '1', title: 'A', status: 'done' }, { key: '2', title: 'B', status: 'pending' }])
    expect(follow(l, 'TaskUpdate', { taskId: '2', status: 'deleted' })!.items.length).toBe(1)
    expect(follow(l, 'TaskUpdate', { taskId: '9', status: 'completed' })).toBe(null)
    expect(follow(l, 'TaskCreate', { subject: 'C' }, 'refused')).toBe(null)
    for (const bad of [null, 3, [], { items: 'x' }, { todos: [null] }]) for (const tool of ['TodoWrite', PLAN, 'TaskUpdate']) expect(follow(null, tool, bad)).toBe(null)
  })
  test('its bar keeps the clock and the times of a list that goes on', () => {
    const one = follow(null, PLAN, { items: items(['A', 'in_progress'], ['B', 'pending']) })!
    const a = barOf(one, null, 1000)
    const b = barOf(follow(one, PLAN, { advance: true })!, a, 5000)
    expect([b.startedAt, b.stages[0]!.steps[0]!.doneAt, b.state]).toEqual([1000, 5000, 'running'])
    const done = barOf(follow(one, END, {})!, b, 9000)
    expect([done.state, done.endedAt, done.stages[0]!.steps[0]!.doneAt]).toEqual(['done', 9000, 5000])
    expect(barOf({ ...one, run: 7 }, done, 20_000).startedAt).toBe(20_000)
  })
})

describe('proof', () => {
  const YES = ['npm test', 'cd app && npm run build', 'pnpm lint', 'bun run test:unit', 'npx vitest run src', 'python3 -m pytest -q', 'python3 -I check.py', 'node tests/regress.mjs', './run.sh', 'cargo clippy', 'go test ./...', 'swift build 2>&1 | tail -5', 'make', 'make check', 'claude plugin test .', 'bash -n x.sh', 'tsc --noEmit', 'FOO=1 npm test', 'timeout 50 node tools/render.mjs --zoom 2', 'curl -s localhost:3000/health', './gradlew test', 'xcodebuild -scheme App build', 'screencapture -x a.png']
  const NO = ['ls -la', 'cat package.json', 'git status && git diff', 'grep -rn test src', 'echo "npm test"', 'git commit -m "fix build"', 'npm install', 'mkdir build', 'rm -rf build', 'python3 -c "print(1)"', 'sed -i "" s/a/b/ test.ts', 'cat > run.py <<\'E\'\nnpm test\nE', 'curl -s https://example.com', 'cd tests', 'find . -name "*.test.ts"', 'sleep 20']
  test('what counts as a check, and what does not', () => {
    expect(YES.filter(c => !isCheck(c))).toEqual([])
    expect(NO.filter(isCheck)).toEqual([])
  })
  test('what changes a file from the shell', () => {
    for (const c of ["sed -i '' 's/a/b/' src/a.ts", 'cat > src/a.ts <<E\nx > 1\nE', 'echo x >> conf.json', 'git apply fix.patch', 'echo x | tee app.py']) expect(`${c} ${writes(c)}`).toBe(`${c} true`)
    for (const c of ['npm test > /tmp/out.log', 'ls 2>/dev/null', 'node a.js > $OUT', 'echo hi > NOTES.md', 'cat a.ts | grep "a > b"', 'npm test 2>&1 | tail', "sed -n '1,3p' a.ts"]) expect(`${c} ${writes(c)}`).toBe(`${c} false`)
  })
  const ok = { text: '' }
  const edit = (s: typeof START, at: number, file = '/p/a.ts') => see(s, 'Edit', { file_path: file }, ok, at)
  test('only a check after the last change counts', () => {
    expect(proofOf(START, 0)).toBe(undefined)
    expect(proofOf(see(START, 'Bash', { command: 'npm test' }, ok, 5), 0)).toBe(undefined) // nothing changed
    let s = edit(START, 10)
    expect(proofOf(s, 0)).toBe('unchecked')
    expect(proofOf(s, 11)).toBe(undefined) // changed before this task
    s = see(s, 'Bash', { command: 'npm test' }, ok, 20)
    expect(proofOf(s, 0)).toBe('checked')
    expect(proofOf(edit(s, 30), 0)).toBe('unchecked')
    expect(proofOf(see(s, 'Bash', { command: 'npm test' }, { isError: true, text: 'x' }, 40), 0)).toBe('failed')
    expect(proofOf(see(s, 'Bash', { command: 'npm test | tail' }, { text: '3 passed, 1 failed' }, 40), 0)).toBe('failed')
    expect(proofOf(see(s, 'Bash', { command: 'npm test | tail' }, { text: '12 pass\n 0 fail\n0 errors' }, 40), 0)).toBe('checked')
  })
  test('words, scratch files, refused and failed edits are no change; a check still running says nothing', () => {
    for (const f of ['/p/README.md', '/tmp/x.ts', '/private/tmp/a/x.py', '/Users/a/.claude/plans/p.md']) expect(proofOf(edit(START, 1, f), 0)).toBe(undefined)
    expect(proofOf(see(START, 'Edit', { file_path: '/p/a.ts' }, { isError: true }, 1), 0)).toBe(undefined)
    expect(proofOf(see(START, 'Edit', { file_path: '/p/a.ts' }, { deny: 'no' }, 1), 0)).toBe(undefined)
    expect(proofOf(see(edit(START, 1), 'Bash', { command: 'npm test', run_in_background: true }, { result: { backgroundTaskId: 'b1' }, text: '' }, 2), 0)).toBe(undefined)
    expect(proofOf(see(edit(START, 1), 'mcp__Claude_Browser__computer', { action: 'screenshot' }, ok, 2), 0)).toBe('checked')
    expect(proofOf(see(edit(START, 1), 'Read', { file_path: '/p/shot.png' }, ok, 2), 0)).toBe('checked')
  })
})

describe('stuck', () => {
  test('the same command, whatever its folder and tail', () => {
    expect(coreOf('cd /a && npm test 2>&1 | tail -20')).toBe('npm test')
    expect(tryOf('Bash', { command: 'cd /x && FOO=1 npm  run test -- a' })!.name).toBe('npm run test')
    expect(tryOf('Read', { file_path: '/a' })).toBe(null)
  })
  test('another error, or fewer failures, is progress', () => {
    const t = new Map()
    expect(count(t, 'k', true, 'Error: port 3000 busy (12 ms)')).toBe(1)
    expect(count(t, 'k', true, 'Error: port 3000 busy (48 ms)')).toBe(2)
    expect(count(t, 'k', true, 'Error: no such file')).toBe(1)
    expect(markOf('5 failed')).not.toBe(markOf('2 failed'))
    expect(count(t, 'k', false, '')).toBe(0)
    expect(t.size).toBe(0)
  })
  test('a slow step is five times the usual one, never under ten minutes', () => {
    expect(limitOf([1, 2]).limit).toBe(20 * MIN)
    expect(limitOf([MIN, MIN, MIN, MIN, MIN]).limit).toBe(10 * MIN)
    expect(limitOf([4, 4, 4, 5, 9].map(n => n * MIN)).limit).toBe(20 * MIN)
    expect(slowOn('Render', 24 * MIN, 4 * MIN).words).toBe('"Render" is taking long: 24 min, usually 4 min')
  })
})

describe('the board', () => {
  const bar = (state: string, over = {}) => ({ id: 'a', title: 'Reel', kind: 'plan', note: null, startedAt: 0, state, stages: [{ name: 'S', steps: [{ title: 'One', status: 'done', substeps: [] }, { title: 'Two', status: 'active', substeps: [] }] }], ...over }) as any
  test('one line of a chat, and it is written again only when it says something new', () => {
    const e = entryOf([bar('done', { endedAt: 9 }), bar('running')], null, 50)!
    expect([e.state, e.done, e.total, e.step]).toEqual(['running', 1, 2, 'Two'])
    expect(signOf(entryOf([bar('running')], null, 99))).toBe(signOf(e))
    expect(entryOf([bar('running')], 'Wants your OK: Bash', 1)).toMatchObject({ state: 'needs_input', note: 'Wants your OK: Bash' })
    expect(entryOf([], null, 1)).toBe(null)
  })
  const out = (app: object[] = []) => [
    JSON.stringify([{ pid: 1, id: 'a', name: 'Film', cwd: 'x', isBusy: true }, { pid: 2, id: 'b', name: 'Site', cwd: 'y', isBusy: false }, { pid: 3, id: 'c', name: 'Gone', cwd: 'z', isBusy: true }, { pid: 4, id: 'd', name: 'Mail', cwd: 'z', isBusy: false }, { pid: 5, id: 'e', name: 'Quiet', cwd: 'z', isBusy: false }]),
    '[1,2,4,5]', JSON.stringify(app)].join('\n')
  const E = (state: string, at: number, note: string | null = null) => ({ title: 'T', state, done: 1, total: 3, step: 'S', note, at, startedAt: 0 }) as any
  test('what waits is on top, the newest first; closed and idle chats are left out', () => {
    const { rows, open } = rowsOf(out([{ id: 'b', link: 'local_b', title: 'The site', app: 'X', waits: false, asks: false, at: 5, seen: 9 }, { id: 'd', link: 'local_d', title: 'Mail', app: 'Y', waits: true, asks: true, at: 30, seen: 40 }]), new Map([['a', E('running', 9)], ['b', E('needs_input', 20, 'Which one?')], ['c', E('needs_input', 99)], ['e', E('running', 3)]]), 'b')
    expect(rows.map(r => [r.name, r.state])).toEqual([['Mail', 'needs_input'], ['The site', 'needs_input'], ['Film', 'running']])
    expect(rows[1]!.link).toBe('local_b')
    expect(rows[0]!.link).toBe(null) // another app's chat
    expect([...open]).toEqual(['a', 'b', 'd', 'e'])
    expect(aboutOf(rows[1]!)).toBe('Which one?')
    expect(trackOf(rows[1]!)).not.toContain('NaN')
  })
})

const BAND = { plugin: 'pixel-track', component: 'AbovePrompt', surface: 'desktop', props: { hasSurvey: false, isWorking: true, maxRows: 10, bodyColumns: 84 } } as any
const boot = async ($: any, on: any, o: { tools?: string[] } = {}) => {
  const clock = mock.clock(on, { now: 1_000_000 })
  mock.env(on, {})
  const kept = new Map<string, string>()
  on('store.get', (_: any, e: any) => ({ value: kept.has(e.key) ? JSON.parse(kept.get(e.key)!) : undefined }) as any)
  on('store.set', (_: any, e: any) => { kept.set(e.key, JSON.stringify(e.value)); return { value: undefined } as any })
  on('store.delete', (_: any, e: any) => { kept.delete(e.key); return { value: undefined } as any })
  on('store.keys', () => ({ value: [...kept.keys()] }) as any)
  const said: { answer: any; filled: any[]; notes: any[]; typed: string } = { answer: { result: {}, text: '' }, filled: [], notes: [], typed: '' }
  on('tool.list', () => ({ value: (o.tools ?? [PLAN, OWN]).map(name => ({ name })) }) as any)
  on('tool.register', () => ({ value: undefined }) as any)
  on('tool.call', () => said.answer)
  on('command.register', () => ({ value: undefined }) as any)
  on('session.id', () => ({ value: 'here' }) as any)
  on('session.start', (_: any, e: any) => ({ cwd: e.cwd }) as any)
  on('config.list', () => ({ value: [] }) as any)
  on('agent.list', () => ({ value: [] }) as any)
  on('audio.play', () => ({ value: undefined }) as any)
  const chats = { out: '' }
  on('process.run', (_: any, e: any) => ({ value: /chats\.sh$/.test(String(e.argv?.[1])) && chats.out ? { exitCode: 0, stdout: chats.out, stderr: '' } : { exitCode: 1, stdout: '', stderr: '' } }) as any)
  on('ui.panes', () => ({ value: [] }) as any)
  on('ui.open', () => ({ value: { isPlaced: true } }) as any)
  on('prompt.submit', (_: any, e: any) => ({ text: e.text, context: e.context }) as any)
  on('prompt.compose', () => ({ sections: [] }) as any)
  on('prompt.read', () => ({ value: { text: said.typed, cursor: 0 } }) as any)
  on('prompt.fill', (_: any, e: any) => { said.filled.push(e); return { isFilled: true, text: e.text, cursor: 0 } as any })
  on('ui.notify', (_: any, e: any) => { said.notes.push(e); return { value: { isSent: true, channel: 'client' } } as any })
  on('turn.start', (_: any, e: any) => ({ turnId: e.turnId }) as any)
  on('turn.complete', (_: any, e: any) => ({ text: e.answer }) as any)
  on('ui.render', ($: any, e: any) => $.ui.resolve(e).Box({}))
  await $.session.start({ cwd: '.', surface: 'desktop', isInteractive: true })
  const ask = async (text = 'go') => { await $.prompt.submit({ text, wait: false, origin: { kind: 'composer' } }); await $.turn.start({ turnId: 't', prompt: text }) }
  const call = (tool: string, input: object = {}, answer: any = { result: {}, text: '' }) => { said.answer = answer; return $.tool.call({ tool, ...input }) }
  const seen = async () => { const ui = await $.ui.mount(BAND); const text = JSON.stringify(await ui.drawn()); return { ui, text } }
  await ask()
  return { clock, said, ask, call, seen, kept, chats }
}
const LISTED = { intro: "I'm building the page.", items: items(['Read', 'in_progress'], ['Build', 'pending'], ['Test', 'pending']) }

describe('in a session', () => {
  test('a bar without a call, a rule or a refusal; the closing question makes it wait', async ($: any, on: any) => {
    const s = await boot($, on)
    expect((await $.prompt.compose({ promptModel: 'claude-opus-5-6', outputStyle: null, tools: [], traits: [], surfaces: [] })).sections.length).toBe(0)
    await s.call(PLAN, LISTED)
    expect((await s.seen()).text).toContain('Building the page')
    for (let i = 0; i < 5; i++) expect((await s.call('Edit', { file_path: '/p/a.ts' })).deny).toBe(undefined)
    await s.call(PLAN, { advance: true })
    expect((await s.seen()).text).toContain('1 of 3')
    await s.call(END, { recap: 'x', ask: 'Ship it?' })
    const { text } = await s.seen()
    expect(text).toContain('Needs you')
    expect(text).toContain('Ship it?')
    await s.ask('yes')
    expect((await s.seen()).text).not.toContain('Ship it?')
  })
  test('a question at the end of the answer leaves the bar waiting', async ($: any, on: any) => {
    const s = await boot($, on)
    await s.call(PLAN, LISTED)
    await $.turn.complete({ turnId: 't', answer: 'Blue or **green**?', reason: 'answer' })
    expect((await s.seen()).text).toContain('Needs you')
  })
  test('without a list tool the old way stays: rules and one refusal', async ($: any, on: any) => {
    const s = await boot($, on, { tools: [OWN] })
    expect((await $.prompt.compose({ promptModel: 'claude-opus-5-6', outputStyle: null, tools: [], traits: [], surfaces: [] })).sections.length).toBe(1)
    let denied = 0
    for (let i = 0; i < 5; i++) if ((await s.call('Edit', { file_path: '/p/a.ts' })).deny) denied++
    expect(denied).toBe(1)
  })
  test('switched off, the list draws nothing', { options: { followLists: false } } as any, async ($: any, on: any) => {
    const s = await boot($, on)
    await s.call(PLAN, LISTED)
    expect((await s.seen()).text).not.toContain('Building the page')
    expect((await $.prompt.compose({ promptModel: 'claude-opus-5-6', outputStyle: null, tools: [], traits: [], surfaces: [] })).sections.length).toBe(1)
  })
  test('one bar for one piece of work: the one Claude draws itself wins, until it is forgotten', async ($: any, on: any) => {
    const s = await boot($, on)
    const names = async () => [...(await s.seen()).text.matchAll(/"key":"close-([^"]+)"/g)].map(m => m[1])
    await s.call(PLAN, LISTED)
    expect(await names()).toEqual(['list:auto'])
    await s.call(OWN, { id: 'page', title: 'Page', stages: [{ name: 'A', steps: ['x', 'y'] }] })
    expect(await names()).toEqual(['page'])
    await s.call(PLAN, { advance: true })
    expect(await names()).toEqual(['page'])
    await s.ask('next'); await s.ask('and next')
    await s.call(PLAN, { intro: "I'm writing the text.", items: items(['Write', 'in_progress'], ['Read', 'pending']) })
    expect(await names()).toEqual(['list:auto'])
  })
  test('stuck: three times the same way, then one press puts the message in the box and sends nothing', async ($: any, on: any) => {
    const s = await boot($, on)
    await s.call(PLAN, LISTED)
    const fail = (ms: number) => s.call('Bash', { command: 'npm test' }, { isError: true, result: '', text: `Error: 3 failed (${ms} ms)` })
    await fail(10); await fail(20)
    expect((await s.seen()).text).not.toContain('failed 3 times')
    await fail(30)
    const { ui, text } = await s.seen()
    expect(text).toContain('npm test failed 3 times the same way')
    s.said.typed = 'my own words'
    await ui.press({ key: 'stuck-ask' })
    expect(s.said.filled.length).toBe(1)
    expect(s.said.filled[0].mode).toBe('append')
    await fail(40)
    expect((await s.seen()).text).not.toContain('times the same way') // heard once is enough
  })
  test('stuck shows without a bar too, and goes when the command works', async ($: any, on: any) => {
    const s = await boot($, on)
    for (let i = 0; i < 3; i++) await s.call('Edit', { file_path: '/p/a.ts' }, { isError: true, result: '', text: 'String to replace not found in file.' })
    expect((await s.seen()).text).toContain('Editing a.ts failed 3 times')
    await s.call('Edit', { file_path: '/p/a.ts' })
    expect((await s.seen()).text).not.toContain('failed 3 times')
    await s.call(PLAN, LISTED)
    await s.clock.advance(1000)
    for (let i = 0; i < 3; i++) await s.call('Bash', { command: 'npm test' }, { isError: true, result: '', text: 'Error: no' })
    await s.call(PLAN, { advance: true })
    await s.clock.advance(1000)
    expect((await s.seen()).text).not.toContain('failed 3 times') // the next step: behind it
  })
  test('off means off', { options: { stuckAlarm: false, chatsBoard: false, callMe: false, proof: false, receipt: false } } as any, async ($: any, on: any) => {
    const s = await boot($, on)
    await s.call(PLAN, LISTED)
    for (let i = 0; i < 4; i++) await s.call('Bash', { command: 'npm test' }, { isError: true, result: '', text: 'Error' })
    await s.call('Edit', { file_path: '/p/a.ts' })
    await s.clock.advance(4 * MIN)
    await s.call(END, { recap: 'x' })
    await s.clock.advance(2000)
    const { text } = await s.seen()
    for (const w of ['failed', 'not checked', 'slowest']) expect(text).not.toContain(w)
    expect(s.said.notes).toEqual([])
    expect([...s.kept.keys()].filter((k: string) => k.startsWith('board:'))).toEqual([])
  })
  test('the end of a long task: a call, the slowest step and no proof', async ($: any, on: any) => {
    const s = await boot($, on)
    await s.call(PLAN, LISTED)
    await s.clock.advance(3 * MIN)
    await s.call(PLAN, { advance: true })
    await s.call('Edit', { file_path: '/p/a.ts' })
    await s.clock.advance(MIN)
    await s.call(PLAN, { advance: true })
    await s.call(END, { recap: 'x' })
    await s.clock.advance(1000)
    const { text } = await s.seen()
    expect(text).toContain('slowest: Read 3m')
    expect(text).toContain('not checked')
    expect(s.said.notes.map(n => [n.title, n.text, n.untilBack])).toEqual([['Building the page', 'Done in 4m 0s, not checked', true]])
  })
  test('a short task calls nobody', async ($: any, on: any) => {
    const s = await boot($, on)
    await s.call(PLAN, LISTED)
    await s.clock.advance(20_000)
    await s.call(END, { recap: 'x' })
    await s.clock.advance(2000)
    expect(s.said.notes).toEqual([])
  })
  test('the board hears of a change, not of every second', async ($: any, on: any) => {
    const s = await boot($, on)
    await s.call(PLAN, LISTED)
    await s.clock.advance(1000)
    const one = JSON.parse(s.kept.get('board:here')!)
    expect([one.title, one.state, one.done, one.total]).toEqual(['Building the page', 'running', 0, 3])
    await s.clock.advance(60_000)
    expect((JSON.parse(s.kept.get('board:here')!)).at).toBe(one.at)
    await s.call(END, { recap: 'x', ask: 'Ship it?' })
    await s.clock.advance(1000)
    expect(JSON.parse(s.kept.get('board:here')!)).toMatchObject({ state: 'needs_input', note: 'Ship it?' })
  })
})

// the pictures: bars with an alarm, a finished bar with what it says, and the board
const dump = async (name: string, ui: any) => (globalThis as any).console?.log(`DUMP-TREE ${name} ${JSON.stringify(await ui.drawn())}`)
test('pictures of the new parts', async ($: any, on: any) => {
  const s = await boot($, on)
  await s.call(PLAN, LISTED)
  await s.call(PLAN, { advance: true })
  for (let i = 0; i < 3; i++) await s.call('Bash', { command: 'npm test' }, { isError: true, result: '', text: 'Error: no' })
  await dump('new-alarm', (await s.seen()).ui)
  await s.clock.advance(5 * MIN)
  await s.call(PLAN, { advance: true })
  await s.call('Edit', { file_path: '/p/a.ts' })
  await s.clock.advance(MIN)
  await s.call(END, { recap: 'x' })
  await s.clock.advance(1000)
  await dump('new-unchecked', (await s.seen()).ui)
  const E = (title: string, state: string, done: number, total: number, step: string, note: string | null, ago: number) => ({ title, state, done, total, step, note, at: s.clock.now() - ago * MIN, startedAt: 0 })
  const all: [string, string, any, boolean][] = [
    ['film', 'Launch film', E('Elevator reel', 'needs_input', 4, 6, 'Voice', 'Which voice do you like, 1 or 2?', 3), false],
    ['voice', 'Voice app', E('Long test run', 'running', 3, 8, 'Test on battery', null, 1), true],
    ['here', 'Mods', E('Making both mods yours', 'running', 5, 9, 'Draw the new settings panel', null, 0), true],
    ['err', 'Render machine', E('Scene 4', 'error', 2, 5, 'Copy the files', 'the disk is full', 12), false],
    ['site', 'Dashboard, Control Room App', E('Sync fix', 'done', 5, 5, '', null, 42), false],
  ]
  for (const [id, , e] of all) s.kept.set(`board:${id}`, JSON.stringify(e))
  const out = [JSON.stringify(all.map(([id, name, , isBusy], i) => ({ pid: i + 1, id, name, cwd: 'x', isBusy }))), '[1,2,3,4,5]', '[]'].join('\n')
  s.chats.out = out
  await $.command.run({ command: 'all-chats', args: '' })
  const ui = await $.ui.mount({ plugin: 'pixel-track', component: 'Pane', surface: 'desktop', requestId: 'all-chats', props: { bodyColumns: 56, bodyRows: 40 } } as any)
  const text = JSON.stringify(await ui.drawn())
  expect(text).toContain('2 chats need you')
  expect(text.indexOf('Launch film')).toBeLessThan(text.indexOf('Voice app'))
  await dump('new-board', ui)
})
