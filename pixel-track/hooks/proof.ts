// Proof before "done": were files changed, and did a check run after the last change? Clear rules, nothing guessed. No $ here.
import type { Proof } from '../types'

type Raw = Record<string, unknown>
const str = (v: unknown) => (typeof v === 'string' ? v : '')

// words need no test, and neither does a scratch file
const isProse = (path: string) => /\.(md|mdx|markdown|txt|rst|log|csv|docx?|pdf)$/i.test(path) || /(^|\/)(LICENSE|CHANGELOG|NOTES|TODO)$/i.test(path)
const isScratch = (path: string) => /^(\/private)?\/(tmp|var\/folders|dev)\//.test(path) || /\/\.claude\/(plans|projects)\//.test(path)
const counts = (path: string) => path !== '' && !isProse(path) && !isScratch(path)

// one command of a line: what stands between && ; | and a new line, without the variables set before it
const parts = (command: string) =>
  command
    .replace(/<<-?\s*(['"]?)(\w+)\1[\s\S]*?\n\2(?=\n|$)/g, ' ')
    .split(/&&|\|\||[;|\n]/)
    .map(s => s.trim().replace(/^(?:\(|then |do |time |sudo |env |nice (?:-n ?\d+ )?|timeout \S+ |npx |bunx |pnpm exec |uv run |poetry run |\w+=\S* )+/g, '').trim())
    .filter(Boolean)

const WORK = '(?:test|tests|lint|build|check|checks|typecheck|type-check|types|e2e|ci|verify|validate|compile)'
const CHECKS: readonly RegExp[] = [
  // a project's own scripts
  new RegExp(`^(?:npm|pnpm|yarn|bun)(?: run| run-script)? ${WORK}(?:[:\\w-]*)\\b`),
  /^(?:npm|pnpm|yarn) (?:t|start)\b/, /^(?:npm|pnpm|yarn|bun) run (?:start|dev|preview)\b/,
  new RegExp(`^(?:make|just|task)(?:$| (?:${WORK}|all)\\b)`),
  // test runners, builders, linters
  /^(?:jest|vitest|mocha|ava|playwright|cypress|pytest|py\.test|tox|nox|rspec|phpunit|ctest|tsc|vue-tsc|svelte-check|eslint|stylelint|oxlint|ruff|mypy|pyright|flake8|pylint|rubocop|shellcheck|xcodebuild|swiftc|gcc|g\+\+|clang|clang\+\+|javac|webpack|rollup|vite|esbuild)\b/,
  /^(?:go (?:test|build|vet|run)|cargo (?:test|build|check|clippy|run|nextest)|swift (?:test|build|run)|dotnet (?:test|build|run)|deno (?:test|check|lint|run|task)|bun test|flutter (?:test|build|analyze|run)|(?:\.\/)?(?:gradlew?|mvnw?|mvn|gradle)\b.*\b(?:test|build|check|verify|compile\w*)|cmake --build|docker(?: compose)? build|terraform (?:validate|plan)|biome (?:check|lint|ci)|prettier (?:--check|-c)|claude plugin (?:test|validate))\b/,
  /^(?:python3?|py)(?: -\w+)* -m (?:pytest|unittest|py_compile|compileall|mypy|ruff)\b/, /^(?:node --check|node --test|ruby -c|php -l|(?:ba|z)?sh -n)\b/,
  // running the thing itself
  /^(?:python3?|node|bun|ruby|php|perl|java|tsx|ts-node|(?:ba|z)?sh)(?: -(?!c\b|e\b|p\b)[\w-]+)* (?!-)\S+\.\w+/, /^\.\.?\/\S+/, /^curl\b.*\b(?:localhost|127\.0\.0\.1)/,
  // looking at it
  /^screencapture\b/, /--screenshot\b/,
]
/** Whether a shell line holds a check: a test, a build, a lint, a run or a screenshot. */
export const isCheck = (command: string) => parts(command).some(p => CHECKS.some(r => r.test(p)))
const LOOKS = /screenshot|preview_start|simulator__(?:build|control)|(?:Claude_Browser|claude-in-chrome)__(?:computer|browser_batch|read_page|get_page_text|javascript_tool|read_console_messages)/i

/** The files a shell line writes: an edit in place, a patch, or a redirect into a real file. */
export function writes(command: string): boolean {
  if (/(?:^|[\s;&|(])(?:sed -i|perl -\w*i|patch\b|git apply\b)/.test(command)) return !parts(command).filter(p => /^(?:sed -i|perl -\w*i|patch|git apply)/.test(p)).every(p => isProse(p) || /(?:\/private)?\/tmp\//.test(p))
  const line = command.replace(/<<-?\s*(['"]?)(\w+)\1[\s\S]*?\n\2(?=\n|$)/g, ' ')
  return [...line.matchAll(/(?:^|[^\d&>])>{1,2}\s*(['"]?)([^\s'"&;|()]+)\1|\btee (?:-a )?(['"]?)([^\s'"&;|()]+)\3/g)].some(m => {
    const to = m[2] ?? m[4] ?? ''
    return counts(to) && !to.startsWith('$') && /\.\w+$/.test(to)
  })
}

// a check piped into tail ends well whatever it found: its own words tell then
const SAYS_FAILED = /(?:^|[^\d])[1-9]\d* (?:tests? )?(?:failed|failing|failures?|fail|errors?)\b|^\s*(?:FAIL|FAILED)\b|error TS\d|✗|✘|BUILD FAILED|Traceback \(most recent call last\)/im

export type Seen = { changedAt: number | null; check: { at: number; is: 'passed' | 'failed' | 'open' } | null }
export const START: Seen = { changedAt: null, check: null }
type Ran = { deny?: string | undefined; isError?: boolean | undefined; text?: string | undefined; result?: unknown }
/** What one call adds: a file changed, or a check and how it ended. One still running in the background says nothing yet. */
export function see(was: Seen, tool: string, input: unknown, ran: Ran, now: number): Seen {
  if (ran.deny !== undefined) return was
  const e = (input ?? {}) as Raw
  const isFailed = ran.isError === true
  const check = (is: 'passed' | 'failed' | 'open'): Seen => ({ ...was, check: { at: now, is } })
  if (['Edit', 'MultiEdit', 'Write', 'NotebookEdit'].includes(tool)) return !isFailed && counts(str(e.file_path) || str(e.notebook_path)) ? { ...was, changedAt: now } : was
  if (tool === 'Bash' || tool === 'PowerShell') {
    const command = str(e.command)
    const next = !isFailed && writes(command) ? { ...was, changedAt: now } : was
    if (!isCheck(command)) return next
    const isOpen = typeof (ran.result as Raw | undefined)?.backgroundTaskId === 'string'
    return { ...next, check: { at: now, is: isOpen ? 'open' : isFailed || SAYS_FAILED.test(ran.text ?? '') ? 'failed' : 'passed' } }
  }
  if (LOOKS.test(tool) || (tool === 'Read' && /\.(png|jpe?g|gif|webp)$/i.test(str(e.file_path)))) return check(isFailed ? 'failed' : 'passed')
  return was
}
/** What a bar that finishes may say; undefined when no file changed in its time, or nothing certain is known. */
export function proofOf(seen: Seen, startedAt: number): Proof | undefined {
  if (seen.changedAt === null || seen.changedAt < startedAt) return undefined
  if (!seen.check || seen.check.at < seen.changedAt) return 'unchecked'
  return seen.check.is === 'passed' ? 'checked' : seen.check.is === 'failed' ? 'failed' : undefined
}
