from pathlib import Path

import pytest

from cleantwit import chrome
from cleantwit.scraper import EXTRACT_JS, build_row, diagnose_items

FIXTURES = Path(__file__).parent / "fixtures"


@pytest.fixture(scope="module")
def page():
    sync_api = pytest.importorskip("playwright.sync_api")
    binary = chrome.find_chrome()
    if not binary:
        pytest.skip("no Chrome installed")
    with sync_api.sync_playwright() as p:
        try:
            browser = p.chromium.launch(executable_path=binary, headless=True)
        except Exception as e:
            pytest.skip(f"cannot launch Chrome: {e}")
        yield browser.new_page()
        browser.close()


def extract(page, name: str) -> list[dict]:
    page.set_content((FIXTURES / name).read_text(encoding="utf-8"))
    return page.evaluate(EXTRACT_JS)


def test_extract_js_current_markup(page):
    items = extract(page, "search_current.html")
    assert [i["href"] for i in items] == [
        "/someone/status/1111111111111111111",
        "/someone/status/2222222222222222222",
    ]
    assert items[0]["text"] == "well fuck that"
    assert items[1]["text"] == "no language tag on this one"
    assert diagnose_items(items)["ok"]


def test_extract_js_legacy_markup(page):
    (item,) = extract(page, "search_legacy.html")
    row = build_row(item, "q")
    assert row["text"] == "legacy markup tweet"
    assert row["created_at"] == "2020-05-01T10:00:00.000Z"


def test_extract_js_quote_is_one_row(page):
    items = extract(page, "search_quote.html")
    assert len(items) == 1
    assert items[0]["text"].startswith("my own comment")
    assert items[0]["quote"] is True
    assert items[0]["href"] == "/me/status/4444444444444444444"


def test_extract_js_reports_broken_markup(page):
    report = diagnose_items(extract(page, "search_broken.html"))
    assert not report["ok"] and report["broken"] == ["articles"]
