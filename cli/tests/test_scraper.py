from cleantwit.scraper import extract_author, extract_tweet_id, parse_keywords, search_url


def test_extract_tweet_id():
    assert extract_tweet_id("/jack/status/20") == "20"
    assert extract_tweet_id("/jack/status/20/photo/1") == "20"
    assert extract_tweet_id("/jack") is None
    assert extract_tweet_id(None) is None


def test_extract_author():
    assert extract_author("/jack/status/20") == "jack"
    assert extract_author("https://x.com/jack/status/20") == ""
    assert extract_author(None) == ""


def test_parse_keywords_skips_comments_and_blanks():
    text = "# comment\n\nfrom:a\n  from:b x  \n#from:c\n"
    assert parse_keywords(text) == ["from:a", "from:b x"]


def test_search_url():
    assert search_url("from:a b", live=False).endswith("q=from%3Aa%20b&src=typed_query")
    assert search_url("x", live=True).endswith("&f=live")


def make_snowflake(dt_ms: int) -> str:
    from cleantwit.scraper import TWITTER_EPOCH_MS

    return str((dt_ms - TWITTER_EPOCH_MS) << 22 | 12345)


def test_snowflake_time_decodes_creation_time():
    from cleantwit.scraper import snowflake_time

    assert snowflake_time(make_snowflake(1711272158000)) == "2024-03-24T09:22:38.000Z"
    assert snowflake_time("not-a-number") == ""


def test_build_row_uses_datetime_then_falls_back_to_id():
    from cleantwit.scraper import build_row

    tweet_id = make_snowflake(1711272158000)
    row = build_row({"href": f"/me/status/{tweet_id}", "text": "a\nb  c", "datetime": ""}, "q")
    assert row == {
        "id": tweet_id,
        "author": "me",
        "created_at": "2024-03-24T09:22:38.000Z",
        "text": "a b c",
        "url": f"https://x.com/me/status/{tweet_id}",
        "matched_keyword": "q",
    }
    item = {"href": "/me/status/5", "text": "", "datetime": "2020-01-01T00:00:00Z"}
    explicit = build_row(item, "q")
    assert explicit["created_at"] == "2020-01-01T00:00:00Z"
    assert build_row({"href": None, "text": "x"}, "q") is None
