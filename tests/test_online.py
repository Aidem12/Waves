import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
sys.path.insert(0, str(Path(__file__).resolve().parent))
from backend.library import Library  # noqa: E402
from backend.online import Offline, OnlineLyrics, RETRY_AFTER, find  # noqa: E402
from backend import state  # noqa: E402
import samples  # noqa: E402

TRACK = "0123456789abcdef"


class FindTests(unittest.TestCase):
    def test_exact_match_first(self):
        asked = []

        def ask(endpoint, params):
            asked.append(endpoint)
            return {"duration": 200, "syncedLyrics": "[00:01.00]A", "plainLyrics": "A"}

        self.assertEqual(find("Song", "Band", "Record", 200.4, ask)["syncedLyrics"], "[00:01.00]A")
        self.assertEqual(asked, ["get"])

    def test_search_prefers_synced_and_close_length(self):
        results = [
            {"duration": 260, "syncedLyrics": "[00:01.00]far", "plainLyrics": "far"},
            {"duration": 201, "syncedLyrics": None, "plainLyrics": "plain only"},
            {"duration": 202, "syncedLyrics": "[00:01.00]good", "plainLyrics": "good"},
            {"duration": 200, "syncedLyrics": "", "plainLyrics": ""},
        ]
        answers = {"get": None, "search": results}
        best = find("Song", "Band", "Record", 200, lambda endpoint, params: answers[endpoint])
        self.assertEqual(best["plainLyrics"], "good")
        self.assertIsNone(find("Song", "Band", None, 100, lambda endpoint, params: answers[endpoint]))
        self.assertIsNone(find("", "Band", None, 100, lambda endpoint, params: answers[endpoint]))


class CacheTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.now = 1000.0
        self.asked = 0
        self.answer = None
        self.online = OnlineLyrics(self.tmp.name, ask=self.ask, clock=lambda: self.now)

    def tearDown(self):
        self.tmp.cleanup()

    def ask(self, endpoint, params):
        self.asked += 1
        if self.answer == "offline":
            raise Offline("no network")
        return self.answer

    def test_cache_and_retry(self):
        details = {"title": "Song", "artist": None, "album": None, "duration": None}
        self.assertIsNone(self.online.lyrics(TRACK, details))
        self.assertIsNone(self.online.lyrics(TRACK, details))
        self.assertEqual(self.asked, 1)                           # "nothing found" is kept for a while
        self.now += RETRY_AFTER + 1
        self.answer = [{"plainLyrics": "Line one\nLine two"}]
        self.assertEqual(self.online.lyrics(TRACK, details)["lines"][1], {"time": None, "text": "Line two"})
        self.assertEqual(self.asked, 2)
        self.assertIsNone(self.online.lyrics("../../etc", details))

    def test_offline_is_not_cached(self):
        details = {"title": "Song", "artist": "A", "album": "B", "duration": 10}
        self.answer = "offline"
        with self.assertRaises(Offline):
            self.online.lyrics(TRACK, details)
        self.answer = {"instrumental": True}
        self.assertEqual(self.online.lyrics(TRACK, details)["instrumental"], True)

    def test_options(self):
        self.assertEqual(state.clean_options({"online_lyrics": False, "other": 1}),
                         {"online_lyrics": False, "volume_toast": True})
        self.assertEqual(state.clean_options({"online_lyrics": "no", "volume_toast": False}),
                         {"online_lyrics": True, "volume_toast": False})


class CoverTests(unittest.TestCase):
    def test_loose_songs_keep_their_own_picture(self):
        with tempfile.TemporaryDirectory() as folder:
            music = Path(folder) / "Music"
            music.mkdir()
            png_a, png_b = samples.PNG + b"a", samples.PNG + b"b"
            (music / "a.mp3").write_bytes(samples.mp3(samples.id3v23([samples.id3_text("TIT2", "A"), samples.apic(png_a)])))
            (music / "b.mp3").write_bytes(samples.mp3(samples.id3v23([samples.id3_text("TIT2", "B"), samples.apic(png_b)])))
            (music / "c.mp3").write_bytes(samples.mp3(samples.id3v23([samples.id3_text("TIT2", "C")])))
            album_folder = music / "Album"
            album_folder.mkdir()
            for name in ("x", "y"):
                (album_folder / f"{name}.mp3").write_bytes(samples.mp3(samples.id3v23([samples.apic(png_a)])))
            library = Library(music, Path(folder) / "cache.json")
            albums = {album["loose"]: album for album in library.scan()["albums"]}
            loose = {track["title"]: track for track in albums[True]["tracks"]}
            self.assertTrue(loose["A"]["cover"].startswith(loose["A"]["id"] + "?v="))
            self.assertEqual(library.cover(loose["A"]["id"]), ("image/png", png_a))
            self.assertEqual(library.cover(loose["B"]["id"]), ("image/png", png_b))
            self.assertEqual(loose["C"]["cover"], albums[True]["cover"])   # no picture: the album's
            # A normal album shares one cover.
            album = albums[False]
            self.assertEqual({track["cover"] for track in album["tracks"]}, {album["cover"]})
            self.assertEqual(library.details_of(loose["A"]["id"]),
                             {"title": "A", "artist": None, "album": None, "duration": loose["A"]["duration"]})


if __name__ == "__main__":
    unittest.main()
