import { connection } from "next/server"
import { runCliJson } from "@/lib/cli.server"
import { startDelete } from "@/lib/run-manager.server"
import type { DeletePlan } from "@/lib/types"

const VALID_ID = /^[\w-]+$/

async function plan(runId: string, limit: number) {
  const args = ["delete", runId, "--json"]
  if (limit > 0) args.push("--limit", String(limit))
  return runCliJson<DeletePlan & { type?: string; message?: string }>(args)
}

export async function GET(request: Request) {
  await connection()
  const params = new URL(request.url).searchParams
  const runId = params.get("run") ?? ""
  if (!VALID_ID.test(runId)) return Response.json({ error: "Bad run id" }, { status: 400 })
  try {
    const result = await plan(runId, Number(params.get("limit")) || 0)
    if (result.type === "error") return Response.json({ error: result.message }, { status: 404 })
    return Response.json(result)
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 500 })
  }
}

export async function POST(request: Request) {
  const { runId, limit, confirmation } = (await request.json()) as {
    runId: string
    limit: number
    confirmation: string
  }
  if (!VALID_ID.test(runId ?? "")) return Response.json({ error: "Bad run id" }, { status: 400 })
  try {
    const current = await plan(runId, limit)
    if (current.type === "error") return Response.json({ error: current.message }, { status: 404 })
    if (current.count === 0) return Response.json({ error: "Nothing is marked for removal." }, { status: 400 })
    if ((confirmation ?? "").trim() !== `delete ${current.count}`) {
      return Response.json({ error: "Confirmation text does not match." }, { status: 400 })
    }
    startDelete(runId, current.count)
    return Response.json({ ok: true, count: current.count })
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 409 })
  }
}
