import type { Tweet } from "./types"

const FIELDS: (keyof Tweet)[] = ["id", "author", "created_at", "text", "url", "matched_keyword"]

const escape = (value: string) => (/[",\n\r]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value)

export function toCsv(rows: Tweet[]): string {
  return [FIELDS.join(","), ...rows.map((r) => FIELDS.map((f) => escape(r[f] ?? "")).join(","))].join("\n") + "\n"
}
