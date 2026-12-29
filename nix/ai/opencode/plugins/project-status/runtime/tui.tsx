import { Plugin, usePlugin } from "@opencode/plugin/tui"
import { execFile } from "node:child_process"
import { existsSync } from "node:fs"
import { join } from "node:path"
import { createMemo, createSignal, For, onCleanup, Show } from "solid-js"
import {
  buildSections,
  epicLines,
  parseEpics,
  type Epic,
  header,
  parseBeads,
  type Item,
  parseJson,
  parsePrs,
  runningAgents,
} from "./status.ts"

const REFRESH_MS = 60_000
const TIMEOUT_MS = 5_000
const WIDTH = 34
const EMPTY = { waiting: [] as Item[], inProgress: [] as Item[], next: [] as Item[], prs: [] as string[], epics: [] as Epic[], merged: undefined as number | undefined }

function run(cmd: string, args: string[], cwd: string, onError: (message: string) => void): Promise<unknown> {
  return new Promise((resolve) => {
    execFile(cmd, args, { cwd, timeout: TIMEOUT_MS, maxBuffer: 1024 * 1024 }, (error, stdout) => {
      if (error) onError(`${cmd}: ${error.message.split("\n")[0]}`)
      resolve(error ? undefined : parseJson(stdout))
    })
  })
}

let mergedCache: { at: number; dir: string; value: number | undefined } | undefined

async function mergedToday(dir: string, onError: (message: string) => void): Promise<number | undefined> {
  if (mergedCache && mergedCache.dir === dir && Date.now() - mergedCache.at < 60_000) return mergedCache.value
  const today = new Date().toLocaleDateString("sv")
  const json = await run(
    "gh",
    ["pr", "list", "--state", "merged", "--search", `merged:>=${today}`, "--json", "number", "--limit", "200"],
    dir,
    onError,
  )
  const value = Array.isArray(json) ? json.length : undefined
  mergedCache = { at: Date.now(), dir, value }
  return value
}

async function epicProgress(dir: string, onError: (message: string) => void): Promise<Epic[]> {
  const ids = parseEpics(await run("bd", ["list", "--type", "epic", "--status", "open", "--json"], dir, onError))
  const count = async (id: string, status: string) => {
    const json = await new Promise<number>((resolve) =>
      execFile("bd", ["count", "--parent", id, "--status", status], { cwd: dir, timeout: TIMEOUT_MS }, (error, stdout) =>
        resolve(error ? 0 : Number.parseInt(stdout.trim(), 10) || 0),
      ),
    )
    return json
  }
  return Promise.all(
    ids.map(async (id) => {
      const [closed, open, active] = await Promise.all([count(id, "closed"), count(id, "open"), count(id, "in_progress")])
      return { id, closed, total: closed + open + active }
    }),
  )
}

function Status(props: { sessionID: string }) {
  const context = usePlugin()
  const [title, setTitle] = createSignal(header(new Date()))
  let running = false
  let disposed = false
  let logged = false
  let shapeLogged = false

  const logOnce = (message: string) => {
    if (logged) return
    logged = true
    console.warn(`[project-status] ${message}`)
  }

  const agents = createMemo(() =>
    runningAgents(
      context.data.session.family(props.sessionID),
      props.sessionID,
      (id) => {
        const status = context.data.session.status(id)
        if (!shapeLogged) {
          shapeLogged = true
          console.warn("[project-status] status shape", JSON.stringify(status))
        }
        return status
      },
      (id) => context.data.session.get(id)?.title,
    ),
  )

  const external = async () => {
    const dir = context.location?.directory ?? context.data.location.default()?.directory
    if (!dir) return EMPTY
    const hasBeads = existsSync(join(dir, ".beads"))
    const bd = (args: string[]) => (hasBeads ? run("bd", args, dir, logOnce) : undefined)
    const [waiting, inProgress, next, prs, epics, merged] = await Promise.all([
      bd(["list", "--label", "owner", "--status", "open", "--json"]),
      bd(["list", "--status", "in_progress", "--json"]),
      bd(["ready", "--json"]),
      run("gh", ["pr", "list", "--json", "number,title,statusCheckRollup"], dir, logOnce),
      hasBeads ? epicProgress(dir, logOnce) : ([] as Epic[]),
      mergedToday(dir, () => {}),
    ])
    return {
      waiting: parseBeads(waiting),
      inProgress: parseBeads(inProgress),
      next: parseBeads(next, 3),
      prs: parsePrs(prs),
      epics,
      merged,
    }
  }

  const [data, setData] = createSignal<typeof EMPTY>(EMPTY)

  const refresh = async () => {
    if (running) return
    running = true
    try {
      const result = await external()
      if (disposed) return
      setData(result)
      setTitle(header(new Date()))
    } finally {
      running = false
    }
  }

  const shown = createMemo(() => buildSections({ agents: agents(), ...data() }, WIDTH))
  void refresh()
  const timer = setInterval(() => void refresh(), REFRESH_MS)
  onCleanup(() => {
    disposed = true
    clearInterval(timer)
  })

  return (
    <box flexDirection="column">
      <text fg={context.theme.text.base}>{title()}</text>
      <For each={data().epics.flatMap((e) => epicLines(e, data().merged, WIDTH))}>{(line) => <text>{line}</text>}</For>
      <For each={shown()}>
        {(section) => (
          <box flexDirection="column">
            <text fg={context.theme.text.base}>{section.title}</text>
            <For each={section.lines}>{(line) => <text>{line}</text>}</For>
          </box>
        )}
      </For>
    </box>
  )
}

export default Plugin.define({
  id: "local.project-status",
  setup(context) {
    return context.ui.slot({
      append: "sidebar.content",
      render: ({ sessionID }) => (
        <Show when={sessionID} keyed>
          {(id: string) => <Status sessionID={id} />}
        </Show>
      ),
    })
  },
})
