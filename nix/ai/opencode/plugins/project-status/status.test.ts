import { test } from "node:test"
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { buildSections, header, parseBeads, parseJson, parsePrs, epicLines, parseEpics, progressBar, isBusy, runningAgents, truncate } from "./runtime/status.ts"

const fixture = (name: string) => parseJson(readFileSync(new URL(`./fixtures/${name}`, import.meta.url), "utf8"))

test("parseBeads reads bd JSON and limits", () => {
  const items = parseBeads(fixture("bd.json"), 3)
  assert.equal(items.length, 3)
  assert.deepEqual(items[0], { id: "mtt-1", text: "Decide signing identity for release builds" })
})

test("parseBeads tolerates bad input", () => {
  assert.deepEqual(parseBeads(undefined), [])
  assert.deepEqual(parseBeads({}), [])
  assert.equal(parseJson("not json"), undefined)
})

test("parsePrs marks check state", () => {
  assert.deepEqual(parsePrs(fixture("gh.json")), [
    "#12 feat: panel ✓",
    "#13 fix: crash ✗",
    "#14 wip …",
    "#15 docs",
  ])
})

test("runningAgents keeps running family members except the session itself", () => {
  const status = (id: string) => (id === "a" || id === "root" ? { type: "busy" } : { type: "idle" })
  const title = (id: string) => (id === "a" ? "explore" : undefined)
  assert.deepEqual(runningAgents(["root", "a", "b"], "root", status, title), ["explore"])
})

test("buildSections hides empty sections and truncates", () => {
  const sections = buildSections(
    { agents: [], waiting: parseBeads(fixture("bd.json")), inProgress: [], prs: [], next: parseBeads(fixture("bd.json")) },
    20,
  )
  assert.deepEqual(sections.map((s) => s.title), ["Waiting on you", "Next"])
  assert.ok(sections[0].lines.every((l) => l.length <= 20))
  assert.equal(sections[1].lines.length, 3)
  assert.equal(truncate("abcdef", 4), "abc…")
  assert.equal(header(new Date(2026, 0, 1, 9, 5)), "Status · 09:05")
})

test("isBusy accepts known busy shapes only", () => {
  for (const s of ["running", "busy", { type: "busy" }, { type: "running" }, { type: "retry" }]) assert.ok(isBusy(s))
  for (const s of ["idle", { type: "idle" }, undefined, null, 3]) assert.ok(!isBusy(s))
})

test("progressBar fills cells with eighths", () => {
  assert.equal(progressBar(0.5, 4), "██░░")
  assert.equal(progressBar(11.5 / 19, 19), "███████████▌░░░░░░░")
})

test("epicLines shows progress and wraps today when narrow", () => {
  assert.deepEqual(epicLines({ id: "x", closed: 63, total: 112 }, 31, 34), [
    "██████▉░░░░░  63/112 closed (56%)".replace("██████▉░░░░░", progressBar(63 / 112, 13)),
    "today: 31 merged",
  ])
  assert.equal(epicLines({ id: "x", closed: 1, total: 2 }, undefined, 34).length, 1)
  assert.equal(epicLines({ id: "x", closed: 1, total: 2 }, 3, 80).length, 1)
})

test("parseEpics keeps priority below 4", () => {
  assert.deepEqual(parseEpics([{ id: "a", priority: 2 }, { id: "b", priority: 4 }, { id: "c" }]), ["a"])
})
