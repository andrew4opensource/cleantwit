import json
import os
import platform
import shutil
import subprocess
import urllib.parse
import urllib.request
from pathlib import Path

from .cdp import browser_call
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
    r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe",
    r"C:\Program Files\Microsoft\Edge\Application\msedge.exe",
]


def windows_candidates(local_app_data: str) -> list[str]:
    return [*_WINDOWS_PATHS, rf"{local_app_data}\Google\Chrome\Application\chrome.exe"]


def launch_kwargs(system: str | None = None) -> dict:
    if (system or platform.system()) == "Windows":
        flags = getattr(subprocess, "DETACHED_PROCESS", 0) | getattr(
            subprocess, "CREATE_NEW_PROCESS_GROUP", 0
        )
        return {"creationflags": flags}
    return {"start_new_session": True}


def find_chrome() -> str | None:
    override = os.environ.get("CLEANTWIT_CHROME")
    if override:
        return override if Path(override).exists() else None

    system = platform.system()
    if system == "Darwin":
        candidates = _MAC_PATHS
    elif system == "Windows":
        candidates = windows_candidates(os.environ.get("LOCALAPPDATA", ""))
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
        **launch_kwargs(),
    )


def page_count(port: int = DEBUG_PORT) -> int | None:
    try:
        with urllib.request.urlopen(f"http://localhost:{port}/json/list", timeout=1.5) as r:
            return sum(1 for t in json.load(r) if t.get("type") == "page")
    except (OSError, ValueError):
        return None


def open_window(port: int = DEBUG_PORT, url: str = "https://x.com/home") -> bool:
    # On macOS, closing the last window leaves Chrome running with the debug port open, so a
    # relaunch would collide with the live profile. Ask the running instance for a new tab instead.
    target = f"http://localhost:{port}/json/new?{urllib.parse.quote(url, safe=':/')}"
    try:
        with urllib.request.urlopen(urllib.request.Request(target, method="PUT"), timeout=3) as r:
            tab = json.load(r)
        urllib.request.urlopen(f"http://localhost:{port}/json/activate/{tab['id']}", timeout=3)
        return True
    except (OSError, ValueError, KeyError):
        return False


def is_logged_in(port: int = DEBUG_PORT) -> bool | None:
    info = version_info(port)
    if not info or "webSocketDebuggerUrl" not in info:
        return None
    result = browser_call(info["webSocketDebuggerUrl"], "Storage.getCookies")
    return any(
        c.get("name") == "auth_token" and c.get("value") and c.get("domain", "").endswith("x.com")
        for c in result.get("cookies", [])
    )
