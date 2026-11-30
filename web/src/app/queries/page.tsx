"use client"

import Link from "next/link"
import { useEffect, useMemo, useRef, useState } from "react"
import { ArrowRight, Loader2 } from "lucide-react"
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
import { allQueries, DEFAULT_SAVED } from "@/lib/saved-queries"
import type { Preset, SavedQueries } from "@/lib/types"
import { cn } from "@/lib/utils"

function Section({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    <section data-reveal className="rounded-xl border bg-card/60 p-5">
      <div className="mb-4">
        <h2 className="font-medium">{title}</h2>
        {hint && <p className="text-sm text-muted-foreground">{hint}</p>}
      </div>
      {children}
    </section>
  )
}

export default function QueriesPage() {
  const [presets, setPresets] = useState<Preset[] | null>(null)
  const [saved, setSaved] = useState<SavedQueries | null>(null)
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
              <span className="text-muted-foreground">@</span>
              <Input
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
                  <p className="mb-2 font-mono text-xs tracking-widest text-muted-foreground uppercase">
                    {preset.label}
                  </p>
                  <div className="grid gap-2 sm:grid-cols-2">
                    {preset.categories.map((c) => {
                      const id = `${preset.language}:${c.id}`
                      const on = saved.categories.includes(id)
                      return (
                        <label
                          key={id}
                          title={c.words.join(", ")}
                          className={cn(
                            "flex cursor-pointer items-center gap-3 rounded-lg border px-3 py-2.5 transition-colors",
                            on ? "border-primary/50 bg-primary/5" : "hover:bg-muted/50",
                          )}
                        >
                          <Checkbox
                            checked={on}
                            onCheckedChange={(v) => update({ categories: toggle(saved.categories, id, v) })}
                          />
                          <span className="flex-1 text-sm">{c.label}</span>
                          <span className="font-mono text-xs text-muted-foreground">{c.words.length}</span>
                        </label>
                      )
                    })}
                  </div>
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
            </div>
          </Section>
        </div>

        <aside data-reveal className="lg:sticky lg:top-20 lg:self-start">
          <div className="rounded-xl border bg-card/60 p-5">
            <div className="mb-3 flex items-baseline justify-between">
              <h2 className="font-medium">Preview</h2>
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
                  <li key={i} className="rounded-md bg-muted/60 px-3 py-2 font-mono text-xs break-words">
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
