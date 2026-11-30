import json
import random
import sys
from datetime import datetime, timedelta, timezone
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "cli" / "src"))

from cleantwit import runs  # noqa: E402
from cleantwit.scraper import query_terms, write_csv  # noqa: E402
from cleantwit.context import find_matches  # noqa: E402

HANDLE = "demo_user"
TWEETS = [
    "ok who decided mondays should exist, this is so stupid",
    "drunk at 2am writing my manifesto about pineapple pizza. it's a masterpiece",
    "hot take: my boss would not survive one day of my job",
    "pretty sure I'm the only person who hates this song. damn it's bad",
    "calling in sick to finish the new season, don't tell my manager",
    "my ex texted 'u up'. absolutely not",
    "wtf is this weather, I'm moving to the sun",
    "this crypto is going to 100x, mark my words (2021 me was confident)",
    "idiot drivers everywhere today, how do you even get a license",
    "hungover and still made it to class. legend behavior",
    "I will never understand people who reply-all",
    "stfu about the finale, some of us haven't watched it",
    "skip work tomorrow? skip work tomorrow.",
    "the ugly sweater contest was rigged and I will not be taking questions",
    "this is so dumb but I cried at a car commercial",
    "crap, forgot my password again",
]
QUERIES = [
    f"from:{HANDLE} (stupid OR idiot OR dumb OR ugly OR crap OR damn OR wtf OR stfu)",
    f"from:{HANDLE} (drunk OR hungover)",
    f'from:{HANDLE} ("my boss" OR "skip work" OR "calling in sick" OR "my ex")',
]


def fake_rows(count: int) -> list[dict]:
    start = datetime(2015, 3, 1, tzinfo=timezone.utc)
    rows = []
    for i in range(count):
        text = TWEETS[i % len(TWEETS)]
        when = start + timedelta(days=random.randint(0, 3000), minutes=random.randint(0, 1440))
        tweet_id = str(1_000_000_000_000_000_000 + i * 7919)
        query = QUERIES[i % len(QUERIES)]
        rows.append(
            {
                "id": tweet_id,
                "author": HANDLE,
                "created_at": when.strftime("%Y-%m-%dT%H:%M:%S.000Z"),
                "text": text,
                "url": f"https://x.com/{HANDLE}/status/{tweet_id}",
                "matched_keyword": query,
                "kind": ("post", "reply", "quote")[i % 3],
                "matched_terms": ", ".join(find_matches(text, query_terms(query))),
                "safe": "",
            }
        )
    return rows


def main(home: Path, large: int = 0) -> None:
    base = home / "runs"
    random.seed(7)
    if large:
        big = runs.create_run(QUERIES, max_tweets=3000, live=False, base=base)
        write_csv(str(big / runs.RESULTS), fake_rows(large))
        runs.finish_run(big, total=large, status="done")
        print(f"Seeded a {large}-row run in {big}")
    rows = fake_rows(len(TWEETS))
    path = runs.create_run(QUERIES, max_tweets=3000, live=False, base=base)
    write_csv(str(path / runs.RESULTS), rows)
    runs.finish_run(path, total=len(rows), status="done")

    partial = runs.create_run(QUERIES, max_tweets=3000, live=False, base=base)
    runs.checkpoint(partial, rows[:6], QUERIES[:1])
    runs.finish_run(partial, total=6, status="stopped")

    saved = {
        "handle": HANDLE,
        "languages": [],
        "categories": ["en:substances", "en:regret"],
        "extraWords": "crypto",
        "since": "",
        "until": "2022-01-01",
        "custom": "",
        "maxTweets": 3000,
        "live": False,
    }
    (home / "queries.json").write_text(json.dumps(saved, indent=2))
    print(f"Seeded {len(rows)} fake tweets in {path}")


if __name__ == "__main__":
    args = sys.argv[1:]
    large = int(args[args.index("--large") + 1]) if "--large" in args else 0
    home = next((a for a in args if not a.startswith("--") and not a.isdigit()), ".demo-home")
    main(Path(home).resolve(), large)
