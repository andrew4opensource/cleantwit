import json
import re
from importlib import resources


def _pattern(words: list[str]) -> re.Pattern | None:
    if not words:
        return None
    alternation = "|".join(re.escape(w) for w in sorted(words, key=len, reverse=True))
    return re.compile(rf"(?<!\w)(?:{alternation})(?!\w)", re.IGNORECASE)


def find_matches(text: str, terms: list[str]) -> list[str]:
    found = []
    for term in terms:
        pattern = _pattern([term])
        if pattern and pattern.search(text):
            found.append(term)
    return found


def is_safe(text: str, matched: list[str], safe_phrases: list[str] | tuple[str, ...]) -> bool:
    phrase_pattern = _pattern([p.strip().casefold() for p in safe_phrases if p.strip()])
    if phrase_pattern is None or not matched:
        return False
    spans = [m.span() for m in phrase_pattern.finditer(text)]
    if not spans:
        return False
    for term in matched:
        pattern = _pattern([term])
        for m in pattern.finditer(text):
            if not any(start <= m.start() and m.end() <= end for start, end in spans):
                return False
    return True


def load_safe_phrases(extra: list[str] | tuple[str, ...] = ()) -> list[str]:
    data = json.loads(
        resources.files("cleantwit").joinpath("safe_phrases.json").read_text(encoding="utf-8")
    )
    phrases = [p for group in data["groups"] for p in group["phrases"]]
    return list(dict.fromkeys([*phrases, *(e.strip() for e in extra if e.strip())]))
