"use client"

import Link from "next/link"
import { useCallback, useEffect, useState } from "react"
import { ArrowRight, Check, Loader2, RefreshCw, X } from "lucide-react"
import { toast } from "sonner"
import { PageHeader } from "@/components/page-header"
import { Reveal } from "@/components/reveal"
import { Button, buttonVariants } from "@/components/ui/button"
import { api } from "@/lib/api"
import type { Doctor, SelectorHealth } from "@/lib/types"
import { cn } from "@/lib/utils"

type State = "ok" | "fail" | "pending" | "idle"

function Row({
  state,
  title,
  body,
  children,
}: {
  state: State
  title: string
  body: React.ReactNode
  children?: React.ReactNode
}) {
  return (
    <div data-reveal className="flex flex-wrap items-center gap-4 rounded-2xl bg-card ring-1 ring-foreground/6 p-5">
      <span
        className={cn(
          "grid size-8 shrink-0 place-items-center rounded-full border",
          state === "ok" && "border-primary/50 bg-primary/10 text-primary",
          state === "fail" && "border-destructive/40 bg-destructive/10 text-destructive",
          state === "pending" && "text-muted-foreground",
        )}
      >
        {state === "ok" ? (
          <Check className="size-4" />
        ) : state === "fail" ? (
          <X className="size-4" />
        ) : state === "idle" ? (
          <span className="size-1.5 rounded-full bg-muted-foreground/50" />
        ) : (
          <Loader2 className="size-4 animate-spin" />
        )}
      </span>
      <div className="min-w-0 flex-1">
        <p className="font-medium">{title}</p>
        <div className="text-sm break-words text-muted-foreground">{body}</div>
      </div>
      {children}
    </div>
  )
}

export default function SetupPage() {
  const [doctor, setDoctor] = useState<Doctor | null>(null)
  const [launching, setLaunching] = useState(false)
  const [checking, setChecking] = useState(false)
  const [health, setHealth] = useState<SelectorHealth | null | undefined>(undefined)

  const refresh = useCallback(
    () =>
      api<Doctor>("/api/doctor")
        .then(setDoctor)
        .catch((e) => toast.error((e as Error).message)),
    [],
  )

  const ready = Boolean(doctor?.reachable && doctor.logged_in)
  const running = Boolean(doctor?.reachable)
  const noWindow = running && doctor?.windows === 0

  useEffect(() => {
    const first = setTimeout(refresh, 0)
    const poll = setInterval(refresh, ready ? 15000 : 3000)
    return () => {
      clearTimeout(first)
      clearInterval(poll)
    }
  }, [refresh, ready])

  async function launch() {
    setLaunching(true)
    try {
      await api("/api/chrome", { method: "POST" })
      toast.success(
        running ? "Opened x.com in the cleantwit Chrome." : "Chrome launched. Log into x.com in the new window.",
      )
      await refresh()
    } catch (e) {
      toast.error((e as Error).message)
    } finally {
      setLaunching(false)
    }
  }

  async function checkScraper() {
    setChecking(true)
    try {
      const report = await api<Doctor>("/api/doctor?selectors")
      setHealth(report.selectors ?? null)
    } catch (e) {
      toast.error((e as Error).message)
    } finally {
      setChecking(false)
    }
  }

  const s = (v: boolean | null | undefined): State =>
    doctor === null ? "pending" : v ? "ok" : "fail"

  return (
    <Reveal>
      <PageHeader
        step="Step 1"
        title="Connect Chrome"
        description="cleantwit drives a Chrome window with its own profile, so your everyday browser stays untouched. You log into x.com there once."
        action={
          <Button variant="outline" onClick={refresh}>
            <RefreshCw /> Recheck
          </Button>
        }
      />
      <div className="space-y-3">
        <Row
          state={s(doctor?.chrome_found)}
          title="Chrome installed"
          body={
            doctor?.chrome_path ??
            "Install Google Chrome, or set CLEANTWIT_CHROME to a Chromium-based browser."
          }
        />
        <Row
          state={noWindow ? "fail" : s(doctor?.reachable)}
          title={`Debug Chrome running on port ${doctor?.debug_port ?? 9222}`}
          body={
            noWindow
              ? "Chrome is still running but every window is closed. Open a new one."
              : "Starts Chrome with remote debugging and a dedicated profile in ~/.cleantwit/chrome-profile."
          }
        >
          {doctor && (
            <Button
              onClick={launch}
              variant={running && !noWindow ? "outline" : "default"}
              disabled={launching || (!running && !doctor.chrome_found)}
            >
              {launching && <Loader2 className="animate-spin" />}
              {running ? "Open window" : "Launch Chrome"}
            </Button>
          )}
        </Row>
        <Row
          state={running ? s(doctor?.logged_in) : doctor === null ? "pending" : "fail"}
          title="Logged into x.com"
          body={
            !running
              ? "Waiting for Chrome."
              : doctor?.logged_in
                ? "Session found. It's remembered for next time."
                : noWindow || doctor?.logged_in === null
                  ? "Open a Chrome window so cleantwit can check your session."
                  : "Log into x.com in the cleantwit Chrome window, with a password or Google. This page updates on its own."
          }
        />
        {ready && (
          <Row
            state={health === undefined ? "idle" : health?.ok ? "ok" : "fail"}
            title="Scraper check"
            body={
              health === undefined
                ? "Optional. Runs one search on x.com to confirm cleantwit can still read tweets."
                : health === null
                  ? "Chrome must be running and logged in."
                  : health.ok
                    ? `X's page layout is readable (${health.articles} tweets read).`
                    : `X changed its page layout (${health.broken.join(", ")} not found). Update the selectors in scraper.py.`
            }
          >
            <Button variant="outline" onClick={checkScraper} disabled={checking}>
              {checking && <Loader2 className="animate-spin" />}
              {health === undefined ? "Check" : "Check again"}
            </Button>
          </Row>
        )}
      </div>
      <div data-reveal className="mt-8 flex justify-end">
        <Link
          href="/queries"
          className={cn(
            buttonVariants({ size: "lg", variant: ready ? "default" : "outline" }),
            "px-4",
          )}
        >
          Build queries <ArrowRight />
        </Link>
      </div>
    </Reveal>
  )
}
