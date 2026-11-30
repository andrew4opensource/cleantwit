import "server-only"
import type { ChildProcess } from "node:child_process"
import { spawnCli } from "./cli.server"
import type { RunEvent } from "./types"

type Listener = (event: RunEvent) => void

type ActiveRun = {
  kind: "search" | "delete"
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

export type SearchFlags = { exclude?: string[]; include?: string[]; keepSafe?: boolean }

function launch(kind: ActiveRun["kind"], args: string[], stdin?: string): ActiveRun {
  const existing = store.__cleantwitRun
  if (existing && !existing.finished) throw new Error("A job is already in progress.")

  const child = spawnCli(args)
  const run: ActiveRun = { kind, child, events: [], listeners: new Set(), finished: false }
  store.__cleantwitRun = run

  child.stdin?.end(stdin ?? "")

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
    const finalType = kind === "delete" ? "delete_done" : "done"
    if (!run.events.some((e) => e.type === finalType)) {
      push(
        run,
        kind === "delete"
          ? { type: "delete_done", counts: {}, aborted: true }
          : { type: "done", run_id: "", total: 0, status: "error" },
      )
    }
  })
  return run
}

export function startRun(
  queries: string[],
  maxTweets: number,
  live: boolean,
  flags: SearchFlags = {},
): ActiveRun {
  const args = ["search", "--stdin", "--json", "--max-tweets", String(maxTweets)]
  if (live) args.push("--live")
  for (const kind of flags.exclude ?? []) args.push("--exclude", kind)
  for (const kind of flags.include ?? []) args.push("--include", kind)
  if (flags.keepSafe) args.push("--keep-safe")
  return launch("search", args, queries.join("\n") + "\n")
}

export function startResume(runId: string): ActiveRun {
  return launch("search", ["search", "--resume", runId, "--json"])
}

export function startDelete(runId: string, ids: string[], limit: number): ActiveRun {
  return launch("delete", [
    "delete",
    runId,
    ...ids.flatMap((id) => ["--id", id]),
    "--execute",
    "--yes",
    "--json",
    "--limit",
    String(limit),
  ])
}

export function activeRunId(): string | null {
  const run = store.__cleantwitRun
  if (!run || run.finished) return null
  if (run.kind !== "search") return null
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
