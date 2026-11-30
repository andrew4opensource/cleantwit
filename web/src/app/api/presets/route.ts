import { connection } from "next/server"
import { runCliJson } from "@/lib/cli.server"
import type { Preset } from "@/lib/types"

export async function GET() {
  await connection()
  try {
    return Response.json(await runCliJson<{ presets: Preset[] }>(["presets", "--json"]))
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 500 })
  }
}
