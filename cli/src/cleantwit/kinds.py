import re

KINDS = ("replies", "quotes", "retweets")

_OPERATORS = {
    "replies": "filter:replies",
    "quotes": "filter:quote",
    "retweets": "filter:nativeretweets",
}
_INCLUDE_RETWEETS = "include:nativeretweets"


class KindFilterError(ValueError):
    pass


def _has(query: str, operator: str) -> bool:
    return re.search(rf"(?<![\w:]){re.escape(operator)}(?!\w)", query, re.IGNORECASE) is not None


def validate(exclude=(), only=(), include=()) -> None:
    only = list(only)
    if len(set(only)) > 1:
        raise KindFilterError(
            "Pick one --only kind: X applies filters together, so two match nothing."
        )
    clash = set(exclude) & (set(only) | set(include))
    if clash:
        raise KindFilterError(f"Cannot both exclude and include: {', '.join(sorted(clash))}.")
    if include and set(include) - {"retweets"}:
        raise KindFilterError(
            "--include only supports retweets; replies and quotes are on by default."
        )


def apply_kind_filters(queries: list[str], exclude=(), only=(), include=()) -> list[str]:
    validate(exclude, only, include)
    additions: list[str] = []
    for kind in only:
        additions.append(_OPERATORS[kind])
    for kind in exclude:
        additions.append(f"-{_OPERATORS[kind]}")
    if "retweets" in include:
        additions.append(_INCLUDE_RETWEETS)

    result = []
    for query in queries:
        extra = [op for op in additions if not _has(query, op)]
        result.append(" ".join([query, *extra]) if extra else query)
    return result


def default_kind(only=()) -> str:
    return {"replies": "reply", "quotes": "quote", "retweets": "retweet"}.get(
        next(iter(only), ""), "post"
    )


def parse_operators(query: str) -> dict:
    since = re.search(r"(?<!\w)since:(\d{4}-\d{2}-\d{2})", query)
    until = re.search(r"(?<!\w)until:(\d{4}-\d{2}-\d{2})", query)
    handle = re.search(r"(?<!\w)from:@?(\w+)", query)
    exclude = {k for k, op in _OPERATORS.items() if re.search(rf"(?<!\w)-{re.escape(op)}", query)}
    only = {
        k
        for k, op in _OPERATORS.items()
        if re.search(rf"(?<![\w-]){re.escape(op)}(?!\w)", query) and k not in exclude
    }
    return {
        "since": since.group(1) if since else None,
        "until": until.group(1) if until else None,
        "handle": handle.group(1) if handle else None,
        "exclude": exclude,
        "only": only,
        "include_retweets": _has(query, _INCLUDE_RETWEETS),
    }


def default_kind_for_queries(queries: list[str]) -> str:
    for query in queries:
        only = parse_operators(query)["only"]
        if only:
            return default_kind(sorted(only))
    return "post"
