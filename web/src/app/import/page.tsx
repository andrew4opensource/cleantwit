"use client"

import { useEffect, useMemo, useState } from "react"
import { useRouter } from "next/navigation"
import { Loader2 } from "lucide-react"
import { toast } from "sonner"
import { PageHeader } from "@/components/page-header"
import { Reveal } from "@/components/reveal"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Switch } from "@/components/ui/switch"
import { api } from "@/lib/api"
import { allQueries, DEFAULT_SAVED, kindFlags } from "@/lib/saved-queries"
import type { Preset, SavedQueries } from "@/lib/types"

export default function ImportPage() {
  const router = useRouter()
  const [path, setPath] = useState("")
  const [handle, setHandle] = useState("")
  const [likes, setLikes] = useState(false)
  const [useSaved, setUseSaved] = useState(true)
  const [saved, setSaved] = useState<SavedQueries>(DEFAULT_SAVED)
  const [presets, setPresets] = useState<Preset[]>([])
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    Promise.all([api<{ presets: Preset[] }>("/api/presets"), api<SavedQueries | null>("/api/queries")])
      .then(([p, q]) => {
        setPresets(p.presets)
        setSaved({ ...DEFAULT_SAVED, ...q })
      })
      .catch((e) => toast.error((e as Error).message))
  }, [])

  const queries = useMemo(() => allQueries(saved, presets), [saved, presets])
  const filtered = useSaved && queries.length > 0

  async function run() {
    setBusy(true)
    try {
      const flags = kindFlags(saved)
      const { runId, total } = await api<{ runId: string; total: number }>("/api/import", {
        method: "POST",
        body: JSON.stringify({
          path,
          handle,
          likes,
          queries: filtered ? queries : [],
          exclude: filtered ? flags.exclude : [],
          include: filtered ? flags.include : [],
        }),
      })
      toast.success(`Imported ${total} ${total === 1 ? "tweet" : "tweets"}.`)
      router.push(`/results?run=${runId}`)
    } catch (e) {
      toast.error((e as Error).message)
      setBusy(false)
    }
  }

  return (
    <Reveal>
      <PageHeader
        title="Import your X archive"
        description="Search your downloaded archive instead of x.com. It reaches your oldest tweets and doesn't need Chrome or a login. The archive is only read, never uploaded."
      />
      <div className="max-w-2xl space-y-6">
        <section data-reveal className="space-y-4 rounded-2xl bg-card p-5 ring-1 ring-foreground/6">
          <div className="space-y-2">
            <Label htmlFor="archive-path">Archive location</Label>
            <Input
              id="archive-path"
              value={path}
              onChange={(e) => setPath(e.target.value)}
              placeholder="/Users/you/Downloads/twitter-archive.zip"
              className="font-mono text-sm"
              autoComplete="off"
              spellCheck={false}
            />
            <p className="text-sm text-muted-foreground">
              The .zip from Settings, Your account, Download an archive of your data. An extracted
              folder or tweets.js works too.
            </p>
          </div>
          <div className="space-y-2">
            <Label htmlFor="archive-handle">Handle (optional)</Label>
            <Input
              id="archive-handle"
              value={handle}
              onChange={(e) => setHandle(e.target.value.replace(/^@/, "").trim())}
              placeholder="Read from the archive when left empty"
              className="w-72"
            />
          </div>
        </section>

        <section data-reveal className="space-y-4 rounded-2xl bg-card p-5 ring-1 ring-foreground/6">
          <label className="flex items-start gap-3 text-sm">
            <Switch checked={useSaved} onCheckedChange={setUseSaved} className="mt-0.5" />
            <span>
              Filter with my saved queries
              <span className="block text-muted-foreground">
                {queries.length > 0
                  ? `${queries.length} ${queries.length === 1 ? "query" : "queries"} from the Queries page.`
                  : "None saved yet, so every tweet is imported."}
              </span>
            </span>
          </label>
          <label className="flex items-start gap-3 text-sm">
            <Switch checked={likes} onCheckedChange={setLikes} className="mt-0.5" />
            <span>
              Import likes instead of tweets
              <span className="block text-muted-foreground">
                Reads like.js. You can review likes, but X only lets you unlike them one by one.
              </span>
            </span>
          </label>
        </section>

        <div data-reveal className="flex justify-end">
          <Button size="lg" className="px-4" onClick={run} disabled={busy || !path.trim()}>
            {busy && <Loader2 className="animate-spin" />} Import
          </Button>
        </div>
      </div>
    </Reveal>
  )
}
