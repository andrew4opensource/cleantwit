import { connection } from "next/server"
import { runCliJson } from "@/lib/cli.server"
import type { Decision, Reviews } from "@/lib/types"

const VALID_ID = /^\d+$/

export async function GET() {
  await connection()
  try {
    return Response.json(await runCliJson<{ reviews: Reviews }>(["review", "--json"]))
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 500 })
  }
}

export async function PUT(request: Request) {
  const { marks } = (await request.json()) as { marks: { id: string; decision: Decision | null }[] }
  const args = ["review", "--json"]
  for (const { id, decision } of marks ?? []) {
    if (!VALID_ID.test(id)) return Response.json({ error: "Bad tweet id" }, { status: 400 })
    if (decision === null) args.push("--clear", id)
    else if (decision === "keep" || decision === "remove") args.push("--mark", `${id}:${decision}`)
    else return Response.json({ error: "Bad decision" }, { status: 400 })
  }
  try {
    return Response.json(await runCliJson<{ reviews: Reviews }>(args))
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 500 })
  }
}
