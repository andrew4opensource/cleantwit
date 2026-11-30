import json
import os
import platform
import shutil
import subprocess
import urllib.request
from pathlib import Path

from .paths import chrome_profile_dir

DEBUG_PORT = 9222

_MAC_PATHS = [
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    "/Applications/Chromium.app/Contents/MacOS/Chromium",
    "/Applications/Brave Browser.app/Contents/MacOS/Brave Browser",
]
_LINUX_NAMES = ["google-chrome", "google-chrome-stable", "chromium", "chromium-browser"]
_WINDOWS_PATHS = [
    r"C:\Program Files\Google\Chrome\Application\chrome.exe",
    r"C:\Program Files (x86)\Google\Chrome\Application\chrome.exe",
]


def find_chrome() -> str | None:
    override = os.environ.get("CLEANTWIT_CHROME")
    if override:
        return override if Path(override).exists() else None

    system = platform.system()
    if system == "Darwin":
        candidates = _MAC_PATHS
    elif system == "Windows":
        local = os.environ.get("LOCALAPPDATA", "")
        candidates = [*_WINDOWS_PATHS, rf"{local}\Google\Chrome\Application\chrome.exe"]
    else:
        candidates = [p for name in _LINUX_NAMES if (p := shutil.which(name))]
    return next((c for c in candidates if Path(c).exists()), None)


def version_info(port: int = DEBUG_PORT, timeout: float = 1.5) -> dict | None:
    try:
        with urllib.request.urlopen(f"http://localhost:{port}/json/version", timeout=timeout) as r:
            return json.load(r)
    except (OSError, ValueError):
        return None


def is_reachable(port: int = DEBUG_PORT) -> bool:
    return version_info(port) is not None


def launch(port: int = DEBUG_PORT, url: str = "https://x.com/home") -> subprocess.Popen:
    binary = find_chrome()
    if not binary:
        raise FileNotFoundError(
            "Chrome not found. Install Google Chrome or set CLEANTWIT_CHROME to its path."
        )
    profile = chrome_profile_dir()
    profile.mkdir(parents=True, exist_ok=True)
    return subprocess.Popen(
        [
            binary,
            f"--remote-debugging-port={port}",
            f"--user-data-dir={profile}",
            "--no-first-run",
            "--no-default-browser-check",
            url,
        ],
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
        start_new_session=True,
    )


def is_logged_in(port: int = DEBUG_PORT) -> bool | None:
    from playwright.sync_api import sync_playwright

    if not is_reachable(port):
        return None
    with sync_playwright() as p:
        browser = p.chromium.connect_over_cdp(f"http://localhost:{port}")
        context = browser.contexts[0] if browser.contexts else browser.new_context()
        cookies = context.cookies(["https://x.com"])
    return any(c["name"] == "auth_token" and c["value"] for c in cookies)
