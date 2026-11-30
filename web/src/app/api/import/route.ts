import { runCli } from "@/lib/cli.server"

type Event = { type: string; message?: string; run_id?: string; total?: number }

export async function POST(request: Request) {
  const {
    path,
    queries = [],
    handle = "",
    likes = false,
    exclude = [],
    include = [],
  } = (await request.json()) as {
    path: string
    queries?: string[]
    handle?: string
    likes?: boolean
    exclude?: string[]
    include?: string[]
  }
  if (!path?.trim()) return Response.json({ error: "Enter the path to your archive." }, { status: 400 })

  const args = ["import", path.trim(), "--json"]
  for (const q of queries.map((q) => q.trim()).filter(Boolean)) args.push("-q", q)
  if (handle.trim()) args.push("--handle", handle.trim())
  if (likes) args.push("--likes")
  if (queries.length) {
    for (const k of exclude.filter((k) => ["replies", "quotes", "retweets"].includes(k))) {
      args.push("--exclude", k)
    }
    if (include.includes("retweets")) args.push("--include", "retweets")
  }

  const { output } = await runCli(args)
  const events = output
    .split("\n")
    .map((line) => {
      try {
        return JSON.parse(line) as Event
      } catch {
        return null
      }
    })
    .filter((e): e is Event => e !== null)
  const error = events.find((e) => e.type === "error")
  if (error) return Response.json({ error: error.message }, { status: 400 })
  const done = events.find((e) => e.type === "done")
  if (!done) return Response.json({ error: output || "Import failed." }, { status: 500 })
  return Response.json({ runId: done.run_id, total: done.total })
}
