import asyncio
import http.client
import sys
import tempfile
import types
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
sys.path.insert(0, str(Path(__file__).resolve().parent))
from backend.library import Library  # noqa: E402
from backend.server import MediaServer, byte_range  # noqa: E402
from backend import state  # noqa: E402
import samples  # noqa: E402

decky = types.ModuleType("decky")
decky.logger = types.SimpleNamespace(info=lambda *a: None)
sys.modules["decky"] = decky
import main  # noqa: E402


class ServerTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        home = Path(self.tmp.name)
        music = home / "Music" / "Album"
        music.mkdir(parents=True)
        self.audio = samples.mp3(frames=20)
        (music / "a.mp3").write_bytes(self.audio)
        (music / "cover.png").write_bytes(samples.PNG)
        self.library = Library(home / "Music", home / "cache.json")
        self.album = self.library.scan()["albums"][0]
        self.track = self.album["tracks"][0]["id"]
        self.server = MediaServer(self.library)
        self.server.start()
        self.port = self.server.httpd.server_address[1]

    def tearDown(self):
        self.server.stop()
        self.tmp.cleanup()

    def get(self, path, headers=None, method="GET"):
        connection = http.client.HTTPConnection("127.0.0.1", self.port, timeout=5)
        try:
            connection.request(method, path, headers=headers or {})
            response = connection.getresponse()
            return response.status, dict(response.getheaders()), response.read()
        finally:
            connection.close()

    def test_whole_file_and_ranges(self):
        token = self.server.token
        self.assertTrue(self.server.base.startswith("http://127.0.0.1:"))
        status, headers, body = self.get(f"/{token}/track/{self.track}")
        self.assertEqual((status, headers["Content-Type"], body), (200, "audio/mpeg", self.audio))
        self.assertEqual(headers["Accept-Ranges"], "bytes")
        status, headers, body = self.get(f"/{token}/track/{self.track}", {"Range": "bytes=100-199"})
        self.assertEqual((status, body), (206, self.audio[100:200]))
        self.assertEqual(headers["Content-Range"], f"bytes 100-199/{len(self.audio)}")
        status, _, body = self.get(f"/{token}/track/{self.track}", {"Range": "bytes=-10"})
        self.assertEqual((status, body), (206, self.audio[-10:]))
        status, headers, _ = self.get(f"/{token}/track/{self.track}", {"Range": f"bytes={len(self.audio)}-"})
        self.assertEqual((status, headers["Content-Range"]), (416, f"bytes */{len(self.audio)}"))
        status, headers, body = self.get(f"/{token}/track/{self.track}", method="HEAD")
        self.assertEqual((status, headers["Content-Length"], body), (200, str(len(self.audio)), b""))

    def test_cover(self):
        status, headers, body = self.get(f"/{self.server.token}/cover/{self.album['id']}")
        self.assertEqual((status, headers["Content-Type"], body), (200, "image/png", samples.PNG))

    def test_refuses_anything_else(self):
        token = self.server.token
        for path in [f"/wrong/track/{self.track}", f"/{token}/track/{'0' * 16}", f"/{token}/file/{self.track}",
                     f"/{token}/track/../../etc/passwd", f"/{token}/cover/nothing", "/", f"/{token}"]:
            self.assertEqual(self.get(path)[0], 404, path)

    def test_byte_range(self):
        self.assertIsNone(byte_range(None, 10))
        self.assertEqual(byte_range("bytes=0-", 10), (0, 9))
        self.assertEqual(byte_range("bytes=5-100", 10), (5, 9))
        self.assertEqual(byte_range("bytes=-3", 10), (7, 9))
        self.assertIsNone(byte_range("bytes=0-1,4-5", 10))
        self.assertFalse(byte_range("bytes=10-", 10))
        self.assertFalse(byte_range("bytes=5-2", 10))


class StateTests(unittest.TestCase):
    def test_clean(self):
        good = "0123456789abcdef"
        cleaned = state.clean({"queue": [good, "bad", 3, good], "index": 1, "position": -4, "shuffle": "yes",
                               "repeat": "forever", "volume": 2})
        self.assertEqual(cleaned, {"queue": [good, good], "original": [good, good], "index": 1, "position": 0.0,
                                   "shuffle": False, "repeat": "off", "volume": 1.0})
        self.assertEqual(state.clean(None), state.default())
        self.assertEqual(state.clean({"queue": [good], "index": 9})["index"], 0)
        self.assertEqual(state.clean({"position": float("nan")})["position"], 0.0)


class PluginTests(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.home = Path(self.tmp.name)
        (self.home / "Music" / "Album").mkdir(parents=True)
        (self.home / "Music" / "Album" / "s.flac").write_bytes(samples.flac([("TITLE", "S")]))
        decky.DECKY_USER_HOME = str(self.home)
        decky.DECKY_PLUGIN_SETTINGS_DIR = str(self.home / "settings")
        decky.DECKY_PLUGIN_RUNTIME_DIR = str(self.home / "data")
        self.plugin = main.Plugin()
        await self.plugin._main()

    async def asyncTearDown(self):
        await self.plugin._unload()
        self.tmp.cleanup()

    async def test_library_lyrics_and_state(self):
        library = await self.plugin.get_library()
        self.assertTrue(library["base"].startswith("http://127.0.0.1:"))
        track = library["albums"][0]["tracks"][0]
        self.assertEqual(track["title"], "S")
        (self.home / "Music" / "Album" / "t.flac").write_bytes(samples.flac([("TITLE", "T")]))
        self.assertEqual(len((await self.plugin.get_library())["albums"][0]["tracks"]), 1)
        self.assertEqual(len((await self.plugin.get_library(True))["albums"][0]["tracks"]), 2)
        # No lyrics in the folder or the tags: LRCLIB is asked with the song's details (simulated here).
        asked = []

        def ask(endpoint, params):
            asked.append((endpoint, params))
            return [{"duration": 10, "syncedLyrics": "[00:01.00]Hola", "plainLyrics": "Hola"}]

        self.plugin.online.ask = ask
        lyrics = await self.plugin.get_lyrics(track["id"])
        self.assertEqual(lyrics, {"synced": True, "lines": [{"time": 1.0, "text": "Hola"}], "source": "lrclib"})
        self.assertEqual(asked, [("search", {"track_name": "S"})])
        await self.plugin.get_lyrics(track["id"])
        self.assertEqual(len(asked), 1)                       # kept in the cache
        # Turned off: nothing is asked.
        self.assertFalse((await self.plugin.set_online_lyrics(False))["online_lyrics"])
        self.assertEqual(await self.plugin.get_options(), {"online_lyrics": False, "volume_toast": True})
        self.assertFalse((await self.plugin.set_volume_toast(False))["volume_toast"])
        self.assertTrue((await self.plugin.set_volume_toast("yes"))["online_lyrics"] is False)
        self.assertTrue((await self.plugin.get_lyrics("x"))["missing"])
        self.assertEqual((await self.plugin.get_state())["queue"], [])
        self.assertTrue(await self.plugin.save_state({"queue": [track["id"]], "index": 0, "position": 12.5,
                                                      "repeat": "all", "volume": 0.5}))
        restored = await self.plugin.get_state()
        self.assertEqual((restored["queue"], restored["position"], restored["repeat"], restored["volume"]),
                         ([track["id"]], 12.5, "all", 0.5))

    async def test_favorites_and_playlists(self):
        track = (await self.plugin.get_library())["albums"][0]["tracks"][0]["id"]
        self.assertEqual((await self.plugin.set_favorite(track, True))["favorites"], [track])
        self.assertIsNone(await self.plugin.set_favorite("x", True))
        made = await self.plugin.create_playlist("Mix", [track])
        self.assertEqual(made["collections"]["playlists"][0]["tracks"], [track])
        self.assertIsNone(await self.plugin.create_playlist(""))
        self.assertEqual((await self.plugin.remove_from_playlist(made["id"], track))["playlists"][0]["tracks"], [])
        self.assertEqual((await self.plugin.rename_playlist(made["id"], "Gym"))["playlists"][0]["name"], "Gym")
        self.assertEqual((await self.plugin.delete_playlist(made["id"]))["playlists"], [])
        self.assertIsNone(await self.plugin.add_to_playlist(made["id"], [track]))
        self.assertEqual((await self.plugin.get_collections())["favorites"], [track])

    async def test_lrclib_before_lyrics_in_tags(self):
        folder = self.home / "Music" / "Album"
        (folder / "l.flac").write_bytes(samples.flac([("TITLE", "L"), ("LYRICS", "De la etiqueta")]))
        (folder / "m.flac").write_bytes(samples.flac([("TITLE", "M"), ("LYRICS", "Solo la etiqueta")]))
        tracks = {t["title"]: t["id"] for t in (await self.plugin.get_library(True))["albums"][0]["tracks"]}

        def ask(endpoint, params):
            if params.get("track_name") == "L":
                return [{"duration": 10, "syncedLyrics": "[00:01.00]De internet", "plainLyrics": "De internet"}]
            return []

        self.plugin.online.ask = ask
        found = await self.plugin.get_lyrics(tracks["L"])
        self.assertEqual((found["source"], found["lines"][0]["text"]), ("lrclib", "De internet"))
        # LRCLIB has nothing: the lyrics in the tags are shown.
        found = await self.plugin.get_lyrics(tracks["M"])
        self.assertEqual((found["source"], found["lines"][0]["text"]), ("tags", "Solo la etiqueta"))
        # Turned off: the tags again, without asking.
        await self.plugin.set_online_lyrics(False)
        self.assertEqual((await self.plugin.get_lyrics(tracks["L"]))["source"], "tags")


if __name__ == "__main__":
    unittest.main()
