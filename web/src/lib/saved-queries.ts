import { buildQueries, parseLines } from "./queries"
import type { Preset, PresetCategory, SavedQueries, WordEdits } from "./types"

export const DEFAULT_SAVED: SavedQueries = {
  handle: "",
  languages: [],
  categories: [],
  wordEdits: {},
  extraWords: "",
  since: "",
  until: "",
  custom: "",
  maxTweets: 3000,
  live: false,
  includeReplies: true,
  includeQuotes: true,
  includeRetweets: false,
  keepSafe: false,
}

export function kindFlags(saved: SavedQueries) {
  const exclude: string[] = []
  if (!saved.includeReplies) exclude.push("replies")
  if (!saved.includeQuotes) exclude.push("quotes")
  return { exclude, include: saved.includeRetweets ? ["retweets"] : [], keepSafe: saved.keepSafe }
}

export function effectiveWords(category: PresetCategory, edits?: WordEdits): string[] {
  const removed = new Set(edits?.removed ?? [])
  return [...new Set([...category.words.filter((w) => !removed.has(w)), ...(edits?.added ?? [])])]
}

export function applyWordEdit(
  category: PresetCategory,
  edits: WordEdits | undefined,
  change: { remove?: string; add?: string },
): WordEdits {
  const base = new Set(category.words)
  let added = [...(edits?.added ?? [])]
  let removed = [...(edits?.removed ?? [])]
  if (change.remove) {
    const w = change.remove
    if (base.has(w)) removed = [...new Set([...removed, w])]
    added = added.filter((a) => a !== w)
  }
  const next = change.add?.trim().toLowerCase()
  if (next) {
    if (base.has(next)) removed = removed.filter((r) => r !== next)
    else added = [...new Set([...added, next])]
  }
  return { added, removed }
}

export function selectedWords(saved: SavedQueries, presets: Preset[]): string[] {
  const words = presets.flatMap((p) =>
    p.categories
      .filter((c) => saved.categories.includes(`${p.language}:${c.id}`))
      .flatMap((c) => effectiveWords(c, saved.wordEdits?.[`${p.language}:${c.id}`])),
  )
  const extra = saved.extraWords.split(",").map((w) => w.trim())
  return [...words, ...extra].filter(Boolean)
}

export function allQueries(saved: SavedQueries, presets: Preset[]): string[] {
  const words = selectedWords(saved, presets)
  const built =
    saved.handle && words.length
      ? buildQueries(saved.handle, words, saved.since || undefined, saved.until || undefined)
      : []
  return [...new Set([...built, ...parseLines(saved.custom)])]
}
