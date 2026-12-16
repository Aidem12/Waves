"""The music library: every folder under Music that holds songs is an album.

Music/Album/01 Song.flac and Music/Artist/Album/01 Song.mp3 both work; songs right in Music form an
album of loose songs. Links are never followed and hidden folders are skipped. Tags are cached by
size and modification time, so a rescan only reads new or changed files."""
import hashlib
import json
import os
import re
import stat
import tempfile
import threading
from collections import Counter, OrderedDict
from pathlib import Path

from . import lyrics as lyric_text
from .tags import empty, image_type, read_tags

AUDIO = {
    ".mp3": "audio/mpeg", ".m4a": "audio/mp4", ".m4b": "audio/mp4", ".aac": "audio/aac", ".flac": "audio/flac",
    ".ogg": "audio/ogg", ".oga": "audio/ogg", ".opus": "audio/ogg", ".wav": "audio/wav", ".webm": "audio/webm",
}
IMAGES = (".jpg", ".jpeg", ".png", ".webp")
COVER_NAMES = ("cover", "folder", "front", "album", "albumart", "albumartlarge", "artwork")
MAX_DEPTH = 6
MAX_FOLDERS = 5000
MAX_TRACKS = 20000
MAX_IMAGE = 16 * 1024 * 1024
MAX_LRC = 1024 * 1024
CACHE_VERSION = 1
PICTURES_KEPT = 24
XDG_LINE = re.compile(r'^\s*XDG_MUSIC_DIR\s*=\s*"(.*)"\s*$')
NUMBERED = re.compile(r"^\s*(?:\d{1,2}[-.])?(\d{1,3})\s*(?:-|\.|_|\))\s*(?=\S)")
LEADING_NUMBER = re.compile(r"^\s*(?:\d{1,2}[-.])?(\d{1,3})(?!\d)")


def music_folder(home):
    """~/Music, or the folder set in ~/.config/user-dirs.dirs when it is a direct, visible subfolder of the home."""
    home = Path(os.path.normpath(home))
    try:
        lines = (home / ".config" / "user-dirs.dirs").read_text(encoding="utf8").splitlines()
    except (OSError, UnicodeError):
        lines = []
    for line in lines:
        match = XDG_LINE.match(line)
        if not match:
            continue
        value = match.group(1)
        path = home / value[len("$HOME/"):] if value.startswith("$HOME/") else Path(value)
        path = Path(os.path.normpath(path))
        if path.parent == home and not path.name.startswith("."):
            return path
    return home / "Music"


def ident(kind, relative):
    return hashlib.sha1(f"{kind}:{relative}".encode("utf-8", "surrogateescape")).hexdigest()[:16]


def natural(text):
    return [int(part) if part.isdigit() else part.casefold() for part in re.split(r"(\d+)", text)]


def clean_title(stem):
    """'01 - Song' / '01. Song' / '1-03_Song' -> 'Song'; anything else stays."""
    cleaned = NUMBERED.sub("", stem).strip()
    return cleaned or stem


def open_file(path):
    """A regular file opened for reading without following a link at the end of the path."""
    descriptor = os.open(path, os.O_RDONLY | os.O_NOFOLLOW | os.O_CLOEXEC)
    if not stat.S_ISREG(os.fstat(descriptor).st_mode):
        os.close(descriptor)
        raise IsADirectoryError(path)
    return os.fdopen(descriptor, "rb")


def most_common(values):
    counts = Counter(value for value in values if value)
    return counts.most_common(1)[0] if counts else (None, 0)


class Library:
    def __init__(self, root, cache_path):
        self.root = Path(root)
        self.cache_path = Path(cache_path)
        self.lock = threading.Lock()
        self.scan_lock = threading.Lock()
        self.payload = None
        self.paths = {}            # track id -> absolute path
        self.covers = {}           # album or track id -> ("file" | "tag", absolute path)
        self.details = {}          # track id -> what an online lyrics search needs
        self.pictures = OrderedDict()
        self.cache = self._load_cache()

    def _load_cache(self):
        try:
            data = json.loads(self.cache_path.read_text(encoding="utf8"))
        except (OSError, ValueError):
            return {}
        if not isinstance(data, dict) or data.get("version") != CACHE_VERSION or not isinstance(data.get("files"), dict):
            return {}
        fields = set(empty())
        return {key: value for key, value in data["files"].items()
                if isinstance(value, dict) and isinstance(value.get("stat"), list)
                and isinstance(value.get("tags"), dict) and set(value["tags"]) == fields}

    def _save_cache(self):
        self.cache_path.parent.mkdir(parents=True, exist_ok=True)
        with tempfile.NamedTemporaryFile("w", dir=self.cache_path.parent, delete=False, encoding="utf8") as file:
            json.dump({"version": CACHE_VERSION, "files": self.cache}, file)
            temporary = file.name
        try:
            os.replace(temporary, self.cache_path)
        finally:
            if os.path.exists(temporary):
                os.unlink(temporary)

    def scan(self):
        with self.scan_lock:
            payload, paths, covers, files = self._scan()
            details = {track["id"]: {"title": track["title"], "artist": track["artist"],
                                     "album": None if album["loose"] else album["title"], "duration": track["duration"]}
                       for album in payload["albums"] for track in album["tracks"]}
            with self.lock:
                self.payload, self.paths, self.covers, self.details = payload, paths, covers, details
                self.pictures.clear()
            if files != self.cache:
                self.cache = files
                try:
                    self._save_cache()
                except OSError:
                    pass
            return payload

    def current(self):
        with self.lock:
            return self.payload

    def _read(self, path):
        try:
            with open_file(path) as file:
                info = read_tags(path, file=file)
        except OSError:
            info = empty()
        info["lyrics"] = bool(info["lyrics"])
        info["duration"] = round(info["duration"], 2) if info["duration"] else None
        return info

    def _folders(self, real):
        """[(relative parts, [(name, stat)], image names, lowercase .lrc names)], truncated."""
        found, stack, tracks = [], [((), 0)], 0
        while stack:
            parts, depth = stack.pop()
            try:
                with os.scandir(os.path.join(real, *parts)) as listing:
                    entries = list(listing)
            except OSError:
                continue
            audio, images, lrcs, subfolders = [], [], set(), []
            for entry in entries:
                if entry.name.startswith("."):
                    continue
                try:
                    if entry.is_dir(follow_symlinks=False):
                        if depth < MAX_DEPTH:
                            subfolders.append(entry.name)
                        continue
                    if not entry.is_file(follow_symlinks=False):
                        continue
                    extension = os.path.splitext(entry.name)[1].lower()
                    if extension in AUDIO:
                        audio.append((entry.name, entry.stat(follow_symlinks=False)))
                    elif extension in IMAGES:
                        images.append(entry.name)
                    elif extension == ".lrc":
                        lrcs.add(entry.name.lower())
                except OSError:
                    continue
            if audio:
                room = MAX_TRACKS - tracks
                if room <= 0 or len(found) >= MAX_FOLDERS:
                    return found, True
                truncated = len(audio) > room
                found.append((parts, audio[:room], images, lrcs))
                tracks += min(len(audio), room)
                if truncated:
                    return found, True
            for name in sorted(subfolders, key=natural, reverse=True):
                stack.append((parts + (name,), depth + 1))
        return found, False

    def _scan(self):
        real = os.path.realpath(self.root)
        if not os.path.isdir(real):
            return {"root": str(self.root), "missing": True, "truncated": False, "albums": []}, {}, {}, self.cache
        folders, truncated = self._folders(real)
        albums, paths, covers, files = [], {}, {}, {}
        for parts, audio, images, lrcs in folders:
            folder = "/".join(parts)
            album_id = ident("album", folder)
            tracks, infos, own = [], [], {}
            for name, info_stat in audio:
                relative = f"{folder}/{name}" if folder else name
                signature = [info_stat.st_size, info_stat.st_mtime_ns]
                cached = self.cache.get(relative)
                info = cached["tags"] if cached and cached["stat"] == signature else self._read(os.path.join(real, relative))
                files[relative] = {"stat": signature, "tags": info}
                infos.append(info)
                stem = os.path.splitext(name)[0]
                number = info["track"]
                if number is None:
                    match = LEADING_NUMBER.match(stem)
                    number = int(match.group(1)) if match and int(match.group(1)) > 0 else None
                track_id = ident("track", relative)
                paths[track_id] = os.path.join(real, relative)
                if info["picture"]:
                    own[track_id] = f"{track_id}?v={info_stat.st_size}-{info_stat.st_mtime_ns}"
                tracks.append({
                    "id": track_id, "album": album_id, "title": info["title"] or clean_title(stem),
                    "artist": info["artist"], "track": number, "disc": info["disc"], "duration": info["duration"],
                    "lyrics": info["lyrics"] or f"{stem}.lrc".lower() in lrcs, "file": name,
                    "added": int(info_stat.st_mtime),
                })
            tracks.sort(key=lambda track: (track["disc"] or 1, track["track"] or 10_000, natural(track["file"])))
            title, _ = most_common(info["album"] for info in infos)
            album_artist, _ = most_common(info["albumartist"] for info in infos)
            artists = Counter(info["artist"] for info in infos if info["artist"])
            various = False
            if album_artist:
                artist = album_artist
            elif len(artists) == 1:
                artist = next(iter(artists))
            elif artists:
                artist, count = artists.most_common(1)[0]
                if count < len(tracks) * 0.75:
                    artist, various = None, True
            else:
                artist = parts[-2] if len(parts) >= 2 else None
            for track in tracks:
                track["artist"] = track["artist"] or artist
            cover = self._cover(real, folder, images, audio, infos)
            version = None
            if cover:
                covers[album_id] = cover
                try:
                    info_stat = os.stat(cover[1], follow_symlinks=False)
                    version = f"{info_stat.st_size}-{info_stat.st_mtime_ns}"
                except OSError:
                    version = "0"
            album_cover = f"{album_id}?v={version}" if cover else None
            # Loose songs and mixes have a picture each: the song's own picture goes with it.
            separate = not parts or (various and (cover is None or cover[0] == "tag"))
            for track in tracks:
                track["cover"] = own.get(track["id"]) if separate and track["id"] in own else album_cover
                if track["cover"] != album_cover:
                    covers[track["id"]] = ("tag", paths[track["id"]])
            albums.append({
                "id": album_id, "title": title or (parts[-1] if parts else None), "artist": artist,
                "various": various, "loose": not parts, "year": most_common(info["year"] for info in infos)[0],
                "cover": album_cover, "folder": folder,
                "added": max(track["added"] for track in tracks),
                "duration": round(sum(track["duration"] or 0 for track in tracks), 1), "tracks": tracks,
            })
        albums.sort(key=lambda album: (album["loose"], natural(album["title"] or "")))
        payload = {"root": str(self.root), "missing": False, "truncated": truncated, "albums": albums}
        return payload, paths, covers, files

    @staticmethod
    def _cover(real, folder, images, audio, infos):
        by_stem = {}
        for name in sorted(images, key=natural):
            by_stem.setdefault(os.path.splitext(name)[0].lower(), name)
        for wanted in COVER_NAMES:
            if wanted in by_stem:
                return "file", os.path.join(real, folder, by_stem[wanted])
        if len(images) == 1:
            return "file", os.path.join(real, folder, images[0])
        for (name, _), info in zip(audio, infos):
            if info["picture"]:
                return "tag", os.path.join(real, folder, name)
        return None

    def details_of(self, track_id):
        with self.lock:
            return self.details.get(track_id) if isinstance(track_id, str) else None

    def track_path(self, track_id):
        """Absolute path of a song in the last scan, only while nothing on the way became a link."""
        with self.lock:
            path = self.paths.get(track_id) if isinstance(track_id, str) else None
        if path is None or os.path.realpath(path) != path:
            return None
        return path

    def cover(self, album_id):
        """(mime, bytes) of an album cover (or of a song with its own picture), or None."""
        with self.lock:
            source = self.covers.get(album_id) if isinstance(album_id, str) else None
            if album_id in self.pictures:
                self.pictures.move_to_end(album_id)
                return self.pictures[album_id]
        if source is None or os.path.realpath(source[1]) != source[1]:
            return None
        kind, path = source
        try:
            with open_file(path) as file:
                if kind == "file":
                    data = file.read(MAX_IMAGE + 1)
                    picture = (image_type(data), data) if len(data) <= MAX_IMAGE else None
                else:
                    picture = read_tags(path, picture=True, file=file)["picture_data"]
        except OSError:
            return None
        if not picture or not picture[0]:
            return None
        with self.lock:
            self.pictures[album_id] = picture
            while len(self.pictures) > PICTURES_KEPT:
                self.pictures.popitem(last=False)
        return picture

    def lyrics(self, track_id):
        """Lyrics of a song: its .lrc file first, then its tags. Empty lines when it has none."""
        path = self.track_path(track_id)
        if path is None:
            raise LookupError(track_id)
        folder, name = os.path.split(path)
        wanted = f"{os.path.splitext(name)[0]}.lrc".lower()
        try:
            with os.scandir(folder) as listing:
                sidecars = sorted(entry.name for entry in listing
                                  if entry.name.lower() == wanted and entry.is_file(follow_symlinks=False))
        except OSError:
            sidecars = []
        for sidecar in sidecars:
            try:
                with open_file(os.path.join(folder, sidecar)) as file:
                    data = file.read(MAX_LRC + 1)
            except OSError:
                continue
            if len(data) <= MAX_LRC:
                parsed = lyric_text.parse(lyric_text.decode(data))
                if parsed["lines"]:
                    return {**parsed, "source": "file"}
        try:
            with open_file(path) as file:
                text = read_tags(path, file=file)["lyrics"]
        except OSError:
            text = None
        parsed = lyric_text.parse(text) if text else {"synced": False, "lines": []}
        return {**parsed, "source": "tags" if parsed["lines"] else None}
