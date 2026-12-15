import { Focusable, GamepadEvent, Menu, MenuItem, showContextMenu } from "@decky/ui";
import { MouseEvent, useEffect, useRef, useState } from "react";
import { IoDiscOutline, IoList, IoPause, IoPlay, IoPlayBack, IoPlayForward, IoShuffle, IoVolumeHigh, IoVolumeLow } from "react-icons/io5";
import { MdLyrics, MdRepeat, MdRepeatOne } from "react-icons/md";
import { Lyrics, Track, getLyrics } from "./api";
import { formatTime, strings } from "./i18n";
import { SongRow } from "./library";
import { usePlayer } from "./player";
import { Art, Button, albumTitle, trackArtist } from "./ui";

type Panel = "lyrics" | "queue" | null;
const DIR_LEFT = 11;
const DIR_RIGHT = 12;
const SEEK_STEP = 10;
const VOLUME_STEP = .05;
const QUEUE_SHOWN = 100;

// The panel chosen last stays chosen while Steam runs.
let savedPanel: Panel | undefined;

/** Left/right on a focused bar changes it instead of moving the focus. */
function sideways(step: (direction: number) => void) {
  return (event: GamepadEvent) => {
    const button = event.detail.button;
    if (button !== DIR_LEFT && button !== DIR_RIGHT) return;
    step(button === DIR_LEFT ? -1 : 1);
    event.preventDefault();
    event.stopPropagation();
  };
}

/** Where a tap landed on a bar, from 0 to 1; null for clicks made by the controller. */
function fraction(event: MouseEvent<HTMLDivElement>): number | null {
  if (event.detail === 0) return null;
  const box = event.currentTarget.getBoundingClientRect();
  return box.width ? Math.min(1, Math.max(0, (event.clientX - box.left) / box.width)) : null;
}

function LyricsPanel({ track }: { track: Track | null }) {
  const t = strings();
  const state = usePlayer(true);
  const [lyrics, setLyrics] = useState<Lyrics | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const browsing = useRef(false);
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
  useEffect(() => {
    if (active < 0 || browsing.current) return;
    const node = box.current?.querySelector(`[data-line="${active}"]`) as HTMLElement | null;
    node?.scrollIntoView?.({ block: "center", behavior: "smooth" });
  }, [active]);
  useEffect(() => { box.current?.scrollTo?.({ top: 0 }); }, [id]);

  if (!lyrics) return <div className="wv-lyrics" />;
  if (!lines.length) {
    return <div className="wv-lyrics-empty">
      <MdLyrics size={44} style={{ opacity: .5 }} />
      <div style={{ fontSize: 24, fontWeight: 800, margin: "10px 0 8px" }}>{t.noLyrics}</div>
      <div className="wv-sub" style={{ fontSize: 15, lineHeight: 1.4 }}>{t.lyricsHint}</div>
    </div>;
  }
  return <div ref={box} className={`wv-lyrics ${lyrics.synced ? "" : "wv-plain"}`}
    onFocus={() => { browsing.current = true; }} onBlur={() => { browsing.current = false; }}>
    <Focusable flow-children="column">
      {lines.map((line, index) => {
        if (!lyrics.synced && !line.text) return <div key={index} style={{ height: 22 }} />;
        return <Focusable key={index} data-line={index} noFocusRing focusClassName="wv-focused"
          className={`wv-lyric ${index === active ? "wv-active" : ""}`}
          onActivate={() => { if (line.time != null) state.seek(line.time); }}>
          {line.text || "• • •"}
        </Focusable>;
      })}
    </Focusable>
  </div>;
}

function QueuePanel({ openAlbum }: { openAlbum: (id: string) => void }) {
  const t = strings();
  const state = usePlayer();
  const album = state.album(state.current?.album);
  const start = state.index + 1;
  const upcoming = state.queue.slice(start, start + QUEUE_SHOWN);
  const more = state.queue.length - start - upcoming.length;
  const menu = (track: Track, index: number, target?: EventTarget) => showContextMenu(<Menu label={track.title}>
    <MenuItem onSelected={() => state.removeAt(index)}>{t.remove}</MenuItem>
    <MenuItem onSelected={() => openAlbum(track.album)}>{t.goToAlbum}</MenuItem>
  </Menu>, target ?? window);
  return <Focusable className="wv-queue" flow-children="column">
    <Focusable className="wv-modes" flow-children="row">
      <Button className={`wv-mode ${state.shuffle ? "wv-on" : ""}`} onActivate={() => state.toggleShuffle()}>
        <IoShuffle size={18} /> {t.shuffle}</Button>
      <Button className={`wv-mode ${state.repeat !== "off" ? "wv-on" : ""}`} onActivate={() => state.cycleRepeat()}>
        {state.repeat === "one" ? <MdRepeatOne size={18} /> : <MdRepeat size={18} />} {t.repeat[state.repeat]}</Button>
    </Focusable>
    <div className="wv-queue-title">{t.upNext}</div>
    {album && <div className="wv-sub" style={{ fontSize: 13, marginBottom: 8 }}>{t.playingFrom(albumTitle(album))}</div>}
    {upcoming.length ? <Focusable className="wv-list">
      {upcoming.map((track, offset) => <SongRow key={`${start + offset}-${track.id}`} track={track} cover
        current={false} playing={false} subtitle={trackArtist(track)}
        onActivate={() => state.jump(start + offset)} onOptions={target => menu(track, start + offset, target)} />)}
    </Focusable> : <div className="wv-sub" style={{ padding: "8px 2px" }}>{t.queueEmpty}</div>}
    {more > 0 && <div className="wv-dim" style={{ padding: "10px 14px" }}>+{more}</div>}
  </Focusable>;
}

export function NowPlaying({ openAlbum }: { openAlbum: (id: string) => void }) {
  const t = strings();
  const state = usePlayer(true);
  const track = state.current;
  const album = state.album(track?.album);
  const [panel, setPanelState] = useState<Panel>(savedPanel !== undefined ? savedPanel : track?.lyrics ? "lyrics" : "queue");
  const setPanel = (value: Panel) => { const next = panel === value ? null : value; savedPanel = next; setPanelState(next); };
  const cover = state.coverUrl(album);
  const height = typeof window !== "undefined" && window.innerHeight ? window.innerHeight : 800;
  const coverSize = Math.max(200, Math.min(360, height - 440));
  const length = state.duration || track?.duration || 0;
  const progress = length ? Math.min(100, state.position * 100 / length) : 0;
  return <>
    <div className={`wv-bg ${cover ? "" : "wv-empty"}`} style={cover ? { backgroundImage: `url("${cover}")` } : undefined} />
    <div className="wv-shade" />
    <div className="wv-np">
      <Focusable className="wv-np-left" flow-children="column">
        <Art album={album} size={coverSize} radius={12} className={`wv-np-cover ${state.playing ? "" : "wv-paused"}`} />
        <Button className="wv-row" onActivate={() => { if (album) openAlbum(album.id); }} label={t.goToAlbum}>
          <div style={{ minWidth: 0, flex: 1, marginTop: -14 }}>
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
          <Button className="wv-round" onActivate={() => { if (album) openAlbum(album.id); }} label={t.goToAlbum}>
            <IoDiscOutline size={22} /></Button>
          <Button className={`wv-round ${panel === "queue" ? "wv-on" : ""}`} onActivate={() => setPanel("queue")}
            label={t.queue}><IoList size={22} /></Button>
        </Focusable>
      </Focusable>
      {panel && <div className="wv-np-right">
        {panel === "lyrics" ? <LyricsPanel track={track} /> : <QueuePanel openAlbum={openAlbum} />}
      </div>}
    </div>
  </>;
}
