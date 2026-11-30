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
