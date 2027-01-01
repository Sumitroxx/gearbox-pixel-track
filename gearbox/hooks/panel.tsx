import { chip, CLEAR, DARK, type DashEls, f, type Ink, LIGHT, svg, TONES, veil, wide, word } from './dash'

// The settings panel in the pixel look (own design, 2027-01-01). One row of tabs, then one setting a row: its name at
// the left, its choices at the right as a capsule with a pill on the one in force, and a few words where they help.
// Everything stands in the flow, so nothing can run into anything else. Drawn from plain values: nothing here reads or
// writes the chat (no $).

const H = 22
/** A cell in px, on the safe side (see bands.tsx). */
const CH = 8.33
const NAME_W = 108
type Act = () => unknown
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Node = any
export type PanelEls = DashEls & { Text: Node; Select: Node; Input: Node; Link: Node }

export type Choice = { value: string; label: string }
export type PanelRow =
  | { kind: 'choice'; key: string; name: string; value: string; options: readonly Choice[]; onPick: (value: string) => unknown; hint?: string }
  | { kind: 'switch'; key: string; name: string; on: boolean; onPick: Act; hint?: string }
  | { kind: 'checks'; key: string; name: string; items: readonly { key: string; label: string; on: boolean; onPick: Act }[] }
  | { kind: 'select'; key: string; name: string; value: string; options: readonly Choice[]; onPick: (value: string) => unknown; hint?: string }
  | { kind: 'field'; key: string; name: string; placeholder: string; value: string; onInput: (value: string) => unknown; hint?: string }
  | { kind: 'actions'; key: string; name: string; items: readonly { key: string; label: string; onPick: Act }[]; note?: { text: string; tone: 'good' | 'bad' | 'dim' } }
  | { kind: 'say'; key: string; text: string }

export type PanelView = {
  light: boolean
  columns: number | undefined
  tab: string
  tabs: readonly { id: string; title: string }[]
  rows: readonly PanelRow[]
  isDirty: boolean
}

const layer = { position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, alignItems: 'center', justifyContent: 'center' } as const

/** A drawn control, its look under the pointer, and a blank button over all of it. */
function press({ Box, Button, Svg }: DashEls, c: { key: string; w: number; art: string; over?: string; alt: string; press: Act }) {
  const scope = `panel-at-${c.key}`
  return (
    <Box key={`${c.key}-at`} position="relative" flexShrink={0} flexDirection="row" alignItems="center" hover={{ scope }}>
      <Svg source={c.art} alt={c.alt} width={c.w} height={H} />
      {c.over ? (
        <Box {...layer} display="none" hover={{ scope, display: 'flex' }}>
          <Svg source={c.over} alt="" width={c.w} height={H} />
        </Box>
      ) : null}
      <Box {...layer} overflow="hidden">
        <Button key={c.key} plain label={'\u00a0'.repeat(Math.max(1, Math.floor((c.w - 24) / 4)))} hover={{ backgroundColor: CLEAR }} onPress={c.press} />
      </Box>
    </Box>
  )
}
const space = ({ Svg }: DashEls, key: string, w: number) => <Svg key={key} source={svg(w, 1, '')} alt="" width={w} height={1} />

/** A capsule of choices, a pill on the one in force. Each choice is its own picture, so each takes its own press. */
function choices(els: DashEls, k: Ink, r: Extract<PanelRow, { kind: 'choice' }>, isNarrow: boolean) {
  const { Box } = els
  const ground = k.isLight ? 0.13 : 0.2
  const last = r.options.length - 1
  return (
    <Box key={`${r.key}-choices`} flexDirection="row" alignItems="center" flexShrink={0}>
      {r.options.map((o, i) => {
        const isOn = o.value === r.value
        const w = wide(o.label, 12.5, isOn ? 'bold' : 'plain') + (isNarrow ? 14 : 20)
        // The capsule's ground runs through every piece; only the first and last are round outside.
        const back = `<path d="${i === 0 ? `M11 0H${w}V${H}H11A11 11 0 0 1 11 0Z` : i === last ? `M0 0H${w - 11}A11 11 0 0 1 ${w - 11} ${H}H0Z` : `M0 0H${w}V${H}H0Z`}" fill="#808080" fill-opacity="${ground}"/>`
        const pill = (color: string, opacity = 1) => `<rect x="1" y="1" width="${w - 2}" height="${H - 2}" rx="${(H - 2) / 2}" fill="${color}" fill-opacity="${opacity}"/>`
        const words = (color: string) => word(o.label, w / 2, H / 2, { size: 12.5, weight: isOn ? 600 : 400, fill: color, anchor: 'middle' })
        return press(els, {
          key: `${r.key}-${o.value}`, w, alt: isOn ? `${o.label}, picked` : o.label, press: () => r.onPick(o.value),
          art: svg(w, H, back + (isOn ? pill(TONES.run.fill) + words('#FFFFFF') : words(k.isLight ? '#545459' : '#BCBCC1'))),
          ...(isOn ? {} : { over: svg(w, H, pill(k.ink, 0.1) + words(k.ink)) }),
        })
      })}
    </Box>
  )
}

function flip(els: DashEls, k: Ink, key: string, isOn: boolean, act: Act) {
  const w = 36
  const art = svg(w, H, `<rect x="0" y="1" width="${w}" height="20" rx="10" fill="${isOn ? TONES.run.fill : '#808080'}" fill-opacity="${isOn ? 1 : k.isLight ? 0.35 : 0.4}"/><circle cx="${isOn ? w - 10 : 10}" cy="11" r="7.5" fill="#FFFFFF"/>`)
  return press(els, { key, w, art, over: veil(w, H, 10, k.ink, 0.1), alt: isOn ? 'On' : 'Off', press: act })
}

/** A part that shows or not: a small box with a check, and its name. */
function check(els: DashEls, k: Ink, c: { key: string; label: string; on: boolean; onPick: Act }) {
  const w = wide(c.label, 13, 'plain') + 21
  const box = c.on
    ? `<rect x="0" y="4" width="14" height="14" rx="4" fill="${TONES.run.fill}"/><path d="M3.6 11.2l2.4 2.4 4.4-5" fill="none" stroke="#FFFFFF" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/>`
    : `<rect x=".7" y="4.7" width="12.6" height="12.6" rx="3.4" fill="none" stroke="${k.dim}" stroke-width="1.3"/>`
  const draw = (color: string) => svg(w, H, box + word(c.label, 20, H / 2, { fill: color }))
  return press(els, { key: c.key, w, art: draw(c.on ? k.ink : k.dim), over: draw(k.ink), alt: `${c.label}: ${c.on ? 'on' : 'off'}`, press: c.onPick })
}

/** Words that take a press: bare at rest, a capsule under the pointer. */
function ghost(els: DashEls, k: Ink, key: string, label: string, act: Act) {
  const c = chip(label, H, { ground: k.ink, opacity: 0.08, color: k.ink, weight: 500, pad: 10 })
  return press(els, { key, w: c.w, art: c.art, over: veil(c.w, H, H / 2, k.ink, 0.08), alt: label, press: act })
}

/** The capsule an app control shows through, as tall as a row. */
const well = { height: f(H / 20), borderStyle: 'round', borderColor: CLEAR, overflow: 'hidden', paddingX: 0, paddingY: 0, position: 'relative', flexDirection: 'row', alignItems: 'center', flexShrink: 0 } as const

function control(els: PanelEls, k: Ink, r: PanelRow, isNarrow: boolean): Node {
  const { Box, Text, Select, Input } = els
  if (r.kind === 'choice') return choices(els, k, r, isNarrow)
  if (r.kind === 'switch') return flip(els, k, r.key, r.on, r.onPick)
  if (r.kind === 'checks') return r.items.map((c, i) => [i ? space(els, `${c.key}-s`, 16) : null, check(els, k, c)])
  if (r.kind === 'select')
    return (
      <Box key={`${r.key}-well`} {...well} {...(k.isLight ? {} : { borderColor: '#FFFFFF0D', backgroundColor: '#FFFFFF0A' })}>
        <Select key={r.key} value={r.value} options={r.options} onSelect={r.onPick} />
      </Box>
    )
  if (r.kind === 'field')
    return (
      <Box key={`${r.key}-well`} {...well} width={f(200 / CH)} borderColor={k.isLight ? '#00000024' : '#FFFFFF2B'} backgroundColor={k.isLight ? '#FFFFFFE6' : '#000000B3'}>
        <Box position="absolute" top={0} bottom={0} left={0} right={f(-46 / CH)} flexDirection="row" alignItems="center">
          <Input key={r.key} placeholder={r.placeholder} value={r.value} submitLabel={'\u200b'} onInput={r.onInput} onSubmit={r.onInput} />
        </Box>
      </Box>
    )
  if (r.kind === 'actions')
    return [
      ...r.items.map((a, i) => [i ? space(els, `${a.key}-s`, 8) : null, ghost(els, k, a.key, a.label, a.onPick)]),
      r.note ? [space(els, `${r.key}-sn`, 10), <Text key={`${r.key}-note`} color={r.note.tone === 'dim' ? k.dim : r.note.tone === 'good' ? (k.isLight ? '#106A30' : '#4FD27F') : k.isLight ? TONES.red.light : TONES.red.dark} wrap="truncate-end">{r.note.text}</Text>] : null,
    ]
  return null
}

export function settingsPanel(els: PanelEls, v: PanelView, act: { tab: (id: string) => unknown; save: Act; close: Act }) {
  const { Box, Text, Svg } = els
  const k = v.light ? LIGHT : DARK
  const isNarrow = v.columns !== undefined && v.columns < 76
  const save = chip('Save', H, { ground: k.ink, color: k.paper })
  const cross = (color: string, back = '') => svg(H, H, `${back}<path d="M7.25 7.25l7.5 7.5m0-7.5l-7.5 7.5" fill="none" stroke="${color}" stroke-width="1.5" stroke-linecap="round"/>`)
  return (
    <Box key="settings" flexDirection="column" gap={0.5}>
      <Box key="settings-title" flexDirection="row" alignItems="center">
        {v.tabs.map((t, i) => {
          const isOn = t.id === v.tab
          const c = chip(t.title, H, { ground: k.ink, opacity: isOn ? 0.12 : 0, color: isOn ? k.ink : k.dim, weight: isOn ? 600 : 400, pad: isNarrow ? 8 : 11 })
          return [
            i ? space(els, `settings-tab-s${i}`, 2) : null,
            press(els, { key: `settings-card-${t.id}`, w: c.w, art: c.art, alt: isOn ? `${t.title}, open` : t.title, press: () => act.tab(t.id),
              ...(isOn ? {} : { over: chip(t.title, H, { ground: k.ink, opacity: 0.06, color: k.ink, weight: 400, pad: isNarrow ? 8 : 11 }).art }) }),
          ]
        })}
        <Box key="settings-free" flexGrow={1} />
        {/* Only there when something changed. */}
        {v.isDirty ? [press(els, { key: 'settings-save', w: save.w, art: save.art, over: veil(save.w, H, H / 2, k.isLight ? '#FFFFFF' : '#000000', 0.16), alt: 'Save', press: act.save }), space(els, 'settings-save-s', 8)] : null}
        {press(els, { key: 'settings-close', w: H, art: cross(k.dim), over: cross(k.ink, `<circle cx="11" cy="11" r="11" fill="${k.ink}" fill-opacity=".1"/>`), alt: 'Close', press: act.close })}
      </Box>
      {/* A hairline under the tabs, one pixel, as wide as the panel. */}
      <Box key="settings-rule" height={f(1 / 20)} overflow="hidden">
        <Svg source={svg(1600, 1, `<rect width="1600" height="1" fill="${k.ink}" fill-opacity=".12"/>`)} alt="" width={1600} height={1} />
      </Box>
      {v.rows.map(r => r.kind === 'say' ? (
        <Text key={r.key} color={k.dim} wrap="truncate-end">{r.text}</Text>
      ) : (
        <Box key={`${r.key}-row`} flexDirection="row" alignItems="center" overflow="hidden">
          <Svg source={svg(NAME_W, H, word(r.name, 0, H / 2, { fill: k.ink, weight: 500 }))} alt={r.name} width={NAME_W} height={H} />
          {control(els, k, r, isNarrow)}
          {'hint' in r && r.hint && !isNarrow ? (
            <Box key={`${r.key}-hint`} flexGrow={1} flexShrink={1} minWidth={0} marginLeft={1.3}>
              <Text color={k.dim} wrap="truncate-end">{r.hint}</Text>
            </Box>
          ) : null}
        </Box>
      ))}
    </Box>
  )
}
