import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from backend import playlists  # noqa: E402

A = "0123456789abcdef"
B = "fedcba9876543210"
C = "00000000000000aa"


class CleanTest(unittest.TestCase):
    def test_drops_wrong_entries(self):
        data = playlists.clean({
            "favorites": [A, A, "../x", 3, B],
            "playlists": [
                {"id": "aaaaaaaaaaaa", "name": "  Road\n trip ", "tracks": [A, "nope"]},
                {"id": "aaaaaaaaaaaa", "name": "Same id", "tracks": []},
                {"id": "short", "name": "Bad id", "tracks": []},
                {"id": "bbbbbbbbbbbb", "name": "   ", "tracks": []},
                "junk",
            ],
        })
        self.assertEqual(data["favorites"], [A, B])
        self.assertEqual(data["playlists"], [{"id": "aaaaaaaaaaaa", "name": "Road trip", "tracks": [A]}])
        self.assertEqual(playlists.clean(None), playlists.default())
        self.assertEqual(playlists.clean_name("x" * 200), "x" * playlists.MAX_NAME)


class PlaylistsTest(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.path = Path(self.tmp.name) / "playlists.json"

    def tearDown(self):
        self.tmp.cleanup()

    def test_favorites(self):
        store = playlists.Playlists(self.path)
        store.set_favorite(A, True)
        store.set_favorite(B, True)
        store.set_favorite(A, True)
        self.assertEqual(store.data["favorites"], [A, B])          # newest first, no repeats
        store.set_favorite(B, False)
        self.assertEqual(playlists.Playlists(self.path).data["favorites"], [A])   # saved
        with self.assertRaises(ValueError):
            store.set_favorite("../../etc", True)

    def test_playlists(self):
        store = playlists.Playlists(self.path)
        first = store.create("Mix", [A, A, B])
        self.assertTrue(playlists.valid_id(first))
        self.assertEqual(store.data["playlists"][0]["tracks"], [A, B])
        store.add(first, [B, C])
        self.assertEqual(store.data["playlists"][0]["tracks"], [A, B, C])
        store.remove(first, B)
        store.rename(first, "Gym")
        again = playlists.Playlists(self.path).data["playlists"]
        self.assertEqual(again, [{"id": first, "name": "Gym", "tracks": [A, C]}])
        with self.assertRaises(ValueError):
            store.create("  ")
        with self.assertRaises(LookupError):
            store.add("000000000000", [A])
        store.delete(first)
        self.assertEqual(playlists.Playlists(self.path).data["playlists"], [])

    def test_damaged_file(self):
        self.path.write_text("{not json", encoding="utf8")
        self.assertEqual(playlists.Playlists(self.path).data, playlists.default())


if __name__ == "__main__":
    unittest.main()
