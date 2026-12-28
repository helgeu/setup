import { Plugin, usePlugin } from "@opencode/plugin/tui"
import { execFile } from "node:child_process"
import { existsSync } from "node:fs"
import { join } from "node:path"
import { createMemo, createSignal, For, onCleanup, Show } from "solid-js"
import {
  buildSections,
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
const EMPTY = { waiting: [] as Item[], inProgress: [] as Item[], next: [] as Item[], prs: [] as string[] }

function run(cmd: string, args: string[], cwd: string, onError: (message: string) => void): Promise<unknown> {
  return new Promise((resolve) => {
    execFile(cmd, args, { cwd, timeout: TIMEOUT_MS, maxBuffer: 1024 * 1024 }, (error, stdout) => {
      if (error) onError(`${cmd}: ${error.message.split("\n")[0]}`)
      resolve(error ? undefined : parseJson(stdout))
    })
  })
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
    const [waiting, inProgress, next, prs] = await Promise.all([
      bd(["list", "--label", "owner", "--status", "open", "--json"]),
      bd(["list", "--status", "in_progress", "--json"]),
      bd(["ready", "--json"]),
      run("gh", ["pr", "list", "--json", "number,title,statusCheckRollup"], dir, logOnce),
    ])
    return { waiting: parseBeads(waiting), inProgress: parseBeads(inProgress), next: parseBeads(next, 3), prs: parsePrs(prs) }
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
