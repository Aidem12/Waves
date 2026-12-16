import os
import sys
import tempfile
import unittest
from pathlib import Path
from unittest import mock

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
sys.path.insert(0, str(Path(__file__).resolve().parent))
from backend import library as library_module  # noqa: E402
from backend.library import Library, clean_title, music_folder  # noqa: E402
from backend.lyrics import parse  # noqa: E402
import samples  # noqa: E402


def song(title, artist="Band", album="Record", track=1, extra=()):
    return samples.mp3(samples.id3v23([
        samples.id3_text("TIT2", title), samples.id3_text("TPE1", artist), samples.id3_text("TALB", album),
        samples.id3_text("TRCK", str(track)), *extra]), frames=5)


class LibraryBase(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.home = Path(self.tmp.name)
        self.music = self.home / "Music"
        self.music.mkdir()
        self.library = Library(self.music, self.home / "data" / "library.json")

    def tearDown(self):
        self.tmp.cleanup()

    def put(self, relative, data):
        path = self.music / relative
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(data)
        return path


class LibraryTests(LibraryBase):
    def test_albums_from_folders(self):
        self.put("Band/Record/02 - Second.mp3", song("Second", track=2))
        self.put("Band/Record/01 - First.mp3", song("First", track=1))
        self.put("Band/Record/cover.jpg", samples.JPEG)
        self.put("Band/Record/01 - First.lrc", b"[00:01.00]Hi")
        self.put("Mixtape/b.flac", samples.flac([("TITLE", "B"), ("ARTIST", "X")]))
        self.put("Mixtape/a.flac", samples.flac([("TITLE", "A"), ("ARTIST", "Y")]))
        self.put("Mixtape/c.flac", samples.flac([("TITLE", "C"), ("ARTIST", "Z")]))
        self.put("Loose Song.ogg", samples.ogg_vorbis([]))
        self.put(".hidden/secret.mp3", song("Hidden"))
        self.put("Band/Record/notes.txt", b"not music")
        payload = self.library.scan()
        self.assertFalse(payload["missing"])
        albums = {album["title"]: album for album in payload["albums"]}
        self.assertEqual(set(albums), {"Record", "Mixtape", None})
        record = albums["Record"]
        self.assertEqual(record["artist"], "Band")
        self.assertEqual([track["title"] for track in record["tracks"]], ["First", "Second"])
        self.assertEqual([track["lyrics"] for track in record["tracks"]], [True, False])
        self.assertTrue(record["cover"].startswith(record["id"] + "?v="))
        mixtape = albums["Mixtape"]
        self.assertTrue(mixtape["various"])
        self.assertIsNone(mixtape["artist"])
        self.assertEqual([track["title"] for track in mixtape["tracks"]], ["A", "B", "C"])
        loose = albums[None]
        self.assertTrue(loose["loose"])
        self.assertEqual(loose["tracks"][0]["title"], "Loose Song")
        self.assertEqual(payload["albums"][-1], loose)           # loose songs come last
        self.assertNotIn("Hidden", [t["title"] for album in payload["albums"] for t in album["tracks"]])

    def test_untagged_files_use_names(self):
        self.put("Artist Name/Album Name/03. Third Song.mp3", samples.mp3(frames=2))
        self.put("Artist Name/Album Name/1-01_Opening.mp3", samples.mp3(frames=2))
        album = self.library.scan()["albums"][0]
        self.assertEqual((album["title"], album["artist"]), ("Album Name", "Artist Name"))
        self.assertEqual([(t["title"], t["track"]) for t in album["tracks"]], [("Opening", 1), ("Third Song", 3)])
        self.assertEqual(clean_title("99 Luftballons"), "99 Luftballons")
        self.assertEqual(clean_title("07 - "), "07 -")

    def test_links_are_not_followed(self):
        outside = self.home / "outside"
        outside.mkdir()
        (outside / "x.mp3").write_bytes(song("Outside"))
        os.symlink(outside, self.music / "Linked")
        os.symlink(outside / "x.mp3", self.music / "link.mp3")
        self.assertEqual(self.library.scan()["albums"], [])

    def test_track_path_and_swapped_folder(self):
        self.put("Album/a.mp3", song("A"))
        payload = self.library.scan()
        track = payload["albums"][0]["tracks"][0]
        path = self.library.track_path(track["id"])
        self.assertEqual(path, str(self.music / "Album" / "a.mp3"))
        self.assertIsNone(self.library.track_path("0" * 16))
        self.assertIsNone(self.library.track_path(["not", "a", "string"]))
        # The folder is replaced by a link after the scan: the song is no longer served.
        outside = self.home / "elsewhere"
        outside.mkdir()
        (outside / "a.mp3").write_bytes(b"secret")
        os.rename(self.music / "Album", self.home / "moved")
        os.symlink(outside, self.music / "Album")
        self.assertIsNone(self.library.track_path(track["id"]))

    def test_embedded_cover_and_cache(self):
        self.put("Album/a.mp3", song("A", extra=[samples.apic(samples.PNG)]))
        album = self.library.scan()["albums"][0]
        self.assertEqual(self.library.cover(album["id"]), ("image/png", samples.PNG))
        self.assertIsNone(self.library.cover("nope"))
        # A second library reads the tags from the cache.
        again = Library(self.music, self.home / "data" / "library.json")
        with mock.patch.object(library_module, "read_tags", side_effect=AssertionError("read again")):
            self.assertEqual(again.scan()["albums"][0]["tracks"][0]["title"], "A")
        # A changed file is read again.
        self.put("Album/a.mp3", song("A2", extra=[samples.apic(samples.PNG)]) + b"\x00")
        self.assertEqual(again.scan()["albums"][0]["tracks"][0]["title"], "A2")

    def test_missing_music_folder(self):
        library = Library(self.home / "Nothing", self.home / "data" / "x.json")
        payload = library.scan()
        self.assertTrue(payload["missing"])
        self.assertEqual(payload["albums"], [])

    def test_limits(self):
        for index in range(5):
            self.put(f"A{index}/s.mp3", song(f"S{index}"))
        with mock.patch.object(library_module, "MAX_TRACKS", 3):
            payload = self.library.scan()
        self.assertTrue(payload["truncated"])
        self.assertEqual(sum(len(album["tracks"]) for album in payload["albums"]), 3)

    def test_music_folder_from_user_dirs(self):
        self.assertEqual(music_folder(self.home), self.home / "Music")
        config = self.home / ".config"
        config.mkdir()
        (config / "user-dirs.dirs").write_text('XDG_MUSIC_DIR="$HOME/Música"\n')
        self.assertEqual(music_folder(self.home), self.home / "Música")
        (config / "user-dirs.dirs").write_text('XDG_MUSIC_DIR="/etc"\n')
        self.assertEqual(music_folder(self.home), self.home / "Music")


class LyricsTests(LibraryBase):
    def test_lrc_parsing(self):
        parsed = parse("[ar:Someone]\n[offset:+500]\n[00:12.50]Line one\n[00:05.00][00:20.000]Twice\n"
                       "[01:02]<01:02.10>Word <01:03.00>timed\n")
        self.assertTrue(parsed["synced"])
        self.assertEqual(parsed["lines"], [
            {"time": 4.5, "text": "Twice"}, {"time": 12.0, "text": "Line one"},
            {"time": 19.5, "text": "Twice"}, {"time": 61.5, "text": "Word timed"},
        ])
        plain = parse("\n\nFirst\n\nSecond\n\n")
        self.assertEqual(plain, {"synced": False, "lines": [
            {"time": None, "text": "First"}, {"time": None, "text": ""}, {"time": None, "text": "Second"}]})

    def test_sidecar_then_tags(self):
        self.put("Album/Song.mp3", song("Song", extra=[samples.uslt("Embedded words")]))
        self.put("Album/song.LRC", "[00:01.00]Desde el archivo".encode("utf-8"))
        self.put("Album/Other.mp3", song("Other", extra=[samples.uslt("Embedded words")]))
        self.put("Album/Plain.mp3", song("Plain"))
        tracks = {t["title"]: t for t in self.library.scan()["albums"][0]["tracks"]}
        self.assertEqual(self.library.lyrics(tracks["Song"]["id"]),
                         {"synced": True, "lines": [{"time": 1.0, "text": "Desde el archivo"}], "source": "file"})
        self.assertEqual(self.library.lyrics(tracks["Other"]["id"]),
                         {"synced": False, "lines": [{"time": None, "text": "Embedded words"}], "source": "tags"})
        self.assertEqual(self.library.lyrics(tracks["Plain"]["id"]), {"synced": False, "lines": [], "source": None})
        self.assertTrue(tracks["Song"]["lyrics"] and tracks["Other"]["lyrics"])
        self.assertFalse(tracks["Plain"]["lyrics"])
        with self.assertRaises(LookupError):
            self.library.lyrics("f" * 16)

    def test_latin1_lrc(self):
        self.put("A/x.mp3", song("X"))
        self.put("A/x.lrc", "[00:02.00]Canción".encode("latin-1"))
        track = self.library.scan()["albums"][0]["tracks"][0]
        self.assertEqual(self.library.lyrics(track["id"])["lines"][0]["text"], "Canción")


if __name__ == "__main__":
    unittest.main()
