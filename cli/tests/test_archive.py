import json
import zipfile

import pytest

from cleantwit import archive

TWEETS = [
    {
        "tweet": {
            "id_str": "1000",
            "full_text": "well fuck that",
            "created_at": "Wed Oct 10 20:19:24 +0000 2018",
            "in_reply_to_status_id_str": "5",
        }
    },
    {
        "tweet": {
            "id_str": "2000",
            "full_text": "RT @x: fuck this",
            "created_at": "Thu Oct 11 20:19:24 +0000 2018",
        }
    },
    {
        "tweet": {
            "id_str": "3000",
            "full_text": "nice day &amp; sunny",
            "created_at": "Fri Oct 12 20:19:24 +0000 2018",
        }
    },
    {
        "tweet": {
            "id_str": "4000",
            "full_text": "quoting fuck",
            "created_at": "Sat Oct 13 20:19:24 +0000 2018",
            "is_quote_status": True,
        }
    },
    {
        "tweet": {
            "id_str": "5000",
            "full_text": "that is not racist, fuck off",
            "created_at": "Sun Oct 14 20:19:24 +0000 2018",
        }
    },
]
LIKES = [
    {
        "like": {
            "tweetId": "9000",
            "fullText": "liked fuck",
            "expandedUrl": "https://twitter.com/i/web/status/9000",
        }
    }
]
ACCOUNT = [{"account": {"username": "me"}}]


def js(name, data):
    return f"window.YTD.{name}.part0 = {json.dumps(data)}"


@pytest.fixture
def folder(tmp_path):
    data = tmp_path / "data"
    data.mkdir()
    (data / "tweets.js").write_text(js("tweets", TWEETS))
    (data / "like.js").write_text(js("like", LIKES))
    (data / "account.js").write_text(js("account", ACCOUNT))
    return tmp_path


def test_parse_archive_js():
    items = archive.read_js_array(js("tweets", TWEETS) + ";")
    assert len(items) == 5
    with pytest.raises(archive.ArchiveError):
        archive.read_js_array("hello")
    with pytest.raises(archive.ArchiveError):
        archive.read_js_array("x = [oops]")


def test_parse_archive_date():
    assert (
        archive.parse_archive_date("Wed Oct 10 20:19:24 +0000 2018") == "2018-10-10T20:19:24.000Z"
    )
    assert (
        archive.parse_archive_date("Wed Oct 10 22:19:24 +0200 2018") == "2018-10-10T20:19:24.000Z"
    )
    assert archive.parse_archive_date("nope") == ""


def test_find_archive_files_zip_and_dir(folder, tmp_path_factory):
    names = [n for n, _ in archive.find_archive_files(folder)]
    assert sorted(names) == ["account.js", "like.js", "tweets.js"]

    zpath = tmp_path_factory.mktemp("z") / "archive.zip"
    with zipfile.ZipFile(zpath, "w") as zf:
        zf.writestr("data/tweets-part1.js", js("tweets", TWEETS[:2]))
        zf.writestr("data/tweets-part2.js", js("tweets", TWEETS[2:]))
        zf.writestr("data/direct-messages.js", "ignored")
    loaded = archive.load_archive(zpath)
    assert len(loaded.tweets) == 5

    with pytest.raises(archive.ArchiveError):
        archive.find_archive_files(folder / "missing")


def test_archive_handle_from_account(folder):
    assert archive.load_archive(folder).handle == "me"
    bare = archive.load_archive(folder / "data" / "tweets.js")
    assert bare.handle == "me" and len(bare.tweets) == 5


def test_archive_kind(folder):
    kinds = {t["id"]: t["kind"] for t in archive.load_archive(folder).tweets}
    assert kinds == {
        "1000": "reply",
        "2000": "retweet",
        "3000": "post",
        "4000": "quote",
        "5000": "post",
    }


def test_import_filters_by_terms(folder):
    loaded = archive.load_archive(folder)
    rows = archive.build_import_rows(loaded.tweets, ["from:me (fuck OR shit)"], handle="me")
    assert [r["id"] for r in rows] == ["5000", "4000", "1000"]
    assert rows[0]["matched_keyword"] == "from:me (fuck OR shit)"
    assert rows[0]["url"] == "https://x.com/me/status/5000"
    assert rows[2]["created_at"] == "2018-10-10T20:19:24.000Z"


def test_import_without_queries_keeps_everything(folder):
    loaded = archive.load_archive(folder)
    rows = archive.build_import_rows(loaded.tweets, [], handle="")
    assert len(rows) == 5
    assert rows[0]["url"].startswith("https://x.com/i/web/status/")


def test_import_date_range_and_kind_operators(folder):
    loaded = archive.load_archive(folder)
    q = "from:me fuck since:2018-10-11 until:2018-10-14"
    assert [r["id"] for r in archive.build_import_rows(loaded.tweets, [q])] == ["4000"]
    assert [
        r["id"] for r in archive.build_import_rows(loaded.tweets, ["fuck -filter:replies"])
    ] == ["5000", "4000"]
    assert [
        r["id"] for r in archive.build_import_rows(loaded.tweets, ["fuck filter:nativeretweets"])
    ] == ["2000"]
    assert [
        r["id"] for r in archive.build_import_rows(loaded.tweets, ["fuck include:nativeretweets"])
    ][1] == "4000"


def test_import_safe_context(folder):
    loaded = archive.load_archive(folder)
    phrases = ("not racist",)
    rows = archive.build_import_rows(loaded.tweets, ["racist"], safe_phrases=phrases)
    assert rows == []
    rows = archive.build_import_rows(
        loaded.tweets, ["racist"], safe_phrases=phrases, keep_safe=True
    )
    assert rows[0]["safe"] == "1"


def test_parse_likes(folder):
    (like,) = archive.load_archive(folder).likes
    assert like["kind"] == "like" and like["id"] == "9000"
    rows = archive.build_import_rows([like], ["fuck"])
    assert rows[0]["kind"] == "like"
