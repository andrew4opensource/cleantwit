import json
from dataclasses import dataclass
from importlib import resources

MAX_QUERY_LENGTH = 450


@dataclass(frozen=True)
class Category:
    id: str
    label: str
    words: list[str]


@dataclass(frozen=True)
class Preset:
    language: str
    label: str
    categories: list[Category]


def load_presets() -> list[Preset]:
    presets = []
    for entry in sorted(resources.files("cleantwit.wordlists").iterdir(), key=lambda e: e.name):
        if not entry.name.endswith(".json"):
            continue
        data = json.loads(entry.read_text(encoding="utf-8"))
        presets.append(
            Preset(
                language=data["language"],
                label=data["label"],
                categories=[Category(**c) for c in data["categories"]],
            )
        )
    return presets


def presets_as_dict() -> list[dict]:
    return [
        {
            "language": p.language,
            "label": p.label,
            "categories": [{"id": c.id, "label": c.label, "words": c.words} for c in p.categories],
        }
        for p in load_presets()
    ]


def quote_term(word: str) -> str:
    return f'"{word}"' if " " in word else word


def build_queries(
    handle: str,
    words: list[str],
    since: str | None = None,
    until: str | None = None,
    max_length: int = MAX_QUERY_LENGTH,
) -> list[str]:
    handle = handle.lstrip("@").strip()
    prefix = f"from:{handle}"
    suffix = "".join(f" {k}:{v}" for k, v in (("since", since), ("until", until)) if v)

    unique = list(dict.fromkeys(w.strip() for w in words if w.strip()))
    if not unique:
        return [prefix + suffix]

    queries: list[str] = []
    chunk: list[str] = []

    def render(terms: list[str]) -> str:
        return f"{prefix} ({' OR '.join(terms)}){suffix}"

    for word in unique:
        term = quote_term(word)
        if chunk and len(render([*chunk, term])) > max_length:
            queries.append(render(chunk))
            chunk = []
        chunk.append(term)
    if chunk:
        queries.append(render(chunk))
    return queries
