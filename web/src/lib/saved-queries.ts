import { buildQueries, parseLines } from "./queries"
import type { Preset, SavedQueries } from "./types"

export const DEFAULT_SAVED: SavedQueries = {
  handle: "",
  languages: [],
  categories: [],
  extraWords: "",
  since: "",
  until: "",
  custom: "",
  maxTweets: 3000,
  live: false,
}

export function selectedWords(saved: SavedQueries, presets: Preset[]): string[] {
  const words = presets.flatMap((p) =>
    p.categories
      .filter((c) => saved.categories.includes(`${p.language}:${c.id}`))
      .flatMap((c) => c.words),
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
