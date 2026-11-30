from cleantwit import deleter, reviews


def rows():
    return [
        {"id": str(i), "url": f"https://x.com/me/status/{i}", "text": f"t{i}"} for i in range(1, 6)
    ]


def test_plan_is_dry_run_and_only_marked():
    plan = deleter.plan_delete(rows(), {"2", "4"}, set())
    assert [t.id for t in plan] == ["2", "4"]
    assert deleter.plan_delete(rows(), set(), set()) == []


def test_plan_skips_already_deleted():
    plan = deleter.plan_delete(rows(), {"2", "4"}, {"2"})
    assert [t.id for t in plan] == ["4"]


def test_plan_limit():
    assert len(deleter.plan_delete(rows(), {"1", "2", "3"}, set(), limit=2)) == 2


def test_confirmation_phrase():
    assert deleter.confirmation_phrase(3) == "delete 3"
    assert deleter.is_confirmed("  delete 3 ", 3)
    assert not deleter.is_confirmed("delete 4", 3)
    assert not deleter.is_confirmed("yes", 3)
    assert not deleter.is_confirmed("Delete 3", 3)


def test_log_appends(tmp_path):
    log = deleter.DeleteLog(tmp_path / "log.ndjson")
    plan = deleter.plan_delete(rows(), {"1", "2"}, set())
    events = []
    summary = deleter.run_deletions(
        plan,
        lambda t: "deleted" if t.id == "1" else "no_delete_option",
        log,
        events.append,
        pause=lambda: None,
        run_id="r",
    )
    entries = log.entries()
    assert [(e["id"], e["result"], e["text"]) for e in entries] == [
        ("1", "deleted", "t1"),
        ("2", "no_delete_option", "t2"),
    ]
    assert summary["counts"] == {"deleted": 1, "no_delete_option": 1}
    assert log.deleted_ids() == {"1"}
    assert [e["type"] for e in events].count("delete_progress") == 2


def test_failure_streak_aborts(tmp_path):
    log = deleter.DeleteLog(tmp_path / "log.ndjson")
    plan = deleter.plan_delete(rows(), {"1", "2", "3", "4", "5"}, set())
    events = []
    pauses = []

    def boom(_target):
        raise RuntimeError("x changed")

    summary = deleter.run_deletions(plan, boom, log, events.append, pause=lambda: pauses.append(1))
    assert summary["aborted"] and len(log.entries()) == 3
    assert any(e["type"] == "delete_aborted" for e in events)
    assert len(pauses) == 2


def test_failure_streak_resets_on_success(tmp_path):
    log = deleter.DeleteLog(tmp_path / "log.ndjson")
    plan = deleter.plan_delete(rows(), {"1", "2", "3", "4", "5"}, set())
    results = iter(["failed", "failed", "deleted", "failed", "failed"])
    summary = deleter.run_deletions(
        plan, lambda t: next(results), log, lambda e: None, pause=lambda: None
    )
    assert not summary["aborted"] and len(log.entries()) == 5


def test_reviews_roundtrip(monkeypatch, tmp_path):
    monkeypatch.setenv("CLEANTWIT_HOME", str(tmp_path))
    reviews.mark("10", "remove")
    reviews.mark("11", "keep")
    assert reviews.marked("remove") == {"10"}
    reviews.mark("10", None)
    assert reviews.marked("remove") == set()
    assert reviews.load_reviews()["11"]["decision"] == "keep"


def test_reviews_corrupt_file(monkeypatch, tmp_path):
    monkeypatch.setenv("CLEANTWIT_HOME", str(tmp_path))
    (tmp_path / "reviews.json").write_text("{not json")
    assert reviews.load_reviews() == {}
    assert (tmp_path / "reviews.json").read_text() == "{not json"
    reviews.mark("1", "remove")
    assert (tmp_path / "reviews.json.bak").read_text() == "{not json"
    assert reviews.marked("remove") == {"1"}


def test_reviews_reject_bad_decision(monkeypatch, tmp_path):
    import pytest

    monkeypatch.setenv("CLEANTWIT_HOME", str(tmp_path))
    with pytest.raises(ValueError):
        reviews.mark("1", "delete")


def test_cmd_delete_explicit_ids_override_marks(monkeypatch, tmp_path, capsys):
    import argparse
    import json

    from cleantwit import runs
    from cleantwit.__main__ import cmd_delete
    from cleantwit.scraper import write_csv

    monkeypatch.setenv("CLEANTWIT_HOME", str(tmp_path))
    path = runs.create_run(["q"], 10, False)
    write_csv(
        str(path / runs.RESULTS),
        [dict(r, author="me", created_at="", matched_keyword="q") for r in rows()],
    )
    reviews.mark("1", "remove")
    args = argparse.Namespace(
        run_id=path.name, id=["3", "4"], execute=False, yes=False, limit=None, json=True
    )
    assert cmd_delete(args) == 0
    plan = json.loads(capsys.readouterr().out.splitlines()[0])
    assert [t["id"] for t in plan["targets"]] == ["3", "4"]
    args.id = ["x"]
    assert cmd_delete(args) == 2
