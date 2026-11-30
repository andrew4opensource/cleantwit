import json
import socket
import struct
import threading

from cleantwit.cdp import _recv_message, _send_text


def server_frame(payload: bytes, opcode: int = 0x1, fin: bool = True) -> bytes:
    head = bytes([(0x80 if fin else 0) | opcode])
    n = len(payload)
    if n < 126:
        head += bytes([n])
    elif n < 1 << 16:
        head += bytes([126]) + struct.pack("!H", n)
    else:
        head += bytes([127]) + struct.pack("!Q", n)
    return head + payload


def test_client_frames_are_masked_and_decodable():
    a, b = socket.socketpair()
    with a, b:
        _send_text(a, '{"id":1}')
        b1, b2 = b.recv(2)
        assert b1 == 0x81 and b2 & 0x80
        mask = b.recv(4)
        data = bytes(x ^ mask[i % 4] for i, x in enumerate(b.recv(b2 & 0x7F)))
        assert data == b'{"id":1}'


def test_large_and_fragmented_server_messages():
    big = json.dumps({"id": 1, "result": {"cookies": ["x" * 70000]}}).encode()
    a, b = socket.socketpair()
    with a, b:
        frames = server_frame(b"", opcode=0x9)
        frames += server_frame(big[:10], fin=False) + server_frame(big[10:], opcode=0x0)
        writer = threading.Thread(target=b.sendall, args=(frames,))
        writer.start()
        assert json.loads(_recv_message(a))["result"]["cookies"][0] == "x" * 70000
        writer.join()
