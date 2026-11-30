import json

from cleantwit import runs


def row(i):
    return {
        "id": str(i),
        "author": "a",
        "created_at": "",
        "text": "t",
        "url": "",
        "matched_keyword": "q",
    }


def test_checkpoint_writes_after_each_query(tmp_path):
    path = runs.create_run(["a", "b"], 100, False, base=tmp_path)
    runs.checkpoint(path, [row(1)], ["a"])
    meta = runs.read_meta(path)
    assert meta.completed_queries == ["a"] and meta.total == 1
    assert [r["id"] for r in runs.read_results(path)] == ["1"]


def test_resume_plan_skips_completed(tmp_path):
    path = runs.create_run(["a", "b", "c", "d", "e"], 100, False, base=tmp_path)
    runs.checkpoint(path, [row(1), row(2)], ["a", "b", "c"])
    runs.finish_run(path, 2, "stopped")
    plan = runs.plan_resume(path)
    assert plan.remaining == ["d", "e"]
    assert [r["id"] for r in plan.rows] == ["1", "2"]
    assert runs.resumable(plan.meta)


def test_resume_plan_seeds_seen_ids(tmp_path):
    path = runs.create_run(["a", "b"], 100, False, base=tmp_path)
    runs.checkpoint(path, [row(1), row(2)], ["a"])
    assert runs.plan_resume(path).seen_ids == {"1", "2"}


def test_resumable(tmp_path):
    done = runs.create_run(["a"], 100, False, base=tmp_path)
    runs.checkpoint(done, [row(1)], ["a"])
    runs.finish_run(done, 1, "done")
    assert not runs.resumable(runs.read_meta(done))

    capped = runs.create_run(["a", "b"], 1, False, base=tmp_path)
    runs.checkpoint(capped, [row(1)], ["a"])
    runs.finish_run(capped, 1, "done")
    assert not runs.resumable(runs.read_meta(capped))

    archived = runs.create_run(["a", "b"], 100, False, base=tmp_path, source="archive")
    runs.finish_run(archived, 0, "done")
    assert not runs.resumable(runs.read_meta(archived))

    live = runs.create_run(["a", "b"], 100, False, base=tmp_path)
    assert not runs.resumable(runs.read_meta(live))


def test_stale_running_run_becomes_stopped(tmp_path):
    path = runs.create_run(["a", "b"], 100, False, base=tmp_path)
    meta_file = path / runs.META
    data = json.loads(meta_file.read_text())
    data["pid"] = 2**22 + 12345
    meta_file.write_text(json.dumps(data))
    meta = runs.read_meta(path)
    assert meta.status == "stopped"
    assert runs.resumable(meta)


def test_old_run_json_loads(tmp_path):
    path = tmp_path / "20200101-000000"
    path.mkdir()
    old = {
        "id": path.name,
        "started_at": "2020-01-01T00:00:00+00:00",
        "finished_at": "2020-01-01T00:01:00+00:00",
        "status": "done",
        "queries": ["a"],
        "total": 3,
        "max_tweets": 10,
        "live": False,
        "future_field": 1,
    }
    (path / runs.META).write_text(json.dumps(old))
    meta = runs.read_meta(path)
    assert meta.completed_queries == [] and meta.source == "search" and meta.pid is None


def test_reopen_run_marks_running(tmp_path):
    path = runs.create_run(["a", "b"], 100, False, base=tmp_path)
    runs.finish_run(path, 0, "stopped")
    runs.reopen_run(path)
    meta = runs.read_meta(path)
    assert meta.status == "running" and meta.finished_at is None
