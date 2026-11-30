import { mkdir, readFile, writeFile } from "node:fs/promises"
import path from "node:path"
import { connection } from "next/server"
import { cleantwitHome } from "@/lib/cli.server"
import type { SavedQueries } from "@/lib/types"

const file = () => path.join(cleantwitHome(), "queries.json")

export async function GET() {
  await connection()
  try {
    return Response.json(JSON.parse(await readFile(file(), "utf-8")))
  } catch {
    return Response.json(null)
  }
}

export async function PUT(request: Request) {
  const body = (await request.json()) as SavedQueries
  await mkdir(cleantwitHome(), { recursive: true })
  await writeFile(file(), JSON.stringify(body, null, 2))
  return Response.json({ ok: true })
}
