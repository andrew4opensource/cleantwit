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

from . import __version__, chrome, presets, runs
from .paths import chrome_profile_dir, home_dir, runs_dir
from .scraper import ChromeNotReachable, load_keywords, parse_keywords, run_search, write_csv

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


def resolve_queries(args) -> list[str]:
    queries = list(args.query or [])
    if args.stdin:
        queries += parse_keywords(sys.stdin.read())
    if args.keywords:
        queries += load_keywords(args.keywords)
    elif not queries and Path("keywords.txt").exists():
        queries += load_keywords("keywords.txt")
    return list(dict.fromkeys(queries))


def _raise_interrupt(*_):
    raise KeyboardInterrupt


def cmd_search(args) -> int:
    on_event = emit if args.json else human_printer
    queries = resolve_queries(args)
    if not queries:
        msg = "No queries. Pass --query, --keywords FILE, or create keywords.txt."
        on_event({"type": "error", "message": msg}) if args.json else print(msg)
        return 2

    if not chrome.is_reachable():
        msg = "Chrome is not reachable on port 9222. Run `cleantwit chrome` first."
        on_event({"type": "error", "message": msg}) if args.json else print(msg)
        return 1

    run_path = runs.create_run(queries, args.max_tweets, args.live)
    on_event({"type": "run_start", "run_id": run_path.name, "path": str(run_path)})

    # The web UI stops runs with SIGTERM; treat it like Ctrl+C so partial results are saved.
    signal.signal(signal.SIGTERM, _raise_interrupt)

    rows: list[dict] = []
    status = "done"
    try:
        rows, interrupted = run_search(queries, args.max_tweets, args.live, on_event)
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

    if rows:
        write_csv(str(run_path / runs.RESULTS), rows)
        if args.out:
            write_csv(args.out, rows)
    runs.finish_run(run_path, len(rows), status)
    on_event({"type": "done", "run_id": run_path.name, "total": len(rows), "status": status})
    if not args.json:
        if rows:
            print(f"\nSaved {len(rows)} tweets to {run_path / runs.RESULTS}")
            if args.out:
                print(f"Also wrote {args.out}")
        else:
            print("\nNo tweets collected.")
    return 1 if status == "error" else 0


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


def cmd_doctor(args) -> int:
    report = doctor_report(args.port)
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
    return 0 if report["reachable"] and report["logged_in"] else 1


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
            emit({"meta": asdict(meta), "rows": runs.read_results(path)})
        else:
            print(json.dumps(asdict(meta), indent=2))
            print(path / runs.RESULTS)
        return 0

    metas = runs.list_runs()
    if args.json:
        emit({"runs": [asdict(m) for m in metas]})
    elif not metas:
        print("No runs yet.")
    else:
        for m in metas:
            print(f"{m.id}  {m.status:8}  {m.total:5} tweets  {len(m.queries)} queries")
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
        print("Could not find the web/ folder. Pass --web-dir or set CLEANTWIT_WEB.")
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


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        prog="cleantwit",
        description="Find the tweets you'd regret. Read-only: never posts, likes, or deletes.",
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
    s.set_defaults(func=cmd_search)

    c = sub.add_parser("chrome", help="Launch Chrome with remote debugging and its own profile")
    c.add_argument("--port", type=int, default=chrome.DEBUG_PORT)
    c.set_defaults(func=cmd_chrome)

    d = sub.add_parser("doctor", help="Check Chrome and x.com login")
    d.add_argument("--port", type=int, default=chrome.DEBUG_PORT)
    d.add_argument("--json", action="store_true")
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
