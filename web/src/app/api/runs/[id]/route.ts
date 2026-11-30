import { runCliJson } from "@/lib/cli.server"
import { activeRunId } from "@/lib/run-manager.server"
import type { RunMeta, Tweet } from "@/lib/types"

const VALID = /^[\w-]+$/

export async function GET(_req: Request, ctx: RouteContext<"/api/runs/[id]">) {
  const { id } = await ctx.params
  if (!VALID.test(id)) return Response.json({ error: "Bad run id" }, { status: 400 })
  try {
    return Response.json(await runCliJson<{ meta: RunMeta; rows: Tweet[]; deleted: string[] }>(["runs", id, "--json"]))
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 404 })
  }
}

export async function DELETE(_req: Request, ctx: RouteContext<"/api/runs/[id]">) {
  const { id } = await ctx.params
  if (!VALID.test(id)) return Response.json({ error: "Bad run id" }, { status: 400 })
  if (activeRunId() === id) {
    return Response.json({ error: "Stop this run before deleting it." }, { status: 409 })
  }
  const result = await runCliJson<{ deleted?: string[]; error?: string }>(["runs", id, "--delete", "--json"])
  if (result.error) return Response.json({ error: result.error }, { status: 409 })
  return Response.json({ deleted: result.deleted ?? [] })
}
