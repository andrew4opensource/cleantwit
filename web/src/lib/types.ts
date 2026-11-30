export type Doctor = {
  version: string
  chrome_path: string | null
  chrome_found: boolean
  debug_port: number
  reachable: boolean
  windows: number | null
  logged_in: boolean | null
  runs_dir: string
  error: string | null
  selectors?: SelectorHealth | null
}

export type SelectorHealth = {
  ok: boolean
  articles: number
  with_permalink?: number
  with_text?: number
  broken: string[]
}

export type PresetCategory = { id: string; label: string; words: string[] }
export type Preset = { language: string; label: string; categories: PresetCategory[] }

export type RunStatus = "running" | "done" | "stopped" | "error"

export type RunMeta = {
  id: string
  started_at: string
  finished_at: string | null
  status: RunStatus
  queries: string[]
  total: number
  max_tweets: number
  live: boolean
  completed_queries: string[]
  source: "search" | "archive"
  resumable: boolean
}

export type TweetKind = "post" | "reply" | "quote" | "retweet" | "like"

export type Decision = "keep" | "remove"
export type Reviews = Record<string, { decision: Decision; at: string }>

export type Tweet = {
  id: string
  author: string
  created_at: string
  text: string
  url: string
  matched_keyword: string
  kind?: TweetKind | ""
  matched_terms?: string
  safe?: string
}

export type DeleteTarget = { id: string; url: string; text: string }
export type DeletePlan = {
  run_id: string
  count: number
  pending: number
  limit: number
  targets: DeleteTarget[]
}
export type DeleteResult = "deleted" | "not_found" | "no_delete_option" | "failed"

export type RunEvent =
  | {
      type: "run_start"
      run_id: string
      path: string
      resumed?: boolean
      skipped?: number
      total?: number
      count?: number
    }
  | { type: "query_start"; keyword: string; index: number; count: number }
  | { type: "progress"; keyword: string; found: number; total: number }
  | { type: "query_done"; keyword: string; index: number; found: number; total: number }
  | { type: "interrupted"; total: number }
  | { type: "error"; message: string; detail?: string }
  | { type: "done"; run_id: string; total: number; status: RunStatus }
  | { type: "log"; message: string }
  | ({ type: "delete_plan" } & DeletePlan)
  | { type: "delete_start"; id: string; index: number; count: number }
  | { type: "delete_progress"; id: string; index: number; count: number; result: DeleteResult }
  | { type: "delete_aborted"; reason: string }
  | { type: "delete_done"; counts: Partial<Record<DeleteResult, number>>; aborted: boolean }

export type WordEdits = { added: string[]; removed: string[] }

export type SavedQueries = {
  handle: string
  languages: string[]
  categories: string[]
  wordEdits: Record<string, WordEdits>
  extraWords: string
  since: string
  until: string
  custom: string
  maxTweets: number
  live: boolean
  includeReplies: boolean
  includeQuotes: boolean
  includeRetweets: boolean
  keepSafe: boolean
}
