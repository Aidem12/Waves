import asyncio
import os

import decky

from backend import state as saved
from backend.library import Library, music_folder
from backend.online import Offline, OnlineLyrics
from backend.server import MediaServer


class Plugin:
    def _setup(self, home, settings_dir, runtime_dir):
        self.root = music_folder(home)
        self.library = Library(self.root, os.path.join(runtime_dir, "library.json"))
        self.server = MediaServer(self.library)
        self.online = OnlineLyrics(os.path.join(runtime_dir, "lyrics"))
        self.state_path = os.path.join(settings_dir, "state.json")
        self.options_path = os.path.join(settings_dir, "options.json")
        self.options = saved.load_options(self.options_path)
        self.scanning = None

    async def _main(self):
        self._setup(decky.DECKY_USER_HOME, decky.DECKY_PLUGIN_SETTINGS_DIR, decky.DECKY_PLUGIN_RUNTIME_DIR)
        await asyncio.to_thread(self.server.start)
        self.scanning = asyncio.create_task(self._scan())
        decky.logger.info("Waves ready: %s", self.root)

    async def _scan(self):
        return await asyncio.to_thread(self.library.scan)

    async def _unload(self):
        if self.scanning:
            try:
                await asyncio.wait_for(self.scanning, 30)
            except Exception:
                pass
        await asyncio.to_thread(self.server.stop)

    async def get_library(self, refresh=False):
        """{base, root, missing, truncated, albums}. refresh=True scans again (only changed files are read)."""
        if refresh is not True and self.scanning and not self.scanning.done():
            await self.scanning
        payload = self.library.current()
        if refresh is True or payload is None:
            payload = await self._scan()
        return {**payload, "base": self.server.base}

    async def get_lyrics(self, track_id):
        """Lyrics of a song: its .lrc file, its tags, then LRCLIB (when allowed). Includes the timing offset."""
        offset = self.options["offsets"].get(track_id, 0.0) if isinstance(track_id, str) else 0.0
        try:
            found = await asyncio.to_thread(self.library.lyrics, track_id)
        except LookupError:
            return {"synced": False, "lines": [], "missing": True, "offset": 0.0}
        if not found["lines"] and self.options["online_lyrics"]:
            details = self.library.details_of(track_id)
            try:
                online = await asyncio.to_thread(self.online.lyrics, track_id, details)
            except Offline as error:
                decky.logger.info("LRCLIB not reachable: %s", error)
                return {**found, "error": "offline", "offset": offset}
            if online:
                found = online
        return {**found, "offset": offset}

    async def get_options(self):
        return self.options

    async def _save_options(self):
        try:
            await asyncio.to_thread(saved.save, self.options_path, self.options)
        except OSError:
            pass
        return self.options

    async def set_online_lyrics(self, enabled):
        if type(enabled) is bool:
            self.options["online_lyrics"] = enabled
        return await self._save_options()

    async def set_lyrics_offset(self, track_id, offset):
        cleaned = saved.clean_options({"offsets": {track_id: offset}})["offsets"]
        if isinstance(track_id, str):
            self.options["offsets"].pop(track_id, None)
            self.options["offsets"].update(cleaned)
            self.options = saved.clean_options(self.options)
        return await self._save_options()

    async def get_state(self):
        return await asyncio.to_thread(saved.load, self.state_path)

    async def save_state(self, state):
        state = saved.clean(state)
        try:
            await asyncio.to_thread(saved.save, self.state_path, state)
        except OSError:
            return False
        return True
