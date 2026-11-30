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
