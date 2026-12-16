import asyncio
import os

import decky

from backend import state as saved
from backend.library import Library, music_folder
from backend.online import Offline, OnlineLyrics
from backend.playlists import Playlists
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
        self.collections = Playlists(os.path.join(settings_dir, "playlists.json"))
        self.collections_lock = asyncio.Lock()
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
        """Lyrics of a song: its .lrc file, then LRCLIB (when allowed), then the lyrics in its tags.

        The owner prefers LRCLIB over lyrics embedded in the file (often plain or badly timed); those
        are only shown when LRCLIB is off, unreachable or has nothing for the song.
        """
        try:
            found = await asyncio.to_thread(self.library.lyrics, track_id)
        except LookupError:
            return {"synced": False, "lines": [], "missing": True}
        if found.get("source") == "file" or not self.options["online_lyrics"]:
            return found
        details = self.library.details_of(track_id)
        try:
            online = await asyncio.to_thread(self.online.lyrics, track_id, details)
        except Offline as error:
            decky.logger.info("LRCLIB not reachable: %s", error)
            return found if found["lines"] else {**found, "error": "offline"}
        if online and (online.get("lines") or not found["lines"]):
            return online
        return found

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

    async def set_volume_toast(self, enabled):
        if type(enabled) is bool:
            self.options["volume_toast"] = enabled
        return await self._save_options()

    # Favourites and playlists. Every call answers with all of them: {favorites, playlists: [{id, name, tracks}]}.
    async def get_collections(self):
        return self.collections.data

    async def _change(self, action, *args):
        try:
            async with self.collections_lock:
                return await asyncio.to_thread(action, *args)
        except (LookupError, ValueError):
            return None

    async def set_favorite(self, track_id, on):
        return await self._change(self.collections.set_favorite, track_id, on)

    async def create_playlist(self, name, tracks=None):
        """{id, collections}, or None for an empty name or too many playlists."""
        created = await self._change(self.collections.create, name, tracks)
        return {"id": created, "collections": self.collections.data} if created else None

    async def rename_playlist(self, playlist_id, name):
        return await self._change(self.collections.rename, playlist_id, name)

    async def delete_playlist(self, playlist_id):
        return await self._change(self.collections.delete, playlist_id)

    async def add_to_playlist(self, playlist_id, tracks):
        return await self._change(self.collections.add, playlist_id, tracks)

    async def remove_from_playlist(self, playlist_id, track_id):
        return await self._change(self.collections.remove, playlist_id, track_id)

    async def get_state(self):
        return await asyncio.to_thread(saved.load, self.state_path)

    async def save_state(self, state):
        state = saved.clean(state)
        try:
            await asyncio.to_thread(saved.save, self.state_path, state)
        except OSError:
            return False
        return True
