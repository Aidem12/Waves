import { Focusable, Menu, MenuItem, showContextMenu } from "@decky/ui";
import { ReactNode, useEffect, useMemo, useRef, useState } from "react";
import {
  IoAdd, IoChevronBack, IoEllipsisHorizontal, IoHeart, IoMusicalNotes, IoPlay, IoPlayForward, IoRefresh, IoShuffle,
  IoSwapVertical,
} from "react-icons/io5";
import { Album, Track } from "./api";
import { albumMenu, newPlaylist, playlistMenu, trackMenu } from "./menus";
import { SortKey, formatTime, strings } from "./i18n";
import { usePlayer } from "./player";
import { Art, Button, Equalizer, PlayIcon, albumArtist, albumTitle, enterDelay, trackArtist } from "./ui";

export type Tab = "albums" | "songs" | "playlists";
export const FAVORITES = "favorites";
const TABS: Tab[] = ["albums", "songs", "playlists"];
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
      {rows.map((row, rowIndex) => <Focusable key={row[0].id} className="wv-grid-row" flow-children="row"
        navEntryPreferPosition={MAINTAIN_X}>
        {row.map((album, column) => <div key={album.id} className="wv-enter" style={enterDelay(rowIndex * columns + column, 30, 18)}>
        <Button className="wv-tile" label={strings().hints.open}
          onActivate={() => openAlbum(album.id)} onOptions={event => albumMenu(album, event.target ?? undefined)}>
          <Art cover={album.cover} size={TILE - 16} />
          <div className="wv-tile-title wv-ellipsis">{albumTitle(album)}</div>
          <div className="wv-tile-sub wv-sub wv-ellipsis">{albumArtist(album)}</div>
        </Button></div>)}
      </Focusable>)}
    </Focusable>
  </div>;
}

export function SongRow({ track, current, playing, onActivate, onOptions, cover, number, subtitle, enter, big }: {
  track: Track; current: boolean; playing: boolean; onActivate: () => void; onOptions: (target?: EventTarget) => void;
  cover?: boolean; number?: number | null; subtitle?: string | null;
  /** Position in the list: the row slides in after the ones above it. */
  enter?: number;
  /** The song playing in the queue: a bigger card. */
  big?: boolean;
}) {
  const row = <Button className={`wv-row ${current ? "wv-current" : ""} ${big ? "wv-big" : ""}`} onActivate={onActivate}
    onOptions={event => onOptions(event.target ?? undefined)}>
    {cover
      ? <div style={{ position: "relative" }}><Art cover={track.cover} size={big ? 58 : 42} radius={big ? 9 : 6} />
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
  return enter == null ? row : <div className="wv-enter" style={enterDelay(enter)}>{row}</div>;
}

export function MiniPlayer({ openNow }: { openNow: () => void }) {
  const t = strings();
  const state = usePlayer();
  const track = state.current;
  if (!track) return null;
  return <Focusable className="wv-mini" flow-children="row">
    <Button className="wv-row" onActivate={openNow} label={t.nowPlaying}>
      <Art cover={track.cover} size={46} radius={8} eager />
      <div key={track.id} className="wv-mini-main wv-fade" style={{ minWidth: 0 }}>
        <div className="wv-row-title wv-ellipsis" style={{ fontWeight: 600 }}>{track.title}</div>
        <div className="wv-row-sub wv-sub wv-ellipsis">{trackArtist(track)}</div>
      </div>
    </Button>
    <div style={{ flex: 1 }} />
    <Button className="wv-round" onActivate={() => state.toggle()} label={t.hints.playPause}>
      <PlayIcon playing={state.playing} size={24} />
    </Button>
    <Button className="wv-round" onActivate={() => state.next()}><IoPlayForward size={24} /></Button>
  </Focusable>;
}

let savedSort: SortKey = "recent";

export function LibraryView({ tab, onTab, openAlbum, openPlaylist, openNow }: {
  tab: Tab; onTab: (tab: Tab) => void; openAlbum: (id: string) => void; openPlaylist: (id: string) => void;
  openNow: () => void;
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
  const last = useRef({ tab, motion: "" });
  if (last.current.tab !== tab) {
    last.current = { tab, motion: TABS.indexOf(tab) > TABS.indexOf(last.current.tab) ? "wv-from-right" : "wv-from-left" };
  }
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
      <Focusable className="wv-header-row" flow-children="row">
        <div className="wv-large-title">{t.library}</div>
        <Button className={`wv-pill ${state.loading ? "wv-busy" : ""}`} onActivate={() => { if (!state.loading) void state.refresh(true); }}
          label={state.loading ? t.scanning : t.refresh}>
          <IoRefresh className={state.loading ? "wv-spin" : ""} /> {t.refresh}</Button>
      </Focusable>
      <Focusable className="wv-header-row" flow-children="row">
        <div className="wv-segments">
          <div className="wv-seg-thumb" style={{ transform: `translateX(${Math.max(0, TABS.indexOf(tab)) * 100}%)` }} />
          {TABS.map(item => <Button key={item}
            className={`wv-segment ${tab === item ? "wv-on" : ""}`} onActivate={() => onTab(item)}>
            {item === "albums" ? t.albums : item === "songs" ? t.songs : t.playlists}</Button>)}
        </div>
        {tab === "albums" && <Focusable noFocusRing className="wv-pill" focusClassName="wv-focused"
          onActivate={event => chooseSort(event?.target ?? undefined)}>
          <IoSwapVertical /> {t.sort[sort]}</Focusable>}
      </Focusable>
    </div>
    <div key={tab} className={last.current.motion}>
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
      {songs.slice(0, shown).map((track, index) => <SongRow key={track.id} track={track} cover enter={index}
        current={current?.id === track.id} playing={state.playing}
        subtitle={`${trackArtist(track)} · ${albumTitle(state.album(track.album))}`}
        onActivate={() => state.playList(songs, index, state.shuffle)}
        onOptions={target => trackMenu(track, { openAlbum, target })} />)}
      {songs.length > shown && <Button className="wv-pill" onActivate={() => setShown(shown + SONGS_PAGE)}>
        {`+ ${Math.min(SONGS_PAGE, songs.length - shown)}`}</Button>}
    </Focusable>}
    {tab === "playlists" && library && <PlaylistGrid openPlaylist={openPlaylist} />}
    </div>
    <MiniPlayer openNow={openNow} />
  </>;
}

type PlaylistTile = { kind: "favorites" } | { kind: "playlist"; id: string } | { kind: "new" };

/** Favorites first, then the playlists, then a tile to make a new one. */
function PlaylistGrid({ openPlaylist }: { openPlaylist: (id: string) => void }) {
  const t = strings();
  const state = usePlayer();
  const { box, width } = useWidth();
  const columns = Math.max(1, Math.floor((width + GAP) / (TILE + GAP)));
  const tiles: PlaylistTile[] = [{ kind: "favorites" },
    ...state.collections.playlists.map(item => ({ kind: "playlist" as const, id: item.id })), { kind: "new" }];
  const rows: PlaylistTile[][] = [];
  for (let index = 0; index < tiles.length; index += columns) rows.push(tiles.slice(index, index + columns));
  const tile = (item: PlaylistTile) => {
    if (item.kind === "new") {
      return <Button key="new" className="wv-tile" label={t.newPlaylist} onActivate={() => newPlaylist([], openPlaylist)}>
        <div className="wv-art wv-new-art" style={{ width: TILE - 16, height: TILE - 16, borderRadius: 10 }}>
          <IoAdd size={56} /></div>
        <div className="wv-tile-title wv-ellipsis">{t.newPlaylist}</div>
        <div className="wv-tile-sub wv-sub">&nbsp;</div>
      </Button>;
    }
    const favorites = item.kind === "favorites";
    const playlist = item.kind === "playlist" ? state.playlist(item.id) : null;
    const ids = favorites ? state.collections.favorites : playlist?.tracks ?? [];
    const count = state.tracksOf(ids).length;
    const id = favorites ? FAVORITES : item.id;
    return <Button key={id} className="wv-tile" label={t.hints.open} onActivate={() => openPlaylist(id)}
      onOptions={favorites ? undefined : event => playlistMenu(id, event.target ?? undefined)}>
      <PlaylistArt id={id} size={TILE - 16} />
      <div className="wv-tile-title wv-ellipsis">{favorites ? t.favorites : playlist?.name}</div>
      <div className="wv-tile-sub wv-sub wv-ellipsis">{t.songCount(count)}</div>
    </Button>;
  };
  return <div ref={box}>
    <Focusable className="wv-grid">
      {rows.map((row, index) => <Focusable key={index} className="wv-grid-row" flow-children="row"
        navEntryPreferPosition={MAINTAIN_X}>
        {row.map((item, column) => <div key={item.kind === "playlist" ? item.id : item.kind} className="wv-enter"
          style={enterDelay(index * columns + column, 30, 18)}>{tile(item)}</div>)}
      </Focusable>)}
    </Focusable>
  </div>;
}

/** Favorites: a heart; a playlist: the cover of its first song. */
function PlaylistArt({ id, size, eager = false }: { id: string; size: number; eager?: boolean }) {
  const state = usePlayer();
  if (id === FAVORITES) {
    return <div className="wv-art wv-fav-art" style={{ width: size, height: size, borderRadius: size > 200 ? 12 : 10 }}>
      <IoHeart size={Math.round(size * .4)} /></div>;
  }
  const first = state.tracksOf(state.playlist(id)?.tracks ?? [])[0];
  if (!first) {
    return <div className="wv-art" style={{ width: size, height: size, borderRadius: size > 200 ? 12 : 10 }}>
      <IoMusicalNotes size={Math.round(size * .42)} /></div>;
  }
  return <Art cover={first.cover} size={size} radius={size > 200 ? 12 : 10} eager={eager} />;
}

const COLLAPSE_PX = 260;     // scrolled this far, the big cover is fully shrunk
const BAR_FROM_PX = 200;     // the small bar with the title starts to show here...
const BAR_SPAN_PX = 90;      // ...and is fully shown this much further down

/**
 * Album and playlist pages react to scrolling: the big cover shrinks, sinks and fades as the page goes
 * down, and a small blurred bar with the cover and title slides in at the top. The values are CSS
 * variables on the page (updated once per frame), so the browser only repaints, nothing re-renders.
 */
function useCollapse(head: { current: HTMLDivElement | null }) {
  useEffect(() => {
    const node = head.current;
    const host = node?.parentElement;
    const scroller = node?.closest(".wv-scroll") as HTMLElement | null;
    if (!node || !host || !scroller) return;
    let frame = 0;
    const update = () => {
      frame = 0;
      const top = scroller.scrollTop;
      host.style.setProperty("--wv-collapse", Math.min(1, Math.max(0, top / COLLAPSE_PX)).toFixed(3));
      host.style.setProperty("--wv-bar", Math.min(1, Math.max(0, (top - BAR_FROM_PX) / BAR_SPAN_PX)).toFixed(3));
    };
    const schedule = () => { if (!frame) frame = requestAnimationFrame(update); };
    update();
    scroller.addEventListener("scroll", schedule, { passive: true });
    return () => { scroller.removeEventListener("scroll", schedule); if (frame) cancelAnimationFrame(frame); };
  }, []);
}

/** The small bar that appears at the top once the big cover has scrolled away (not focusable). */
function CompactBar({ art, title }: { art: ReactNode; title: string }) {
  return <div className="wv-compact"><div className="wv-compact-inner">{art}<span className="wv-ellipsis">{title}</span></div></div>;
}

/** The way back at the top of albums and playlists: "‹" and the name of the page it returns to. */
function BackButton({ label, onBack }: { label: string; onBack: () => void }) {
  return <div className="wv-top wv-back-row">
    <Button className="wv-back" onActivate={onBack} label={label}>
      <IoChevronBack size={22} /><span className="wv-ellipsis">{label}</span></Button>
  </div>;
}

export function PlaylistView({ id, openNow, openAlbum, back, backLabel }: {
  id: string; openNow: () => void; openAlbum: (id: string) => void; back: () => void; backLabel: string;
}) {
  const t = strings();
  const state = usePlayer();
  const head = useRef<HTMLDivElement>(null);
  useCollapse(head);
  const favorites = id === FAVORITES;
  const playlist = favorites ? null : state.playlist(id);
  if (!favorites && !playlist) return <div className="wv-note">{t.playlistEmpty}</div>;
  const name = favorites ? t.favorites : playlist!.name;
  const tracks = state.tracksOf(favorites ? state.collections.favorites : playlist!.tracks);
  const minutes = Math.max(1, Math.round(tracks.reduce((sum, track) => sum + (track.duration ?? 0), 0) / 60));
  const current = state.current;
  return <>
    <CompactBar art={<PlaylistArt id={id} size={34} eager />} title={name} />
    <BackButton label={backLabel} onBack={back} />
    <div ref={head} className="wv-album-head wv-top">
      <PlaylistArt id={id} size={240} eager />
      <div style={{ minWidth: 0, paddingBottom: 4 }}>
        <div className="wv-album-meta wv-sub">{t.playlist}</div>
        <div className="wv-album-title">{name}</div>
        <div className="wv-album-artist wv-sub" style={{ fontSize: 17 }}>{t.songCount(tracks.length)}</div>
        <Focusable className="wv-album-buttons" flow-children="row">
          <Button className={`wv-pill wv-red ${tracks.length ? "" : "wv-off"}`} preferred
            onActivate={() => state.playList(tracks)}><IoPlay /> {t.play}</Button>
          <Button className={`wv-pill wv-red ${tracks.length ? "" : "wv-off"}`}
            onActivate={() => { if (tracks.length) state.shuffleAll(tracks); }}><IoShuffle /> {t.shuffle}</Button>
          {!favorites && <Focusable noFocusRing className="wv-pill wv-more" focusClassName="wv-focused"
            onActivate={event => playlistMenu(id, event?.target ?? undefined, back)}>
            <IoEllipsisHorizontal /></Focusable>}
        </Focusable>
      </div>
    </div>
    {!tracks.length && <div className="wv-note">{favorites ? t.favoritesEmpty : t.playlistEmpty}</div>}
    <Focusable className="wv-list">
      {tracks.map((track, index) => <div key={track.id} className="wv-enter" style={enterDelay(index)}>
        {index > 0 && <div className="wv-row-line" />}
        <SongRow track={track} cover current={current?.id === track.id} playing={state.playing}
          subtitle={`${trackArtist(track)} · ${albumTitle(state.album(track.album))}`}
          onActivate={() => state.playList(tracks, index, state.shuffle)}
          onOptions={target => trackMenu(track, { openAlbum, target, playlistId: favorites ? undefined : id })} />
      </div>)}
    </Focusable>
    {tracks.length > 0 && <div className="wv-footer wv-sub">{t.summary(tracks.length, minutes)}</div>}
    <MiniPlayer openNow={openNow} />
  </>;
}

export function AlbumView({ id, openNow, back, backLabel }: {
  id: string; openNow: () => void; back: () => void; backLabel: string;
}) {
  const t = strings();
  const state = usePlayer();
  const head = useRef<HTMLDivElement>(null);
  useCollapse(head);
  const album = state.album(id);
  if (!album) return <div className="wv-note">{state.loading ? t.scanning : t.failed}</div>;
  const artist = albumArtist(album);
  const minutes = Math.max(1, Math.round(album.duration / 60));
  const current = state.current;
  return <>
    <CompactBar art={<Art cover={album.cover} size={34} radius={6} eager />} title={albumTitle(album)} />
    <BackButton label={backLabel} onBack={back} />
    <div ref={head} className="wv-album-head wv-top">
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
      {album.tracks.map((track, index) => <div key={track.id} className="wv-enter" style={enterDelay(index)}>
        {index > 0 && <div className="wv-row-line" />}
        <SongRow track={track} number={track.track ?? index + 1} current={current?.id === track.id}
          playing={state.playing} subtitle={track.artist && track.artist !== album.artist ? track.artist : null}
          onActivate={() => state.playList(album.tracks, index, state.shuffle)}
          onOptions={target => trackMenu(track, { target })} />
      </div>)}
    </Focusable>
    <div className="wv-footer wv-sub">{t.summary(album.tracks.length, minutes)}</div>
    <MiniPlayer openNow={openNow} />
  </>;
}
