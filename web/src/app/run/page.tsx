"use client"

import Link from "next/link"
import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { useGSAP } from "@gsap/react"
import gsap from "gsap"
import { ArrowRight, Check, Loader2, Play, Square } from "lucide-react"
import { toast } from "sonner"
import { PageHeader } from "@/components/page-header"
import { Reveal } from "@/components/reveal"
import { Badge } from "@/components/ui/badge"
import { Button, buttonVariants } from "@/components/ui/button"
import { api } from "@/lib/api"
import { allQueries, DEFAULT_SAVED, kindFlags } from "@/lib/saved-queries"
import type { Preset, RunEvent, SavedQueries } from "@/lib/types"
import { cn } from "@/lib/utils"

gsap.registerPlugin(useGSAP)

type QueryState = { keyword: string; found: number; status: "pending" | "running" | "done" }

function summarize(events: RunEvent[], planned: string[]) {
  const byIndex = new Map<number, QueryState>()
  let count = planned.length
  let total = 0
  let current = -1
  let done: Extract<RunEvent, { type: "done" }> | null = null
  let skipped = 0
  const errors: string[] = []

  for (const e of events) {
    if (e.type === "run_start") {
      skipped = e.skipped ?? 0
      total = e.total ?? total
      count = e.count ?? count
    } else if (e.type === "query_start") {
      count = e.count
      current = e.index
      byIndex.set(e.index, { keyword: e.keyword, found: 0, status: "running" })
    } else if (e.type === "progress" && current >= 0) {
      byIndex.set(current, { keyword: e.keyword, found: e.found, status: "running" })
      total = e.total
    } else if (e.type === "query_done") {
      byIndex.set(e.index, { keyword: e.keyword, found: e.found, status: "done" })
      total = e.total
    } else if (e.type === "error") {
      errors.push(e.message)
    } else if (e.type === "done") {
      done = e
      total = e.total
    }
  }

  const rows: QueryState[] = Array.from({ length: count }, (_, i) =>
    byIndex.get(i) ??
    (i < skipped
      ? { keyword: planned[i] ?? `Query ${i + 1}`, found: 0, status: "done" as const }
      : { keyword: planned[i] ?? "…", found: 0, status: "pending" as const }),
  )
  const finished = rows.filter((r) => r.status === "done").length
  return { rows, total, done, errors, skipped, progress: count ? finished / count : 0 }
}

export default function RunPage() {
  const [planned, setPlanned] = useState<string[]>([])
  const [saved, setSaved] = useState<SavedQueries>(DEFAULT_SAVED)
  const [events, setEvents] = useState<RunEvent[]>([])
  const [active, setActive] = useState(false)
  const [starting, setStarting] = useState(false)
  const source = useRef<EventSource | null>(null)
  const bar = useRef<HTMLDivElement>(null)

  const attach = useCallback(() => {
    source.current?.close()
    setEvents([])
    const es = new EventSource("/api/runs/current/stream")
    source.current = es
    es.onmessage = (msg) => {
      const event = JSON.parse(msg.data) as RunEvent
      setEvents((prev) => [...prev, event])
      if (event.type === "done") {
        setActive(false)
        es.close()
      }
    }
    es.onerror = () => es.close()
  }, [])

  useEffect(() => {
    Promise.all([
      api<{ presets: Preset[] }>("/api/presets"),
      api<SavedQueries | null>("/api/queries"),
      api<{ active: boolean; kind: string | null; events: RunEvent[] }>("/api/runs/current"),
    ])
      .then(([p, q, current]) => {
        const s = { ...DEFAULT_SAVED, ...q }
        setSaved(s)
        setPlanned(allQueries(s, p.presets))
        if (current.kind === "delete") return
        if (current.active) {
          setActive(true)
          attach()
        } else {
          setEvents(current.events)
        }
      })
      .catch((e) => toast.error((e as Error).message))
    return () => source.current?.close()
  }, [attach])

  const summary = useMemo(() => summarize(events, planned), [events, planned])

  useGSAP(
    () => {
      gsap.to(bar.current, { scaleX: summary.progress, duration: 0.6, ease: "power2.out" })
    },
    { dependencies: [summary.progress] },
  )

  async function start() {
    setStarting(true)
    try {
      await api("/api/runs", {
        method: "POST",
        body: JSON.stringify({
          queries: planned,
          maxTweets: saved.maxTweets,
          live: saved.live,
          ...kindFlags(saved),
        }),
      })
      setActive(true)
      attach()
    } catch (e) {
      toast.error((e as Error).message)
    } finally {
      setStarting(false)
    }
  }

  async function stop() {
    await api("/api/runs/current", { method: "DELETE" }).catch(() => {})
    toast("Stopping. Tweets found so far will be saved.")
  }

  const done = summary.done
  const showRows = events.length > 0 ? summary.rows : planned.map((keyword) => ({ keyword, found: 0, status: "pending" as const }))

  return (
    <Reveal>
      <PageHeader
        step="Step 3"
        title="Run the search"
        description="cleantwit opens a tab in your debug Chrome, runs each query, and scrolls until results dry up. Keep the Chrome window open while it works."
        action={
          active ? (
            <Button variant="destructive" size="lg" className="px-4" onClick={stop}>
              <Square /> Stop
            </Button>
          ) : (
            <Button size="lg" className="px-4" onClick={start} disabled={starting || planned.length === 0}>
              {starting ? <Loader2 className="animate-spin" /> : <Play />} Start run
            </Button>
          )
        }
      />

      {planned.length === 0 && !active && events.length === 0 && (
        <div data-reveal className="rounded-2xl border border-dashed p-8 text-center text-muted-foreground">
          No queries yet.{" "}
          <Link href="/queries" className="text-primary underline-offset-4 hover:underline">
            Build some first
          </Link>
          .
        </div>
      )}

      {(showRows.length > 0 || events.length > 0) && (
        <div data-reveal className="rounded-2xl bg-card ring-1 ring-foreground/6">
          <div className="flex flex-wrap items-center gap-4 border-b p-5">
            <div className="flex-1">
              {summary.skipped > 0 && (
                <p className="mb-1 text-sm text-primary">
                  Resumed: {summary.skipped} {summary.skipped === 1 ? "query was" : "queries were"} already done.
                </p>
              )}
              <p className="text-sm text-muted-foreground">Tweets found</p>
              <p className="text-4xl font-semibold tabular-nums">{summary.total}</p>
            </div>
            {done && (
              <div className="flex items-center gap-3">
                <Badge variant={done.status === "error" ? "destructive" : "secondary"}>{done.status}</Badge>
                {done.run_id && done.total > 0 && (
                  <Link href={`/results?run=${done.run_id}`} className={cn(buttonVariants(), "px-3")}>
                    Review results <ArrowRight />
                  </Link>
                )}
              </div>
            )}
            <div className="h-1 w-full overflow-hidden rounded-full bg-muted">
              <div ref={bar} className="h-full origin-left scale-x-0 bg-primary" />
            </div>
          </div>

          {summary.errors.length > 0 && (
            <div className="border-b bg-destructive/10 px-5 py-3 text-sm text-destructive">
              {summary.errors.map((e, i) => (
                <p key={i}>
                  {e}{" "}
                  {e.includes("cleantwit chrome") && (
                    <Link href="/setup" className="underline">
                      Open setup
                    </Link>
                  )}
                </p>
              ))}
            </div>
          )}

          <ul className="divide-y">
            {showRows.map((row, i) => (
              <li key={i} className="flex items-center gap-4 px-5 py-3">
                <span className="grid size-5 shrink-0 place-items-center">
                  {row.status === "done" ? (
                    <Check className="size-4 text-primary" />
                  ) : row.status === "running" ? (
                    <Loader2 className="size-4 animate-spin text-primary" />
                  ) : (
                    <span className="size-1.5 rounded-full bg-muted-foreground/40" />
                  )}
                </span>
                <span
                  className={cn(
                    "min-w-0 flex-1 truncate font-mono text-xs",
                    row.status === "pending" && "text-muted-foreground",
                  )}
                  title={row.keyword}
                >
                  {row.keyword}
                </span>
                <span className="font-mono text-sm tabular-nums">{row.found}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </Reveal>
  )
}
