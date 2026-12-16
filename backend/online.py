"""Lyrics from LRCLIB (https://lrclib.net): free, no account, synced lyrics for many songs.

Only the song's title, artist, album and length are sent. Answers are kept in a cache folder, so each
song is asked once (songs without lyrics are asked again after a few days)."""
import json
import os
import re
import ssl
import tempfile
import time
import urllib.error
import urllib.parse
import urllib.request

from . import lyrics as lyric_text

API = "https://lrclib.net/api"
AGENT = "Waves music player (Decky Loader plugin)"
TIMEOUT = 8
MAX_ANSWER = 2 * 1024 * 1024
RETRY_AFTER = 3 * 24 * 3600
DURATION_SLACK = 3
CA_FILES = ("/etc/ssl/certs/ca-certificates.crt", "/etc/ca-certificates/extracted/tls-ca-bundle.pem",
            "/etc/pki/tls/certs/ca-bundle.crt")
TRACK_ID = re.compile(r"^[0-9a-f]{16}$")


class Offline(Exception):
    """LRCLIB could not be reached (no connection, timeout or a server error)."""


def tls():
    # Decky's bundled Python may not know where SteamOS keeps its certificates.
    cafile = next((path for path in CA_FILES if os.path.isfile(path)), None)
    return ssl.create_default_context(cafile=cafile)


def fetch(endpoint, params):
    """JSON answer of LRCLIB, or None when it has nothing (404)."""
    url = f"{API}/{endpoint}?{urllib.parse.urlencode(params)}"
    request = urllib.request.Request(url, headers={"User-Agent": AGENT, "Accept": "application/json"})
    try:
        with urllib.request.urlopen(request, timeout=TIMEOUT, context=tls()) as response:
            return json.loads(response.read(MAX_ANSWER).decode("utf-8"))
    except urllib.error.HTTPError as error:
        if error.code in (400, 404):
            return None
        raise Offline(str(error.code)) from error
    except (urllib.error.URLError, OSError, ValueError) as error:
        raise Offline(str(error)) from error


def usable(answer):
    return isinstance(answer, dict) and (answer.get("instrumental") is True or bool(
        isinstance(answer.get("syncedLyrics"), str) and answer["syncedLyrics"].strip()
        or isinstance(answer.get("plainLyrics"), str) and answer["plainLyrics"].strip()))


def find(title, artist, album, duration, ask=fetch):
    """The best LRCLIB entry for a song: exact match first, then a search near the same length."""
    if not title:
        return None
    if artist and album and duration:
        answer = ask("get", {"track_name": title, "artist_name": artist, "album_name": album,
                             "duration": round(duration)})
        if usable(answer):
            return answer
    params = {"track_name": title}
    if artist:
        params["artist_name"] = artist
    results = ask("search", params)
    if not isinstance(results, list):
        return None
    candidates = [item for item in results[:30] if usable(item)]
    if duration:
        candidates = [item for item in candidates if not isinstance(item.get("duration"), (int, float))
                      or abs(item["duration"] - duration) <= DURATION_SLACK]

    def rank(item):
        length = item.get("duration")
        distance = abs(length - duration) if duration and isinstance(length, (int, float)) else DURATION_SLACK
        return (item.get("instrumental") is True, not item.get("syncedLyrics"), distance)

    return min(candidates, key=rank) if candidates else None


class OnlineLyrics:
    def __init__(self, folder, ask=fetch, clock=time.time):
        self.folder = folder
        self.ask = ask
        self.clock = clock

    def _path(self, track_id):
        return os.path.join(self.folder, f"{track_id}.json") if TRACK_ID.match(track_id or "") else None

    def cached(self, track_id):
        path = self._path(track_id)
        try:
            with open(path, encoding="utf8") as file:
                data = json.load(file)
        except (OSError, ValueError, TypeError):
            return None
        return data if isinstance(data, dict) else None

    def _store(self, track_id, data):
        os.makedirs(self.folder, exist_ok=True)
        with tempfile.NamedTemporaryFile("w", dir=self.folder, delete=False, encoding="utf8") as file:
            json.dump(data, file)
            temporary = file.name
        try:
            os.replace(temporary, self._path(track_id))
        finally:
            if os.path.exists(temporary):
                os.unlink(temporary)

    def lyrics(self, track_id, details):
        """{synced, lines, source: "lrclib", instrumental?} or None. Raises Offline."""
        if self._path(track_id) is None or not details:
            return None
        data = self.cached(track_id)
        if data is None or (data.get("none") and self.clock() - data.get("checked", 0) > RETRY_AFTER):
            answer = find(details.get("title"), details.get("artist"), details.get("album"),
                          details.get("duration"), self.ask)
            if answer is None:
                data = {"none": True, "checked": self.clock()}
            else:
                data = {"synced": answer.get("syncedLyrics") or "", "plain": answer.get("plainLyrics") or "",
                        "instrumental": answer.get("instrumental") is True}
            try:
                self._store(track_id, data)
            except OSError:
                pass
        if data.get("none"):
            return None
        if data.get("instrumental"):
            return {"synced": False, "lines": [], "source": "lrclib", "instrumental": True}
        parsed = lyric_text.parse(data.get("synced") or data.get("plain") or "")
        return {**parsed, "source": "lrclib"} if parsed["lines"] else None
