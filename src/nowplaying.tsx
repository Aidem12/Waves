import { Focusable } from "@decky/ui";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { IoDiscOutline, IoHeart, IoHeartOutline, IoList, IoPlayBack, IoPlayForward, IoShuffle, IoVolumeHigh, IoVolumeLow } from "react-icons/io5";
import { MdLyrics, MdRepeat, MdRepeatOne } from "react-icons/md";
import { Lyrics, Track, getLyrics } from "./api";
import { formatTime, strings } from "./i18n";
import { SongRow } from "./library";
import { trackMenu } from "./menus";
import { usePlayer } from "./player";
import { Art, Backdrop, Button, PlayIcon, SEEK_STEP, VOLUME_STEP, albumTitle, fraction, sideways, trackArtist } from "./ui";

type Panel = "lyrics" | "queue" | null;
const QUEUE_SHOWN = 100;
const HISTORY_SHOWN = 50;
const QUEUE_TOP_GAP = 12;     // px left above the song playing (room for its shadow)
const QUEUE_GLIDE_MS = 560;   // a little longer than the card's grow/shrink transition (.45 s)

// The panel chosen last stays chosen while Steam runs.
let savedPanel: Panel | undefined;

const LYRICS_KEPT = 40;
const lyricsSeen = new Map<string, Lyrics>();

function LyricsPanel({ track }: { track: Track | null }) {
  const t = strings();
  const state = usePlayer(true);
  const id = track?.id;
  // Lyrics seen in this session show at once when coming back to them (no "Looking for the lyrics…").
  const [lyrics, setLyrics] = useState<Lyrics | null>(() => (id && lyricsSeen.get(id)) || null);
  const box = useRef<HTMLDivElement>(null);
  const placedFor = useRef<Lyrics | null>(null);
  // Lyrics that failed (no connection) are looked for again when the screen or the network comes back.
  const wakes = state.wakes;
  useEffect(() => {
    let alive = true;
    const known = id ? lyricsSeen.get(id) : undefined;
    setLyrics(known ?? null);
    if (id && !known) {
      const keep = (value: Lyrics) => {
        if (!value.error) {
          lyricsSeen.set(id, value);
          if (lyricsSeen.size > LYRICS_KEPT) lyricsSeen.delete(lyricsSeen.keys().next().value as string);
        }
        if (alive) setLyrics(value);
      };
      getLyrics(id).then(value => keep(value ?? { synced: false, lines: [] }))
        .catch(() => { if (alive) setLyrics({ synced: false, lines: [] }); });
    }
    return () => { alive = false; };
  }, [id, wakes]);
  const lines = lyrics?.lines ?? [];
  let active = -1;
  if (lyrics?.synced) {
    for (let index = 0; index < lines.length; index++) {
      if ((lines[index].time ?? 0) <= state.position + .3) active = index; else break;
    }
  }
  // The lyrics always show the line being sung. When they appear (opening the panel, coming back from the
  // queue or another page), they are placed on it at once; before, they started at the top and waited for
  // the next line. After that, every new line glides the view back to it, also after moving up or down
  // through the lyrics, and the focus moves with it so the next press starts from the line being sung.
  // Only the lyrics box scrolls: scrollIntoView also moved the whole page (cut at the top and bottom).
  // The glide is skipped (the line is placed at once) when it cannot be seen or would be long: a glide
  // started with the screen off or under another Steam view could stop halfway and leave the lyrics lost.
  const activeRef = useRef(active);
  activeRef.current = active;
  const place = (instant: boolean) => {
    const lyricsBox = box.current;
    if (!lyricsBox) return;
    const at = activeRef.current;
    const node = at >= 0 ? lyricsBox.querySelector(`[data-line="${at}"]`) as HTMLElement | null : null;
    if (!node) {
      if (instant) lyricsBox.scrollTop = 0;
      return;
    }
    const focused = typeof document !== "undefined" ? document.activeElement : null;
    if (focused && focused !== node && lyricsBox.contains(focused)) node.focus?.({ preventScroll: true });
    const top = Math.max(0, node.offsetTop - lyricsBox.clientHeight / 2 + node.offsetHeight / 2);
    const far = Math.abs(lyricsBox.scrollTop - top) > lyricsBox.clientHeight * 1.5;
    const hidden = typeof document !== "undefined" && document.hidden;
    if (instant || far || hidden) lyricsBox.scrollTop = top;
    else lyricsBox.scrollTo?.({ top, behavior: "smooth" });
  };
  useLayoutEffect(() => {
    if (!box.current || !lyrics) return;
    const first = placedFor.current !== lyrics;
    placedFor.current = lyrics;
    place(first);
  }, [active, lyrics]);
  // Back from a screen off, the screenshots or a sleep: straight to the line being sung.
  useLayoutEffect(() => { place(true); }, [wakes]);
  // The box can get its real size after the lyrics are placed (shown while hidden, the page still opening):
  // a placement made at size zero lands on the top, so every change of size places the line again.
  useEffect(() => {
    const lyricsBox = box.current;
    if (!lyricsBox || typeof ResizeObserver === "undefined") return;
    let height = -1;
    const observer = new ResizeObserver(() => {
      if (lyricsBox.clientHeight === height) return;
      height = lyricsBox.clientHeight;
      place(true);
    });
    observer.observe(lyricsBox);
    return () => observer.disconnect();
  }, [lyrics]);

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
        // Moving into the lyrics lands on the line being sung, not on the first one.
        return <Focusable key={index} data-line={index} noFocusRing focusClassName="wv-focused"
          preferredFocus={index === Math.max(0, active)}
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
 * The queue as one list, with few words: the songs already played (dimmed) above, the song playing as a
 * bigger card with the equalizer, and what comes next below. Rows keep their place (keyed by position),
 * so changing songs moves the highlight and glides the list instead of rebuilding it.
 */
function QueuePanel({ openAlbum }: { openAlbum: (id: string) => void }) {
  const t = strings();
  const state = usePlayer();
  const list = useRef<HTMLDivElement>(null);
  const scrolled = useRef(false);
  const current = state.current;
  const first = Math.max(0, state.index - HISTORY_SHOWN);
  const end = Math.min(state.queue.length, state.index + 1 + QUEUE_SHOWN);
  const rows = state.queue.slice(first, end);
  // The list glides to the song playing. While it glides, the old card shrinks and the new one grows, so
  // the place to reach is measured again on every frame: measured once at the start, the card ended up
  // half hidden under the top of the list.
  useEffect(() => {
    const box = list.current;
    if (!box) return;
    const goal = () => {
      const anchor = box.querySelector(".wv-now-row") as HTMLElement | null;
      return anchor ? Math.max(0, anchor.offsetTop - QUEUE_TOP_GAP) : null;
    };
    if (!scrolled.current) {
      const initial = goal();
      if (initial != null) { box.scrollTop = initial; scrolled.current = true; }
      return;
    }
    const from = box.scrollTop;
    const start = typeof performance !== "undefined" ? performance.now() : Date.now();
    let frame = 0;
    const step = (now: number) => {
      const target = goal();
      if (target == null) return;
      const progress = Math.min(1, (now - start) / QUEUE_GLIDE_MS);
      const eased = 1 - Math.pow(1 - progress, 3);
      box.scrollTop = progress < 1 ? from + (target - from) * eased : target;
      if (progress < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [state.index, current?.id]);
  const menu = (track: Track, index: number, target?: EventTarget) => trackMenu(track, {
    target, openAlbum, removeFromQueue: index === state.index ? undefined : () => state.removeAt(index),
  });
  return <Focusable className="wv-queue" flow-children="column">
    <Focusable className="wv-modes" flow-children="row">
      <Button className={`wv-mode ${state.shuffle ? "wv-on" : ""}`} onActivate={() => state.toggleShuffle()} label={t.shuffle}>
        <IoShuffle size={20} /></Button>
      <Button className={`wv-mode ${state.repeat !== "off" ? "wv-on" : ""}`} onActivate={() => state.cycleRepeat()}
        label={t.repeat[state.repeat]}>
        <span key={state.repeat} className="wv-swap">
          {state.repeat === "one" ? <MdRepeatOne size={20} /> : <MdRepeat size={20} />}</span></Button>
    </Focusable>
    <div ref={list} className="wv-queue-list">
      <Focusable className="wv-list" flow-children="column">
        {rows.map((track, offset) => {
          const index = first + offset;
          const now = index === state.index;
          return <div key={`${index}-${track.id}`} className={now ? "wv-now-row" : index < state.index ? "wv-played" : "wv-next"}>
            <SongRow track={track} cover big={now} current={now} playing={now && state.playing}
              subtitle={trackArtist(track)} enter={Math.max(0, index - state.index)}
              onActivate={() => { if (now) state.toggle(); else state.jump(index); }}
              onOptions={target => menu(track, index, target)} />
          </div>;
        })}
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
  const [bump, setBump] = useState(false);
  const shownId = useRef(track?.id);
  useEffect(() => {
    if (shownId.current === track?.id) return;
    shownId.current = track?.id;
    setBump(true);
    const timer = setTimeout(() => setBump(false), 600);
    return () => clearTimeout(timer);
  }, [track?.id]);
  const coverSize = useCoverFit(page);
  const length = state.duration || track?.duration || 0;
  const progress = length ? Math.min(100, state.position * 100 / length) : 0;
  return <>
    <Backdrop cover={track?.cover ?? album?.cover} />
    <div ref={page} className="wv-np">
      <Focusable className="wv-np-left" flow-children="column">
        <Art cover={track?.cover ?? album?.cover} size={coverSize} radius={12} eager
          className={`wv-np-cover ${state.playing ? "" : "wv-paused"} ${bump ? "wv-bump" : ""}`} />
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
            <PlayIcon playing={state.playing} size={52} /></Button>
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
            <span key={favorite ? "on" : "off"} className="wv-pop">
              {favorite ? <IoHeart size={22} /> : <IoHeartOutline size={22} />}</span></Button>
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
