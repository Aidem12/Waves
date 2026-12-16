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
- Lyrics: an `.lrc` file with the same name as the song, the lyrics stored in its tags, or, for songs
  without any, [LRCLIB](https://lrclib.net) (free, no account; see below). Lines with times (`[01:02.50]`)
  follow the song; plain text is shown as it is. If the lyrics run early or late, **Earlier** / **Later**
  under them move them in half-second steps, kept for that song.
- Songs right in `Music` (or in a folder of mixed artists) show their own picture, not one for the whole folder.
- Formats: MP3, AAC/M4A, FLAC, Ogg Vorbis, Opus, WAV and WebM audio (what Steam's browser can play).

You can copy albums from Gaming Mode with FileTree, or over the network or a USB drive.
Open the Library (or choose Refresh) to see new albums: only new or changed files are read again.

## Using it

- **Quick Access panel:** what is playing, previous / play / next, volume, and the Library and Now Playing pages.
- **Library:** albums (by recently added, title or artist) or all songs. **Y** opens Play Next / Add to Queue.
- **Album:** Play, Shuffle, or start from any song.
- **Now Playing:** big cover on a blurred background, progress, controls and volume, with lyrics or the
  queue (shuffle and repeat) beside it.
- **Controls on the pages:** **X** play/pause, **L1/R1** previous/next song, **L2/R2** back/forward
  10 seconds, **B** back. On the progress and volume bars, left/right changes them.

Waves remembers the queue, the song and the position, and continues from there after a restart.

## Online lyrics

When a song has no lyrics of its own, Waves asks LRCLIB once, with only the song's title, artist,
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
