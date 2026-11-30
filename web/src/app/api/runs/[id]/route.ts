import { runCliJson } from "@/lib/cli.server"
import type { RunMeta, Tweet } from "@/lib/types"

export async function GET(_req: Request, ctx: RouteContext<"/api/runs/[id]">) {
  const { id } = await ctx.params
  if (!/^[\w-]+$/.test(id)) return Response.json({ error: "Bad run id" }, { status: 400 })
  try {
    return Response.json(await runCliJson<{ meta: RunMeta; rows: Tweet[] }>(["runs", id, "--json"]))
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 404 })
  }
}
