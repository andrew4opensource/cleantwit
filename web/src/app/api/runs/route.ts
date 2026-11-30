import { connection } from "next/server"
import { runCliJson } from "@/lib/cli.server"
import { startRun } from "@/lib/run-manager.server"
import type { RunMeta } from "@/lib/types"

export async function GET() {
  await connection()
  try {
    return Response.json(await runCliJson<{ runs: RunMeta[] }>(["runs", "--json"]))
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 500 })
  }
}

export async function POST(request: Request) {
  const { queries, maxTweets = 3000, live = false } = (await request.json()) as {
    queries: string[]
    maxTweets?: number
    live?: boolean
  }
  const clean = (queries ?? []).map((q) => q.trim()).filter(Boolean)
  if (clean.length === 0) {
    return Response.json({ error: "Add at least one query." }, { status: 400 })
  }
  try {
    startRun(clean, maxTweets, live)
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
