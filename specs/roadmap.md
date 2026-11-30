# Roadmap

## Now (v0.1)

- 0001 search CLI with runs, doctor and dedicated Chrome profile
- 0002 local web companion (Setup, Queries, Run, Results)
- 0003 English and Indonesian word-list presets

## Next

- Delete flow: delete selected tweets from a reviewed run, with a dry run, confirmation, rate limiting and an undo-safe log. Needs a spec and an ADR, since it breaks the read-only constraint.
- Resume an interrupted run from the last finished query.
- More preset languages (contributions welcome).
- Import an X data archive (`tweets.js`) as an alternative to live search.

## Later

- Replies and quote tweets as separate filters.
- Likes and retweets cleanup.
- Packaged release on PyPI (`pipx install cleantwit`).
