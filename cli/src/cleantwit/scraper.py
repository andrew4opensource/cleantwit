import csv
import random
import re
import time
from collections.abc import Callable
from urllib.parse import quote

FIELDS = ["id", "author", "created_at", "text", "url", "matched_keyword"]
CDP_URL = "http://localhost:9222"
MAX_STALLS = 6

EventHandler = Callable[[dict], None]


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


def search_keyword(page, keyword, seen_ids, rows, max_tweets, live, on_event=_noop):
    page.goto(search_url(keyword, live))
    human_delay(2, 4)

    start_count = len(rows)
    stall_count = 0
    last_count = len(rows)

    while len(rows) < max_tweets and stall_count < MAX_STALLS:
        for article in page.query_selector_all("article"):
            try:
                link_el = article.query_selector('a[href*="/status/"]')
                href = link_el.get_attribute("href") if link_el else None
                tweet_id = extract_tweet_id(href)
                if not tweet_id or tweet_id in seen_ids:
                    continue

                text_el = article.query_selector('div[data-testid="tweetText"]')
                text = text_el.inner_text() if text_el else ""

                time_el = article.query_selector("time")
                created_at = time_el.get_attribute("datetime") if time_el else ""

                seen_ids.add(tweet_id)
                rows.append(
                    {
                        "id": tweet_id,
                        "author": extract_author(href),
                        "created_at": created_at,
                        "text": text.replace("\n", " ").replace("\r", " "),
                        "url": f"https://x.com{href}" if href else "",
                        "matched_keyword": keyword,
                    }
                )
            except Exception:
                continue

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


def run_search(keywords, max_tweets, live, on_event=_noop, cdp_url=CDP_URL):
    from playwright.sync_api import sync_playwright

    seen_ids: set[str] = set()
    rows: list[dict] = []
    interrupted = False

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
                    if len(rows) >= max_tweets:
                        break
                    on_event(
                        {
                            "type": "query_start",
                            "keyword": keyword,
                            "index": index,
                            "count": len(keywords),
                        }
                    )
                    found = search_keyword(
                        page, keyword, seen_ids, rows, max_tweets, live, on_event
                    )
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
