import { definePlugin, routerHook, toaster } from "@decky/api";
import {
  Focusable, GamepadEvent, Navigation, PanelSection, PanelSectionRow, ToggleField, staticClasses,
} from "@decky/ui";
import { FocusEvent, useEffect, useRef, useState } from "react";
import {
  IoAlbums, IoChevronDown, IoMusicalNotes, IoSettingsOutline, IoPlayBack, IoPlayForward, IoVolumeHigh, IoVolumeLow,
} from "react-icons/io5";
import { Options, getOptions, setOnlineLyrics, setVolumeToast } from "./api";
import { formatTime, loadSteamLanguage, strings } from "./i18n";
import { AlbumView, FAVORITES, LibraryView, PlaylistView, Tab } from "./library";
import { NowPlaying } from "./nowplaying";
import { player, usePlayer } from "./player";
import { CSS } from "./styles";
import {
  Art, Backdrop, Button, PlayIcon, SEEK_STEP, VOLUME_STEP, albumTitle, fraction, sideways, trackArtist,
} from "./ui";

const ROUTE = "/waves";
const BUMPER_LEFT = 5;
const BUMPER_RIGHT = 6;
const TRIGGER_LEFT = 7;
const TRIGGER_RIGHT = 8;

function sameView(a: View, b: View): boolean {
  return a.kind === b.kind && (!("id" in a) || ("id" in b && a.id === b.id));
}

type View = { kind: "library" } | { kind: "album"; id: string } | { kind: "playlist"; id: string } | { kind: "now" };

// The page opens on this stack of views; the panel sets it before navigating.
let startStack: View[] = [{ kind: "library" }];
let savedTab: Tab = "albums";

function openPage(view: View) {
  startStack = view.kind === "library" ? [view] : [{ kind: "library" }, view];
  Navigation.CloseSideMenus();
  Navigation.Navigate(ROUTE);
}

function WavesPage() {
  const t = strings();
  const [stack, setStack] = useState<View[]>(startStack);
  const [tab, setTabState] = useState<Tab>(savedTab);
  const scroller = useRef<HTMLDivElement>(null);
  const root = useRef<HTMLDivElement>(null);
  // The page itself never scrolls: when Steam or the browser scrolls a focused item into view, the hidden
  // overflow of the page could still move, leaving it shifted (cut under Steam's bar, a strip below).
  useEffect(() => {
    const node = root.current;
    if (!node) return;
    const pin = (event: Event) => {
      const target = event.target as HTMLElement | null;
      if (target && (target === node || target.classList?.contains("wv-np")) && (target.scrollTop || target.scrollLeft)) {
        target.scrollTop = 0;
        target.scrollLeft = 0;
      }
    };
    node.addEventListener("scroll", pin, true);
    return () => node.removeEventListener("scroll", pin, true);
  }, []);
  const view = stack[stack.length - 1];
  // Opening a page slides it in from the right; going back, from the left (or settles, from Now Playing).
  const viewKey = "id" in view ? `${view.kind}-${view.id}` : view.kind;
  const motion = useRef({ depth: stack.length, key: viewKey, top: view.kind as string, name: "wv-fade" });
  if (motion.current.key !== viewKey) {
    const returning = stack.length < motion.current.depth;
    const name = !returning ? "wv-from-right" : motion.current.top === "now" ? "wv-settle" : "wv-from-left";
    motion.current = { depth: stack.length, key: viewKey, top: view.kind, name };
  }
  // The name of the page B goes back to, for the back button of albums and playlists.
  const previous = stack[stack.length - 2];
  let backLabel = t.library;
  if (previous?.kind === "album") backLabel = albumTitle(player.album(previous.id)) || t.library;
  else if (previous?.kind === "playlist") {
    backLabel = previous.id === FAVORITES ? t.favorites : player.playlist(previous.id)?.name ?? t.library;
  } else if (previous?.kind === "now") backLabel = t.nowPlaying;
  const setTab = (value: Tab) => { savedTab = value; setTabState(value); };
  // Opening a page: an album or playlist opened from Now Playing closes the player (as in Apple Music),
  // and a page already on the stack is gone back to instead of piled up again, so B (or the back button)
  // always leads to the Library in a few steps.
  const push = (next: View) => setStack(current => {
    let base = next.kind === "now" ? current : current.filter(item => item.kind !== "now");
    const at = base.findIndex(item => sameView(item, next));
    if (at >= 0) return base.slice(0, at + 1);
    if (!base.length || base[0].kind !== "library") base = [{ kind: "library" }, ...base];
    return [...base, next];
  });
  const back = () => {
    if (stack.length > 1) setStack(current => current.slice(0, -1));
    else Navigation.NavigateBack();
  };
  // New albums copied while the page was closed show up when it opens (only changed files are read).
  useEffect(() => { void player.refresh(true); }, []);
  useEffect(() => { scroller.current?.scrollTo?.({ top: 0 }); }, [view]);

  const buttons = (event: GamepadEvent) => {
    const button = event.detail.button;
    if (button === BUMPER_LEFT) player.previous();
    else if (button === BUMPER_RIGHT) player.next();
    else if (button === TRIGGER_LEFT) player.seekBy(-10);
    else if (button === TRIGGER_RIGHT) player.seekBy(10);
  };
  const openAlbum = (id: string) => push({ kind: "album", id });
  const openNow = () => push({ kind: "now" });
  const openPlaylist = (id: string) => push({ kind: "playlist", id });

  let body;
  if (view.kind === "now") {
    body = <div key="now" className="wv-sheet"><NowPlaying openAlbum={openAlbum} /></div>;
  } else {
    // Steam only scrolls until the focused button is visible, so the title above the first row stayed
    // hidden when going back up: the first rows (.wv-top) scroll the page to the very top.
    const toTop = (event: FocusEvent<HTMLDivElement>) => {
      if ((event.target as HTMLElement | null)?.closest?.(".wv-top")) scroller.current?.scrollTo?.({ top: 0, behavior: "smooth" });
    };
    body = <div ref={scroller} className="wv-scroll" onFocus={toTop}>
      <div key={viewKey} className={motion.current.name}>
        {view.kind === "album" ? <AlbumView id={view.id} openNow={openNow} back={back} backLabel={backLabel} />
          : view.kind === "playlist"
            ? <PlaylistView id={view.id} openNow={openNow} openAlbum={openAlbum} back={back} backLabel={backLabel} />
          : <LibraryView tab={tab} onTab={setTab} openAlbum={openAlbum} openPlaylist={openPlaylist} openNow={openNow} />}
      </div>
    </div>;
  }
  return <div ref={root} className="wv-root">
    <style>{CSS}</style>
    <Focusable style={{ height: "100%" }} onButtonDown={buttons}
      onCancelButton={event => { event.stopPropagation(); back(); }} onCancelActionDescription={t.hints.back}
      onSecondaryButton={() => player.toggle()} onSecondaryActionDescription={t.hints.playPause}>
      {body}
    </Focusable>
  </div>;
}

function Panel() {
  const t = strings();
  const state = usePlayer(true);
  const [options, setOptions] = useState<Options | null>(null);
  const [open, setOpenState] = useState(settingsOpen);
  const setOpen = (value: boolean) => { settingsOpen = value; setOpenState(value); };
  useEffect(() => {
    if (!state.library && !state.loading) void state.refresh(false);
    getOptions().then(value => { if (value) setOptions(value); }).catch(() => undefined);
  }, []);
  const track = state.current;
  const album = state.album(track?.album);
  const cover = track?.cover ?? album?.cover;
  const length = state.duration || track?.duration || 0;
  const progress = length ? Math.min(100, state.position * 100 / length) : 0;
  const library = state.library;
  let notice: string | null = null;
  if (!library && state.loading) notice = t.scanning;
  else if (!library && state.failed) notice = t.failed;
  else if (library?.missing) notice = t.missing(library.root);
  else if (library && !library.albums.length) notice = t.emptyHint(library.root);
  return <PanelSection>
    <style>{CSS}</style>
    <PanelSectionRow>
      <div className="wv-qam">
        <Backdrop cover={cover} />
        <Focusable className="wv-qam-body" flow-children="column">
          <Art cover={cover} size={156} radius={10} eager className={`wv-qam-cover ${state.playing ? "" : "wv-paused"}`} />
          <div key={track?.id ?? "none"} className="wv-qam-text wv-fade">
            <div className="wv-qam-title wv-ellipsis">{track?.title ?? t.notPlaying}</div>
            <div className="wv-qam-sub wv-ellipsis">{track ? trackArtist(track) : ""}</div>
            <div className="wv-qam-sub wv-ellipsis">{track ? albumTitle(album) : ""}</div>
          </div>
          {track && <Focusable noFocusRing className="wv-bar" focusClassName="wv-focused" onOKActionDescription={t.seek}
            onGamepadDirection={sideways(direction => state.seekBy(direction * SEEK_STEP))}
            onClick={event => { const at = fraction(event); if (at != null && length) state.seek(at * length); }}>
            <div className="wv-bar-track"><div className="wv-bar-fill" style={{ width: `${progress}%` }} /></div>
            <div className="wv-times">
              <span>{formatTime(state.position)}</span>
              <span>{formatTime(length ? length - state.position : null, true)}</span>
            </div>
          </Focusable>}
          <Focusable className="wv-qam-controls" flow-children="row">
            <Button className="wv-ctl" onActivate={() => state.previous()}><IoPlayBack size={26} /></Button>
            <Button className="wv-ctl wv-big" preferred onActivate={() => state.toggle()} label={t.hints.playPause}>
              <PlayIcon playing={state.playing} size={36} /></Button>
            <Button className="wv-ctl" onActivate={() => state.next()}><IoPlayForward size={26} /></Button>
          </Focusable>
          <Focusable noFocusRing className="wv-volume" focusClassName="wv-focused" onOKActionDescription={t.volume}
            onGamepadDirection={sideways(direction => state.setVolume(state.volume + direction * VOLUME_STEP))}
            onClick={event => { const at = fraction(event); if (at != null) state.setVolume(at); }}>
            <IoVolumeLow size={16} />
            <div className="wv-bar"><div className="wv-bar-track">
              <div className="wv-bar-fill" style={{ width: `${state.volume * 100}%` }} /></div></div>
            <IoVolumeHigh size={16} />
          </Focusable>
          <Focusable className="wv-qam-links" flow-children="row">
            <Button className={`wv-qam-link ${track ? "" : "wv-off"}`} label={t.nowPlaying}
              onActivate={() => { if (track) openPage({ kind: "now" }); }}>
              <IoMusicalNotes size={18} /><span className="wv-ellipsis">{t.nowPlaying}</span></Button>
            <Button className="wv-qam-link" label={t.library} onActivate={() => openPage({ kind: "library" })}>
              <IoAlbums size={18} /><span className="wv-ellipsis">{t.library}</span></Button>
          </Focusable>
        </Focusable>
      </div>
    </PanelSectionRow>
    <PanelSectionRow>
      <Button className={`wv-qam-more ${open ? "wv-on" : ""}`} label={t.settings} onActivate={() => setOpen(!open)}>
        <IoSettingsOutline size={15} /><span>{t.settings}</span><IoChevronDown size={14} className="wv-chevron" />
      </Button>
    </PanelSectionRow>
    {open && options && <PanelSectionRow>
      <ToggleField label={t.onlineLyrics} description={t.onlineLyricsHint} checked={options.online_lyrics}
        onChange={value => {
          setOptions({ ...options, online_lyrics: value });
          setOnlineLyrics(value).then(saved => { if (saved) setOptions(saved); }).catch(() => undefined);
        }} />
    </PanelSectionRow>}
    {open && options && <PanelSectionRow>
      <ToggleField label={t.volumeToast} description={t.volumeToastHint} checked={options.volume_toast}
        onChange={value => {
          volumeToast = value;
          setOptions({ ...options, volume_toast: value });
          setVolumeToast(value).then(saved => { if (saved) { setOptions(saved); volumeToast = saved.volume_toast; } })
            .catch(() => undefined);
        }} />
    </PanelSectionRow>}
    {notice && <PanelSectionRow><div style={{ fontSize: 12, opacity: .85 }}>{notice}</div></PanelSectionRow>}
    {open && <PanelSectionRow><div style={{ fontSize: 12, opacity: .7 }}>{t.controlsHelp}</div></PanelSectionRow>}
  </PanelSection>;
}

// The settings under the card stay folded (or open) while Steam runs.
let settingsOpen = false;

// The song shows in a notice when the console volume changes (once every few seconds, while playing).
const TOAST_GAP_MS = 4000;
let volumeToast = true;
let lastToast = 0;

function showSong() {
  const track = player.current;
  if (!volumeToast || !track || !player.playing) return;
  const now = Date.now();
  if (now - lastToast < TOAST_GAP_MS) return;
  lastToast = now;
  const album = player.album(track.album);
  const url = player.coverUrl(track.cover ?? album?.cover);
  toaster.toast({
    title: track.title,
    body: [trackArtist(track), albumTitle(album)].filter(Boolean).join(" — "),
    logo: url ? <img src={url} alt="" style={{ width: "100%", height: "100%", objectFit: "cover", borderRadius: 4 }} />
      : undefined,
    icon: <IoMusicalNotes />,
    duration: 3000,
    playSound: false,
    onClick: () => openPage({ kind: "now" }),
  });
}

type Unregister = { unregister: () => void } | undefined;

function watchVolume(): () => void {
  const audio = (window as unknown as { SteamClient?: { System?: { Audio?: {
    RegisterForVolumeButtonPressed?: (callback: (up: boolean) => void) => Unregister;
    RegisterForDeviceVolumeChanged?: (callback: (device: number, type: number, volume: number) => void) => Unregister;
  } } } }).SteamClient?.System?.Audio;
  const handles: Unregister[] = [];
  try {
    handles.push(audio?.RegisterForVolumeButtonPressed?.(() => showSong()));
    handles.push(audio?.RegisterForDeviceVolumeChanged?.(() => showSong()));
  } catch {
    // An older or newer Steam without these: no notice.
  }
  return () => handles.forEach(handle => { try { handle?.unregister(); } catch { /* already gone */ } });
}

/** The screen coming back (it was off, a Steam view such as the screenshots was on top, the console woke up,
 * the network returned) tells the player, so the lyrics and the bar show the real place at once. */
function watchWake(): () => void {
  const onVisible = () => { if (!document.hidden) player.wake(); };
  const onWake = () => player.wake();
  if (typeof document !== "undefined") document.addEventListener?.("visibilitychange", onVisible);
  if (typeof window !== "undefined") {
    window.addEventListener?.("focus", onWake);
    window.addEventListener?.("online", onWake);
  }
  let resume: Unregister;
  try {
    resume = (window as unknown as { SteamClient?: { System?: {
      RegisterForOnResumeFromSuspend?: (callback: () => void) => Unregister;
    } } }).SteamClient?.System?.RegisterForOnResumeFromSuspend?.(() => setTimeout(onWake, 1500));
  } catch {
    // A Steam without it: the other signals still work.
  }
  return () => {
    if (typeof document !== "undefined") document.removeEventListener?.("visibilitychange", onVisible);
    if (typeof window !== "undefined") {
      window.removeEventListener?.("focus", onWake);
      window.removeEventListener?.("online", onWake);
    }
    try { resume?.unregister(); } catch { /* already gone */ }
  };
}

/** What is playing, for other plugins in the same Steam window (Glass shows it in the top bar). Read only,
 * plus play/pause: no ids, paths or the library leave Waves. */
function shareNowPlaying(): () => void {
  const target = globalThis as unknown as { WavesNowPlaying?: unknown };
  target.WavesNowPlaying = {
    version: 1,
    current: () => {
      const track = player.current;
      if (!track) return null;
      const album = player.album(track.album);
      return { title: track.title, artist: trackArtist(track), cover: player.coverUrl(track.cover ?? album?.cover),
        playing: player.playing };
    },
    toggle: () => player.toggle(),
    subscribe: (listener: () => void) => player.subscribe(listener),
  };
  return () => { delete target.WavesNowPlaying; };
}

export default definePlugin(() => {
  void loadSteamLanguage();
  routerHook.addRoute(ROUTE, WavesPage, { exact: true });
  void player.refresh(false);
  getOptions().then(value => { if (value) volumeToast = value.volume_toast; }).catch(() => undefined);
  const stopVolume = watchVolume();
  const stopWake = watchWake();
  const stopSharing = shareNowPlaying();
  return {
    name: "Waves",
    titleView: <div className={staticClasses.Title}>Waves</div>,
    content: <Panel />,
    icon: <IoMusicalNotes />,
    onDismount() {
      stopVolume();
      stopWake();
      stopSharing();
      player.destroy();
      routerHook.removeRoute(ROUTE);
    },
  };
});
