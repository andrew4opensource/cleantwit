import os
from pathlib import Path


def home_dir() -> Path:
    return Path(os.environ.get("CLEANTWIT_HOME", Path.home() / ".cleantwit")).expanduser().resolve()


def chrome_profile_dir() -> Path:
    return home_dir() / "chrome-profile"


def runs_dir() -> Path:
    return home_dir() / "runs"


def reviews_file() -> Path:
    return home_dir() / "reviews.json"


def delete_log_file() -> Path:
    return home_dir() / "delete-log.ndjson"
