import { test } from "node:test"
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { buildSections, busyChildren, header, isBusyStatus, parseBeads, parseJson, parsePrs, truncate } from "./status.ts"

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

test("busyChildren keeps busy children only", () => {
  const sessions = [
    { id: "a", parentID: "root", title: "explore" },
    { id: "b", parentID: "root", title: "idle one" },
    { id: "c", parentID: "other", title: "other" },
  ]
  assert.deepEqual(busyChildren(sessions, "root", (id) => id === "a" || id === "c"), ["explore"])
  assert.ok(isBusyStatus({ type: "busy" }) && isBusyStatus("busy") && !isBusyStatus({ type: "idle" }))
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
