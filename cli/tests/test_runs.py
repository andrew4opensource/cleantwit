from cleantwit import runs
from cleantwit.scraper import write_csv


def test_create_list_finish_read(tmp_path):
    path = runs.create_run(["from:a"], max_tweets=10, live=False, base=tmp_path)
    assert (path / runs.QUERIES).read_text() == "from:a\n"
    assert runs.list_runs(tmp_path)[0].status == "running"

    row = {
        "id": "1",
        "author": "a",
        "created_at": "",
        "text": "hi",
        "url": "",
        "matched_keyword": "q",
    }
    write_csv(str(path / runs.RESULTS), [row])
    runs.finish_run(path, total=1, status="done")

    meta = runs.list_runs(tmp_path)[0]
    assert (meta.status, meta.total) == ("done", 1)
    assert meta.finished_at
    assert runs.read_results(path)[0]["text"] == "hi"


def test_run_ids_do_not_collide(tmp_path):
    a = runs.create_run(["x"], 1, False, base=tmp_path)
    b = runs.create_run(["x"], 1, False, base=tmp_path)
    assert a != b
    assert len(runs.list_runs(tmp_path)) == 2


def test_list_runs_missing_dir(tmp_path):
    assert runs.list_runs(tmp_path / "nope") == []


def test_delete_run_and_all(tmp_path):
    import pytest

    a = runs.create_run(["x"], 1, False, base=tmp_path)
    b = runs.create_run(["x"], 1, False, base=tmp_path)
    c = runs.create_run(["x"], 1, False, base=tmp_path)
    runs.finish_run(a, 0, "done")
    runs.finish_run(b, 0, "stopped")

    with pytest.raises(runs.RunInProgress):
        runs.delete_run(c.name, base=tmp_path)
    with pytest.raises(ValueError):
        runs.delete_run("../etc", base=tmp_path)
    assert runs.delete_run("missing", base=tmp_path) is False

    assert runs.delete_run(a.name, base=tmp_path) is True
    assert not a.exists()
    assert runs.delete_all_runs(base=tmp_path) == [b.name]
    assert [m.id for m in runs.list_runs(tmp_path)] == [c.name]
