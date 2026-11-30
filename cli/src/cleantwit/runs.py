import csv
import json
import re
import shutil
from dataclasses import asdict, dataclass
from datetime import datetime, timezone
from pathlib import Path

from .paths import runs_dir

RESULTS = "results.csv"
QUERIES = "queries.txt"
META = "run.json"


@dataclass
class RunMeta:
    id: str
    started_at: str
    finished_at: str | None
    status: str
    queries: list[str]
    total: int
    max_tweets: int
    live: bool


def new_run_id(now: datetime | None = None) -> str:
    now = now or datetime.now(timezone.utc)
    return now.strftime("%Y%m%d-%H%M%S")


def create_run(queries: list[str], max_tweets: int, live: bool, base: Path | None = None) -> Path:
    base = base or runs_dir()
    base.mkdir(parents=True, exist_ok=True)
    run_id = new_run_id()
    path = base / run_id
    suffix = 1
    while path.exists():
        suffix += 1
        path = base / f"{run_id}-{suffix}"
    path.mkdir()
    (path / QUERIES).write_text("\n".join(queries) + "\n", encoding="utf-8")
    write_meta(
        path,
        RunMeta(
            id=path.name,
            started_at=datetime.now(timezone.utc).isoformat(),
            finished_at=None,
            status="running",
            queries=queries,
            total=0,
            max_tweets=max_tweets,
            live=live,
        ),
    )
    return path


def write_meta(path: Path, meta: RunMeta) -> None:
    (path / META).write_text(json.dumps(asdict(meta), indent=2), encoding="utf-8")


def read_meta(path: Path) -> RunMeta | None:
    try:
        return RunMeta(**json.loads((path / META).read_text(encoding="utf-8")))
    except (OSError, ValueError, TypeError):
        return None


def finish_run(path: Path, total: int, status: str) -> None:
    meta = read_meta(path)
    if meta is None:
        return
    meta.total = total
    meta.status = status
    meta.finished_at = datetime.now(timezone.utc).isoformat()
    write_meta(path, meta)


def list_runs(base: Path | None = None) -> list[RunMeta]:
    base = base or runs_dir()
    if not base.exists():
        return []
    metas = [m for d in base.iterdir() if d.is_dir() and (m := read_meta(d))]
    return sorted(metas, key=lambda m: m.started_at, reverse=True)


def read_results(path: Path) -> list[dict]:
    results = path / RESULTS
    if not results.exists():
        return []
    with results.open(encoding="utf-8", newline="") as f:
        return list(csv.DictReader(f))


RUN_ID = re.compile(r"^[\w-]+$")


class RunInProgress(RuntimeError):
    pass


def delete_run(run_id: str, base: Path | None = None, force: bool = False) -> bool:
    base = base or runs_dir()
    if not RUN_ID.match(run_id):
        raise ValueError(f"Invalid run id: {run_id!r}")
    path = base / run_id
    meta = read_meta(path)
    if meta is None:
        return False
    if meta.status == "running" and not force:
        raise RunInProgress(f"Run {run_id} is still running.")
    shutil.rmtree(path)
    return True


def delete_all_runs(base: Path | None = None, force: bool = False) -> list[str]:
    deleted = []
    for meta in list_runs(base):
        if meta.status == "running" and not force:
            continue
        if delete_run(meta.id, base, force=force):
            deleted.append(meta.id)
    return deleted
