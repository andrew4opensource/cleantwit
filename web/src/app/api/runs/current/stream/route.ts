import { connection } from "next/server"
import { currentRun, subscribe } from "@/lib/run-manager.server"
import type { RunEvent } from "@/lib/types"

export async function GET(request: Request) {
  await connection()
  const run = currentRun()
  const encoder = new TextEncoder()

  const stream = new ReadableStream({
    start(controller) {
      const send = (event: RunEvent) =>
        controller.enqueue(encoder.encode(`data: ${JSON.stringify(event)}\n\n`))

      if (!run) {
        controller.close()
        return
      }
      run.events.forEach(send)
      if (run.finished) {
        controller.close()
        return
      }
      const unsubscribe = subscribe((event) => {
        send(event)
        if (event.type === "done" || event.type === "delete_done") {
          unsubscribe()
          controller.close()
        }
      })
      request.signal.addEventListener("abort", () => {
        unsubscribe()
        try {
          controller.close()
        } catch {}
      })
    },
  })

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
    },
  })
}
