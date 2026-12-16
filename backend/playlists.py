"""Favourite songs and playlists, kept in the settings folder as track ids (never paths).

Track ids are a hash of the song's path inside the Music folder, so they survive rescans; songs that
are no longer in the library are simply not shown (and kept, in case the file comes back).
"""
import json
import secrets
from pathlib import Path

from backend.state import TRACK_ID, save

MAX_PLAYLISTS = 200
MAX_TRACKS = 5000
MAX_NAME = 80
PLAYLIST_ID_LENGTH = 12


def default():
    return {"favorites": [], "playlists": []}


def track_ids(value, limit=MAX_TRACKS):
    if not isinstance(value, list):
        return []
    return [item for item in value[:limit] if isinstance(item, str) and TRACK_ID.match(item)]


def unique(ids):
    seen = set()
    return [item for item in ids if not (item in seen or seen.add(item))]


def clean_name(value):
    """A playlist name: one line, trimmed, at most MAX_NAME characters; None when empty or not text."""
    if not isinstance(value, str):
        return None
    name = " ".join(value.split())[:MAX_NAME].strip()
    return name or None


def valid_id(value):
    return isinstance(value, str) and len(value) == PLAYLIST_ID_LENGTH and all(c in "0123456789abcdef" for c in value)


def clean(data):
    """Valid favourites and playlists from anything (wrong entries are dropped)."""
    result = default()
    if not isinstance(data, dict):
        return result
    result["favorites"] = unique(track_ids(data.get("favorites")))
    seen = set()
    for item in data.get("playlists") if isinstance(data.get("playlists"), list) else []:
        if len(result["playlists"]) >= MAX_PLAYLISTS:
            break
        if not isinstance(item, dict) or not valid_id(item.get("id")) or item["id"] in seen:
            continue
        name = clean_name(item.get("name"))
        if not name:
            continue
        seen.add(item["id"])
        result["playlists"].append({"id": item["id"], "name": name, "tracks": track_ids(item.get("tracks"))})
    return result


class Playlists:
    def __init__(self, path):
        self.path = Path(path)
        try:
            self.data = clean(json.loads(self.path.read_text(encoding="utf8")))
        except (OSError, ValueError):
            self.data = default()

    def _save(self):
        try:
            save(self.path, self.data)
        except OSError:
            pass
        return self.data

    def _find(self, playlist_id):
        for playlist in self.data["playlists"]:
            if playlist["id"] == playlist_id:
                return playlist
        raise LookupError(playlist_id)

    def set_favorite(self, track_id, on):
        if not (isinstance(track_id, str) and TRACK_ID.match(track_id)) or type(on) is not bool:
            raise ValueError("bad favourite")
        favorites = [item for item in self.data["favorites"] if item != track_id]
        if on:
            favorites.insert(0, track_id)          # newest first, like Apple Music
        self.data["favorites"] = favorites[:MAX_TRACKS]
        return self._save()

    def create(self, name, tracks=None):
        name = clean_name(name)
        if not name:
            raise ValueError("empty name")
        if len(self.data["playlists"]) >= MAX_PLAYLISTS:
            raise ValueError("too many playlists")
        ids = {playlist["id"] for playlist in self.data["playlists"]}
        playlist_id = secrets.token_hex(PLAYLIST_ID_LENGTH // 2)
        while playlist_id in ids:
            playlist_id = secrets.token_hex(PLAYLIST_ID_LENGTH // 2)
        self.data["playlists"].append({"id": playlist_id, "name": name, "tracks": unique(track_ids(tracks))})
        self._save()
        return playlist_id

    def rename(self, playlist_id, name):
        name = clean_name(name)
        if not name:
            raise ValueError("empty name")
        self._find(playlist_id)["name"] = name
        return self._save()

    def delete(self, playlist_id):
        playlist = self._find(playlist_id)
        self.data["playlists"].remove(playlist)
        return self._save()

    def add(self, playlist_id, tracks):
        """Adds songs at the end; songs already in the playlist are not added twice."""
        playlist = self._find(playlist_id)
        playlist["tracks"] = unique(playlist["tracks"] + track_ids(tracks))[:MAX_TRACKS]
        return self._save()

    def remove(self, playlist_id, track_id):
        playlist = self._find(playlist_id)
        playlist["tracks"] = [item for item in playlist["tracks"] if item != track_id]
        return self._save()
