import { connection } from "next/server"
import { currentRun, stopRun } from "@/lib/run-manager.server"

export async function GET() {
  await connection()
  const run = currentRun()
  return Response.json(run
      ? { active: !run.finished, kind: run.kind, events: run.events }
      : { active: false, kind: null, events: [] })
}

export async function DELETE() {
  return Response.json({ stopped: stopRun() })
}
