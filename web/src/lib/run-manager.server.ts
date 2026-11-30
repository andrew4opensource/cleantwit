import "server-only"
import type { ChildProcess } from "node:child_process"
import { spawnCli } from "./cli.server"
import type { RunEvent } from "./types"

type Listener = (event: RunEvent) => void

type ActiveRun = {
  child: ChildProcess
  events: RunEvent[]
  listeners: Set<Listener>
  finished: boolean
}

// Route handlers can be evaluated in separate module instances; globalThis keeps one run shared.
const store = globalThis as unknown as { __cleantwitRun?: ActiveRun }

export function currentRun() {
  return store.__cleantwitRun
}

function push(run: ActiveRun, event: RunEvent) {
  run.events.push(event)
  for (const l of run.listeners) l(event)
}

export function startRun(queries: string[], maxTweets: number, live: boolean): ActiveRun {
  const existing = store.__cleantwitRun
  if (existing && !existing.finished) throw new Error("A run is already in progress.")

  const args = ["search", "--stdin", "--json", "--max-tweets", String(maxTweets)]
  if (live) args.push("--live")
  const child = spawnCli(args)
  const run: ActiveRun = { child, events: [], listeners: new Set(), finished: false }
  store.__cleantwitRun = run

  child.stdin?.end(queries.join("\n") + "\n")

  let buffer = ""
  child.stdout?.on("data", (chunk: Buffer) => {
    buffer += chunk.toString()
    const lines = buffer.split("\n")
    buffer = lines.pop() ?? ""
    for (const line of lines) {
      if (!line.trim()) continue
      try {
        push(run, JSON.parse(line) as RunEvent)
      } catch {
        push(run, { type: "log", message: line })
      }
    }
  })
  child.stderr?.on("data", (chunk: Buffer) => {
    const message = chunk.toString().trim()
    if (message) push(run, { type: "log", message })
  })
  child.on("error", (e) => {
    push(run, { type: "error", message: e.message })
  })
  child.on("close", () => {
    run.finished = true
    if (!run.events.some((e) => e.type === "done")) {
      push(run, { type: "done", run_id: "", total: 0, status: "error" })
    }
  })
  return run
}

export function activeRunId(): string | null {
  const run = store.__cleantwitRun
  if (!run || run.finished) return null
  const start = run.events.find((e) => e.type === "run_start")
  return start && start.type === "run_start" ? start.run_id : null
}

export function stopRun(): boolean {
  const run = store.__cleantwitRun
  if (!run || run.finished) return false
  run.child.kill("SIGTERM")
  return true
}

export function subscribe(listener: Listener): () => void {
  const run = store.__cleantwitRun
  if (!run) return () => {}
  run.listeners.add(listener)
  return () => run.listeners.delete(listener)
}
