from cleantwit.presets import build_queries, load_presets


def test_presets_load_both_languages():
    langs = {p.language for p in load_presets()}
    assert {"en", "id"} <= langs
    for p in load_presets():
        assert p.categories
        assert all(c.words for c in p.categories)


def test_build_queries_single_chunk():
    assert build_queries("@me", ["a", "b c"]) == ['from:me (a OR "b c")']


def test_build_queries_dedupes_and_adds_dates():
    q = build_queries("me", ["a", "a", " "], since="2020-01-01", until="2021-01-01")
    assert q == ["from:me (a) since:2020-01-01 until:2021-01-01"]


def test_build_queries_without_words():
    assert build_queries("me", []) == ["from:me"]


def test_build_queries_chunks_under_limit():
    words = [f"word{i}" for i in range(200)]
    queries = build_queries("me", words, max_length=120)
    assert len(queries) > 1
    assert all(len(q) <= 120 for q in queries)
    joined = " ".join(queries)
    assert all(w in joined for w in words)
