import html
import json
import re
import zipfile
from dataclasses import dataclass, field
from datetime import datetime, timezone
from pathlib import Path

from .context import find_matches, is_safe
from .kinds import parse_operators
from .scraper import query_terms, snowflake_time

ARCHIVE_DATE = "%a %b %d %H:%M:%S %z %Y"
_FILE = re.compile(r"^(tweets?|like|account)(-part\d+)?\.js$", re.IGNORECASE)


class ArchiveError(ValueError):
    pass


@dataclass
class Archive:
    handle: str = ""
    tweets: list[dict] = field(default_factory=list)
    likes: list[dict] = field(default_factory=list)


def parse_archive_date(value: str) -> str:
    try:
        dt = datetime.strptime(value, ARCHIVE_DATE).astimezone(timezone.utc)
    except (ValueError, TypeError):
        return ""
    return dt.strftime("%Y-%m-%dT%H:%M:%S.") + f"{dt.microsecond // 1000:03d}Z"


def read_js_array(text: str) -> list:
    match = re.search(r"=\s*(\[.*\])\s*;?\s*$", text.strip(), re.DOTALL)
    if not match:
        raise ArchiveError("Not an X archive file: expected `window.YTD.<name>.part0 = [...]`.")
    try:
        data = json.loads(match.group(1))
    except ValueError as e:
        raise ArchiveError(f"Archive file is not valid JSON: {e}") from e
    return data


def find_archive_files(path: Path) -> list[tuple[str, str]]:
    path = Path(path).expanduser()
    if not path.exists():
        raise ArchiveError(f"No such file or folder: {path}")
    found: list[tuple[str, str]] = []
    if path.is_file() and zipfile.is_zipfile(path):
        with zipfile.ZipFile(path) as zf:
            for name in sorted(zf.namelist()):
                base = name.rsplit("/", 1)[-1]
                if _FILE.match(base):
                    found.append((base, zf.read(name).decode("utf-8")))
    elif path.is_dir():
        for file in sorted(path.rglob("*.js")):
            if _FILE.match(file.name):
                found.append((file.name, file.read_text(encoding="utf-8")))
    elif path.is_file():
        found.append((path.name, path.read_text(encoding="utf-8")))
        sibling = path.parent / "account.js"
        if sibling.exists() and path.name != "account.js":
            found.append((sibling.name, sibling.read_text(encoding="utf-8")))
    if not found:
        raise ArchiveError(f"No tweets.js, like.js or account.js found in {path}")
    return found


def _truthy(value) -> bool:
    return value is True or str(value).lower() == "true"


def archive_kind(tweet: dict) -> str:
    text = tweet.get("full_text") or tweet.get("text") or ""
    if text.startswith("RT @"):
        return "retweet"
    if tweet.get("in_reply_to_status_id_str"):
        return "reply"
    if _truthy(tweet.get("is_quote_status")):
        return "quote"
    return "post"


def parse_tweets(items: list) -> list[dict]:
    parsed = []
    for entry in items:
        tweet = entry.get("tweet", entry) if isinstance(entry, dict) else None
        if not tweet or not tweet.get("id_str"):
            continue
        parsed.append(
            {
                "id": tweet["id_str"],
                "text": html.unescape(tweet.get("full_text") or tweet.get("text") or ""),
                "created_at": parse_archive_date(tweet.get("created_at", ""))
                or snowflake_time(tweet["id_str"]),
                "kind": archive_kind(tweet),
            }
        )
    return parsed


def parse_likes(items: list) -> list[dict]:
    parsed = []
    for entry in items:
        like = entry.get("like", entry) if isinstance(entry, dict) else None
        if not like or not like.get("tweetId"):
            continue
        parsed.append(
            {
                "id": str(like["tweetId"]),
                "text": html.unescape(like.get("fullText") or ""),
                "created_at": snowflake_time(str(like["tweetId"])),
                "kind": "like",
            }
        )
    return parsed


def handle_from_account(items: list) -> str:
    for entry in items:
        account = entry.get("account", entry) if isinstance(entry, dict) else {}
        if account.get("username"):
            return account["username"]
    return ""


def load_archive(path: Path) -> Archive:
    archive = Archive()
    for name, text in find_archive_files(path):
        items = read_js_array(text)
        stem = name.lower()
        if stem.startswith("account"):
            archive.handle = handle_from_account(items) or archive.handle
        elif stem.startswith("like"):
            archive.likes += parse_likes(items)
        else:
            archive.tweets += parse_tweets(items)
    return archive


def _in_range(created_at: str, since: str | None, until: str | None) -> bool:
    day = created_at[:10]
    if not day:
        return since is None and until is None
    return (since is None or day >= since) and (until is None or day < until)


def _kind_allowed(kind: str, ops: dict, has_ops: bool) -> bool:
    if kind == "like":
        return True
    if not has_ops:
        return True
    if kind == "retweet":
        return ops["include_retweets"] or "retweets" in ops["only"]
    if ops["only"] and {"reply": "replies", "quote": "quotes"}.get(kind) not in ops["only"]:
        return False
    return {"reply": "replies", "quote": "quotes"}.get(kind) not in ops["exclude"]


def build_import_rows(
    items: list[dict],
    queries: list[str],
    handle: str = "",
    since: str | None = None,
    until: str | None = None,
    safe_phrases: tuple[str, ...] = (),
    keep_safe: bool = False,
) -> list[dict]:
    plans = []
    for q in queries or [""]:
        plans.append((q, query_terms(q) if q else [], parse_operators(q), bool(queries)))

    rows: dict[str, dict] = {}
    for item in sorted(items, key=lambda i: int(i["id"]), reverse=True):
        if item["id"] in rows:
            continue
        for query, terms, ops, has_ops in plans:
            if not _in_range(item["created_at"], ops["since"] or since, ops["until"] or until):
                continue
            if not _kind_allowed(item["kind"], ops, has_ops):
                continue
            matched = find_matches(item["text"], terms)
            if terms and not matched:
                continue
            safe = bool(terms) and is_safe(item["text"], matched, safe_phrases)
            if safe and not keep_safe:
                continue
            owner = handle or ""
            rows[item["id"]] = {
                "id": item["id"],
                "author": owner,
                "created_at": item["created_at"],
                "text": " ".join(item["text"].split()),
                "url": f"https://x.com/{owner or 'i/web'}/status/{item['id']}",
                "matched_keyword": query,
                "kind": item["kind"],
                "matched_terms": ", ".join(matched),
                "safe": "1" if safe else "",
            }
            break
    return list(rows.values())
