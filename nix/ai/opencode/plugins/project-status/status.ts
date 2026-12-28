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
    .map((p) => ({ n: p.number as number, title: p.title as string, mark: MARK[checkState(p.statusCheckRollup)] }))
    .map((p) => ({ ...p, line: `#${p.n} ${p.title}`, mark: p.mark }))
    .map((p) => (p.mark ? `${p.line} ${p.mark}` : p.line))
}

type Session = { id: string; parentID?: string; title?: string }

export function busyChildren(
  sessions: readonly Session[],
  parentID: string,
  isBusy: (id: string) => boolean,
): string[] {
  return sessions.filter((s) => s.parentID === parentID && isBusy(s.id)).map((s) => s.title || s.id)
}

export function isBusyStatus(status: unknown): boolean {
  if (typeof status === "string") return status === "busy" || status === "running"
  if (typeof status === "object" && status !== null) return isBusyStatus((status as Json).type)
  return false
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
