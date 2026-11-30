import json
import os
from datetime import datetime, timezone

from .paths import reviews_file

DECISIONS = ("keep", "remove")


def load_reviews() -> dict[str, dict]:
    try:
        data = json.loads(reviews_file().read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return {}
    return data if isinstance(data, dict) else {}


def _write(data: dict) -> None:
    path = reviews_file()
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_suffix(".json.tmp")
    tmp.write_text(json.dumps(data, indent=2), encoding="utf-8")
    os.replace(tmp, path)


def _load_for_write() -> dict[str, dict]:
    path = reviews_file()
    if not path.exists():
        return {}
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
        if isinstance(data, dict):
            return data
    except (OSError, ValueError):
        pass
    os.replace(path, path.with_suffix(".json.bak"))
    return {}


def mark(tweet_id: str, decision: str | None) -> None:
    if decision is not None and decision not in DECISIONS:
        raise ValueError(f"Unknown decision {decision!r}; use keep or remove.")
    data = _load_for_write()
    if decision is None:
        data.pop(tweet_id, None)
    else:
        data[tweet_id] = {"decision": decision, "at": datetime.now(timezone.utc).isoformat()}
    _write(data)


def marked(decision: str, reviews: dict[str, dict] | None = None) -> set[str]:
    reviews = load_reviews() if reviews is None else reviews
    return {i for i, r in reviews.items() if isinstance(r, dict) and r.get("decision") == decision}
