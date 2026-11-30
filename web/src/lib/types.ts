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
}

export type Tweet = {
  id: string
  author: string
  created_at: string
  text: string
  url: string
  matched_keyword: string
}

export type RunEvent =
  | { type: "run_start"; run_id: string; path: string }
  | { type: "query_start"; keyword: string; index: number; count: number }
  | { type: "progress"; keyword: string; found: number; total: number }
  | { type: "query_done"; keyword: string; index: number; found: number; total: number }
  | { type: "interrupted"; total: number }
  | { type: "error"; message: string; detail?: string }
  | { type: "done"; run_id: string; total: number; status: RunStatus }
  | { type: "log"; message: string }

export type SavedQueries = {
  handle: string
  languages: string[]
  categories: string[]
  extraWords: string
  since: string
  until: string
  custom: string
  maxTweets: number
  live: boolean
}
