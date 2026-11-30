import { connection } from "next/server"
import { runCliJson } from "@/lib/cli.server"
import type { Doctor } from "@/lib/types"

export async function GET(request: Request) {
  await connection()
  const selectors = new URL(request.url).searchParams.has("selectors")
  try {
    return Response.json(
      selectors
        ? await runCliJson<Doctor>(["doctor", "--json", "--selectors"], 90_000)
        : await runCliJson<Doctor>(["doctor", "--json"]),
    )
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 500 })
  }
}
