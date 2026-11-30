import pytest

from cleantwit import kinds
from cleantwit.context import find_matches, is_safe, load_safe_phrases


def test_apply_kind_filters():
    out = kinds.apply_kind_filters(["from:me (a OR b)"], exclude=["replies", "quotes"])
    assert out == ["from:me (a OR b) -filter:replies -filter:quote"]
    again = kinds.apply_kind_filters(out, exclude=["replies"])
    assert again == out


def test_apply_kind_filters_only_and_retweets():
    assert kinds.apply_kind_filters(["x"], only=["quotes"]) == ["x filter:quote"]
    assert kinds.apply_kind_filters(["x"], include=["retweets"]) == ["x include:nativeretweets"]
    assert kinds.apply_kind_filters(["x"], exclude=["retweets"]) == ["x -filter:nativeretweets"]


def test_kind_filter_conflict():
    with pytest.raises(kinds.KindFilterError):
        kinds.apply_kind_filters(["x"], exclude=["replies"], only=["replies"])
    with pytest.raises(kinds.KindFilterError):
        kinds.apply_kind_filters(["x"], only=["replies", "quotes"])
    with pytest.raises(kinds.KindFilterError):
        kinds.apply_kind_filters(["x"], include=["replies"])


def test_parse_operators_roundtrip():
    q = "from:me (a) since:2019-01-01 until:2020-01-01 -filter:replies filter:quote"
    ops = kinds.parse_operators(q)
    assert (ops["since"], ops["until"], ops["handle"]) == ("2019-01-01", "2020-01-01", "me")
    assert ops["exclude"] == {"replies"} and ops["only"] == {"quotes"}


def test_default_kind_for_queries():
    assert kinds.default_kind_for_queries(["x filter:replies"]) == "reply"
    assert kinds.default_kind_for_queries(["x -filter:replies"]) == "post"


def test_is_safe_context():
    phrases = ["not racist", "anti-racist"]
    assert is_safe("that is not racist at all", ["racist"], phrases)
    assert is_safe("Anti-Racist work", ["racist"], phrases)
    assert not is_safe("you are racist", ["racist"], phrases)
    assert not is_safe("anything", ["racist"], [])


def test_matches_outside_safe_phrases():
    phrases = ["not racist"]
    assert not is_safe("not racist but also racist", ["racist"], phrases)
    assert not is_safe("not racist and fuck", ["racist", "fuck"], phrases)


def test_find_matches_whole_words():
    assert find_matches("glass and Fuck", ["ass", "fuck"]) == ["fuck"]


def test_load_safe_phrases_with_extras():
    phrases = load_safe_phrases(["  my phrase  ", ""])
    assert "not racist" in phrases and "my phrase" in phrases
