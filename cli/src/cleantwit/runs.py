import csv
import json
import os
import re
import shutil
import sys
from dataclasses import asdict, dataclass, field, fields
from datetime import datetime, timezone
from pathlib import Path

from .paths import runs_dir
from .scraper import write_csv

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
    completed_queries: list[str] = field(default_factory=list)
    source: str = "search"
    pid: int | None = None


def pid_alive(pid: int) -> bool:
    if sys.platform == "win32":
        import ctypes

        kernel32 = ctypes.windll.kernel32
        handle = kernel32.OpenProcess(0x1000, False, pid)
        if not handle:
            return False
        code = ctypes.c_ulong()
        ok = kernel32.GetExitCodeProcess(handle, ctypes.byref(code))
        kernel32.CloseHandle(handle)
        return bool(ok) and code.value == 259
    try:
        os.kill(pid, 0)
    except ProcessLookupError:
        return False
    except PermissionError:
        return True
    return True


def new_run_id(now: datetime | None = None) -> str:
    now = now or datetime.now(timezone.utc)
    return now.strftime("%Y%m%d-%H%M%S")


def create_run(
    queries: list[str],
    max_tweets: int,
    live: bool,
    base: Path | None = None,
    source: str = "search",
) -> Path:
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
            source=source,
            pid=os.getpid(),
        ),
    )
    return path


def write_meta(path: Path, meta: RunMeta) -> None:
    (path / META).write_text(json.dumps(asdict(meta), indent=2), encoding="utf-8")


def read_meta(path: Path) -> RunMeta | None:
    try:
        data = json.loads((path / META).read_text(encoding="utf-8"))
        known = {f.name for f in fields(RunMeta)}
        meta = RunMeta(**{k: v for k, v in data.items() if k in known})
    except (OSError, ValueError, TypeError):
        return None
    if meta.status == "running" and meta.pid and not pid_alive(meta.pid):
        meta.status = "stopped"
    return meta


def finish_run(path: Path, total: int, status: str) -> None:
    meta = read_meta(path)
    if meta is None:
        return
    meta.total = total
    meta.status = status
    meta.finished_at = datetime.now(timezone.utc).isoformat()
    write_meta(path, meta)


def checkpoint(path: Path, rows: list[dict], completed: list[str]) -> None:
    write_csv(str(path / RESULTS), rows)
    meta = read_meta(path)
    if meta is None:
        return
    meta.completed_queries = list(completed)
    meta.total = len(rows)
    write_meta(path, meta)


def resumable(meta: RunMeta) -> bool:
    done = set(meta.completed_queries)
    return (
        meta.source == "search"
        and meta.status != "running"
        and meta.total < meta.max_tweets
        and any(q not in done for q in meta.queries)
    )


@dataclass
class ResumePlan:
    meta: RunMeta
    rows: list[dict]
    remaining: list[str]

    @property
    def seen_ids(self) -> set[str]:
        return {r["id"] for r in self.rows}


def plan_resume(path: Path) -> ResumePlan | None:
    meta = read_meta(path)
    if meta is None:
        return None
    done = set(meta.completed_queries)
    remaining = [q for q in meta.queries if q not in done]
    return ResumePlan(meta=meta, rows=read_results(path), remaining=remaining)


def reopen_run(path: Path) -> None:
    meta = read_meta(path)
    if meta is None:
        return
    meta.status = "running"
    meta.finished_at = None
    meta.pid = os.getpid()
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
