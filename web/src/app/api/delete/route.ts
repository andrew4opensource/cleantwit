import { connection } from "next/server"
import { runCliJson } from "@/lib/cli.server"
import { startDelete } from "@/lib/run-manager.server"
import type { DeletePlan } from "@/lib/types"

const VALID_RUN = /^[\w-]+$/
const VALID_ID = /^\d+$/
const MAX_IDS = 200
const CONFIRM_ABOVE = 5

function parseIds(raw: unknown): string[] | null {
  if (!Array.isArray(raw) || raw.length === 0 || raw.length > MAX_IDS) return null
  const ids = raw.map(String)
  return ids.every((id) => VALID_ID.test(id)) ? [...new Set(ids)] : null
}

async function plan(runId: string, ids: string[]) {
  const args = ["delete", runId, ...ids.flatMap((id) => ["--id", id]), "--json"]
  return runCliJson<DeletePlan & { type?: string; message?: string }>(args)
}

export async function GET(request: Request) {
  await connection()
  const params = new URL(request.url).searchParams
  const runId = params.get("run") ?? ""
  const ids = parseIds((params.get("ids") ?? "").split(",").filter(Boolean))
  if (!VALID_RUN.test(runId)) return Response.json({ error: "Bad run id" }, { status: 400 })
  if (!ids) return Response.json({ error: "Pick up to 200 tweets." }, { status: 400 })
  try {
    const result = await plan(runId, ids)
    if (result.type === "error") return Response.json({ error: result.message }, { status: 404 })
    return Response.json(result)
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 500 })
  }
}

export async function POST(request: Request) {
  const body = (await request.json()) as {
    runId: string
    ids: string[]
    confirmed?: boolean
    confirmation?: string
  }
  const ids = parseIds(body.ids)
  if (!VALID_RUN.test(body.runId ?? "")) return Response.json({ error: "Bad run id" }, { status: 400 })
  if (!ids) return Response.json({ error: "Pick up to 200 tweets." }, { status: 400 })
  try {
    const current = await plan(body.runId, ids)
    if (current.type === "error") return Response.json({ error: current.message }, { status: 404 })
    if (current.count === 0) return Response.json({ error: "Nothing to delete." }, { status: 400 })
    const confirmedBig = (body.confirmation ?? "").trim() === `delete ${current.count}`
    if (current.count > CONFIRM_ABOVE ? !confirmedBig : body.confirmed !== true) {
      return Response.json({ error: "Deletion was not confirmed." }, { status: 400 })
    }
    startDelete(body.runId, current.targets.map((t) => t.id), current.count)
    return Response.json({ ok: true, count: current.count })
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 409 })
  }
}
