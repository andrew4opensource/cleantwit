import "server-only"
import { spawn, type ChildProcess } from "node:child_process"
import os from "node:os"
import path from "node:path"

export const cleantwitHome = () =>
  process.env.CLEANTWIT_HOME ?? path.join(os.homedir(), ".cleantwit")

function command(args: string[]): [string, string[]] {
  const python = process.env.CLEANTWIT_PYTHON
  if (python) return [python, ["-m", "cleantwit", ...args]]
  const project = path.resolve(process.cwd(), "..", "cli")
  return ["uv", ["run", "--quiet", "--project", project, "cleantwit", ...args]]
}

export function spawnCli(args: string[]): ChildProcess {
  const [bin, argv] = command(args)
  // Local-only app, never deployed: skip Turbopack output tracing for the spawned binary.
  return spawn(/*turbopackIgnore: true*/ bin, argv, {
    env: { ...process.env, CLEANTWIT_HOME: cleantwitHome(), PYTHONUNBUFFERED: "1" },
    stdio: ["pipe", "pipe", "pipe"],
  })
}

export function runCliJson<T>(args: string[], timeoutMs = 20_000): Promise<T> {
  return new Promise((resolve, reject) => {
    const child = spawnCli(args)
    let stdout = ""
    let stderr = ""
    const timer = setTimeout(() => {
      child.kill()
      reject(new Error(`cleantwit ${args.join(" ")} timed out`))
    }, timeoutMs)
    child.stdout?.on("data", (d) => (stdout += d))
    child.stderr?.on("data", (d) => (stderr += d))
    child.on("error", (e) => {
      clearTimeout(timer)
      reject(e)
    })
    child.on("close", () => {
      clearTimeout(timer)
      const line = stdout.trim().split("\n").filter(Boolean).at(-1)
      if (!line) return reject(new Error(stderr.trim() || "cleantwit returned no output"))
      try {
        resolve(JSON.parse(line) as T)
      } catch {
        reject(new Error(stderr.trim() || line))
      }
    })
  })
}

export function runCli(args: string[]): Promise<{ code: number; output: string }> {
  return new Promise((resolve, reject) => {
    const child = spawnCli(args)
    let output = ""
    child.stdout?.on("data", (d) => (output += d))
    child.stderr?.on("data", (d) => (output += d))
    child.on("error", reject)
    child.on("close", (code) => resolve({ code: code ?? 1, output: output.trim() }))
  })
}
