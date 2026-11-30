import argparse
import json
import os
import shutil
import signal
import subprocess
import sys
import time
import webbrowser
from dataclasses import asdict
from pathlib import Path

from . import __version__, archive, chrome, deleter, kinds, presets, reviews, runs
from .context import load_safe_phrases
from .paths import chrome_profile_dir, home_dir, runs_dir
from .scraper import (
    ChromeNotReachable,
    SearchOptions,
    check_selectors,
    load_keywords,
    parse_keywords,
    run_search,
    write_csv,
)

DEFAULT_UI_PORT = 4177


def emit(event: dict) -> None:
    print(json.dumps(event, ensure_ascii=False), flush=True)


def human_printer(event: dict) -> None:
    kind = event["type"]
    if kind == "query_start":
        print(f"\n[{event['index'] + 1}/{event['count']}] {event['keyword']}")
    elif kind == "progress":
        print(f"  {event['found']} found, {event['total']} total", end="\r", flush=True)
    elif kind == "query_done":
        print(f"  {event['found']} found, {event['total']} total")
    elif kind == "interrupted":
        print(f"\nInterrupted. Saving {event['total']} tweets collected so far.")


def resolve_queries(args, default_file: bool = True) -> list[str]:
    queries = list(args.query or [])
    if args.stdin:
        queries += parse_keywords(sys.stdin.read())
    if args.keywords:
        queries += load_keywords(args.keywords)
    elif default_file and not queries and Path("keywords.txt").exists():
        queries += load_keywords("keywords.txt")
    return list(dict.fromkeys(queries))


def fail(on_event, message: str, as_json: bool, code: int) -> int:
    if as_json:
        on_event({"type": "error", "message": message})
    else:
        print(message, file=sys.stderr)
    return code


def run_dict(meta: runs.RunMeta) -> dict:
    return {**asdict(meta), "resumable": runs.resumable(meta)}


def _raise_interrupt(*_):
    raise KeyboardInterrupt


def cmd_search(args) -> int:
    on_event = emit if args.json else human_printer
    try:
        kinds.validate(args.exclude, args.only, args.include)
    except kinds.KindFilterError as e:
        return fail(on_event, str(e), args.json, 2)

    plan = None
    if args.resume:
        if not runs.RUN_ID.match(args.resume):
            return fail(on_event, f"Invalid run id: {args.resume!r}", args.json, 2)
        run_path = runs_dir() / args.resume
        plan = runs.plan_resume(run_path)
        if plan is None:
            return fail(on_event, f"No run {args.resume}", args.json, 1)
        if not runs.resumable(plan.meta):
            return fail(on_event, f"Nothing to resume in run {args.resume}.", args.json, 1)
        queries, max_tweets, live = plan.meta.queries, plan.meta.max_tweets, plan.meta.live
    else:
        queries = resolve_queries(args)
        max_tweets, live = args.max_tweets, args.live
        if not queries:
            msg = "No queries. Pass --query, --keywords FILE, or create keywords.txt."
            return fail(on_event, msg, args.json, 2)
        queries = kinds.apply_kind_filters(queries, args.exclude, args.only, args.include)

    if not chrome.is_reachable():
        msg = "Chrome is not reachable on port 9222. Run `cleantwit chrome` first."
        return fail(on_event, msg, args.json, 1)

    if plan:
        runs.reopen_run(run_path)
        rows = list(plan.rows)
        completed = list(plan.meta.completed_queries)
        on_event(
            {
                "type": "run_start",
                "run_id": run_path.name,
                "path": str(run_path),
                "resumed": True,
                "skipped": len(completed),
                "total": len(rows),
                "count": len(queries),
            }
        )
    else:
        run_path = runs.create_run(queries, max_tweets, live)
        rows, completed = [], []
        on_event({"type": "run_start", "run_id": run_path.name, "path": str(run_path)})

    options = SearchOptions(
        max_tweets=max_tweets,
        live=live,
        safe_phrases=tuple(load_safe_phrases(args.safe_phrase or [])),
        keep_safe=args.keep_safe,
        default_kind=kinds.default_kind_for_queries(queries),
    )

    # The web UI stops runs with SIGTERM; treat it like Ctrl+C so partial results are saved.
    signal.signal(signal.SIGTERM, _raise_interrupt)

    status = "done"
    try:
        rows, interrupted = run_search(
            queries,
            options,
            on_event,
            rows=rows,
            completed=completed,
            on_checkpoint=lambda r, c: runs.checkpoint(run_path, r, c),
        )
        if interrupted:
            status = "stopped"
    except ChromeNotReachable as e:
        status = "error"
        on_event(
            {
                "type": "error",
                "message": "Chrome is not reachable on port 9222. Run `cleantwit chrome` first.",
                "detail": str(e),
            }
        )
    except KeyboardInterrupt:
        status = "stopped"

    runs.checkpoint(run_path, rows, completed)
    if rows and args.out:
        write_csv(args.out, rows)
    runs.finish_run(run_path, len(rows), status)
    on_event({"type": "done", "run_id": run_path.name, "total": len(rows), "status": status})
    if not args.json:
        if rows:
            print(f"\nSaved {len(rows)} tweets to {run_path / runs.RESULTS}")
            if args.out:
                print(f"Also wrote {args.out}")
            if status != "done":
                print(f"Continue later with: cleantwit search --resume {run_path.name}")
        else:
            print("\nNo tweets collected.")
    return 1 if status == "error" else 0


def cmd_import(args) -> int:
    on_event = emit if args.json else human_printer
    queries = resolve_queries(args, default_file=False)
    try:
        kinds.validate(args.exclude, args.only, args.include)
        if (args.exclude or args.only or args.include) and not queries:
            raise kinds.KindFilterError("Kind filters need at least one --query.")
        queries = kinds.apply_kind_filters(queries, args.exclude, args.only, args.include)
        loaded = archive.load_archive(Path(args.path))
    except (kinds.KindFilterError, archive.ArchiveError) as e:
        return fail(on_event, str(e), args.json, 2 if isinstance(e, kinds.KindFilterError) else 1)

    items = loaded.likes if args.likes else loaded.tweets
    if not items:
        what = "likes" if args.likes else "tweets"
        return fail(on_event, f"The archive has no {what}.", args.json, 1)
    handle = (args.handle or loaded.handle).lstrip("@")
    rows = archive.build_import_rows(
        items,
        queries,
        handle=handle,
        since=args.since,
        until=args.until,
        safe_phrases=tuple(load_safe_phrases(args.safe_phrase or [])),
        keep_safe=args.keep_safe,
    )
    run_path = runs.create_run(queries, len(rows), False, source="archive")
    on_event({"type": "run_start", "run_id": run_path.name, "path": str(run_path)})
    noun = "likes" if args.likes else "tweets"
    on_event({"type": "log", "message": f"Read {len(items)} {noun}; {len(rows)} match."})
    runs.checkpoint(run_path, rows, queries)
    runs.finish_run(run_path, len(rows), "done")
    on_event({"type": "done", "run_id": run_path.name, "total": len(rows), "status": "done"})
    if not args.json:
        print(f"\nSaved {len(rows)} of {len(items)} {noun} to {run_path / runs.RESULTS}")
        if not handle:
            print("The archive has no account.js, so links use x.com/i/web/status/ID.")
    return 0


def cmd_review(args) -> int:
    for mark in args.mark or []:
        tweet_id, _, decision = mark.partition(":")
        try:
            if not tweet_id.isdigit():
                raise ValueError(f"Bad tweet id {tweet_id!r}; use ID:keep or ID:remove.")
            reviews.mark(tweet_id, decision)
        except ValueError as e:
            print(e, file=sys.stderr)
            return 2
    for tweet_id in args.clear or []:
        reviews.mark(tweet_id, None)

    decisions = reviews.load_reviews()
    if args.run_id:
        ids = {r["id"] for r in runs.read_results(runs_dir() / args.run_id)}
        decisions = {i: d for i, d in decisions.items() if i in ids}
    if args.json:
        emit({"reviews": decisions})
        return 0
    if not decisions:
        print("No decisions yet.")
    for tweet_id, entry in decisions.items():
        print(f"{tweet_id}  {entry.get('decision')}")
    return 0


def cmd_delete(args) -> int:
    on_event = emit if args.json else human_printer_delete
    if not runs.RUN_ID.match(args.run_id):
        return fail(on_event, f"Invalid run id: {args.run_id!r}", args.json, 2)
    path = runs_dir() / args.run_id
    meta = runs.read_meta(path)
    if meta is None:
        return fail(on_event, f"No run {args.run_id}", args.json, 1)

    log = deleter.DeleteLog()
    if args.id and not all(i.isdigit() for i in args.id):
        return fail(on_event, "--id takes numeric tweet ids.", args.json, 2)
    removed = set(args.id) if args.id else reviews.marked("remove")
    limit = args.limit or deleter.DEFAULT_LIMIT
    rows = runs.read_results(path)
    done_ids = log.deleted_ids()
    pending = deleter.plan_delete(rows, removed, done_ids)
    plan = pending[:limit]
    on_event(
        {
            "type": "delete_plan",
            "run_id": args.run_id,
            "count": len(plan),
            "pending": len(pending),
            "limit": limit,
            "targets": [{"id": t.id, "url": t.url, "text": t.text} for t in plan],
        }
    )
    if not args.execute:
        if not args.json:
            print("Dry run: nothing was deleted. Add --execute to delete these tweets.")
        return 0
    if not plan:
        if not args.json:
            print("Nothing to delete. Mark tweets as remove in the review first.")
        on_event({"type": "delete_done", "counts": {}, "aborted": False})
        return 0
    if not chrome.is_reachable():
        msg = "Chrome is not reachable on port 9222. Run `cleantwit chrome` first."
        return fail(on_event, msg, args.json, 1)

    if not args.yes:
        if args.json:
            return fail(on_event, "--yes is required with --json.", True, 2)
        phrase = deleter.confirmation_phrase(len(plan))
        print(
            f"\nThis permanently deletes {len(plan)} tweets from your account. It cannot be undone."
        )
        print(f"The tweet text is saved in {log.path}.")
        if not deleter.is_confirmed(input(f"Type '{phrase}' to continue: "), len(plan)):
            print("Cancelled. Nothing was deleted.")
            return 1

    signal.signal(signal.SIGTERM, _raise_interrupt)
    summary = {"counts": {}, "aborted": False}
    try:
        summary = deleter.execute(plan, log, on_event, run_id=args.run_id)
    except ChromeNotReachable as e:
        return fail(on_event, f"Chrome is not reachable: {e}", args.json, 1)
    except KeyboardInterrupt:
        on_event({"type": "interrupted", "total": 0})
    on_event({"type": "delete_done", **summary})
    return 1 if summary["aborted"] else 0


def human_printer_delete(event: dict) -> None:
    kind = event["type"]
    if kind == "delete_plan":
        print(f"{event['count']} tweets marked remove (of {event['pending']} pending):\n")
        for t in event["targets"]:
            print(f"  {t['id']}  {t['text'][:90]}")
        print()
    elif kind == "delete_progress":
        print(f"  [{event['index'] + 1}/{event['count']}] {event['id']}  {event['result']}")
    elif kind == "delete_aborted":
        print(f"\nStopped: {event['reason']}")
    elif kind == "delete_done":
        print(f"\nDone. {event['counts']}")
    elif kind == "interrupted":
        print("\nInterrupted. Every attempt so far is in the delete log.")


def cmd_chrome(args) -> int:
    if chrome.is_reachable(args.port):
        if chrome.open_window(args.port):
            print(f"Chrome is already running on port {args.port}; opened a new x.com tab.")
            return 0
        print(f"Chrome is listening on port {args.port} but didn't open a tab. Quit it and retry.")
        return 1
    try:
        chrome.launch(args.port)
    except FileNotFoundError as e:
        print(e)
        return 1
    for _ in range(30):
        if chrome.is_reachable(args.port):
            print(f"Chrome started on port {args.port}, profile {chrome_profile_dir()}")
            print("Log into x.com in that window once; the session is remembered.")
            return 0
        time.sleep(0.5)
    print("Chrome started but the debug port didn't open. Close other Chrome windows and retry.")
    return 1


def doctor_report(port: int) -> dict:
    binary = chrome.find_chrome()
    reachable = chrome.is_reachable(port)
    windows = chrome.page_count(port) if reachable else None
    logged_in = None
    error = None
    if reachable:
        try:
            logged_in = chrome.is_logged_in(port)
        except Exception as e:
            if windows != 0:
                error = str(e)
    return {
        "version": __version__,
        "chrome_path": binary,
        "chrome_found": binary is not None,
        "debug_port": port,
        "reachable": reachable,
        "windows": windows,
        "logged_in": logged_in,
        "runs_dir": str(runs_dir()),
        "error": error,
    }


def selector_report(report: dict) -> dict | None:
    if not (report["reachable"] and report["logged_in"]):
        return None
    try:
        return check_selectors()
    except ChromeNotReachable as e:
        return {"ok": False, "articles": 0, "broken": ["chrome"], "detail": str(e)}


def cmd_doctor(args) -> int:
    report = doctor_report(args.port)
    selectors = selector_report(report) if args.selectors else None
    if args.selectors:
        report["selectors"] = selectors
    if args.json:
        emit(report)
    else:
        mark = {True: "ok", False: "missing", None: "unknown"}
        print(f"Chrome installed   {mark[report['chrome_found']]}  {report['chrome_path'] or ''}")
        print(f"Debug port {args.port}    {mark[report['reachable']]}")
        print(f"Logged into x.com  {mark[report['logged_in']]}")
        if not report["reachable"]:
            print("\nRun `cleantwit chrome` to start Chrome with remote debugging.")
        elif report["windows"] == 0:
            print("\nChrome is running with no open tabs. Run `cleantwit chrome` to open one.")
        elif not report["logged_in"]:
            print("\nLog into x.com in the cleantwit Chrome window.")
        if args.selectors:
            if selectors is None:
                print("Scraper selectors  unknown  (Chrome must be running and logged in)")
            elif selectors["ok"]:
                print(f"Scraper selectors  ok  ({selectors['articles']} tweets read)")
            else:
                broken = ", ".join(selectors["broken"])
                print(f"Scraper selectors  BROKEN: {broken}")
                print("X changed its markup. Update EXTRACT_JS in cli/src/cleantwit/scraper.py.")
    healthy = report["reachable"] and report["logged_in"]
    if args.selectors and not (selectors and selectors["ok"]):
        return 1
    return 0 if healthy else 1


def cmd_runs(args) -> int:
    if args.delete_all:
        deleted = runs.delete_all_runs(force=args.force)
        emit({"deleted": deleted}) if args.json else print(f"Deleted {len(deleted)} runs.")
        return 0
    if args.delete:
        if not args.run_id:
            print("Pass the run id to delete, or --delete-all.", file=sys.stderr)
            return 2
        try:
            ok = runs.delete_run(args.run_id, force=args.force)
        except (ValueError, runs.RunInProgress) as e:
            emit({"error": str(e)}) if args.json else print(e, file=sys.stderr)
            return 1
        if args.json:
            emit({"deleted": [args.run_id] if ok else []})
        else:
            print(f"Deleted run {args.run_id}." if ok else f"No run {args.run_id}")
        return 0 if ok else 1
    if args.run_id:
        path = runs_dir() / args.run_id
        meta = runs.read_meta(path)
        if meta is None:
            print(f"No run {args.run_id}", file=sys.stderr)
            return 1
        if args.json:
            emit(
                {
                    "meta": run_dict(meta),
                    "rows": runs.read_results(path),
                    "deleted": sorted(deleter.DeleteLog().deleted_ids()),
                }
            )
        else:
            print(json.dumps(asdict(meta), indent=2))
            print(path / runs.RESULTS)
        return 0

    metas = runs.list_runs()
    if args.json:
        emit({"runs": [run_dict(m) for m in metas]})
    elif not metas:
        print("No runs yet.")
    else:
        for m in metas:
            hint = "  (resumable)" if runs.resumable(m) else ""
            print(f"{m.id}  {m.status:8}  {m.total:5} tweets  {len(m.queries)} queries{hint}")
    return 0


def cmd_presets(args) -> int:
    data = presets.presets_as_dict()
    if args.json:
        emit({"presets": data})
        return 0
    if args.handle:
        words = [
            w
            for p in data
            if not args.language or p["language"] in args.language
            for c in p["categories"]
            if not args.category or c["id"] in args.category
            for w in c["words"]
        ]
        for q in presets.build_queries(args.handle, words, args.since, args.until):
            print(q)
        return 0
    for p in data:
        print(f"{p['language']}  {p['label']}")
        for c in p["categories"]:
            print(f"    {c['id']:12} {len(c['words']):3} words  {c['label']}")
    return 0


def find_web_dir(explicit: str | None) -> Path | None:
    candidates = [explicit, os.environ.get("CLEANTWIT_WEB")]
    candidates.append(str(Path(__file__).resolve().parents[3] / "web"))
    for c in candidates:
        if c and (Path(c) / "package.json").exists():
            return Path(c)
    return None


def cmd_ui(args) -> int:
    web = find_web_dir(args.web_dir)
    if web is None:
        print("The web UI isn't bundled with the pip package yet. To use it:")
        print("  clone the cleantwit repository (see the README for the URL)")
        print("  then run ./install.sh   (Windows: .\\install.ps1)")
        print("or pass --web-dir / set CLEANTWIT_WEB to an existing web/ folder.")
        return 1
    node = shutil.which("node")
    if not node:
        print("Node.js is required for the web UI. Install Node 20+ and rerun ./install.sh.")
        return 1
    next_bin = web / "node_modules" / "next" / "dist" / "bin" / "next"
    if not next_bin.exists():
        print(f"Web dependencies missing. Run: pnpm -C {web} install")
        return 1

    env = {
        **os.environ,
        "CLEANTWIT_PYTHON": sys.executable,
        "CLEANTWIT_HOME": str(home_dir()),
    }
    mode = "dev" if args.dev else "start"
    if mode == "start" and not (web / ".next" / "BUILD_ID").exists():
        print("Building the web UI (first run only)...")
        build = subprocess.run([node, str(next_bin), "build"], cwd=web, env=env)
        if build.returncode != 0:
            return build.returncode

    url = f"http://127.0.0.1:{args.port}"
    print(f"cleantwit UI on {url}  (Ctrl+C to stop)")
    proc = subprocess.Popen(
        [node, str(next_bin), mode, "-H", "127.0.0.1", "-p", str(args.port)], cwd=web, env=env
    )
    if not args.no_open:
        time.sleep(2)
        webbrowser.open(url)
    try:
        return proc.wait()
    except KeyboardInterrupt:
        proc.terminate()
        return 0


def add_filter_args(parser: argparse.ArgumentParser) -> None:
    parser.add_argument("--exclude", action="append", choices=kinds.KINDS, default=[])
    parser.add_argument("--only", action="append", choices=kinds.KINDS, default=[])
    parser.add_argument("--include", action="append", choices=["retweets"], default=[])
    parser.add_argument("--safe-phrase", action="append", help="Extra benign phrase (repeatable)")
    parser.add_argument(
        "--keep-safe", action="store_true", help="Keep tweets whose match is in a safe phrase"
    )


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        prog="cleantwit",
        description="Find the tweets you'd regret. Read-only unless you run `delete --execute`.",
    )
    parser.add_argument("--version", action="version", version=f"cleantwit {__version__}")
    sub = parser.add_subparsers(dest="command", required=True)

    s = sub.add_parser("search", help="Run X searches and save matching tweets")
    s.add_argument("--query", "-q", action="append", help="Search query (repeatable)")
    s.add_argument("--keywords", "-k", help="File with one query per line")
    s.add_argument("--stdin", action="store_true", help="Read queries from stdin")
    s.add_argument("--out", "-o", help="Also write results to this CSV path")
    s.add_argument("--max-tweets", type=int, default=3000)
    s.add_argument("--live", action="store_true", help="Use the Latest tab instead of Top")
    s.add_argument("--json", action="store_true", help="Emit NDJSON progress events")
    s.add_argument("--resume", metavar="RUN_ID", help="Continue an interrupted run")
    add_filter_args(s)
    s.set_defaults(func=cmd_search)

    i = sub.add_parser("import", help="Import an X data archive (zip, folder or tweets.js)")
    i.add_argument("path", help="Archive .zip, extracted folder, or tweets.js / like.js")
    i.add_argument("--query", "-q", action="append", help="Filter query (repeatable)")
    i.add_argument("--keywords", "-k", help="File with one query per line")
    i.add_argument("--stdin", action="store_true", help="Read queries from stdin")
    i.add_argument("--handle", help="Your handle, if the archive has no account.js")
    i.add_argument("--since", help="YYYY-MM-DD")
    i.add_argument("--until", help="YYYY-MM-DD")
    i.add_argument("--likes", action="store_true", help="Import like.js instead of tweets")
    i.add_argument("--json", action="store_true")
    add_filter_args(i)
    i.set_defaults(func=cmd_import)

    rv = sub.add_parser("review", help="Show or set keep/remove decisions")
    rv.add_argument("run_id", nargs="?")
    rv.add_argument("--mark", action="append", metavar="ID:DECISION", help="keep or remove")
    rv.add_argument("--clear", action="append", metavar="ID", help="Forget a decision")
    rv.add_argument("--json", action="store_true")
    rv.set_defaults(func=cmd_review)

    dl = sub.add_parser("delete", help="Delete the tweets marked remove in a run (dry run first)")
    dl.add_argument("run_id")
    dl.add_argument(
        "--id",
        action="append",
        metavar="TWEET_ID",
        help="Delete these tweets instead of the ones marked remove (repeatable)",
    )
    dl.add_argument("--execute", action="store_true", help="Actually delete; default is a dry run")
    dl.add_argument("--yes", action="store_true", help="Skip the typed confirmation")
    dl.add_argument("--limit", type=int, help=f"Max deletions (default {deleter.DEFAULT_LIMIT})")
    dl.add_argument("--json", action="store_true")
    dl.set_defaults(func=cmd_delete)

    c = sub.add_parser("chrome", help="Launch Chrome with remote debugging and its own profile")
    c.add_argument("--port", type=int, default=chrome.DEBUG_PORT)
    c.set_defaults(func=cmd_chrome)

    d = sub.add_parser("doctor", help="Check Chrome and x.com login")
    d.add_argument("--port", type=int, default=chrome.DEBUG_PORT)
    d.add_argument("--json", action="store_true")
    d.add_argument(
        "--selectors", action="store_true", help="Also check the scraper against a live search"
    )
    d.set_defaults(func=cmd_doctor)

    r = sub.add_parser("runs", help="List past runs, or show one")
    r.add_argument("run_id", nargs="?")
    r.add_argument("--delete", action="store_true", help="Delete this run and its files")
    r.add_argument("--delete-all", action="store_true", help="Delete every finished run")
    r.add_argument("--force", action="store_true", help="Also delete runs marked running")
    r.add_argument("--json", action="store_true")
    r.set_defaults(func=cmd_runs)

    p = sub.add_parser("presets", help="List word-list presets, or build queries from them")
    p.add_argument("--handle", help="Build queries for this handle")
    p.add_argument("--language", action="append", help="Preset language (en, id)")
    p.add_argument("--category", action="append", help="Category id")
    p.add_argument("--since", help="YYYY-MM-DD")
    p.add_argument("--until", help="YYYY-MM-DD")
    p.add_argument("--json", action="store_true")
    p.set_defaults(func=cmd_presets)

    u = sub.add_parser("ui", help="Start the local web UI")
    u.add_argument("--port", type=int, default=DEFAULT_UI_PORT)
    u.add_argument("--web-dir")
    u.add_argument("--dev", action="store_true", help="Run next dev instead of next start")
    u.add_argument("--no-open", action="store_true")
    u.set_defaults(func=cmd_ui)
    return parser


def main(argv: list[str] | None = None) -> int:
    args = build_parser().parse_args(argv)
    return args.func(args) or 0


if __name__ == "__main__":
    sys.exit(main())
