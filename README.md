# Waves

A music player for Steam Deck Gaming Mode, made as a [Decky Loader](https://decky.xyz) plugin. It plays
the albums in your Music folder with covers, synced lyrics and a queue, in a dark, blurred style close
to Apple Music. Music keeps playing while you play a game.

## Adding music

Put each album in its own folder inside `~/Music` (the Music folder of the `deck` user). Both layouts work:

```
Music/
├── ILY/                     ← an album
│   ├── cover.jpg
│   ├── 01 - Song.flac
│   └── 01 - Song.lrc        ← optional synced lyrics
└── Fatboy Slim/
    └── You've Come a Long Way, Baby/
        └── 01 Right Here, Right Now.mp3
```

- Every folder with songs is an album, up to six folders deep. Songs right in `Music` show up as **Loose Songs**.
- Title, artist, album, track and year come from the tags (ID3, Vorbis comments, MP4). Without tags,
  the file and folder names are used (`01 - Song.mp3` → track 1, "Song").
- The cover is `cover`, `folder`, `front` or `album` (`.jpg`, `.png`, `.webp`) in the album folder,
  the only image in it, or the picture stored in the songs.
- Lyrics: an `.lrc` file with the same name as the song, then [LRCLIB](https://lrclib.net) (free, no
  account; see below), then the lyrics stored in its tags (used when LRCLIB is off, offline or has none). Lines with times (`[01:02.50]`)
  follow the song; plain text is shown as it is. After moving through the lyrics, the next line brings
  the view back to the line being sung.
- Songs right in `Music` (or in a folder of mixed artists) show their own picture, not one for the whole folder.
- Formats: MP3, AAC/M4A, FLAC, Ogg Vorbis, Opus, WAV and WebM audio (what Steam's browser can play).

You can copy albums from Gaming Mode with FileTree, or over the network or a USB drive.
Open the Library (or choose Refresh) to see new albums: only new or changed files are read again.

## Using it

- **Quick Access panel:** a small Now Playing with the same look (blurred cover, controls, progress and
  volume), and the Library and Now Playing pages. The switches below it are folded under **Settings**.
- **Volume notice:** pressing the volume buttons while music plays shows the song in a Steam notice
  (turn it off with **Show the song when changing the volume**).
- **Library:** albums (by recently added, title or artist), all songs, or playlists. **Y** opens Play Next,
  Add to Queue, Add to Favorites and Add to Playlist.
- **Album:** Play, Shuffle, or start from any song. The "‹" button at the top (or B) goes back.
- **Playlists:** Favorites (songs marked with ♥, also from Now Playing) and your own playlists. Make one
  from the Playlists tab or from Y → Add to Playlist; Y on a playlist renames or deletes it. They are
  kept in Waves' settings, never in the Music folder.
- **Now Playing:** big cover on a blurred background, progress, controls and volume, with lyrics or the
  queue (shuffle and repeat) beside it. The queue is one list without titles: played songs dimmed above, the song playing as a bigger card, and
  what comes next below.
- **Controls on the pages:** **X** play/pause, **L1/R1** previous/next song, **L2/R2** back/forward
  10 seconds, **B** back. On the progress and volume bars, left/right changes them.

Waves remembers the queue, the song and the position, and continues from there after a restart.

## Online lyrics

When a song has no `.lrc` file next to it, Waves asks LRCLIB once (even if its tags hold lyrics), with only the song's title, artist,
album and length, and keeps the answer in its data folder (songs without lyrics are asked again after
three days). Turn it off with **Find lyrics online** in the Quick Access panel.

## How it plays

The plugin's backend starts a small read-only web server on `127.0.0.1` (random port and random
token, never on the network) that only serves songs and covers from the last library scan, by id.
Steam's own browser plays them with an HTML audio element, so no extra programs or codecs are installed.

## Install

Download `Waves-vX.Y.Z.zip` from the [releases](https://github.com/Aidem12/Waves/releases) and install
it in Decky Loader (Settings → Developer → Install Plugin from ZIP).

## Development

```bash
pnpm install
pnpm run build
python3 -m unittest discover -s tests -v
node --test tests/frontend.test.mjs
python3 tools/package.py      # out/Waves-vX.Y.Z.zip
```

## License

BSD-3-Clause.
