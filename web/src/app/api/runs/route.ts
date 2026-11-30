import { connection } from "next/server"
import { runCliJson } from "@/lib/cli.server"
import { startResume, startRun } from "@/lib/run-manager.server"
import type { RunMeta } from "@/lib/types"

export async function GET() {
  await connection()
  try {
    return Response.json(await runCliJson<{ runs: RunMeta[] }>(["runs", "--json"]))
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 500 })
  }
}

const VALID_ID = /^[\w-]+$/
const KINDS = new Set(["replies", "quotes", "retweets"])

export async function POST(request: Request) {
  const body = (await request.json()) as {
    queries?: string[]
    maxTweets?: number
    live?: boolean
    resume?: string
    exclude?: string[]
    include?: string[]
    keepSafe?: boolean
  }
  try {
    if (body.resume) {
      if (!VALID_ID.test(body.resume)) {
        return Response.json({ error: "Bad run id" }, { status: 400 })
      }
      startResume(body.resume)
      return Response.json({ ok: true })
    }
    const clean = (body.queries ?? []).map((q) => q.trim()).filter(Boolean)
    if (clean.length === 0) {
      return Response.json({ error: "Add at least one query." }, { status: 400 })
    }
    startRun(clean, body.maxTweets ?? 3000, body.live ?? false, {
      exclude: (body.exclude ?? []).filter((k) => KINDS.has(k)),
      include: (body.include ?? []).filter((k) => k === "retweets"),
      keepSafe: body.keepSafe,
    })
    return Response.json({ ok: true })
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 409 })
  }
}

export async function DELETE() {
  try {
    return Response.json(await runCliJson<{ deleted: string[] }>(["runs", "--delete-all", "--json"]))
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 500 })
  }
}
