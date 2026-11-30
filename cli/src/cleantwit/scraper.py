import csv
import random
import re
import time
from collections.abc import Callable
from dataclasses import dataclass
from datetime import datetime, timezone
from urllib.parse import quote

from .context import find_matches, is_safe

FIELDS = [
    "id",
    "author",
    "created_at",
    "text",
    "url",
    "matched_keyword",
    "kind",
    "matched_terms",
    "safe",
]
CDP_URL = "http://localhost:9222"
MAX_STALLS = 6

EventHandler = Callable[[dict], None]
Checkpoint = Callable[[list[dict], list[str]], None]


@dataclass
class SearchOptions:
    max_tweets: int = 3000
    live: bool = False
    safe_phrases: tuple[str, ...] = ()
    keep_safe: bool = False
    default_kind: str = "post"


TWITTER_EPOCH_MS = 1288834974657

# X ships its DOM without stable test ids, and a quoted tweet is an <article> nested inside the
# quoting one. So: only top-level articles, the tweet's own permalink (first plain /status/ID
# link outside any nested article), and its first div[lang] outside nested articles. Text X
# can't tag with a language has no lang attribute, so fall back to the longest div[dir=auto]
# that isn't part of a link or button (the author name is a dir=auto inside a profile link).
# The older data-testid / <time> selectors stay as fallbacks in case X brings them back.
EXTRACT_JS = r"""
() => {
  const outside = (root, el) => el.closest('article') === root;
  return [...document.querySelectorAll('article')]
    .filter((a) => !a.parentElement || !a.parentElement.closest('article'))
    .map((a) => {
      const links = [...a.querySelectorAll('a[href*="/status/"]')].filter((l) => outside(a, l));
      const own = links.find((l) => /^\/[^/]+\/status\/\d+$/.test(l.getAttribute('href') || ''));
      const bare = [...a.querySelectorAll('div[dir="auto"]')]
        .filter((e) => outside(a, e) && !e.closest('a, button'))
        .sort((x, y) => y.innerText.length - x.innerText.length);
      const textEl =
        [...a.querySelectorAll('div[data-testid="tweetText"]')].find((e) => outside(a, e)) ||
        [...a.querySelectorAll('div[lang]')].find((e) => outside(a, e)) ||
        bare[0];
      const timeEl = [...a.querySelectorAll('time[datetime]')].find((e) => outside(a, e));
      return {
        href: own ? own.getAttribute('href') : null,
        text: textEl ? textEl.innerText : '',
        datetime: timeEl ? timeEl.getAttribute('datetime') : '',
        quote: !!a.querySelector('article'),
      };
    });
}
"""


def _noop(_event: dict) -> None:
    pass


def human_delay(a: float = 1.2, b: float = 3.0) -> None:
    time.sleep(random.uniform(a, b))


def extract_tweet_id(href: str | None) -> str | None:
    m = re.search(r"/status/(\d+)", href or "")
    return m.group(1) if m else None


def extract_author(href: str | None) -> str:
    m = re.match(r"^/([^/]+)/status/\d+", href or "")
    return m.group(1) if m else ""


def snowflake_time(tweet_id: str) -> str:
    try:
        ms = (int(tweet_id) >> 22) + TWITTER_EPOCH_MS
    except ValueError:
        return ""
    dt = datetime.fromtimestamp(ms / 1000, tz=timezone.utc)
    return dt.strftime("%Y-%m-%dT%H:%M:%S.") + f"{dt.microsecond // 1000:03d}Z"


def build_row(
    item: dict, keyword: str, terms: list[str] | None = None, default_kind: str = "post"
) -> dict | None:
    href = item.get("href")
    tweet_id = extract_tweet_id(href)
    if not tweet_id:
        return None
    text = " ".join((item.get("text") or "").split())
    return {
        "id": tweet_id,
        "author": extract_author(href),
        "created_at": item.get("datetime") or snowflake_time(tweet_id),
        "text": text,
        "url": f"https://x.com{href}",
        "matched_keyword": keyword,
        "kind": "quote" if item.get("quote") else default_kind,
        "matched_terms": ", ".join(find_matches(text, terms or [])),
        "safe": "",
    }


_OPERATORS = {"or", "and"}


def query_terms(query: str) -> list[str]:
    terms: list[str] = []

    def take_phrase(m: re.Match) -> str:
        if not m.group(1):
            terms.append(m.group(2))
        return " "

    rest = re.sub(r'(-?)"([^"]+)"', take_phrase, query)
    for raw in re.split(r"[\s()]+", rest):
        token = raw.strip()
        if not token or token.startswith("-") or ":" in token:
            continue
        if token.lower() in _OPERATORS:
            continue
        word = re.sub(r"^[^\w@#]+|[^\w]+$", "", token)
        if word:
            terms.append(word)
    return list(dict.fromkeys(t.casefold() for t in terms))


def text_matches(text: str, terms: list[str]) -> bool:
    return not terms or bool(find_matches(text, terms))


def diagnose_items(items: list[dict]) -> dict:
    articles = len(items)
    with_permalink = sum(1 for i in items if extract_tweet_id(i.get("href")))
    with_text = sum(1 for i in items if (i.get("text") or "").strip())
    broken: list[str] = []
    if articles == 0:
        broken.append("articles")
    elif with_permalink == 0:
        broken.append("permalink")
    elif with_text * 4 < with_permalink:
        broken.append("text")
    return {
        "ok": not broken,
        "articles": articles,
        "with_permalink": with_permalink,
        "with_text": with_text,
        "broken": broken,
    }


def check_selectors(cdp_url: str = CDP_URL, query: str = "the") -> dict:
    from playwright.sync_api import sync_playwright

    with sync_playwright() as p:
        try:
            browser = p.chromium.connect_over_cdp(cdp_url)
        except Exception as e:
            raise ChromeNotReachable(str(e)) from e
        context = browser.contexts[0] if browser.contexts else browser.new_context()
        page = context.new_page()
        try:
            page.goto(search_url(query, live=False))
            human_delay(3, 5)
            if "/i/flow/login" in page.url or "/login" in page.url:
                return {**diagnose_items([]), "broken": ["login"], "ok": False}
            return diagnose_items(page.evaluate(EXTRACT_JS))
        finally:
            page.close()


def load_keywords(path: str) -> list[str]:
    with open(path, encoding="utf-8") as f:
        return parse_keywords(f.read())


def parse_keywords(text: str) -> list[str]:
    keywords = []
    for line in text.splitlines():
        line = line.strip()
        if line and not line.startswith("#"):
            keywords.append(line)
    return keywords


def write_csv(out_path: str, rows: list[dict]) -> None:
    with open(out_path, "w", newline="", encoding="utf-8") as f:
        writer = csv.DictWriter(f, fieldnames=FIELDS)
        writer.writeheader()
        writer.writerows(rows)


def search_url(keyword: str, live: bool) -> str:
    tab = "&f=live" if live else ""
    return f"https://x.com/search?q={quote(keyword)}&src=typed_query{tab}"


def search_keyword(page, keyword, seen_ids, rows, options, on_event=_noop):
    page.goto(search_url(keyword, options.live))
    human_delay(2, 4)

    terms = query_terms(keyword)
    start_count = len(rows)
    pending_text: dict[str, dict] = {}
    stall_count = 0
    last_count = len(rows)

    while len(rows) < options.max_tweets and stall_count < MAX_STALLS:
        try:
            items = page.evaluate(EXTRACT_JS)
        except Exception:
            items = []
        for item in items:
            row = build_row(item, keyword, terms, options.default_kind)
            if row is None:
                continue
            if row["id"] in seen_ids:
                if row["text"] and row["id"] in pending_text:
                    pending_text.pop(row["id"])["text"] = row["text"]
                continue
            if terms and not row["matched_terms"]:
                continue
            if terms and is_safe(
                row["text"], row["matched_terms"].split(", "), options.safe_phrases
            ):
                if not options.keep_safe:
                    continue
                row["safe"] = "1"
            seen_ids.add(row["id"])
            rows.append(row)
            if not row["text"]:
                pending_text[row["id"]] = row
            if len(rows) >= options.max_tweets:
                break

        page.mouse.wheel(0, random.randint(800, 1400))
        human_delay(1.5, 3.5)

        stall_count = stall_count + 1 if len(rows) == last_count else 0
        last_count = len(rows)
        on_event(
            {
                "type": "progress",
                "keyword": keyword,
                "found": len(rows) - start_count,
                "total": len(rows),
            }
        )

    return len(rows) - start_count


def run_search(
    keywords,
    options,
    on_event=_noop,
    cdp_url=CDP_URL,
    rows=None,
    completed=None,
    on_checkpoint: Checkpoint | None = None,
):
    from playwright.sync_api import sync_playwright

    rows = [] if rows is None else rows
    completed = [] if completed is None else completed
    seen_ids: set[str] = {r["id"] for r in rows}
    interrupted = False
    total_queries = len(keywords)

    try:
        with sync_playwright() as p:
            try:
                browser = p.chromium.connect_over_cdp(cdp_url)
            except Exception as e:
                raise ChromeNotReachable(str(e)) from e

            context = browser.contexts[0] if browser.contexts else browser.new_context()
            page = context.new_page()
            try:
                for index, keyword in enumerate(keywords):
                    if keyword in completed:
                        continue
                    if len(rows) >= options.max_tweets:
                        break
                    on_event(
                        {
                            "type": "query_start",
                            "keyword": keyword,
                            "index": index,
                            "count": total_queries,
                        }
                    )
                    found = search_keyword(page, keyword, seen_ids, rows, options, on_event)
                    completed.append(keyword)
                    if on_checkpoint:
                        on_checkpoint(rows, completed)
                    on_event(
                        {
                            "type": "query_done",
                            "keyword": keyword,
                            "index": index,
                            "found": found,
                            "total": len(rows),
                        }
                    )
            finally:
                page.close()
    except KeyboardInterrupt:
        interrupted = True
        on_event({"type": "interrupted", "total": len(rows)})
    return rows, interrupted


class ChromeNotReachable(RuntimeError):
    pass
