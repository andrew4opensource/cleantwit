import os
from pathlib import Path


def home_dir() -> Path:
    return Path(os.environ.get("CLEANTWIT_HOME", Path.home() / ".cleantwit")).expanduser().resolve()


def chrome_profile_dir() -> Path:
    return home_dir() / "chrome-profile"


def runs_dir() -> Path:
    return home_dir() / "runs"
