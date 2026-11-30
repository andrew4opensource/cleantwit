import { connection } from "next/server"
import { currentRun, stopRun } from "@/lib/run-manager.server"

export async function GET() {
  await connection()
  const run = currentRun()
  return Response.json(run ? { active: !run.finished, events: run.events } : { active: false, events: [] })
}

export async function DELETE() {
  return Response.json({ stopped: stopRun() })
}
