import { toaster } from "@decky/api";
import { Focusable, Menu, MenuItem, showContextMenu } from "@decky/ui";
import { useEffect, useMemo, useRef, useState } from "react";
import { IoPause, IoPlay, IoPlayForward, IoRefresh, IoShuffle, IoSwapVertical } from "react-icons/io5";
import { Album, Track } from "./api";
import { SortKey, formatTime, strings } from "./i18n";
import { player, usePlayer } from "./player";
import { Art, Button, Equalizer, albumArtist, albumTitle, trackArtist } from "./ui";

export type Tab = "albums" | "songs";
const MAINTAIN_X = 2;       // NavEntryPositionPreferences.MAINTAIN_X: up/down keeps the column
const TILE = 172;
const GAP = 14;
const SONGS_PAGE = 200;
const SORTS: SortKey[] = ["recent", "title", "artist"];

const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" });

export function sortAlbums(albums: Album[], sort: SortKey): Album[] {
  const list = [...albums];
  const title = (album: Album) => albumTitle(album);
  if (sort === "recent") list.sort((a, b) => b.added - a.added || collator.compare(title(a), title(b)));
  else if (sort === "artist") list.sort((a, b) => collator.compare(albumArtist(a), albumArtist(b))
    || collator.compare(title(a), title(b)));
  else list.sort((a, b) => Number(a.loose) - Number(b.loose) || collator.compare(title(a), title(b)));
  return list;
}

function allSongs(albums: Album[]): Track[] {
  return albums.flatMap(album => album.tracks).sort((a, b) => collator.compare(a.title, b.title));
}

export function trackMenu(track: Track, openAlbum?: (id: string) => void, target?: EventTarget) {
  const t = strings();
  showContextMenu(<Menu label={track.title}>
    <MenuItem onSelected={() => { player.playNext([track]); toaster.toast({ title: t.playNext, body: track.title }); }}>
      {t.playNext}</MenuItem>
    <MenuItem onSelected={() => { player.addToQueue([track]); toaster.toast({ title: t.addToQueue, body: track.title }); }}>
      {t.addToQueue}</MenuItem>
    {openAlbum && <MenuItem onSelected={() => openAlbum(track.album)}>{t.goToAlbum}</MenuItem>}
  </Menu>, target ?? window);
}

function albumMenu(album: Album, target?: EventTarget) {
  const t = strings();
  const name = albumTitle(album);
  showContextMenu(<Menu label={name}>
    <MenuItem onSelected={() => player.playList(album.tracks)}>{t.play}</MenuItem>
    <MenuItem onSelected={() => player.shuffleAll(album.tracks)}>{t.shuffle}</MenuItem>
    <MenuItem onSelected={() => { player.playNext(album.tracks); toaster.toast({ title: t.playNext, body: name }); }}>
      {t.playNext}</MenuItem>
    <MenuItem onSelected={() => { player.addToQueue(album.tracks); toaster.toast({ title: t.addToQueue, body: name }); }}>
      {t.addToQueue}</MenuItem>
  </Menu>, target ?? window);
}

function useWidth() {
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(1100);
  useEffect(() => {
    const node = box.current;
    if (!node) return;
    setWidth(node.clientWidth || 1100);
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(() => setWidth(node.clientWidth || 1100));
    observer.observe(node);
    return () => observer.disconnect();
  }, []);
  return { box, width };
}

function AlbumGrid({ albums, openAlbum }: { albums: Album[]; openAlbum: (id: string) => void }) {
  const { box, width } = useWidth();
  const columns = Math.max(1, Math.floor((width + GAP) / (TILE + GAP)));
  const rows: Album[][] = [];
  for (let index = 0; index < albums.length; index += columns) rows.push(albums.slice(index, index + columns));
  return <div ref={box}>
    <Focusable className="wv-grid">
      {rows.map(row => <Focusable key={row[0].id} className="wv-grid-row" flow-children="row"
        navEntryPreferPosition={MAINTAIN_X}>
        {row.map(album => <Button key={album.id} className="wv-tile" label={strings().hints.open}
          onActivate={() => openAlbum(album.id)} onOptions={event => albumMenu(album, event.target ?? undefined)}>
          <Art cover={album.cover} size={TILE - 16} />
          <div className="wv-tile-title wv-ellipsis">{albumTitle(album)}</div>
          <div className="wv-tile-sub wv-sub wv-ellipsis">{albumArtist(album)}</div>
        </Button>)}
      </Focusable>)}
    </Focusable>
  </div>;
}

export function SongRow({ track, current, playing, onActivate, onOptions, cover, number, subtitle }: {
  track: Track; current: boolean; playing: boolean; onActivate: () => void; onOptions: (target?: EventTarget) => void;
  cover?: boolean; number?: number | null; subtitle?: string | null;
}) {
  return <Button className={`wv-row ${current ? "wv-current" : ""}`} onActivate={onActivate}
    onOptions={event => onOptions(event.target ?? undefined)}>
    {cover
      ? <div style={{ position: "relative" }}><Art cover={track.cover} size={42} radius={6} />
        {current && <div style={{ position: "absolute", inset: 0, display: "flex", alignItems: "center",
          justifyContent: "center", background: "rgba(0,0,0,.45)", borderRadius: 6 }}><Equalizer playing={playing} /></div>}
      </div>
      : <span className="wv-num">{current ? <Equalizer playing={playing} /> : number ?? ""}</span>}
    <div className="wv-row-main">
      <div className="wv-row-title wv-ellipsis">{track.title}</div>
      {subtitle && <div className="wv-row-sub wv-sub wv-ellipsis">{subtitle}</div>}
    </div>
    <span className="wv-row-time">{track.duration ? formatTime(track.duration) : ""}</span>
  </Button>;
}

export function MiniPlayer({ openNow }: { openNow: () => void }) {
  const t = strings();
  const state = usePlayer();
  const track = state.current;
  if (!track) return null;
  return <Focusable className="wv-mini" flow-children="row">
    <Button className="wv-row" onActivate={openNow} label={t.nowPlaying}>
      <Art cover={track.cover} size={46} radius={8} eager />
      <div className="wv-mini-main" style={{ minWidth: 0 }}>
        <div className="wv-row-title wv-ellipsis" style={{ fontWeight: 600 }}>{track.title}</div>
        <div className="wv-row-sub wv-sub wv-ellipsis">{trackArtist(track)}</div>
      </div>
    </Button>
    <div style={{ flex: 1 }} />
    <Button className="wv-round" onActivate={() => state.toggle()} label={t.hints.playPause}>
      {state.playing ? <IoPause size={24} /> : <IoPlay size={24} />}
    </Button>
    <Button className="wv-round" onActivate={() => state.next()}><IoPlayForward size={24} /></Button>
  </Focusable>;
}

let savedSort: SortKey = "recent";

export function LibraryView({ tab, onTab, openAlbum, openNow }: {
  tab: Tab; onTab: (tab: Tab) => void; openAlbum: (id: string) => void; openNow: () => void;
}) {
  const t = strings();
  const state = usePlayer();
  const [sort, setSortState] = useState<SortKey>(savedSort);
  const [shown, setShown] = useState(SONGS_PAGE);
  const setSort = (value: SortKey) => { savedSort = value; setSortState(value); };
  const library = state.library;
  const albums = useMemo(() => sortAlbums(library?.albums ?? [], sort), [library, sort]);
  const songs = useMemo(() => tab === "songs" ? allSongs(library?.albums ?? []) : [], [library, tab]);
  const current = state.current;
  const chooseSort = (target?: EventTarget) => showContextMenu(<Menu label={t.sort.label}>
    {SORTS.map(item => <MenuItem key={item} onSelected={() => setSort(item)}>
      {item === sort ? "✓ " : ""}{t.sort[item]}</MenuItem>)}
  </Menu>, target ?? window);

  let notice: string | null = null;
  if (!library && state.loading) notice = t.scanning;
  else if (!library && state.failed) notice = t.failed;
  else if (library?.missing) notice = t.missing(library.root);
  else if (library && !library.albums.length) notice = t.emptyHint(library.root);

  return <>
    <div className="wv-header wv-top">
      <div className="wv-large-title">{t.library}</div>
      <Focusable style={{ display: "flex", gap: 10, alignItems: "center" }} flow-children="row">
        <div className="wv-segments">
          {(["albums", "songs"] as Tab[]).map(item => <Button key={item}
            className={`wv-segment ${tab === item ? "wv-on" : ""}`} onActivate={() => onTab(item)}>
            {item === "albums" ? t.albums : t.songs}</Button>)}
        </div>
        {tab === "albums" && <Focusable noFocusRing className="wv-pill" focusClassName="wv-focused"
          onActivate={event => chooseSort(event?.target ?? undefined)}>
          <IoSwapVertical /> {t.sort[sort]}</Focusable>}
        <Button className="wv-pill" onActivate={() => void state.refresh(true)}>
          <IoRefresh /> {state.loading ? t.scanning : t.refresh}</Button>
      </Focusable>
    </div>
    {notice && <div className="wv-note">{notice}</div>}
    {library?.truncated && <div className="wv-note">{t.truncated}</div>}
    {tab === "albums" && albums.length > 0 && <>
      <div className="wv-sub" style={{ margin: "0 8px 10px", fontSize: 14 }}>{t.albumCount(albums.length)}</div>
      <AlbumGrid albums={albums} openAlbum={openAlbum} />
    </>}
    {tab === "songs" && songs.length > 0 && <Focusable className="wv-list">
      <Button className="wv-pill" onActivate={() => state.shuffleAll(songs)}>
        <IoShuffle /> {t.shuffle}</Button>
      <div style={{ height: 10 }} />
      {songs.slice(0, shown).map((track, index) => <SongRow key={track.id} track={track} cover
        current={current?.id === track.id} playing={state.playing}
        subtitle={`${trackArtist(track)} · ${albumTitle(state.album(track.album))}`}
        onActivate={() => state.playList(songs, index, state.shuffle)}
        onOptions={target => trackMenu(track, openAlbum, target)} />)}
      {songs.length > shown && <Button className="wv-pill" onActivate={() => setShown(shown + SONGS_PAGE)}>
        {`+ ${Math.min(SONGS_PAGE, songs.length - shown)}`}</Button>}
    </Focusable>}
    <MiniPlayer openNow={openNow} />
  </>;
}

export function AlbumView({ id, openNow }: { id: string; openNow: () => void }) {
  const t = strings();
  const state = usePlayer();
  const album = state.album(id);
  if (!album) return <div className="wv-note">{state.loading ? t.scanning : t.failed}</div>;
  const artist = albumArtist(album);
  const minutes = Math.max(1, Math.round(album.duration / 60));
  const current = state.current;
  return <>
    <div className="wv-album-head wv-top">
      <Art cover={album.cover} size={240} radius={12} eager />
      <div style={{ minWidth: 0, paddingBottom: 4 }}>
        <div className="wv-album-title">{albumTitle(album)}</div>
        <div className="wv-album-artist wv-accent">{artist}</div>
        <div className="wv-album-meta wv-sub">{album.year ?? ""}</div>
        <Focusable className="wv-album-buttons" flow-children="row">
          <Button className="wv-pill wv-red" preferred onActivate={() => state.playList(album.tracks)}>
            <IoPlay /> {t.play}</Button>
          <Button className="wv-pill wv-red" onActivate={() => state.shuffleAll(album.tracks)}>
            <IoShuffle /> {t.shuffle}</Button>
        </Focusable>
      </div>
    </div>
    <Focusable className="wv-list">
      {album.tracks.map((track, index) => <div key={track.id}>
        {index > 0 && <div className="wv-row-line" />}
        <SongRow track={track} number={track.track ?? index + 1} current={current?.id === track.id}
          playing={state.playing} subtitle={track.artist && track.artist !== album.artist ? track.artist : null}
          onActivate={() => state.playList(album.tracks, index, state.shuffle)}
          onOptions={target => trackMenu(track, undefined, target)} />
      </div>)}
    </Focusable>
    <div className="wv-footer wv-sub">{t.summary(album.tracks.length, minutes)}</div>
    <MiniPlayer openNow={openNow} />
  </>;
}
