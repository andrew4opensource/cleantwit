"use client"

import Link from "next/link"
import { useEffect, useMemo, useRef, useState } from "react"
import { ArrowRight, ChevronRight, Loader2, Plus, X } from "lucide-react"
import { toast } from "sonner"
import { PageHeader } from "@/components/page-header"
import { Reveal } from "@/components/reveal"
import { buttonVariants } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Switch } from "@/components/ui/switch"
import { Textarea } from "@/components/ui/textarea"
import { api } from "@/lib/api"
import { allQueries, applyWordEdit, DEFAULT_SAVED, effectiveWords } from "@/lib/saved-queries"
import type { Preset, SavedQueries } from "@/lib/types"
import { cn } from "@/lib/utils"

function WordBadge({
  word,
  custom,
  onEdit,
  onRemove,
}: {
  word: string
  custom: boolean
  onEdit: (next: string) => void
  onRemove: () => void
}) {
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState(word)
  const commit = () => {
    setEditing(false)
    const next = draft.trim()
    if (!next) onRemove()
    else if (next !== word) onEdit(next)
  }
  if (editing) {
    return (
      <li>
        <input
          autoFocus
          aria-label={`Edit ${word}`}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={commit}
          onKeyDown={(e) => {
            if (e.key === "Enter") commit()
            if (e.key === "Escape") {
              setDraft(word)
              setEditing(false)
            }
          }}
          style={{ width: `${Math.max(draft.length, 4) + 2}ch` }}
          className="rounded-full bg-background px-2.5 py-1 text-[13px] ring-2 ring-primary/60 outline-none"
        />
      </li>
    )
  }
  return (
    <li
      className={cn(
        "flex items-center rounded-full bg-background text-[13px] text-foreground/90",
        custom && "ring-1 ring-primary/40",
      )}
    >
      <button
        type="button"
        onClick={() => {
          setDraft(word)
          setEditing(true)
        }}
        title="Click to edit"
        className="rounded-l-full py-1 pr-1 pl-2.5 outline-none hover:text-primary focus-visible:ring-2 focus-visible:ring-ring/50"
      >
        {word}
      </button>
      <button
        type="button"
        onClick={onRemove}
        aria-label={`Remove ${word}`}
        className="grid size-6 place-items-center rounded-r-full text-muted-foreground outline-none hover:text-destructive focus-visible:ring-2 focus-visible:ring-ring/50"
      >
        <X className="size-3" />
      </button>
    </li>
  )
}

function AddWordBadge({ onAdd }: { onAdd: (word: string) => void }) {
  const [open, setOpen] = useState(false)
  const [draft, setDraft] = useState("")
  const finish = (keepOpen: boolean) => {
    const w = draft.trim()
    if (w) onAdd(w)
    setDraft("")
    setOpen(keepOpen)
  }
  if (open) {
    return (
      <li>
        <input
          autoFocus
          aria-label="New word"
          value={draft}
          placeholder="New word"
          onChange={(e) => setDraft(e.target.value)}
          onBlur={() => finish(false)}
          onKeyDown={(e) => {
            if (e.key === "Enter") finish(true)
            if (e.key === "Escape") {
              setDraft("")
              setOpen(false)
            }
          }}
          className="w-28 rounded-full bg-background px-2.5 py-1 text-[13px] ring-2 ring-primary/60 outline-none"
        />
      </li>
    )
  }
  return (
    <li>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="flex items-center gap-1 rounded-full border border-dashed border-primary/50 px-2.5 py-1 text-[13px] text-primary outline-none hover:bg-primary/10 focus-visible:ring-2 focus-visible:ring-ring/50"
      >
        <Plus className="size-3" /> Add
      </button>
    </li>
  )
}

function Section({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    <section data-reveal className="rounded-2xl bg-card ring-1 ring-foreground/6 p-5">
      <div className="mb-4">
        <h2 className="text-lg font-semibold tracking-tight">{title}</h2>
        {hint && <p className="mt-0.5 text-sm text-muted-foreground">{hint}</p>}
      </div>
      {children}
    </section>
  )
}

export default function QueriesPage() {
  const [presets, setPresets] = useState<Preset[] | null>(null)
  const [saved, setSaved] = useState<SavedQueries | null>(null)
  const [expanded, setExpanded] = useState<Set<string>>(new Set())
  const loaded = useRef(false)

  useEffect(() => {
    Promise.all([
      api<{ presets: Preset[] }>("/api/presets"),
      api<SavedQueries | null>("/api/queries"),
    ])
      .then(([p, q]) => {
        setPresets(p.presets)
        setSaved({ ...DEFAULT_SAVED, ...q })
        loaded.current = true
      })
      .catch((e) => toast.error((e as Error).message))
  }, [])

  useEffect(() => {
    if (!loaded.current || !saved) return
    const t = setTimeout(() => {
      api("/api/queries", { method: "PUT", body: JSON.stringify(saved) }).catch((e) =>
        toast.error(`Could not save: ${(e as Error).message}`),
      )
    }, 400)
    return () => clearTimeout(t)
  }, [saved])

  const queries = useMemo(
    () => (saved && presets ? allQueries(saved, presets) : []),
    [saved, presets],
  )

  if (!saved || !presets) {
    return (
      <div className="flex items-center gap-2 text-muted-foreground">
        <Loader2 className="size-4 animate-spin" /> Loading presets…
      </div>
    )
  }

  const update = (patch: Partial<SavedQueries>) => setSaved((s) => (s ? { ...s, ...patch } : s))
  const toggle = (list: string[], value: string, on: boolean) =>
    on ? [...new Set([...list, value])] : list.filter((v) => v !== value)

  return (
    <Reveal>
      <PageHeader
        step="Step 2"
        title="Build your queries"
        description="Each line becomes one X search. Pick word lists to scan your own tweets, or write raw queries in the same syntax as the x.com search box."
      />

      <div className="grid gap-4 lg:grid-cols-[1fr_minmax(0,380px)]">
        <div className="space-y-4">
          <Section title="Your handle" hint="Word lists search tweets from this account.">
            <div className="flex items-center gap-2">
              <span className="text-muted-foreground" aria-hidden>@</span>
              <Input
                aria-label="Your handle"
                value={saved.handle}
                onChange={(e) => update({ handle: e.target.value.replace(/^@/, "").trim() })}
                placeholder="yourhandle"
                className="max-w-xs"
              />
            </div>
          </Section>

          <Section title="Word lists" hint="Words in a list are OR-ed together and split across queries so each stays under X's length limit.">
            <div className="space-y-5">
              {presets.map((preset) => (
                <div key={preset.language}>
                  <p className="mb-2 px-1 text-[13px] font-medium text-muted-foreground">{preset.label}</p>
                  <ul className="divide-y divide-border overflow-hidden rounded-xl bg-muted/50">
                    {preset.categories.map((c) => {
                      const id = `${preset.language}:${c.id}`
                      const on = saved.categories.includes(id)
                      const open = expanded.has(id)
                      const edits = saved.wordEdits[id]
                      const words = effectiveWords(c, edits)
                      const edited = !!edits && (edits.added.length > 0 || edits.removed.length > 0)
                      const edit = (change: { remove?: string; add?: string }) =>
                        update({
                          wordEdits: { ...saved.wordEdits, [id]: applyWordEdit(c, edits, change) },
                        })
                      return (
                        <li key={id}>
                          <div className="flex min-h-12 items-center gap-3 px-4">
                            <Checkbox
                              id={id}
                              checked={on}
                              onCheckedChange={(v) => update({ categories: toggle(saved.categories, id, v) })}
                            />
                            <Label htmlFor={id} className="flex-1 cursor-pointer py-3 text-[15px] font-normal">
                              {c.label}
                            </Label>
                            <button
                              type="button"
                              aria-expanded={open}
                              aria-controls={`${id}-words`}
                              onClick={() =>
                                setExpanded((prev) => {
                                  const next = new Set(prev)
                                  if (!next.delete(id)) next.add(id)
                                  return next
                                })
                              }
                              className="-mr-2 flex min-h-8 items-center gap-1 rounded-full px-2 text-sm text-muted-foreground tabular-nums transition-colors outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50"
                            >
                              {words.length} {words.length === 1 ? "word" : "words"}
                              <ChevronRight
                                className={cn("size-4 transition-transform duration-200", open && "rotate-90")}
                              />
                            </button>
                          </div>
                          {open && (
                            <ul id={`${id}-words`} className="flex flex-wrap gap-1.5 px-4 pt-1 pb-4 pl-12">
                              {words.map((w) => (
                                <WordBadge
                                  key={w}
                                  word={w}
                                  custom={!c.words.includes(w)}
                                  onRemove={() => edit({ remove: w })}
                                  onEdit={(next) => edit({ remove: w, add: next })}
                                />
                              ))}
                              <AddWordBadge onAdd={(w) => edit({ add: w })} />
                              {edited && (
                                <li className="self-center pl-1">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      update({
                                        wordEdits: Object.fromEntries(
                                          Object.entries(saved.wordEdits).filter(([k]) => k !== id),
                                        ),
                                      })
                                    }}
                                    className="text-[13px] text-muted-foreground underline-offset-2 outline-none hover:text-foreground hover:underline focus-visible:underline"
                                  >
                                    Reset to default
                                  </button>
                                </li>
                              )}
                            </ul>
                          )}
                        </li>
                      )
                    })}
                  </ul>
                </div>
              ))}
              <div className="space-y-2">
                <Label htmlFor="extra">Extra words</Label>
                <Input
                  id="extra"
                  value={saved.extraWords}
                  onChange={(e) => update({ extraWords: e.target.value })}
                  placeholder="comma separated, e.g. crypto, nft, my ex"
                />
              </div>
            </div>
          </Section>

          <Section title="Date range" hint="Optional. Applies to word-list queries.">
            <div className="flex flex-wrap gap-4">
              <div className="space-y-2">
                <Label htmlFor="since">Since</Label>
                <Input id="since" type="date" value={saved.since} onChange={(e) => update({ since: e.target.value })} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="until">Until</Label>
                <Input id="until" type="date" value={saved.until} onChange={(e) => update({ until: e.target.value })} />
              </div>
            </div>
          </Section>

          <Section title="Custom queries" hint="One per line. Lines starting with # are ignored.">
            <Textarea
              rows={4}
              value={saved.custom}
              onChange={(e) => update({ custom: e.target.value })}
              placeholder={'from:yourhandle "hot take"\nfrom:yourhandle until:2016-01-01'}
              className="font-mono text-sm"
            />
          </Section>

          <Section
            title="Tweet types"
            hint="Searches use X's own filters. Retweets are off by default, like on X."
          >
            <div className="flex flex-wrap gap-x-6 gap-y-3">
              {(
                [
                  ["includeReplies", "Replies"],
                  ["includeQuotes", "Quote tweets"],
                  ["includeRetweets", "Retweets"],
                ] as const
              ).map(([key, label]) => (
                <label key={key} className="flex items-center gap-2 text-sm">
                  <Checkbox
                    checked={saved[key]}
                    onCheckedChange={(v) => update({ [key]: v === true })}
                    aria-label={label}
                  />
                  {label}
                </label>
              ))}
            </div>
          </Section>

          <Section title="Run options">
            <div className="flex flex-wrap items-center gap-6">
              <div className="space-y-2">
                <Label htmlFor="max">Max tweets</Label>
                <Input
                  id="max"
                  type="number"
                  min={1}
                  value={saved.maxTweets}
                  onChange={(e) => update({ maxTweets: Math.max(1, Number(e.target.value) || 1) })}
                  className="w-32"
                />
              </div>
              <label className="flex items-center gap-3 text-sm">
                <Switch checked={saved.live} onCheckedChange={(v) => update({ live: v })} />
                Use the Latest tab instead of Top
              </label>
              <label className="flex items-center gap-3 text-sm">
                <Switch checked={saved.keepSafe} onCheckedChange={(v) => update({ keepSafe: v })} />
                Keep tweets that look harmless, flagged as likely safe
              </label>
            </div>
          </Section>
        </div>

        <aside data-reveal className="lg:sticky lg:top-20 lg:self-start">
          <div className="rounded-2xl bg-card ring-1 ring-foreground/6 p-5">
            <div className="mb-3 flex items-baseline justify-between">
              <h2 className="text-lg font-semibold tracking-tight">Preview</h2>
              <span className="font-mono text-xs text-muted-foreground">
                {queries.length} {queries.length === 1 ? "query" : "queries"}
              </span>
            </div>
            {queries.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                Add your handle and pick a word list, or write a custom query.
              </p>
            ) : (
              <ol className="max-h-[50vh] space-y-2 overflow-y-auto">
                {queries.map((q, i) => (
                  <li key={i} className="rounded-lg bg-muted/60 px-3 py-2 font-mono text-xs break-words">
                    {q}
                  </li>
                ))}
              </ol>
            )}
            <Link
              href="/run"
              aria-disabled={queries.length === 0}
              className={cn(
                buttonVariants({ size: "lg" }),
                "mt-4 w-full",
                queries.length === 0 && "pointer-events-none opacity-50",
              )}
            >
              Continue to run <ArrowRight />
            </Link>
          </div>
        </aside>
      </div>
    </Reveal>
  )
}
