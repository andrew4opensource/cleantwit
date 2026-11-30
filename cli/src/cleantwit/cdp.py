import base64
import json
import os
import socket
import struct
from urllib.parse import urlparse


class CDPError(RuntimeError):
    pass


def _recv_exact(sock: socket.socket, n: int) -> bytes:
    buf = b""
    while len(buf) < n:
        chunk = sock.recv(n - len(buf))
        if not chunk:
            raise CDPError("connection closed")
        buf += chunk
    return buf


def _send_text(sock: socket.socket, text: str) -> None:
    payload = text.encode()
    header = bytearray([0x81])
    length = len(payload)
    if length < 126:
        header.append(0x80 | length)
    elif length < 1 << 16:
        header.append(0x80 | 126)
        header += struct.pack("!H", length)
    else:
        header.append(0x80 | 127)
        header += struct.pack("!Q", length)
    mask = os.urandom(4)
    header += mask
    sock.sendall(bytes(header) + bytes(b ^ mask[i % 4] for i, b in enumerate(payload)))


def _recv_message(sock: socket.socket) -> str:
    parts: list[bytes] = []
    while True:
        b1, b2 = _recv_exact(sock, 2)
        fin, opcode = b1 & 0x80, b1 & 0x0F
        length = b2 & 0x7F
        if length == 126:
            length = struct.unpack("!H", _recv_exact(sock, 2))[0]
        elif length == 127:
            length = struct.unpack("!Q", _recv_exact(sock, 8))[0]
        if b2 & 0x80:
            mask = _recv_exact(sock, 4)
            data = bytes(b ^ mask[i % 4] for i, b in enumerate(_recv_exact(sock, length)))
        else:
            data = _recv_exact(sock, length)
        if opcode == 0x8:
            raise CDPError("connection closed by browser")
        if opcode in (0x9, 0xA):
            continue
        parts.append(data)
        if fin:
            return b"".join(parts).decode()


# Talks to the browser target directly. Playwright's connect_over_cdp auto-attaches to every
# page and pauses new popups, which breaks sign-in flows (Google's popup reloads) when the
# setup page polls while the user is logging in.
def browser_call(ws_url: str, method: str, params: dict | None = None, timeout: float = 5.0):
    url = urlparse(ws_url)
    with socket.create_connection((url.hostname, url.port or 80), timeout=timeout) as sock:
        key = base64.b64encode(os.urandom(16)).decode()
        sock.sendall(
            (
                f"GET {url.path} HTTP/1.1\r\n"
                f"Host: {url.hostname}:{url.port}\r\n"
                "Upgrade: websocket\r\nConnection: Upgrade\r\n"
                f"Sec-WebSocket-Key: {key}\r\nSec-WebSocket-Version: 13\r\n\r\n"
            ).encode()
        )
        response = b""
        while b"\r\n\r\n" not in response:
            chunk = sock.recv(1024)
            if not chunk:
                raise CDPError("handshake failed")
            response += chunk
        if b" 101 " not in response.split(b"\r\n", 1)[0]:
            raise CDPError(response.split(b"\r\n", 1)[0].decode(errors="replace"))

        _send_text(sock, json.dumps({"id": 1, "method": method, "params": params or {}}))
        while True:
            message = json.loads(_recv_message(sock))
            if message.get("id") != 1:
                continue
            if "error" in message:
                raise CDPError(message["error"].get("message", "CDP error"))
            return message.get("result", {})
