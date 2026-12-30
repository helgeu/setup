export type Item = { id?: string; text: string }
export type Section = { title: string; lines: string[] }

type Json = Record<string, unknown>

const asArray = (value: unknown): Json[] =>
  Array.isArray(value) ? value.filter((v): v is Json => typeof v === "object" && v !== null) : []

export function parseJson(text: string): unknown {
  try {
    return JSON.parse(text)
  } catch {
    return undefined
  }
}

export function truncate(text: string, max: number): string {
  const flat = text.replace(/\s+/g, " ").trim()
  return flat.length <= max ? flat : `${flat.slice(0, Math.max(1, max - 1))}…`
}

export function parseBeads(json: unknown, limit = Infinity): Item[] {
  return asArray(json)
    .filter((i) => typeof i.title === "string")
    .slice(0, limit)
    .map((i) => ({ id: typeof i.id === "string" ? i.id : undefined, text: i.title as string }))
}

export type CheckState = "pass" | "fail" | "pending" | "none"

export function checkState(rollup: unknown): CheckState {
  const checks = asArray(rollup)
  if (checks.length === 0) return "none"
  let pending = false
  for (const c of checks) {
    const status = String(c.status ?? "").toUpperCase()
    const result = String(c.conclusion ?? c.state ?? "").toUpperCase()
    if (["FAILURE", "ERROR", "TIMED_OUT", "CANCELLED", "STARTUP_FAILURE", "ACTION_REQUIRED"].includes(result))
      return "fail"
    if ((status && status !== "COMPLETED") || result === "PENDING" || result === "EXPECTED") pending = true
  }
  return pending ? "pending" : "pass"
}

const MARK: Record<CheckState, string> = { pass: "✓", fail: "✗", pending: "…", none: "" }

export function parsePrs(json: unknown): string[] {
  return asArray(json)
    .filter((p) => typeof p.number === "number" && typeof p.title === "string")
    .map((p) => {
      const line = `#${p.number} ${p.title}`
      const mark = MARK[checkState(p.statusCheckRollup)]
      return mark ? `${line} ${mark}` : line
    })
}

export function isBusy(status: unknown): boolean {
  if (status === "running" || status === "busy") return true
  if (typeof status !== "object" || status === null) return false
  const type = (status as Json).type
  return type === "busy" || type === "running" || type === "retry"
}

export function runningAgents(
  family: readonly string[],
  sessionID: string,
  status: (id: string) => unknown,
  title: (id: string) => string | undefined,
): string[] {
  return family.filter((id) => id !== sessionID && isBusy(status(id))).map((id) => title(id) || id)
}

export function formatItem(item: Item, width: number): string {
  const prefix = item.id ? `${item.id} ` : ""
  return truncate(prefix + item.text, width)
}

export function buildSections(
  input: {
    agents: string[]
    waiting: Item[]
    inProgress: Item[]
    prs: string[]
    next: Item[]
  },
  width: number,
): Section[] {
  const sections: Section[] = [
    { title: "Agents running", lines: input.agents.map((a) => truncate(a, width)) },
    { title: "Waiting on you", lines: input.waiting.map((i) => formatItem(i, width)) },
    { title: "In progress", lines: input.inProgress.map((i) => formatItem(i, width)) },
    { title: "PRs", lines: input.prs.map((p) => truncate(p, width)) },
    { title: "Next", lines: input.next.slice(0, 3).map((i) => formatItem(i, width)) },
  ]
  return sections.filter((s) => s.lines.length > 0)
}

export function header(now: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0")
  return `Status · ${pad(now.getHours())}:${pad(now.getMinutes())}`
}

export type Epic = { id: string; started: number; closed: number; total: number }

export function parseEpics(json: unknown): string[] {
  return asArray(json)
    .filter((i) => typeof i.id === "string" && typeof i.priority === "number" && i.priority < 4)
    .map((i) => i.id as string)
}

const EIGHTHS = ["", "▏", "▎", "▍", "▌", "▋", "▊", "▉"]

export function progressBar(fraction: number, cells: number): string {
  const eighths = Math.round(Math.min(1, Math.max(0, fraction)) * cells * 8)
  const full = Math.floor(eighths / 8)
  const part = EIGHTHS[eighths % 8]
  return "█".repeat(full) + part + "░".repeat(cells - full - part.length)
}

export const EPIC_LEGEND = "Epics · started/done/total"

export function epicLine(epic: Epic, width: number): string {
  const percent = epic.total === 0 ? 0 : Math.round((epic.closed / epic.total) * 100)
  const text = `${epic.started}/${epic.closed}/${epic.total} (${percent}%)`
  const cells = Math.min(19, Math.max(8, width - 2 - text.length))
  return `${progressBar(epic.total === 0 ? 0 : epic.closed / epic.total, cells)}  ${text}`
}

export function epicLines(epics: Epic[], merged: number | undefined, width: number): string[] {
  const lines = epics.length > 0 ? [EPIC_LEGEND, ...epics.map((e) => epicLine(e, width))] : []
  return merged === undefined ? lines : [...lines, `today: ${merged} merged`]
}
