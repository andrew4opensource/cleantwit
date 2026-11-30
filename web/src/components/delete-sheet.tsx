"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import { Loader2 } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { api } from "@/lib/api"
import type { DeletePlan, DeleteResult, RunEvent } from "@/lib/types"
import { TriangleAlert } from "lucide-react"

const WARN_ABOVE = 5

type Phase = "loading" | "confirm" | "running" | "done"

const RESULT_LABEL: Record<DeleteResult, string> = {
  deleted: "deleted",
  not_found: "already gone",
  no_delete_option: "not yours to delete",
  failed: "failed",
}

const PAUSE_SECONDS = 10.5

function estimate(count: number) {
  const minutes = Math.max(1, Math.round((count * PAUSE_SECONDS) / 60))
  return minutes === 1 ? "about a minute" : `about ${minutes} minutes`
}

export function DeleteSheet({
  runId,
  ids,
  onClose,
  onResults,
}: {
  runId: string
  ids: string[]
  onClose: () => void
  onResults: (results: Record<string, DeleteResult>) => void
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const source = useRef<EventSource | null>(null)
  const [phase, setPhase] = useState<Phase>("loading")
  const [plan, setPlan] = useState<DeletePlan | null>(null)
  const [typed, setTyped] = useState("")
  const [results, setResults] = useState<Record<string, DeleteResult>>({})
  const [aborted, setAborted] = useState<string | null>(null)
  const [starting, setStarting] = useState(false)

  useEffect(() => {
    const d = dialog.current
    if (d && !d.open) d.showModal()
  }, [])

  useEffect(() => {
    let cancelled = false
    api<DeletePlan>(`/api/delete?run=${encodeURIComponent(runId)}&ids=${ids.join(",")}`)
      .then((p) => {
        if (cancelled) return
        setPlan(p)
        setPhase("confirm")
      })
      .catch((e) => {
        if (cancelled) return
        toast.error((e as Error).message)
        onClose()
      })
    return () => {
      cancelled = true
    }
  }, [runId, ids, onClose])

  useEffect(() => () => source.current?.close(), [])

  const risky = (plan?.count ?? 0) > WARN_ABOVE
  const phrase = plan ? `delete ${plan.count}` : ""
  const confirmed = !plan || !risky || typed.trim() === phrase

  const watch = useCallback(() => {
    source.current?.close()
    const es = new EventSource("/api/runs/current/stream")
    source.current = es
    es.onmessage = (msg) => {
      const event = JSON.parse(msg.data) as RunEvent
      if (event.type === "delete_progress") {
        setResults((r) => ({ ...r, [event.id]: event.result }))
      } else if (event.type === "delete_aborted") {
        setAborted(event.reason)
      } else if (event.type === "delete_done") {
        setPhase("done")
        es.close()
      }
    }
    es.onerror = () => es.close()
  }, [])

  useEffect(() => {
    if (phase === "done") onResults(results)
  }, [phase, results, onResults])

  async function start() {
    if (!plan) return
    setStarting(true)
    try {
      await api("/api/delete", {
        method: "POST",
        body: JSON.stringify({ runId, ids, confirmed: true, confirmation: typed }),
      })
      setPhase("running")
      watch()
    } catch (e) {
      toast.error((e as Error).message)
    } finally {
      setStarting(false)
    }
  }

  async function stop() {
    await api("/api/runs/current", { method: "DELETE" }).catch(() => {})
    toast("Stopping after the current tweet.")
  }

  const finished = Object.keys(results).length
  const counts = Object.values(results).reduce<Record<string, number>>((acc, r) => {
    acc[r] = (acc[r] ?? 0) + 1
    return acc
  }, {})

  return (
    <dialog
      ref={dialog}
      aria-labelledby="delete-title"
      onCancel={(e) => phase === "running" && e.preventDefault()}
      onClose={() => phase !== "running" && onClose()}
      className="m-auto w-[min(34rem,calc(100vw-2rem))] rounded-2xl bg-card p-0 text-foreground shadow-2xl ring-1 ring-foreground/10 backdrop:bg-black/50 backdrop:backdrop-blur-sm"
    >
      <div className="p-6">
        {phase === "loading" && (
          <div className="flex items-center gap-2 text-muted-foreground">
            <Loader2 className="size-4 animate-spin" /> Preparing a dry run…
          </div>
        )}

        {phase === "confirm" && plan && plan.count === 0 && (
          <>
            <h2 id="delete-title" className="text-xl font-semibold tracking-tight">
              Nothing to delete
            </h2>
            <p className="mt-2 text-sm text-muted-foreground">
              These tweets were already deleted, or are not in this run.
            </p>
            <div className="mt-6 flex justify-end">
              <Button onClick={onClose}>Done</Button>
            </div>
          </>
        )}

        {phase === "confirm" && plan && plan.count > 0 && (
          <>
            <h2 id="delete-title" className="text-xl font-semibold tracking-tight">
              Delete {plan.count} {plan.count === 1 ? "tweet" : "tweets"} from X?
            </h2>
            <p className="mt-2 text-sm text-muted-foreground">
              This permanently removes {plan.count === 1 ? "it" : "them"} from your account and can&apos;t be undone. Nothing has
              been deleted yet. cleantwit pauses a few seconds between tweets and takes{" "}
              {estimate(plan.count)}. Keep the Chrome window open.
            </p>
            {plan.pending > plan.count && (
              <p className="mt-2 text-sm text-muted-foreground">
                Only the first {plan.count} are deleted per batch. {plan.pending - plan.count} more
                wait for the next one.
              </p>
            )}
            {risky && (
              <div
                role="alert"
                className="mt-4 flex gap-3 rounded-xl bg-destructive/10 p-3 text-sm text-foreground ring-1 ring-destructive/30"
              >
                <TriangleAlert className="mt-0.5 size-4 shrink-0 text-destructive" aria-hidden />
                <p>
                  <strong className="font-semibold">Be careful.</strong> Deleting many posts in one go
                  can look like automated behavior, and X may rate limit, lock or block your account.
                  Delete a small batch first and wait before the next one.
                </p>
              </div>
            )}
            <ul
              aria-label="Tweets that will be deleted"
              className="mt-4 max-h-48 divide-y overflow-y-auto rounded-xl bg-muted/50 text-sm"
            >
              {plan.targets.map((t) => (
                <li key={t.id} className="truncate px-3 py-2" title={t.text}>
                  {t.text || <em className="text-muted-foreground">(no text)</em>}
                </li>
              ))}
            </ul>
            <p className="mt-3 text-xs text-muted-foreground">
              The text of each tweet is saved to ~/.cleantwit/delete-log.ndjson so you keep a record.
            </p>
            {risky && (
              <label className="mt-4 block text-sm">
                <span className="mb-1.5 block">
                  Type <code className="rounded bg-muted px-1.5 py-0.5 font-mono">{phrase}</code> to
                  confirm
                </span>
                <Input
                  value={typed}
                  onChange={(e) => setTyped(e.target.value)}
                  autoComplete="off"
                  spellCheck={false}
                  autoFocus
                />
              </label>
            )}
            <div className="mt-6 flex justify-end gap-2">
              <Button variant="outline" onClick={onClose}>
                Cancel
              </Button>
              <Button variant="destructive" disabled={!confirmed || starting} onClick={start}>
                {starting && <Loader2 className="animate-spin" />}
                Delete {plan.count} {plan.count === 1 ? "tweet" : "tweets"}
              </Button>
            </div>
          </>
        )}

        {phase === "running" && plan && (
          <>
            <h2 id="delete-title" className="text-xl font-semibold tracking-tight">
              Deleting…
            </h2>
            <p className="mt-2 text-sm text-muted-foreground" aria-live="polite">
              {finished} of {plan.count} processed. Keep the Chrome window open.
            </p>
            <div
              role="progressbar"
              aria-valuemin={0}
              aria-valuemax={plan.count}
              aria-valuenow={finished}
              aria-label="Deletion progress"
              className="mt-4 h-1.5 overflow-hidden rounded-full bg-muted"
            >
              <div
                className="h-full bg-destructive transition-[width] duration-500 motion-reduce:transition-none"
                style={{ width: `${(finished / plan.count) * 100}%` }}
              />
            </div>
            <div className="mt-6 flex justify-end">
              <Button variant="outline" onClick={stop}>
                Stop
              </Button>
            </div>
          </>
        )}

        {phase === "done" && (
          <>
            <h2 id="delete-title" className="text-xl font-semibold tracking-tight">
              {aborted ? "Stopped early" : "Finished"}
            </h2>
            {aborted && <p className="mt-2 text-sm text-destructive">{aborted}</p>}
            <ul className="mt-3 space-y-1 text-sm">
              {(Object.keys(RESULT_LABEL) as DeleteResult[])
                .filter((k) => counts[k])
                .map((k) => (
                  <li key={k}>
                    <span className="font-medium tabular-nums">{counts[k]}</span> {RESULT_LABEL[k]}
                  </li>
                ))}
              {finished === 0 && <li className="text-muted-foreground">No tweets were processed.</li>}
            </ul>
            <p className="mt-3 text-xs text-muted-foreground">
              Every attempt is recorded in ~/.cleantwit/delete-log.ndjson.
            </p>
            <div className="mt-6 flex justify-end">
              <Button onClick={onClose}>Done</Button>
            </div>
          </>
        )}
      </div>
    </dialog>
  )
}
