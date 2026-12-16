"""A small read-only HTTP server on 127.0.0.1 so Steam's browser can play the songs.

It only answers http://127.0.0.1:<port>/<token>/track/<id> and /<token>/cover/<album id>: ids come from the
last library scan, never paths. The token is random on every start. Byte ranges are supported for seeking."""
import hmac
import os
import re
import secrets
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlsplit

from .library import AUDIO, open_file

CHUNK = 256 * 1024
RANGE = re.compile(r"^bytes=(\d*)-(\d*)$")


def byte_range(header, size):
    """(start, end) inclusive for a single "bytes=" range; None for the whole file; False when unsatisfiable."""
    if not header:
        return None
    match = RANGE.match(header.strip())
    if not match or (not match.group(1) and not match.group(2)):
        return None                       # several ranges or another unit: send everything
    if not match.group(1):
        length = int(match.group(2))
        if length == 0 or size == 0:
            return False
        return max(0, size - length), size - 1
    start = int(match.group(1))
    end = int(match.group(2)) if match.group(2) else size - 1
    if start >= size or end < start:
        return False
    return start, min(end, size - 1)


class MediaServer:
    def __init__(self, library):
        self.library = library
        self.token = secrets.token_urlsafe(24)
        self.httpd = None
        self.thread = None

    @property
    def base(self):
        return f"http://127.0.0.1:{self.httpd.server_address[1]}/{self.token}" if self.httpd else ""

    def start(self):
        server = self

        class Handler(BaseHTTPRequestHandler):
            protocol_version = "HTTP/1.1"
            server_version = "Waves"
            sys_version = ""

            def log_message(self, *args):
                pass

            def do_GET(self):
                self.answer(True)

            def do_HEAD(self):
                self.answer(False)

            def fail(self, code, extra=None):
                self.send_response(code)
                for name, value in (extra or {}).items():
                    self.send_header(name, value)
                self.send_header("Content-Length", "0")
                self.end_headers()

            def answer(self, body):
                parts = urlsplit(self.path).path.split("/")
                if len(parts) != 4 or not hmac.compare_digest(parts[1].encode(), server.token.encode()):
                    return self.fail(404)
                kind, item = parts[2], parts[3]
                try:
                    if kind == "track":
                        return self.track(item, body)
                    if kind == "cover":
                        return self.cover(item, body)
                except (BrokenPipeError, ConnectionResetError):
                    return None
                return self.fail(404)

            def cover(self, album_id, body):
                picture = server.library.cover(album_id)
                if not picture:
                    return self.fail(404)
                mime, data = picture
                self.send_response(200)
                self.send_header("Content-Type", mime)
                self.send_header("Content-Length", str(len(data)))
                self.send_header("Cache-Control", "private, max-age=86400")
                self.send_header("X-Content-Type-Options", "nosniff")
                self.end_headers()
                if body:
                    self.wfile.write(data)

            def track(self, track_id, body):
                path = server.library.track_path(track_id)
                if path is None:
                    return self.fail(404)
                try:
                    file = open_file(path)
                except OSError:
                    return self.fail(404)
                with file:
                    size = os.fstat(file.fileno()).st_size
                    wanted = byte_range(self.headers.get("Range"), size)
                    if wanted is False:
                        return self.fail(416, {"Content-Range": f"bytes */{size}"})
                    start, end = wanted if wanted else (0, size - 1)
                    length = max(0, end - start + 1)
                    self.send_response(206 if wanted else 200)
                    self.send_header("Content-Type", AUDIO.get(os.path.splitext(path)[1].lower(), "application/octet-stream"))
                    self.send_header("Content-Length", str(length))
                    self.send_header("Accept-Ranges", "bytes")
                    if wanted:
                        self.send_header("Content-Range", f"bytes {start}-{end}/{size}")
                    self.send_header("Cache-Control", "no-cache")
                    self.send_header("X-Content-Type-Options", "nosniff")
                    self.end_headers()
                    if not body:
                        return None
                    file.seek(start)
                    while length > 0:
                        data = file.read(min(CHUNK, length))
                        if not data:
                            break
                        self.wfile.write(data)
                        length -= len(data)
                return None

        class Server(ThreadingHTTPServer):
            daemon_threads = True
            allow_reuse_address = False

            def handle_error(self, request, client_address):
                pass                      # a closed connection while seeking is normal

        self.httpd = Server(("127.0.0.1", 0), Handler)
        self.thread = threading.Thread(target=self.httpd.serve_forever, name="waves-media", daemon=True)
        self.thread.start()
        return self.base

    def stop(self):
        if self.httpd:
            self.httpd.shutdown()
            self.httpd.server_close()
            self.httpd = None
        if self.thread:
            self.thread.join(5)
            self.thread = None
