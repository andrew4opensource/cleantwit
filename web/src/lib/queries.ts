export const MAX_QUERY_LENGTH = 450

const quoteTerm = (word: string) => (word.includes(" ") ? `"${word}"` : word)

export function buildQueries(
  handle: string,
  words: string[],
  since?: string,
  until?: string,
  maxLength = MAX_QUERY_LENGTH,
): string[] {
  const user = handle.replace(/^@/, "").trim()
  if (!user) return []
  const prefix = `from:${user}`
  const suffix = [since && ` since:${since}`, until && ` until:${until}`].filter(Boolean).join("")

  const unique = [...new Set(words.map((w) => w.trim()).filter(Boolean))]
  if (unique.length === 0) return [prefix + suffix]

  const render = (terms: string[]) => `${prefix} (${terms.join(" OR ")})${suffix}`
  const queries: string[] = []
  let chunk: string[] = []
  for (const word of unique) {
    const term = quoteTerm(word)
    if (chunk.length && render([...chunk, term]).length > maxLength) {
      queries.push(render(chunk))
      chunk = []
    }
    chunk.push(term)
  }
  if (chunk.length) queries.push(render(chunk))
  return queries
}

export function parseLines(text: string): string[] {
  return text
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith("#"))
}
