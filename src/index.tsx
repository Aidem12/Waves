import { definePlugin, routerHook } from "@decky/api";
import {
  ButtonItem, DialogButton, Focusable, GamepadEvent, Navigation, PanelSection, PanelSectionRow, SliderField,
  ToggleField, staticClasses,
} from "@decky/ui";
import { FocusEvent, useEffect, useRef, useState } from "react";
import { IoAlbums, IoMusicalNotes, IoPause, IoPlay, IoPlayBack, IoPlayForward } from "react-icons/io5";
import { Options, getOptions, setOnlineLyrics } from "./api";
import { formatTime, loadSteamLanguage, strings } from "./i18n";
import { AlbumView, LibraryView, Tab } from "./library";
import { NowPlaying } from "./nowplaying";
import { player, usePlayer } from "./player";
import { CSS } from "./styles";
import { Art, albumTitle, trackArtist } from "./ui";

const ROUTE = "/waves";
const BUMPER_LEFT = 5;
const BUMPER_RIGHT = 6;
const TRIGGER_LEFT = 7;
const TRIGGER_RIGHT = 8;

type View = { kind: "library" } | { kind: "album"; id: string } | { kind: "now" };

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
  const view = stack[stack.length - 1];
  const setTab = (value: Tab) => { savedTab = value; setTabState(value); };
  const push = (next: View) => setStack(current => {
    const top = current[current.length - 1];
    if (top.kind === next.kind && (top.kind !== "album" || (next.kind === "album" && top.id === next.id))) return current;
    return [...current, next];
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

  let body;
  if (view.kind === "now") {
    body = <NowPlaying openAlbum={openAlbum} />;
  } else {
    // Steam only scrolls until the focused button is visible, so the title above the first row stayed
    // hidden when going back up: the first rows (.wv-top) scroll the page to the very top.
    const toTop = (event: FocusEvent<HTMLDivElement>) => {
      if ((event.target as HTMLElement | null)?.closest?.(".wv-top")) scroller.current?.scrollTo?.({ top: 0, behavior: "smooth" });
    };
    body = <div ref={scroller} className="wv-scroll" onFocus={toTop}>
      <div key={view.kind === "album" ? view.id : "library"} className="wv-fade">
        {view.kind === "album"
          ? <AlbumView id={view.id} openNow={openNow} />
          : <LibraryView tab={tab} onTab={setTab} openAlbum={openAlbum} openNow={openNow} />}
      </div>
    </div>;
  }
  return <div className="wv-root">
    <style>{CSS}</style>
    <Focusable style={{ height: "100%" }} onButtonDown={buttons}
      onCancelButton={event => { event.stopPropagation(); back(); }} onCancelActionDescription={t.hints.back}
      onSecondaryButton={() => player.toggle()} onSecondaryActionDescription={t.hints.playPause}>
      {body}
    </Focusable>
  </div>;
}

const iconButton = { minWidth: 0, width: "auto", flex: 1, height: 40, padding: 0, display: "flex",
  alignItems: "center", justifyContent: "center" };

function Panel() {
  const t = strings();
  const state = usePlayer(true);
  const [options, setOptions] = useState<Options | null>(null);
  useEffect(() => {
    if (!state.library && !state.loading) void state.refresh(false);
    getOptions().then(value => { if (value) setOptions(value); }).catch(() => undefined);
  }, []);
  const track = state.current;
  const album = state.album(track?.album);
  const length = state.duration || track?.duration || 0;
  const library = state.library;
  let notice: string | null = null;
  if (!library && state.loading) notice = t.scanning;
  else if (!library && state.failed) notice = t.failed;
  else if (library?.missing) notice = t.missing(library.root);
  else if (library && !library.albums.length) notice = t.emptyHint(library.root);
  return <PanelSection>
    <style>{CSS}</style>
    <PanelSectionRow>
      <div className="wv-panel-card">
        <Art cover={track?.cover ?? album?.cover} size={64} radius={8} eager />
        <div style={{ minWidth: 0, flex: 1 }}>
          <div className="wv-panel-title wv-ellipsis">{track?.title ?? t.notPlaying}</div>
          <div className="wv-panel-sub wv-ellipsis">{track ? trackArtist(track) : ""}</div>
          <div className="wv-panel-sub wv-ellipsis">{track ? albumTitle(album) : ""}</div>
        </div>
      </div>
    </PanelSectionRow>
    {track && <PanelSectionRow>
      <div style={{ padding: "4px 2px 0" }}>
        <div className="wv-bar-track" style={{ height: 4 }}>
          <div className="wv-bar-fill" style={{ width: `${length ? Math.min(100, state.position * 100 / length) : 0}%` }} />
        </div>
        <div className="wv-times" style={{ marginTop: 4 }}>
          <span>{formatTime(state.position)}</span><span>{formatTime(length ? length - state.position : null, true)}</span>
        </div>
      </div>
    </PanelSectionRow>}
    <PanelSectionRow>
      <Focusable style={{ display: "flex", gap: 6, marginTop: 6 }} flow-children="row">
        <DialogButton style={iconButton} disabled={!track} onClick={() => state.previous()}><IoPlayBack /></DialogButton>
        <DialogButton style={iconButton} disabled={!track} onClick={() => state.toggle()}>
          {state.playing ? <IoPause /> : <IoPlay />}</DialogButton>
        <DialogButton style={iconButton} disabled={!track} onClick={() => state.next()}><IoPlayForward /></DialogButton>
      </Focusable>
    </PanelSectionRow>
    <PanelSectionRow>
      <SliderField label={t.volume} value={Math.round(state.volume * 100)} min={0} max={100} step={5}
        onChange={value => state.setVolume(value / 100)} />
    </PanelSectionRow>
    <PanelSectionRow>
      <ButtonItem layout="below" disabled={!track} onClick={() => openPage({ kind: "now" })}>
        <span style={{ display: "flex", alignItems: "center", gap: 10 }}><IoMusicalNotes /> {t.nowPlaying}</span>
      </ButtonItem>
    </PanelSectionRow>
    <PanelSectionRow>
      <ButtonItem layout="below" onClick={() => openPage({ kind: "library" })}>
        <span style={{ display: "flex", alignItems: "center", gap: 10 }}><IoAlbums /> {t.library}</span>
      </ButtonItem>
    </PanelSectionRow>
    {options && <PanelSectionRow>
      <ToggleField label={t.onlineLyrics} description={t.onlineLyricsHint} checked={options.online_lyrics}
        onChange={value => {
          setOptions({ ...options, online_lyrics: value });
          setOnlineLyrics(value).then(saved => { if (saved) setOptions(saved); }).catch(() => undefined);
        }} />
    </PanelSectionRow>}
    {notice && <PanelSectionRow><div style={{ fontSize: 12, opacity: .85 }}>{notice}</div></PanelSectionRow>}
    <PanelSectionRow><div style={{ fontSize: 12, opacity: .7 }}>{t.controlsHelp}</div></PanelSectionRow>
  </PanelSection>;
}

export default definePlugin(() => {
  void loadSteamLanguage();
  routerHook.addRoute(ROUTE, WavesPage, { exact: true });
  void player.refresh(false);
  return {
    name: "Waves",
    titleView: <div className={staticClasses.Title}>Waves</div>,
    content: <Panel />,
    icon: <IoMusicalNotes />,
    onDismount() {
      player.destroy();
      routerHook.removeRoute(ROUTE);
    },
  };
});
