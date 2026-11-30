"use client"

import Link from "next/link"
import { useRouter } from "next/navigation"
import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react"
import { useGSAP } from "@gsap/react"
import gsap from "gsap"
import { ArrowDownUp, Check, Download, ExternalLink, Loader2, Play, Search, Trash2 } from "lucide-react"
import { toast } from "sonner"
import { DeleteSheet } from "@/components/delete-sheet"
import { PageHeader } from "@/components/page-header"
import { Reveal } from "@/components/reveal"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Input } from "@/components/ui/input"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { api } from "@/lib/api"
import { toCsv } from "@/lib/csv"
import { highlight, termsFromQuery } from "@/lib/highlight"
import type { Decision, DeleteResult, Reviews, RunMeta, Tweet } from "@/lib/types"
import { cn } from "@/lib/utils"

const ALL_QUERIES = "__all__"
const ALL = "__all__"

const DECISION_FILTERS = [
  { value: ALL, label: "All tweets" },
  { value: "undecided", label: "Undecided" },
  { value: "keep", label: "Kept" },
]

const KIND_LABEL: Record<string, string> = {
  post: "Posts",
  reply: "Replies",
  quote: "Quotes",
  retweet: "Retweets",
  like: "Likes",
}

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
  showAuthor,
  decision,
  deleted,
  onToggle,
  onKeep,
  onRemove,
}: {
  tweet: Tweet
  terms: string[]
  search: string
  selected: boolean
  showQuery: boolean
  showAuthor: boolean
  decision: Decision | undefined
  deleted: DeleteResult | undefined
  onToggle: (id: string, on: boolean) => void
  onKeep: (id: string) => void
  onRemove: (id: string) => void
}) {
  const matched = tweet.matched_terms ? tweet.matched_terms.split(", ") : []
  return (
    <tr
      className={cn(
        "align-top max-md:grid max-md:grid-cols-[2.75rem_minmax(0,1fr)] max-md:py-2",
        selected && "bg-primary/5",
        deleted === "deleted" && "opacity-50",
      )}
    >
      <td className="p-3">
        <Checkbox
          className="relative after:absolute after:-inset-3 after:content-['']"
          checked={selected}
          onCheckedChange={(v) => onToggle(tweet.id, v)}
          aria-label="Select tweet"
        />
      </td>
      <td className="p-3 max-md:pl-0">
        <p className="leading-relaxed break-words">
          <HighlightedText text={tweet.text} terms={terms} search={search} />
        </p>
        <div className="mt-1.5 flex flex-wrap gap-1.5">
          {showAuthor && tweet.author && (
            <Badge variant="outline" className="font-mono">
              @{tweet.author}
            </Badge>
          )}
          {tweet.kind && tweet.kind !== "post" && (
            <Badge variant="outline">{KIND_LABEL[tweet.kind] ?? tweet.kind}</Badge>
          )}
          {tweet.safe && (
            <Badge variant="outline" title="Every match sits inside a phrase that is usually harmless">
              Likely safe
            </Badge>
          )}
          {deleted && <Badge variant="secondary">{deleted === "deleted" ? "Deleted" : deleted.replace(/_/g, " ")}</Badge>}
          {matched.length > 0 && (
            <span className="flex flex-wrap items-center gap-1" aria-label="Why this matched">
              <span className="text-xs text-muted-foreground">Matched</span>
              {matched.map((m) => (
                <Badge key={m} variant="secondary" className="font-mono">
                  {m}
                </Badge>
              ))}
            </span>
          )}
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
      <td className="p-3 whitespace-nowrap text-muted-foreground max-md:col-start-2 max-md:py-0 max-md:pl-0">
        {formatDate(tweet.created_at)}
      </td>
      <td className="p-3 max-md:col-start-2 max-md:py-1 max-md:pl-0">
        <div role="group" aria-label="Actions" className="inline-flex gap-1">
          <Button
            size="xs"
            variant={decision === "keep" ? "secondary" : "ghost"}
            aria-pressed={decision === "keep"}
            onClick={() => onKeep(tweet.id)}
          >
            <Check /> Keep
          </Button>
          <Button
            size="xs"
            variant="ghost"
            className="text-destructive hover:text-destructive"
            aria-label="Delete this tweet"
            onClick={() => onRemove(tweet.id)}
            disabled={deleted === "deleted"}
          >
            <Trash2 /> Remove
          </Button>
        </div>
      </td>
      <td className="p-3 max-md:col-start-2 max-md:py-1 max-md:pl-0">
        {tweet.url && (
          <a
            href={tweet.url}
            target="_blank"
            rel="noreferrer"
            className="relative inline-flex text-muted-foreground hover:text-primary after:absolute after:-inset-2.5 after:content-['']"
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
  const router = useRouter()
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
  const [meta, setMeta] = useState<RunMeta | null>(null)
  const [reviews, setReviews] = useState<Reviews>({})
  const [decisionFilter, setDecisionFilter] = useState(ALL)
  const [kindFilter, setKindFilter] = useState(ALL)
  const [sheetIds, setSheetIds] = useState<string[] | null>(null)
  const [deleted, setDeleted] = useState<Record<string, DeleteResult>>({})
  const [resuming, setResuming] = useState(false)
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
    api<{ reviews: Reviews }>("/api/reviews")
      .then((r) => setReviews(r.reviews))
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
    setMeta(null)
    setSelected(new Set())
    setQuery("")
    setDecisionFilter(ALL)
    setKindFilter(ALL)
    setDeleted({})
    setLimit(BATCH)
  }

  useEffect(() => {
    if (!runId) {
      window.history.replaceState(null, "", "/results")
      return
    }
    window.history.replaceState(null, "", `/results?run=${runId}`)
    let cancelled = false
    api<{ meta: RunMeta; rows: Tweet[]; deleted?: string[] }>(`/api/runs/${runId}`)
      .then((r) => {
        if (cancelled) return
        setRows(r.rows)
        setMeta(r.meta)
        setDeleted(Object.fromEntries((r.deleted ?? []).map((id) => [id, "deleted" as const])))
      })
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
      .filter((r) => deleted[r.id] !== "deleted")
      .filter((r) => !query || r.matched_keyword === query)
      .filter((r) => kindFilter === ALL || (r.kind || "post") === kindFilter)
      .filter((r) => {
        const d = reviews[r.id]?.decision
        return decisionFilter === ALL || (decisionFilter === "undecided" ? !d : d === decisionFilter)
      })
      .filter(
        (r) =>
          !needle ||
          r.text.toLowerCase().includes(needle) ||
          r.author.toLowerCase().includes(needle),
      )
      .sort((a, b) => (newestFirst ? -1 : 1) * a.created_at.localeCompare(b.created_at))
  }, [rows, search, query, newestFirst, kindFilter, decisionFilter, reviews, deleted])

  const shown = visible.slice(0, limit)
  const authors = useMemo(() => [...new Set((rows ?? []).map((r) => r.author))], [rows])
  const kinds = useMemo(() => [...new Set((rows ?? []).map((r) => r.kind || "post"))], [rows])
  const applyMarks = useCallback((marks: { id: string; decision: Decision | null }[]) => {
    setReviews((prev) => {
      const next = { ...prev }
      for (const m of marks) {
        if (m.decision) next[m.id] = { decision: m.decision, at: new Date().toISOString() }
        else delete next[m.id]
      }
      return next
    })
    return api("/api/reviews", { method: "PUT", body: JSON.stringify({ marks }) }).catch((e) => {
      toast.error((e as Error).message)
      api<{ reviews: Reviews }>("/api/reviews").then((r) => setReviews(r.reviews))
    })
  }, [])

  const mark = useCallback(
    (id: string, decision: Decision | null) => applyMarks([{ id, decision }]),
    [applyMarks],
  )

  function keepSelected() {
    const ids = [...selected]
    const previous = ids.map((id) => ({ id, decision: reviews[id]?.decision ?? null }))
    applyMarks(ids.map((id) => ({ id, decision: "keep" as const })))
    setSelected(new Set())
    toast(`Kept ${ids.length} ${ids.length === 1 ? "tweet" : "tweets"}.`, {
      action: { label: "Undo", onClick: () => applyMarks(previous) },
    })
  }

  const toggleKeep = useCallback(
    (id: string) => mark(id, reviews[id]?.decision === "keep" ? null : "keep"),
    [mark, reviews],
  )
  const askRemove = useCallback((id: string) => setSheetIds([id]), [])

  const handleResults = useCallback((results: Record<string, DeleteResult>) => {
    setDeleted((d) => ({ ...d, ...results }))
    setSelected((s) => new Set([...s].filter((id) => results[id] !== "deleted")))
  }, [])
  const closeSheet = useCallback(() => setSheetIds(null), [])

  async function resume() {
    if (!runId) return
    setResuming(true)
    try {
      await api("/api/runs", { method: "POST", body: JSON.stringify({ resume: runId }) })
      router.push("/run")
    } catch (e) {
      toast.error((e as Error).message)
      setResuming(false)
    }
  }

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
        description="Tick the tweets you want gone, or press Remove on one. Keep marks a tweet as fine and remembers it across runs. Nothing is deleted until you confirm."
      />
      {runId && sheetIds && (
        <DeleteSheet
          runId={runId}
          ids={sheetIds}
          onClose={closeSheet}
          onResults={handleResults}
        />
      )}

      {runs === null ? (
        <div className="flex items-center gap-2 text-muted-foreground">
          <Loader2 className="size-4 animate-spin" /> Loading runs…
        </div>
      ) : runs.length === 0 ? (
        <div
          data-reveal
          className="rounded-2xl border border-dashed p-8 text-center text-muted-foreground"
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

          <section data-reveal className="min-w-0 rounded-2xl bg-card ring-1 ring-foreground/6">
            <div className="space-y-2 border-b p-3">
              <div className="flex flex-wrap items-center gap-2">
              <div className="relative min-w-64 flex-[3_1_24rem]">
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
              <Button variant="outline" onClick={() => setNewestFirst((v) => !v)}>
                <ArrowDownUp /> {newestFirst ? "Newest" : "Oldest"}
              </Button>
              <Button variant="outline" onClick={exportCsv} disabled={!visible.length}>
                <Download /> Export {selected.size ? `${selected.size} selected` : visible.length}
              </Button>
              </div>
              <div className="flex flex-wrap items-center gap-2">
              {showQuery && (
                <Select
                  items={[
                    { value: ALL_QUERIES, label: "All queries" },
                    ...matchedQueries.map((q) => ({ value: q, label: q })),
                  ]}
                  value={query || ALL_QUERIES}
                  onValueChange={(v) => {
                    setQuery(!v || v === ALL_QUERIES ? "" : v)
                    setLimit(BATCH)
                  }}
                >
                  <SelectTrigger className="max-w-56" aria-label="Filter by query">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={ALL_QUERIES}>All queries</SelectItem>
                    {matchedQueries.map((q) => (
                      <SelectItem key={q} value={q}>
                        {q}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
              <Select
                items={DECISION_FILTERS}
                value={decisionFilter}
                onValueChange={(v) => {
                  setDecisionFilter(v ?? ALL)
                  setLimit(BATCH)
                }}
              >
                <SelectTrigger className="max-w-44" aria-label="Filter by review decision">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {DECISION_FILTERS.map((f) => (
                    <SelectItem key={f.value} value={f.value}>
                      {f.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {kinds.length > 1 && (
                <Select
                  items={[
                    { value: ALL, label: "All types" },
                    ...kinds.map((k) => ({ value: k, label: KIND_LABEL[k] ?? k })),
                  ]}
                  value={kindFilter}
                  onValueChange={(v) => {
                    setKindFilter(v ?? ALL)
                    setLimit(BATCH)
                  }}
                >
                  <SelectTrigger className="max-w-36" aria-label="Filter by tweet type">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={ALL}>All types</SelectItem>
                    {kinds.map((k) => (
                      <SelectItem key={k} value={k}>
                        {KIND_LABEL[k] ?? k}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
              </div>
            </div>

            {selected.size > 0 && (
              <div className="flex flex-wrap items-center gap-2 border-b bg-muted/40 px-3 py-2 text-sm">
                <span className="mr-auto tabular-nums">{selected.size} selected</span>
                <Button size="sm" variant="outline" onClick={keepSelected}>
                  <Check /> Keep
                </Button>
                <Button size="sm" variant="destructive" onClick={() => setSheetIds([...selected])}>
                  <Trash2 /> Delete {selected.size}…
                </Button>
              </div>
            )}

            {meta?.resumable && (
              <div className="flex flex-wrap items-center gap-3 border-b bg-muted/40 px-4 py-3 text-sm">
                <p className="mr-auto">
                  This run {meta.status === "error" ? "hit an error" : "was interrupted"} after{" "}
                  {meta.completed_queries.length} of {meta.queries.length} queries.
                </p>
                <Button size="sm" onClick={resume} disabled={resuming}>
                  {resuming ? <Loader2 className="animate-spin" /> : <Play />} Resume
                </Button>
              </div>
            )}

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
                <table className="w-full text-sm max-md:block">
                  <thead className="text-left text-xs text-muted-foreground max-md:block">
                    <tr className="border-b max-md:flex max-md:items-center max-md:gap-1">
                      <th className="w-10 p-3">
                        <Checkbox
                          checked={allVisibleSelected}
                          onCheckedChange={(v) =>
                            setSelected(v ? new Set(visible.map((r) => r.id)) : new Set())
                          }
                          aria-label="Select all"
                        />
                      </th>
                      <th className="p-3 font-normal">
                        <span className="md:hidden">Select all</span>
                        <span className="max-md:hidden">Tweet</span>
                      </th>
                      <th className="w-32 p-3 font-normal max-md:hidden">Date</th>
                      <th className="w-40 p-3 font-normal max-md:hidden">Review</th>
                      <th className="w-10 p-3 max-md:hidden" />
                    </tr>
                  </thead>
                  <tbody ref={table} className="divide-y max-md:block">
                    {shown.map((r) => (
                      <TweetRow
                        key={r.id}
                        tweet={r}
                        terms={termsByQuery.get(r.matched_keyword) ?? []}
                        search={search}
                        selected={selected.has(r.id)}
                        showQuery={showQuery}
                        showAuthor={authors.length > 1}
                        decision={reviews[r.id]?.decision}
                        deleted={deleted[r.id]}
                        onToggle={toggle}
                        onKeep={toggleKeep}
                        onRemove={askRemove}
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
