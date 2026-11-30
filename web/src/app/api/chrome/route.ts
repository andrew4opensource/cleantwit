import { runCli } from "@/lib/cli.server"

export async function POST() {
  const { code, output } = await runCli(["chrome"])
  return Response.json({ ok: code === 0, output }, { status: code === 0 ? 200 : 500 })
}
