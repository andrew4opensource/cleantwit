from cleantwit import chrome
from cleantwit.__main__ import cmd_ui


def test_windows_chrome_paths():
    paths = chrome.windows_candidates(r"C:\Users\me\AppData\Local")
    assert any(p.endswith("msedge.exe") for p in paths)
    assert any(p.startswith(r"C:\Users\me") for p in paths)


def test_launch_kwargs():
    assert chrome.launch_kwargs("Linux") == {"start_new_session": True}
    assert "creationflags" in chrome.launch_kwargs("Windows")
    assert "start_new_session" not in chrome.launch_kwargs("Windows")


def test_ui_help_when_web_missing(monkeypatch, capsys):
    import argparse

    monkeypatch.setattr("cleantwit.__main__.find_web_dir", lambda _explicit: None)
    code = cmd_ui(argparse.Namespace(web_dir=None, port=1, dev=False, no_open=True))
    out = capsys.readouterr().out
    assert code == 1 and "install.sh" in out
