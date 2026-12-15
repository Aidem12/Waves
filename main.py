import asyncio
import os

import decky

from backend import state as saved
from backend.library import Library, music_folder
from backend.server import MediaServer


class Plugin:
    def _setup(self, home, settings_dir, runtime_dir):
        self.root = music_folder(home)
        self.library = Library(self.root, os.path.join(runtime_dir, "library.json"))
        self.server = MediaServer(self.library)
        self.state_path = os.path.join(settings_dir, "state.json")
        self.scanning = None

    async def _main(self):
        self._setup(decky.DECKY_USER_HOME, decky.DECKY_PLUGIN_SETTINGS_DIR, decky.DECKY_PLUGIN_RUNTIME_DIR)
        if os.geteuid() == 0:
            decky.logger.info("Waves runs as root; it only reads the music folder")
        await asyncio.to_thread(self.server.start)
        self.scanning = asyncio.create_task(self._scan())
        decky.logger.info("Waves ready: %s", self.root)

    async def _scan(self):
        return await asyncio.to_thread(self.library.scan)

    async def _unload(self):
        if self.scanning:
            try:
                await asyncio.wait_for(self.scanning, 30)
            except (asyncio.TimeoutError, Exception):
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
        try:
            return await asyncio.to_thread(self.library.lyrics, track_id)
        except LookupError:
            return {"synced": False, "lines": [], "missing": True}

    async def get_state(self):
        return await asyncio.to_thread(saved.load, self.state_path)

    async def save_state(self, state):
        state = saved.clean(state)
        try:
            await asyncio.to_thread(saved.save, self.state_path, state)
        except OSError:
            return False
        return True
