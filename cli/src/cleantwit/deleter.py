import json
import re
from collections.abc import Callable
from dataclasses import dataclass
from datetime import datetime, timezone
from pathlib import Path

from .paths import delete_log_file
from .scraper import ChromeNotReachable, human_delay

CDP_URL = "http://localhost:9222"
MAX_CONSECUTIVE_FAILURES = 3
DEFAULT_LIMIT = 50
PAUSE_SECONDS = (6.0, 15.0)

EventHandler = Callable[[dict], None]


@dataclass(frozen=True)
class Target:
    id: str
    url: str
    text: str


def plan_delete(
    rows: list[dict],
    removed_ids: set[str],
    deleted_ids: set[str],
    limit: int | None = None,
) -> list[Target]:
    plan = []
    seen: set[str] = set()
    for row in rows:
        tweet_id = row["id"]
        if tweet_id not in removed_ids or tweet_id in deleted_ids or tweet_id in seen:
            continue
        seen.add(tweet_id)
        plan.append(Target(id=tweet_id, url=row["url"], text=row.get("text", "")))
    return plan[:limit] if limit is not None else plan


def confirmation_phrase(count: int) -> str:
    return f"delete {count}"


def is_confirmed(typed: str, count: int) -> bool:
    return typed.strip() == confirmation_phrase(count)


class DeleteLog:
    def __init__(self, path: Path | None = None):
        self.path = path or delete_log_file()

    def append(self, target: Target, result: str, run_id: str = "") -> None:
        self.path.parent.mkdir(parents=True, exist_ok=True)
        entry = {
            "at": datetime.now(timezone.utc).isoformat(),
            "id": target.id,
            "url": target.url,
            "text": target.text,
            "result": result,
            "run_id": run_id,
        }
        with self.path.open("a", encoding="utf-8") as f:
            f.write(json.dumps(entry, ensure_ascii=False) + "\n")

    def entries(self) -> list[dict]:
        try:
            lines = self.path.read_text(encoding="utf-8").splitlines()
        except OSError:
            return []
        entries = []
        for line in lines:
            try:
                entries.append(json.loads(line))
            except ValueError:
                continue
        return entries

    def deleted_ids(self) -> set[str]:
        return {e["id"] for e in self.entries() if e.get("result") == "deleted"}


def run_deletions(
    targets: list[Target],
    delete_one: Callable[[Target], str],
    log: DeleteLog,
    on_event: EventHandler,
    pause: Callable[[], None],
    run_id: str = "",
    max_failures: int = MAX_CONSECUTIVE_FAILURES,
) -> dict:
    counts: dict[str, int] = {}
    streak = 0
    aborted = False
    for index, target in enumerate(targets):
        on_event({"type": "delete_start", "id": target.id, "index": index, "count": len(targets)})
        try:
            result = delete_one(target)
        except Exception as e:
            result = "failed"
            on_event({"type": "log", "message": f"{target.id}: {e}"})
        log.append(target, result, run_id)
        counts[result] = counts.get(result, 0) + 1
        on_event(
            {
                "type": "delete_progress",
                "id": target.id,
                "index": index,
                "count": len(targets),
                "result": result,
            }
        )
        streak = streak + 1 if result == "failed" else 0
        if streak >= max_failures:
            aborted = True
            on_event(
                {
                    "type": "delete_aborted",
                    "reason": f"{max_failures} deletions failed in a row. X may have changed.",
                }
            )
            break
        if index < len(targets) - 1:
            pause()
    return {"counts": counts, "aborted": aborted}


# Assumptions about x.com markup, unverified against a live account: the tweet's own article holds
# a link to /status/ID, its "More" caret opens a menu with a Delete item, and a dialog confirms.
def delete_tweet(page, target: Target) -> str:
    from playwright.sync_api import TimeoutError as PlaywrightTimeout

    page.goto(target.url)
    human_delay(2, 4)
    article = page.locator(f'article:has(a[href$="/status/{target.id}"])').first
    try:
        article.wait_for(state="visible", timeout=8000)
    except PlaywrightTimeout:
        return "not_found"

    caret = article.locator('[data-testid="caret"], button[aria-label="More"]').first
    try:
        caret.click(timeout=4000)
    except PlaywrightTimeout:
        return "failed"

    menu_item = page.get_by_role("menuitem", name=re.compile(r"^Delete\b", re.IGNORECASE)).first
    try:
        menu_item.wait_for(state="visible", timeout=3000)
    except PlaywrightTimeout:
        page.keyboard.press("Escape")
        return "no_delete_option"
    menu_item.click()

    confirm = (
        page.locator('[data-testid="confirmationSheetConfirm"]')
        .or_(page.get_by_role("dialog").get_by_role("button", name=re.compile(r"^Delete$", re.I)))
        .first
    )
    try:
        confirm.click(timeout=4000)
    except PlaywrightTimeout:
        return "failed"

    human_delay(2, 3.5)
    page.goto(target.url)
    human_delay(1.5, 2.5)
    try:
        article.wait_for(state="visible", timeout=4000)
    except PlaywrightTimeout:
        return "deleted"
    return "failed"


def execute(
    targets: list[Target],
    log: DeleteLog,
    on_event: EventHandler,
    run_id: str = "",
    cdp_url: str = CDP_URL,
) -> dict:
    from playwright.sync_api import sync_playwright

    with sync_playwright() as p:
        try:
            browser = p.chromium.connect_over_cdp(cdp_url)
        except Exception as e:
            raise ChromeNotReachable(str(e)) from e
        context = browser.contexts[0] if browser.contexts else browser.new_context()
        page = context.new_page()
        try:
            return run_deletions(
                targets,
                lambda t: delete_tweet(page, t),
                log,
                on_event,
                lambda: human_delay(*PAUSE_SECONDS),
                run_id,
            )
        finally:
            page.close()
