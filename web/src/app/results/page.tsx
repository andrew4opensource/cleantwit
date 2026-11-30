"use client"

import Link from "next/link"
import { useEffect, useMemo, useRef, useState } from "react"
import { useGSAP } from "@gsap/react"
import gsap from "gsap"
import { ArrowDownUp, Download, ExternalLink, Loader2, Search } from "lucide-react"
import { toast } from "sonner"
import { PageHeader } from "@/components/page-header"
import { Reveal } from "@/components/reveal"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Input } from "@/components/ui/input"
import { api } from "@/lib/api"
import { toCsv } from "@/lib/csv"
import type { RunMeta, Tweet } from "@/lib/types"
import { cn } from "@/lib/utils"

gsap.registerPlugin(useGSAP)

const formatDate = (iso: string) =>
  iso ? new Date(iso).toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" }) : "—"

export default function ResultsPage() {
  const [runs, setRuns] = useState<RunMeta[] | null>(null)
  const [runId, setRunId] = useState<string | null>(null)
  const [rows, setRows] = useState<Tweet[] | null>(null)
  const [search, setSearch] = useState("")
  const [query, setQuery] = useState("")
  const [newestFirst, setNewestFirst] = useState(true)
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const table = useRef<HTMLTableSectionElement>(null)

  useEffect(() => {
    api<{ runs: RunMeta[] }>("/api/runs")
      .then(({ runs }) => {
        setRuns(runs)
        const fromUrl = new URLSearchParams(window.location.search).get("run")
        selectRun(fromUrl ?? runs[0]?.id ?? null)
      })
      .catch((e) => toast.error((e as Error).message))
  }, [])

  function selectRun(id: string | null) {
    setRunId(id)
    setRows(null)
    setSelected(new Set())
    setQuery("")
  }

  useEffect(() => {
    if (!runId) return
    window.history.replaceState(null, "", `/results?run=${runId}`)
    api<{ meta: RunMeta; rows: Tweet[] }>(`/api/runs/${runId}`)
      .then((r) => setRows(r.rows))
      .catch((e) => {
        toast.error((e as Error).message)
        setRows([])
      })
  }, [runId])

  const matchedQueries = useMemo(() => [...new Set((rows ?? []).map((r) => r.matched_keyword))], [rows])

  const visible = useMemo(() => {
    const needle = search.trim().toLowerCase()
    return (rows ?? [])
      .filter((r) => !query || r.matched_keyword === query)
      .filter((r) => !needle || r.text.toLowerCase().includes(needle) || r.author.toLowerCase().includes(needle))
      .sort((a, b) => (newestFirst ? -1 : 1) * a.created_at.localeCompare(b.created_at))
  }, [rows, search, query, newestFirst])

  useGSAP(
    () => {
      if (!rows?.length) return
      const mm = gsap.matchMedia()
      mm.add("(prefers-reduced-motion: no-preference)", () => {
        gsap.from("tr", { opacity: 0, y: 6, duration: 0.35, stagger: 0.015, ease: "power2.out", clearProps: "all" })
      })
      return () => mm.revert()
    },
    { scope: table, dependencies: [rows] },
  )

  function exportCsv() {
    const chosen = selected.size ? visible.filter((r) => selected.has(r.id)) : visible
    const blob = new Blob([toCsv(chosen)], { type: "text/csv;charset=utf-8" })
    const a = document.createElement("a")
    a.href = URL.createObjectURL(blob)
    a.download = `cleantwit-${runId}${selected.size ? "-selected" : ""}.csv`
    a.click()
    URL.revokeObjectURL(a.href)
  }

  const allVisibleSelected = visible.length > 0 && visible.every((r) => selected.has(r.id))

  return (
    <Reveal>
      <PageHeader
        step="Step 4"
        title="Review results"
        description="Every run is saved in ~/.cleantwit/runs. Open tweets on X to delete them, or export a filtered list."
      />

      {runs === null ? (
        <div className="flex items-center gap-2 text-muted-foreground">
          <Loader2 className="size-4 animate-spin" /> Loading runs…
        </div>
      ) : runs.length === 0 ? (
        <div data-reveal className="rounded-xl border border-dashed p-8 text-center text-muted-foreground">
          No runs yet.{" "}
          <Link href="/run" className="text-primary underline-offset-4 hover:underline">
            Start one
          </Link>
          .
        </div>
      ) : (
        <div className="grid gap-4 lg:grid-cols-[220px_minmax(0,1fr)]">
          <aside data-reveal className="space-y-1 lg:sticky lg:top-20 lg:self-start">
            {runs.map((r) => (
              <button
                key={r.id}
                onClick={() => selectRun(r.id)}
                className={cn(
                  "flex w-full items-center justify-between gap-2 rounded-lg px-3 py-2 text-left text-sm transition-colors",
                  r.id === runId ? "bg-muted" : "hover:bg-muted/50",
                )}
              >
                <span className="min-w-0">
                  <span className="block truncate">{new Date(r.started_at).toLocaleString()}</span>
                  <span className="text-xs text-muted-foreground">
                    {r.queries.length} queries · {r.status}
                  </span>
                </span>
                <span className="font-mono text-xs tabular-nums">{r.total}</span>
              </button>
            ))}
          </aside>

          <section data-reveal className="min-w-0 rounded-xl border bg-card/60">
            <div className="flex flex-wrap items-center gap-2 border-b p-3">
              <div className="relative min-w-48 flex-1">
                <Search className="absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search text or author"
                  className="pl-8"
                />
              </div>
              {matchedQueries.length > 1 && (
                <select
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  className="h-8 max-w-56 truncate rounded-lg border border-input bg-input/30 px-2 text-sm"
                  aria-label="Filter by query"
                >
                  <option value="">All queries</option>
                  {matchedQueries.map((q) => (
                    <option key={q} value={q}>
                      {q}
                    </option>
                  ))}
                </select>
              )}
              <Button variant="outline" onClick={() => setNewestFirst((v) => !v)}>
                <ArrowDownUp /> {newestFirst ? "Newest" : "Oldest"}
              </Button>
              <Button onClick={exportCsv} disabled={!visible.length}>
                <Download /> Export {selected.size ? `${selected.size} selected` : visible.length}
              </Button>
            </div>

            {rows === null ? (
              <div className="flex items-center gap-2 p-6 text-muted-foreground">
                <Loader2 className="size-4 animate-spin" /> Loading tweets…
              </div>
            ) : visible.length === 0 ? (
              <p className="p-6 text-sm text-muted-foreground">No tweets match.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="text-left text-xs text-muted-foreground">
                    <tr className="border-b">
                      <th className="w-10 p-3">
                        <Checkbox
                          checked={allVisibleSelected}
                          onCheckedChange={(v) =>
                            setSelected(v ? new Set(visible.map((r) => r.id)) : new Set())
                          }
                          aria-label="Select all"
                        />
                      </th>
                      <th className="p-3 font-normal">Tweet</th>
                      <th className="w-32 p-3 font-normal">Date</th>
                      <th className="w-10 p-3" />
                    </tr>
                  </thead>
                  <tbody ref={table} className="divide-y">
                    {visible.map((r) => (
                      <tr key={r.id} className={cn("align-top", selected.has(r.id) && "bg-primary/5")}>
                        <td className="p-3">
                          <Checkbox
                            checked={selected.has(r.id)}
                            onCheckedChange={(v) =>
                              setSelected((s) => {
                                const next = new Set(s)
                                if (v) next.add(r.id)
                                else next.delete(r.id)
                                return next
                              })
                            }
                            aria-label="Select tweet"
                          />
                        </td>
                        <td className="p-3">
                          <p className="leading-relaxed break-words">{r.text || <em className="text-muted-foreground">(no text)</em>}</p>
                          <div className="mt-1.5 flex flex-wrap gap-1.5">
                            <Badge variant="outline" className="font-mono">@{r.author}</Badge>
                            {matchedQueries.length > 1 && (
                              <Badge variant="secondary" className="max-w-64 justify-start font-mono" title={r.matched_keyword}>
                                <span className="truncate">{r.matched_keyword}</span>
                              </Badge>
                            )}
                          </div>
                        </td>
                        <td className="p-3 whitespace-nowrap text-muted-foreground">{formatDate(r.created_at)}</td>
                        <td className="p-3">
                          {r.url && (
                            <a
                              href={r.url}
                              target="_blank"
                              rel="noreferrer"
                              className="text-muted-foreground hover:text-primary"
                              aria-label="Open on X"
                            >
                              <ExternalLink className="size-4" />
                            </a>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      )}
    </Reveal>
  )
}
