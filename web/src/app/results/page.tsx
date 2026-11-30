"use client"

import Link from "next/link"
import { memo, useEffect, useMemo, useRef, useState } from "react"
import { useGSAP } from "@gsap/react"
import gsap from "gsap"
import { ArrowDownUp, Download, ExternalLink, Loader2, Search, Trash2 } from "lucide-react"
import { toast } from "sonner"
import { PageHeader } from "@/components/page-header"
import { Reveal } from "@/components/reveal"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Input } from "@/components/ui/input"
import { api } from "@/lib/api"
import { toCsv } from "@/lib/csv"
import { highlight, termsFromQuery } from "@/lib/highlight"
import type { RunMeta, Tweet } from "@/lib/types"
import { cn } from "@/lib/utils"

gsap.registerPlugin(useGSAP)

const BATCH = 100
const ANIMATED_ROWS = 12
const CONFIRM_MS = 4000

const formatDate = (iso: string) =>
  iso
    ? new Date(iso).toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" })
    : "—"

function HighlightedText({ text, terms, search }: { text: string; terms: string[]; search: string }) {
  if (!text) return <em className="text-muted-foreground">(no text: media or link only)</em>
  return (
    <>
      {highlight(text, terms, search).map((seg, i) =>
        seg.match ? (
          <strong key={i} className="font-semibold text-primary">
            {seg.text}
          </strong>
        ) : (
          <span key={i}>{seg.text}</span>
        ),
      )}
    </>
  )
}

const TweetRow = memo(function TweetRow({
  tweet,
  terms,
  search,
  selected,
  showQuery,
  onToggle,
}: {
  tweet: Tweet
  terms: string[]
  search: string
  selected: boolean
  showQuery: boolean
  onToggle: (id: string, on: boolean) => void
}) {
  return (
    <tr className={cn("align-top", selected && "bg-primary/5")}>
      <td className="p-3">
        <Checkbox
          checked={selected}
          onCheckedChange={(v) => onToggle(tweet.id, v)}
          aria-label="Select tweet"
        />
      </td>
      <td className="p-3">
        <p className="leading-relaxed break-words">
          <HighlightedText text={tweet.text} terms={terms} search={search} />
        </p>
        <div className="mt-1.5 flex flex-wrap gap-1.5">
          <Badge variant="outline" className="font-mono">
            @{tweet.author}
          </Badge>
          {showQuery && (
            <Badge
              variant="secondary"
              className="max-w-64 justify-start font-mono"
              title={tweet.matched_keyword}
            >
              <span className="truncate">{tweet.matched_keyword}</span>
            </Badge>
          )}
        </div>
      </td>
      <td className="p-3 whitespace-nowrap text-muted-foreground">{formatDate(tweet.created_at)}</td>
      <td className="p-3">
        {tweet.url && (
          <a
            href={tweet.url}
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
  )
})

export default function ResultsPage() {
  const [runs, setRuns] = useState<RunMeta[] | null>(null)
  const [runId, setRunId] = useState<string | null>(null)
  const [rows, setRows] = useState<Tweet[] | null>(null)
  const [search, setSearch] = useState("")
  const [query, setQuery] = useState("")
  const [newestFirst, setNewestFirst] = useState(true)
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [limit, setLimit] = useState(BATCH)
  const [confirming, setConfirming] = useState<string | null>(null)
  const [deleting, setDeleting] = useState(false)
  const table = useRef<HTMLTableSectionElement>(null)
  const sentinel = useRef<HTMLDivElement>(null)

  useEffect(() => {
    api<{ runs: RunMeta[] }>("/api/runs")
      .then(({ runs }) => {
        setRuns(runs)
        const fromUrl = new URLSearchParams(window.location.search).get("run")
        const known = runs.some((r) => r.id === fromUrl)
        setRunId(known ? fromUrl : (runs[0]?.id ?? null))
      })
      .catch((e) => toast.error((e as Error).message))
  }, [])

  useEffect(() => {
    if (!confirming) return
    const t = setTimeout(() => setConfirming(null), CONFIRM_MS)
    return () => clearTimeout(t)
  }, [confirming])

  function selectRun(id: string | null) {
    // Rows reload only when runId changes, so clearing them for the current run would spin forever.
    if (id === runId && rows !== null) return
    setRunId(id)
    setRows(null)
    setSelected(new Set())
    setQuery("")
    setLimit(BATCH)
  }

  useEffect(() => {
    if (!runId) {
      window.history.replaceState(null, "", "/results")
      return
    }
    window.history.replaceState(null, "", `/results?run=${runId}`)
    let cancelled = false
    api<{ meta: RunMeta; rows: Tweet[] }>(`/api/runs/${runId}`)
      .then((r) => !cancelled && setRows(r.rows))
      .catch((e) => {
        if (cancelled) return
        toast.error((e as Error).message)
        setRows([])
      })
    return () => {
      cancelled = true
    }
  }, [runId])

  const matchedQueries = useMemo(
    () => [...new Set((rows ?? []).map((r) => r.matched_keyword))],
    [rows],
  )
  const termsByQuery = useMemo(
    () => new Map(matchedQueries.map((q) => [q, termsFromQuery(q)])),
    [matchedQueries],
  )

  const visible = useMemo(() => {
    const needle = search.trim().toLowerCase()
    return (rows ?? [])
      .filter((r) => !query || r.matched_keyword === query)
      .filter(
        (r) =>
          !needle ||
          r.text.toLowerCase().includes(needle) ||
          r.author.toLowerCase().includes(needle),
      )
      .sort((a, b) => (newestFirst ? -1 : 1) * a.created_at.localeCompare(b.created_at))
  }, [rows, search, query, newestFirst])

  const shown = visible.slice(0, limit)

  useEffect(() => {
    const el = sentinel.current
    if (!el || limit >= visible.length) return
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) setLimit((l) => l + BATCH)
      },
      { rootMargin: "800px" },
    )
    io.observe(el)
    return () => io.disconnect()
  }, [limit, visible.length])

  useGSAP(
    () => {
      if (!rows?.length) return
      const mm = gsap.matchMedia()
      mm.add("(prefers-reduced-motion: no-preference)", () => {
        const first = gsap.utils.toArray<HTMLElement>("tr").slice(0, ANIMATED_ROWS)
        gsap.from(first, {
          opacity: 0,
          y: 6,
          duration: 0.3,
          stagger: 0.02,
          ease: "power2.out",
          clearProps: "all",
        })
      })
      return () => mm.revert()
    },
    { scope: table, dependencies: [rows] },
  )

  const toggle = useMemo(
    () => (id: string, on: boolean) =>
      setSelected((s) => {
        const next = new Set(s)
        if (on) next.add(id)
        else next.delete(id)
        return next
      }),
    [],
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

  async function deleteRuns(target: string) {
    if (confirming !== target) {
      setConfirming(target)
      return
    }
    setConfirming(null)
    setDeleting(true)
    try {
      const { deleted } = await api<{ deleted: string[] }>(
        target === "all" ? "/api/runs" : `/api/runs/${target}`,
        { method: "DELETE" },
      )
      const gone = new Set(deleted)
      const remaining = (runs ?? []).filter((r) => !gone.has(r.id))
      setRuns(remaining)
      if (runId && gone.has(runId)) selectRun(remaining[0]?.id ?? null)
      toast.success(deleted.length === 1 ? "Run deleted." : `Deleted ${deleted.length} runs.`)
    } catch (e) {
      toast.error((e as Error).message)
    } finally {
      setDeleting(false)
    }
  }

  const allVisibleSelected = visible.length > 0 && visible.every((r) => selected.has(r.id))
  const showQuery = matchedQueries.length > 1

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
        <div
          data-reveal
          className="rounded-xl border border-dashed p-8 text-center text-muted-foreground"
        >
          No runs yet.{" "}
          <Link href="/run" className="text-primary underline-offset-4 hover:underline">
            Start one
          </Link>
          .
        </div>
      ) : (
        <div className="grid gap-4 lg:grid-cols-[240px_minmax(0,1fr)]">
          <aside data-reveal className="space-y-1 lg:sticky lg:top-20 lg:self-start">
            {runs.map((r) => (
              <div
                key={r.id}
                className={cn(
                  "group flex items-center gap-1 rounded-lg pr-1 transition-colors",
                  r.id === runId ? "bg-muted" : "hover:bg-muted/50",
                )}
              >
                <button
                  onClick={() => selectRun(r.id)}
                  className="flex min-w-0 flex-1 items-center justify-between gap-2 px-3 py-2 text-left text-sm"
                >
                  <span className="min-w-0">
                    <span className="block truncate">{new Date(r.started_at).toLocaleString()}</span>
                    <span className="text-xs text-muted-foreground">
                      {r.queries.length} queries · {r.status}
                    </span>
                  </span>
                  <span className="font-mono text-xs tabular-nums">{r.total}</span>
                </button>
                {r.status !== "running" && (
                  <Button
                    variant={confirming === r.id ? "destructive" : "ghost"}
                    size={confirming === r.id ? "xs" : "icon-xs"}
                    onClick={() => deleteRuns(r.id)}
                    disabled={deleting}
                    aria-label={confirming === r.id ? "Confirm delete run" : "Delete run"}
                    className={cn(
                      confirming !== r.id &&
                        "text-muted-foreground opacity-0 group-hover:opacity-100 focus-visible:opacity-100",
                    )}
                  >
                    {confirming === r.id ? "Delete?" : <Trash2 />}
                  </Button>
                )}
              </div>
            ))}
            <Button
              variant={confirming === "all" ? "destructive" : "ghost"}
              size="sm"
              className="mt-2 w-full justify-start text-muted-foreground"
              onClick={() => deleteRuns("all")}
              disabled={deleting}
            >
              <Trash2 />
              {confirming === "all" ? "Click again to delete all runs" : "Clear run history"}
            </Button>
          </aside>

          <section data-reveal className="min-w-0 rounded-xl border bg-card/60">
            <div className="flex flex-wrap items-center gap-2 border-b p-3">
              <div className="relative min-w-48 flex-1">
                <Search className="absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value)
                    setLimit(BATCH)
                  }}
                  placeholder="Search text or author"
                  className="pl-8"
                />
              </div>
              {showQuery && (
                <select
                  value={query}
                  onChange={(e) => {
                    setQuery(e.target.value)
                    setLimit(BATCH)
                  }}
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

            {!runId ? (
              <p className="p-6 text-sm text-muted-foreground">Pick a run.</p>
            ) : rows === null ? (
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
                    {shown.map((r) => (
                      <TweetRow
                        key={r.id}
                        tweet={r}
                        terms={termsByQuery.get(r.matched_keyword) ?? []}
                        search={search}
                        selected={selected.has(r.id)}
                        showQuery={showQuery}
                        onToggle={toggle}
                      />
                    ))}
                  </tbody>
                </table>
                {shown.length < visible.length && (
                  <div ref={sentinel} className="p-4 text-center text-xs text-muted-foreground">
                    Showing {shown.length} of {visible.length}…
                  </div>
                )}
              </div>
            )}
          </section>
        </div>
      )}
    </Reveal>
  )
}
