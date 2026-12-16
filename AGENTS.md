# AGENTS.md — Waves

Guide for agents (Claude, Codex, Copilot) working in this repository.

## Development environment

- Host: Windows (user `josev`), PowerShell. Run everything inside WSL.
- WSL: **Ubuntu 24.04** distribution, user `aidem1262`. Always use
  `wsl -d Ubuntu-24.04 -u aidem1262` (plain `wsl` may open the Docker Desktop distribution).
- Project: `/home/aidem1262/Proyectos/Waves`
  (from Windows: `\\wsl.localhost\Ubuntu-24.04\home\aidem1262\Proyectos\Waves`).
- Tools: Node.js 22, pnpm 9, Python 3.12, git and `gh` with GitHub credentials in WSL.
  Node.js and pnpm come from **nvm** and only load in interactive shells: run Node commands with `bash -ic`.

## Repository

- Remote: `https://github.com/Aidem12/Waves.git` (`origin`).
- `main` is the default branch. Work happens on feature branches with pull requests to `testing`,
  then `testing` into `main`, with merge commits.
- Do not merge into `main`, publish releases or force push without authorization.
- No AI attribution: no `Co-Authored-By` trailers for agents and no "Generated with" lines in
  commits or pull requests. The owner is the only contributor.
- Write code, comments, documentation and commit messages in English.
  User-facing text goes in `src/i18n.ts` in every supported language (en, es).

## Structure

- `main.py`: Decky API. Starts the media server and a first scan in the background.
- `backend/library.py`: the Music folder (`XDG_MUSIC_DIR` when it is a direct, visible subfolder of the
  home, else `~/Music`). Every folder with songs is an album (≤ 6 levels, ≤ 5000 folders, ≤ 20 000 songs);
  hidden entries and links are skipped. Ids are a hash of the relative path, so they survive rescans.
  Tags are cached in `DECKY_PLUGIN_RUNTIME_DIR/library.json` by size and `mtime_ns`. Covers: a named image,
  the only image, or the picture in the tags (served on demand, last 24 kept in memory). Lyrics:
  `<song>.lrc` (any case) first, then the tags.
- `backend/tags.py`: standard-library tag and length reader for ID3v2.2–2.4 / ID3v1 (MP3, AAC, WAV chunk),
  FLAC, Ogg Vorbis/Opus, MP4/M4A and WAV. Never raises on damaged files; pictures only if the bytes are an image.
- `backend/online.py`: LRCLIB lyrics (`/api/get` with title, artist, album and length when all are known,
  else `/api/search` with ±3 s on the length, synced first). Answers are cached per track id in
  `DECKY_PLUGIN_RUNTIME_DIR/lyrics/`, misses retried after 3 days, network errors not cached. TLS uses the
  system CA file (`/etc/ssl/certs/ca-certificates.crt`) because Decky's Python may not find it.
- `backend/lyrics.py`: LRC parser (several stamps per line, `[offset:]`, word times removed) and plain text.
- `backend/server.py`: `ThreadingHTTPServer` on `127.0.0.1`, random port and `secrets` token.
  Only `/<token>/track/<id>` (single byte ranges, `206`/`416`) and `/<token>/cover/<album id>`.
  Files are opened with `O_NOFOLLOW` and only while `realpath` still equals the scanned path.
- `backend/playlists.py`: favourites (newest first) and playlists `{id: 12 hex, name ≤ 80, tracks}` as track
  ids in `DECKY_PLUGIN_SETTINGS_DIR/playlists.json` (≤ 200 playlists, ≤ 5000 songs, no repeats; validated on load).
- `backend/state.py`: queue, position, shuffle, repeat and volume in `DECKY_PLUGIN_SETTINGS_DIR/state.json`
  (validated: ids are 16 hex digits, ≤ 5000), and `options.json`: online lyrics on/off.
- `src/player.ts`: the single player (an `HTMLAudioElement` created on first play, outside React so music
  continues with the page and panel closed). Queue and original order for shuffle, repeat off/all/one,
  previous restarts after 3 s, unplayable songs are skipped (at most 3 toasts in a row), state saved
  1.5 s after changes and every 15 s while playing. `usePlayer(true)` also re-renders on time updates.
- `src/index.tsx`: Quick Access panel and the `/waves` page (a stack: library → album → now playing;
  B goes back). X play/pause, L1/R1 previous/next, L2/R2 ∓10 s.
- `src/library.tsx`: library (albums grid in rows like FileTree, songs list in pages of 200), album page,
  mini player, playlists tab and playlist page. `src/menus.tsx`: Y menus and the name / delete dialogs.
  `src/nowplaying.tsx`: Now Playing with lyrics and queue panels (the queue shows the played songs too).
- `src/ui.tsx`: press feedback on every `Button`, `PlayIcon`, `enterDelay` (staggered entrances), covers and the Now Playing backdrop cross-fade (`useCrossfade`: load the new picture,
  fade it in over the old one; lazy covers start near the screen), equalizer and the Apple-style button.
- Tracks have their own `cover`: the song's picture for loose songs and mixes, else the album cover.
- Scrolling: Steam only scrolls until the focused item is visible, so focusing a `.wv-top` row (page
  headers) scrolls the page to the very top. `src/styles.ts`: all CSS (`wv-` classes).
- `src/i18n.ts`: texts and language detection (same as FileTree).
- `tools/package.py`: installable ZIP in `out/` (needs `dist/index.js`).
- `tests/`: Python tests with tiny audio files built in `tests/samples.py`, and `tests/frontend.test.mjs`.

## Backend API

- `get_library(refresh)` → `{base, root, missing, truncated, albums: [{id, title, artist, various, loose, year,
  cover, folder, added, duration, tracks: [{id, album, title, artist, track, disc, duration, lyrics, file, added}]}]}`.
- `get_lyrics(track_id)` → `{synced, lines: [{time, text}], source: file|tags|lrclib|null}`
  (`missing: true` for an unknown id, `error: "offline"`, `instrumental: true`).
- `get_options()`, `set_online_lyrics(enabled)`.
- Lyrics view: each new synced line scrolls back to it and moves the focus there if the focus was in the
  lyrics. The LRCLIB credit sits after the last line, out of sight (the owner did not want it visible).
- `get_state()`, `save_state(state)`.
- `get_collections()`, `set_favorite(id, on)`, `create_playlist(name, ids)` → `{id, collections}`,
  `rename_playlist(id, name)`, `delete_playlist(id)`, `add_to_playlist(id, ids)`, `remove_from_playlist(id, track)`:
  each answers `{favorites, playlists}` (or null when refused).

## Safety rules (do not weaken)

- Read only: Waves never writes, moves or deletes anything in the Music folder.
- No `root` flag. Never follow links; the frontend only sends ids, never paths.
- The media server listens on `127.0.0.1` only, needs the random token, and serves only scanned songs and
  covers (pictures only when the bytes are an image, with `nosniff`).
- No external services, telemetry or credentials, except LRCLIB lyrics, which the owner asked for: only
  title, artist, album and length are sent, and the panel can turn it off.

## Validation

```bash
python3 -W error::ResourceWarning -m unittest discover -s tests -v
python3 -m py_compile main.py backend/*.py
pnpm exec tsc --noEmit
pnpm run build
node --test tests/frontend.test.mjs
git diff --check
```

Do not claim something was validated on a Steam Deck if it was only tested in WSL.

## Releases

- Version in `package.json`; tag `vX.Y.Z` on `main`.
- Build from `main` with `pnpm run build` and `python3 tools/package.py`, then attach
  `out/Waves-vX.Y.Z.zip` to the GitHub release.
