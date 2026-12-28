import { Plugin, usePlugin } from "@opencode/plugin/tui"
import { execFile } from "node:child_process"
import { existsSync } from "node:fs"
import { join } from "node:path"
import { createSignal, For, onCleanup, Show } from "solid-js"
import {
  buildSections,
  busyChildren,
  header,
  isBusyStatus,
  parseBeads,
  parseJson,
  parsePrs,
  type Section,
} from "./status.ts"

const REFRESH_MS = 45_000
const TIMEOUT_MS = 5_000
const WIDTH = 34

function run(cmd: string, args: string[], cwd: string): Promise<unknown> {
  return new Promise((resolve) => {
    execFile(cmd, args, { cwd, timeout: TIMEOUT_MS, maxBuffer: 1024 * 1024 }, (error, stdout) =>
      resolve(error ? undefined : parseJson(stdout)),
    )
  })
}

function Status(props: { sessionID: string }) {
  const context = usePlugin()
  const [sections, setSections] = createSignal<Section[]>([])
  const [title, setTitle] = createSignal(header(new Date()))
  let running = false

  const refresh = async () => {
    if (running) return
    running = true
    try {
      const dir = context.location?.directory ?? context.data.location.default()?.directory
      const agents = busyChildren(context.data.session.list(), props.sessionID, (id) =>
        isBusyStatus(context.data.session.status(id)),
      )
      const hasBeads = !!dir && existsSync(join(dir, ".beads"))
      const [waiting, inProgress, next, prs] = await Promise.all([
        hasBeads ? run("bd", ["list", "--label", "owner", "--status", "open", "--json"], dir!) : undefined,
        hasBeads ? run("bd", ["list", "--status", "in_progress", "--json"], dir!) : undefined,
        hasBeads ? run("bd", ["ready", "--json"], dir!) : undefined,
        dir ? run("gh", ["pr", "list", "--json", "number,title,statusCheckRollup"], dir) : undefined,
      ])
      setSections(
        buildSections(
          {
            agents,
            waiting: parseBeads(waiting),
            inProgress: parseBeads(inProgress),
            prs: parsePrs(prs),
            next: parseBeads(next, 3),
          },
          WIDTH,
        ),
      )
      setTitle(header(new Date()))
    } finally {
      running = false
    }
  }

  void refresh()
  const timer = setInterval(() => void refresh(), REFRESH_MS)
  onCleanup(() => clearInterval(timer))

  return (
    <box flexDirection="column">
      <text fg={context.theme.text.base}>{title()}</text>
      <For each={sections()}>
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
