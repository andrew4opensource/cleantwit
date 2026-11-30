const OPERATORS = new Set(["or", "and"])

export function termsFromQuery(query: string): string[] {
  const terms: string[] = []
  const withoutPhrases = query.replace(/(-?)"([^"]+)"/g, (_, neg: string, phrase: string) => {
    if (!neg) terms.push(phrase)
    return " "
  })
  for (const raw of withoutPhrases.split(/[\s()]+/)) {
    const token = raw.trim()
    if (!token || token.startsWith("-") || token.includes(":")) continue
    if (OPERATORS.has(token.toLowerCase())) continue
    const word = token.replace(/^[^\p{L}\p{N}@#]+|[^\p{L}\p{N}]+$/gu, "")
    if (word) terms.push(word)
  }
  return [...new Set(terms.map((t) => t.toLowerCase()))].sort((a, b) => b.length - a.length)
}

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")

export type Segment = { text: string; match: boolean }

// X matches whole words, so query terms only highlight at word boundaries; the free-text
// search box matches substrings, the same way the results filter does.
export function highlight(text: string, wordTerms: string[], substring = ""): Segment[] {
  const parts: string[] = []
  if (wordTerms.length) {
    parts.push(`(?<![\\p{L}\\p{N}_])(?:${wordTerms.map(escape).join("|")})(?![\\p{L}\\p{N}_])`)
  }
  const needle = substring.trim()
  if (needle) parts.push(escape(needle))
  if (!parts.length || !text) return [{ text, match: false }]

  const re = new RegExp(parts.join("|"), "giu")
  const segments: Segment[] = []
  let last = 0
  for (const m of text.matchAll(re)) {
    if (!m[0]) continue
    const start = m.index ?? 0
    if (start > last) segments.push({ text: text.slice(last, start), match: false })
    segments.push({ text: m[0], match: true })
    last = start + m[0].length
  }
  if (last < text.length) segments.push({ text: text.slice(last), match: false })
  return segments
}
