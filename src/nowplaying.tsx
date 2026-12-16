import { Focusable } from "@decky/ui";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { IoDiscOutline, IoHeart, IoHeartOutline, IoList, IoPause, IoPlay, IoPlayBack, IoPlayForward, IoShuffle, IoVolumeHigh, IoVolumeLow } from "react-icons/io5";
import { MdLyrics, MdRepeat, MdRepeatOne } from "react-icons/md";
import { Lyrics, Track, getLyrics } from "./api";
import { formatTime, strings } from "./i18n";
import { SongRow } from "./library";
import { trackMenu } from "./menus";
import { usePlayer } from "./player";
import { Art, Backdrop, Button, SEEK_STEP, VOLUME_STEP, albumTitle, fraction, sideways, trackArtist } from "./ui";

type Panel = "lyrics" | "queue" | null;
const QUEUE_SHOWN = 100;
const HISTORY_SHOWN = 50;

// The panel chosen last stays chosen while Steam runs.
let savedPanel: Panel | undefined;

function LyricsPanel({ track }: { track: Track | null }) {
  const t = strings();
  const state = usePlayer(true);
  const [lyrics, setLyrics] = useState<Lyrics | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const id = track?.id;
  useEffect(() => {
    let alive = true;
    setLyrics(null);
    if (id) {
      getLyrics(id).then(value => { if (alive) setLyrics(value ?? { synced: false, lines: [] }); })
        .catch(() => { if (alive) setLyrics({ synced: false, lines: [] }); });
    }
    return () => { alive = false; };
  }, [id]);
  const lines = lyrics?.lines ?? [];
  let active = -1;
  if (lyrics?.synced) {
    for (let index = 0; index < lines.length; index++) {
      if ((lines[index].time ?? 0) <= state.position + .3) active = index; else break;
    }
  }
  // Every new line brings the view back to it, also after moving up or down through the lyrics:
  // the focus moves with it, so the next press starts from the line being sung.
  useEffect(() => {
    if (active < 0) return;
    const node = box.current?.querySelector(`[data-line="${active}"]`) as HTMLElement | null;
    if (!node) return;
    const focused = typeof document !== "undefined" ? document.activeElement : null;
    if (focused && focused !== node && box.current?.contains(focused)) node.focus?.({ preventScroll: true });
    // Only the lyrics box scrolls: scrollIntoView also moved the whole page (cut at the top and bottom).
    const lyricsBox = box.current;
    if (lyricsBox) {
      const top = node.offsetTop - lyricsBox.clientHeight / 2 + node.offsetHeight / 2;
      lyricsBox.scrollTo?.({ top: Math.max(0, top), behavior: "smooth" });
    }
  }, [active]);
  useEffect(() => { box.current?.scrollTo?.({ top: 0 }); }, [id, lyrics]);

  if (!lyrics) {
    return <div className="wv-lyrics-empty wv-fade">
      <div className="wv-sub" style={{ fontSize: 18 }}>{t.findingLyrics}</div>
    </div>;
  }
  if (!lines.length) {
    const title = lyrics.instrumental ? t.instrumental : t.noLyrics;
    const hint = lyrics.error === "offline" ? t.lyricsOffline : lyrics.instrumental ? "" : t.lyricsHint;
    return <div className="wv-lyrics-empty wv-fade" key={id}>
      <MdLyrics size={44} style={{ opacity: .5 }} />
      <div style={{ fontSize: 24, fontWeight: 800, margin: "10px 0 8px" }}>{title}</div>
      <div className="wv-sub" style={{ fontSize: 15, lineHeight: 1.4 }}>{hint}</div>
    </div>;
  }
  return <div ref={box} key={id} className={`wv-lyrics wv-fade ${lyrics.synced ? "wv-synced" : "wv-plain"}`}>
    <Focusable flow-children="column">
      {lines.map((line, index) => {
        if (!lyrics.synced && !line.text) return <div key={index} style={{ height: 22 }} />;
        return <Focusable key={index} data-line={index} noFocusRing focusClassName="wv-focused"
          className={`wv-lyric ${index === active ? "wv-active" : ""} ${index < active ? "wv-past" : ""}`}
          onActivate={() => { if (line.time != null) state.seek(line.time); }}>
          {line.text || "• • •"}
        </Focusable>;
      })}
    </Focusable>
    {/* Credit at the very end of the lyrics, only seen when scrolling past the last line. */}
    {lyrics.source === "lrclib" && <div className="wv-credit">{t.lyricsFrom}</div>}
  </div>;
}

/**
 * The whole queue: the songs already played (dimmed), the one playing and what comes next. Songs no
 * longer vanish from the list once played; the list scrolls so the playing song is near the top.
 */
function QueuePanel({ openAlbum }: { openAlbum: (id: string) => void }) {
  const t = strings();
  const state = usePlayer();
  const list = useRef<HTMLDivElement>(null);
  const scrolled = useRef(false);
  const current = state.current;
  const album = state.album(current?.album);
  const first = Math.max(0, state.index - HISTORY_SHOWN);
  const played = state.index > 0 ? state.queue.slice(first, state.index) : [];
  const start = state.index + 1;
  const upcoming = state.queue.slice(start, start + QUEUE_SHOWN);
  const more = state.queue.length - start - upcoming.length;
  useEffect(() => {
    const box = list.current;
    const anchor = box?.querySelector(".wv-now-anchor") as HTMLElement | null;
    if (!box || !anchor) return;
    box.scrollTo?.({ top: Math.max(0, anchor.offsetTop - 6), behavior: scrolled.current ? "smooth" : "auto" });
    scrolled.current = true;
  }, [state.index, current?.id]);
  const menu = (track: Track, index: number, target?: EventTarget) => trackMenu(track, {
    target, openAlbum, removeFromQueue: index === state.index ? undefined : () => state.removeAt(index),
  });
  return <Focusable className="wv-queue" flow-children="column">
    <Focusable className="wv-modes" flow-children="row">
      <Button className={`wv-mode ${state.shuffle ? "wv-on" : ""}`} onActivate={() => state.toggleShuffle()}>
        <IoShuffle size={18} /> {t.shuffle}</Button>
      <Button className={`wv-mode ${state.repeat !== "off" ? "wv-on" : ""}`} onActivate={() => state.cycleRepeat()}>
        {state.repeat === "one" ? <MdRepeatOne size={18} /> : <MdRepeat size={18} />} {t.repeat[state.repeat]}</Button>
    </Focusable>
    <div ref={list} className="wv-queue-list">
      <Focusable className="wv-list" flow-children="column">
        {played.length > 0 && <div className="wv-queue-title wv-dim">{t.played}</div>}
        {played.map((track, offset) => <div key={`${first + offset}-${track.id}`} className="wv-played">
          <SongRow track={track} cover current={false} playing={false} subtitle={trackArtist(track)}
            onActivate={() => state.jump(first + offset)} onOptions={target => menu(track, first + offset, target)} />
        </div>)}
        {current && <div className="wv-queue-title wv-now-anchor">{t.nowPlaying}</div>}
        {current && <SongRow key={`${state.index}-${current.id}`} track={current} cover current playing={state.playing}
          subtitle={trackArtist(current)} onActivate={() => state.toggle()}
          onOptions={target => menu(current, state.index, target)} />}
        <div className="wv-queue-title" style={{ marginTop: 14 }}>{t.upNext}</div>
        {album && <div className="wv-sub" style={{ fontSize: 13, marginBottom: 8 }}>{t.playingFrom(albumTitle(album))}</div>}
        {upcoming.map((track, offset) => <SongRow key={`${start + offset}-${track.id}`} track={track} cover
          current={false} playing={false} subtitle={trackArtist(track)}
          onActivate={() => state.jump(start + offset)} onOptions={target => menu(track, start + offset, target)} />)}
        {!upcoming.length && <div className="wv-sub" style={{ padding: "8px 2px" }}>
          {state.repeat === "all" ? t.repeat.all : t.queueEmpty}</div>}
        {more > 0 && <div className="wv-dim" style={{ padding: "10px 14px" }}>+{more}</div>}
      </Focusable>
    </div>
  </Focusable>;
}

const COVER_MIN = 140;
const COVER_MAX = 360;

/**
 * The cover takes the height left by the rest of the column, so the column never overflows the page:
 * when it did, it was cut at the top (under Steam's bar) and at the bottom.
 */
function useCoverFit(page: { current: HTMLDivElement | null }): number {
  const [size, setSize] = useState(300);
  useLayoutEffect(() => {
    const root = page.current;
    const column = root?.querySelector(".wv-np-left") as HTMLElement | null;
    if (!column) return;
    const fit = () => {
      const cover = column.querySelector(".wv-np-cover");
      const style = getComputedStyle(column);
      let room = column.clientHeight - parseFloat(style.paddingTop || "0") - parseFloat(style.paddingBottom || "0");
      for (const child of Array.from(column.children)) {
        if (child === cover) continue;
        const own = getComputedStyle(child);
        room -= (child as HTMLElement).offsetHeight + parseFloat(own.marginTop || "0") + parseFloat(own.marginBottom || "0");
      }
      const next = Math.floor(Math.max(COVER_MIN, Math.min(COVER_MAX, room - 6)));
      setSize(current => Math.abs(current - next) > 2 ? next : current);
    };
    fit();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(fit);
    observer.observe(column);
    return () => observer.disconnect();
  }, []);
  return size;
}

export function NowPlaying({ openAlbum }: { openAlbum: (id: string) => void }) {
  const t = strings();
  const state = usePlayer(true);
  const track = state.current;
  const album = state.album(track?.album);
  const [panel, setPanelState] = useState<Panel>(savedPanel !== undefined ? savedPanel : track?.lyrics ? "lyrics" : "queue");
  const setPanel = (value: Panel) => { const next = panel === value ? null : value; savedPanel = next; setPanelState(next); };
  const page = useRef<HTMLDivElement>(null);
  const favorite = state.isFavorite(track?.id);
  const coverSize = useCoverFit(page);
  const length = state.duration || track?.duration || 0;
  const progress = length ? Math.min(100, state.position * 100 / length) : 0;
  return <>
    <Backdrop cover={track?.cover ?? album?.cover} />
    <div ref={page} className="wv-np">
      <Focusable className="wv-np-left" flow-children="column">
        <Art cover={track?.cover ?? album?.cover} size={coverSize} radius={12} eager
          className={`wv-np-cover ${state.playing ? "" : "wv-paused"}`} />
        <Button className="wv-row" onActivate={() => { if (album) openAlbum(album.id); }} label={t.goToAlbum}>
          <div key={track?.id ?? "none"} className="wv-fade" style={{ minWidth: 0, flex: 1, marginTop: -14 }}>
            <div className="wv-np-title wv-ellipsis">{track?.title ?? t.notPlaying}</div>
            <div className="wv-np-artist wv-ellipsis">{track ? `${trackArtist(track)} — ${albumTitle(album)}` : ""}</div>
          </div>
        </Button>
        <Focusable noFocusRing className="wv-bar" focusClassName="wv-focused" onOKActionDescription={t.seek}
          onGamepadDirection={sideways(direction => state.seekBy(direction * SEEK_STEP))}
          onClick={event => { const at = fraction(event); if (at != null && length) state.seek(at * length); }}>
          <div className="wv-bar-track"><div className="wv-bar-fill" style={{ width: `${progress}%` }} /></div>
          <div className="wv-times">
            <span>{formatTime(state.position)}</span>
            <span>{formatTime(length ? length - state.position : null, true)}</span>
          </div>
        </Focusable>
        <Focusable className="wv-controls" flow-children="row">
          <Button className="wv-ctl" onActivate={() => state.previous()}><IoPlayBack size={38} /></Button>
          <Button className="wv-ctl wv-big" preferred onActivate={() => state.toggle()} label={t.hints.playPause}>
            {state.playing ? <IoPause size={52} /> : <IoPlay size={52} />}</Button>
          <Button className="wv-ctl" onActivate={() => state.next()}><IoPlayForward size={38} /></Button>
        </Focusable>
        <Focusable noFocusRing className="wv-volume" focusClassName="wv-focused" onOKActionDescription={t.volume}
          onGamepadDirection={sideways(direction => state.setVolume(state.volume + direction * VOLUME_STEP))}
          onClick={event => { const at = fraction(event); if (at != null) state.setVolume(at); }}>
          <IoVolumeLow size={18} />
          <div className="wv-bar"><div className="wv-bar-track">
            <div className="wv-bar-fill" style={{ width: `${state.volume * 100}%` }} /></div></div>
          <IoVolumeHigh size={18} />
        </Focusable>
        <Focusable className="wv-np-bottom" flow-children="row">
          <Button className={`wv-round ${panel === "lyrics" ? "wv-on" : ""}`} onActivate={() => setPanel("lyrics")}
            label={t.lyrics}><MdLyrics size={22} /></Button>
          <Button className={`wv-round ${favorite ? "wv-heart" : ""}`} onActivate={() => { if (track) void state.toggleFavorite(track); }}
            label={favorite ? t.unfavorite : t.favorite}>
            {favorite ? <IoHeart size={22} /> : <IoHeartOutline size={22} />}</Button>
          <Button className="wv-round" onActivate={() => { if (album) openAlbum(album.id); }} label={t.goToAlbum}>
            <IoDiscOutline size={22} /></Button>
          <Button className={`wv-round ${panel === "queue" ? "wv-on" : ""}`} onActivate={() => setPanel("queue")}
            label={t.queue}><IoList size={22} /></Button>
        </Focusable>
      </Focusable>
      {panel && <div key={panel} className="wv-np-right wv-fade">
        {panel === "lyrics" ? <LyricsPanel track={track} /> : <QueuePanel openAlbum={openAlbum} />}
      </div>}
    </div>
  </>;
}
