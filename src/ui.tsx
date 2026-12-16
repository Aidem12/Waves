import { Focusable, GamepadEvent } from "@decky/ui";
import { MouseEvent, ReactNode, useEffect, useRef, useState } from "react";
import { IoMusicalNotes, IoPause, IoPlay } from "react-icons/io5";
import { Album, Track } from "./api";
import { strings } from "./i18n";
import { player } from "./player";

export function albumTitle(album: Album | null | undefined): string {
  const t = strings();
  if (!album) return "";
  return album.loose ? t.loose : album.title || t.untitled;
}

export function albumArtist(album: Album | null | undefined): string {
  const t = strings();
  if (!album) return "";
  return album.various ? t.various : album.artist || t.unknownArtist;
}

export function trackArtist(track: Track | null | undefined): string {
  return track?.artist || albumArtist(player.album(track?.album));
}

const DIR_LEFT = 11;
const DIR_RIGHT = 12;
export const SEEK_STEP = 10;
export const VOLUME_STEP = .05;

/** Left/right on a focused bar changes it instead of moving the focus. */
export function sideways(step: (direction: number) => void) {
  return (event: GamepadEvent) => {
    const button = event.detail.button;
    if (button !== DIR_LEFT && button !== DIR_RIGHT) return;
    step(button === DIR_LEFT ? -1 : 1);
    event.preventDefault();
    event.stopPropagation();
  };
}

/** Where a tap landed on a bar, from 0 to 1; null for clicks made by the controller. */
export function fraction(event: MouseEvent<HTMLDivElement>): number | null {
  if (event.detail === 0) return null;
  const box = event.currentTarget.getBoundingClientRect();
  return box.width ? Math.min(1, Math.max(0, (event.clientX - box.left) / box.width)) : null;
}

type Layer = { key: number; url: string | null; shown: boolean };
let nextLayer = 0;
const FADE_MS = 700;

/**
 * Pictures that change with a cross-fade: the new one is loaded first, then fades in over the old one,
 * which is removed afterwards. A picture already in the browser cache shows at once on first render.
 */
export function useCrossfade(url: string | null): Layer[] {
  const [layers, setLayers] = useState<Layer[]>(() => [{ key: ++nextLayer, url: null, shown: true }]);
  const first = useRef(true);
  useEffect(() => {
    let alive = true;
    const key = ++nextLayer;
    const instant = first.current;
    first.current = false;
    const show = (shown: string | null, now: boolean) => {
      if (!alive) return;
      setLayers(current => {
        const top = current[current.length - 1];
        if (top.url === shown) return current;
        if (now) return [{ key, url: shown, shown: true }];
        return [...current.filter(layer => layer.shown).slice(-1), { key, url: shown, shown: false }];
      });
      if (!now) {
        // Two frames: the new layer is drawn transparent first, so the opacity change is animated.
        requestAnimationFrame(() => requestAnimationFrame(() => {
          if (alive) setLayers(current => current.map(layer => layer.key === key ? { ...layer, shown: true } : layer));
        }));
      }
    };
    if (!url) { show(null, instant); return () => { alive = false; }; }
    const image = new Image();
    image.src = url;
    if (image.complete && image.naturalWidth) show(url, instant);
    else {
      image.onload = () => show(url, false);
      image.onerror = () => show(null, false);
    }
    return () => { alive = false; image.onload = null; image.onerror = null; };
  }, [url]);
  useEffect(() => {
    if (layers.length < 2 || !layers[layers.length - 1].shown) return;
    const timer = setTimeout(() => setLayers(current => current.slice(-1)), FADE_MS + 100);
    return () => clearTimeout(timer);
  }, [layers]);
  return layers;
}

/** A cover (or a note on a gradient without one). Lazy covers load when they come near the screen. */
export function Art({ cover, size, radius = 10, className = "", eager = false }: {
  cover: string | null | undefined; size: number; radius?: number; className?: string; eager?: boolean;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [near, setNear] = useState(eager);
  useEffect(() => {
    if (near) return;
    const node = box.current;
    if (!node || typeof IntersectionObserver === "undefined") { setNear(true); return; }
    const observer = new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting)) { setNear(true); observer.disconnect(); }
    }, { rootMargin: "400px" });
    observer.observe(node);
    return () => observer.disconnect();
  }, [near]);
  const layers = useCrossfade(near ? player.coverUrl(cover) : null);
  return <div ref={box} className={`wv-art ${className}`} style={{ width: size, height: size, borderRadius: radius }}>
    {layers.map(layer => <div key={layer.key} className={`wv-layer ${layer.shown ? "wv-in" : ""}`}>
      {layer.url ? <img src={layer.url} alt="" draggable={false} /> : <IoMusicalNotes size={Math.round(size * .42)} />}
    </div>)}
  </div>;
}

/** The blurred cover behind Now Playing, cross-fading when the song changes. */
export function Backdrop({ cover }: { cover: string | null | undefined }) {
  const layers = useCrossfade(player.coverUrl(cover));
  return <>
    {layers.map(layer => <div key={layer.key}
      className={`wv-bg ${layer.url ? "" : "wv-empty"} ${layer.shown ? "wv-in" : ""}`}
      style={layer.url ? { backgroundImage: `url("${layer.url}")` } : undefined} />)}
    <div className="wv-shade" />
  </>;
}

const PRESS_MS = 340;

/** Play or pause: the new icon turns in when it changes. */
export function PlayIcon({ playing, size }: { playing: boolean; size: number }) {
  return <span key={playing ? "pause" : "play"} className="wv-swap">
    {playing ? <IoPause size={size} /> : <IoPlay size={size} />}</span>;
}

/** Entrance delay of the n-th item of a list or grid (the first ones one after another, then together). */
export function enterDelay(index: number, step = 26, last = 16) {
  return { animationDelay: `${Math.min(index, last) * step}ms` };
}

export function Equalizer({ playing }: { playing: boolean }) {
  return <span className={`wv-eq ${playing ? "" : "wv-paused"}`}><i /><i /><i /><i /></span>;
}

/** A focusable item with the Apple look; A (or a tap) runs onActivate. */
export function Button({ className, onActivate, onOptions, children, label, preferred }: {
  className: string; onActivate: () => void; onOptions?: (event: GamepadEvent) => void; children: ReactNode;
  label?: string; preferred?: boolean;
}) {
  // A short squeeze when pressed (A or a tap), so every choice is felt.
  const [pressed, setPressed] = useState(0);
  useEffect(() => {
    if (!pressed) return;
    const timer = setTimeout(() => setPressed(0), PRESS_MS);
    return () => clearTimeout(timer);
  }, [pressed]);
  const activate = () => { setPressed(count => count + 1); onActivate(); };
  return <Focusable noFocusRing className={pressed ? `${className} wv-pressed` : className} focusClassName="wv-focused"
    onActivate={activate}
    onOKActionDescription={label} preferredFocus={preferred} aria-label={label}
    onOptionsButton={onOptions} onMenuButton={onOptions}
    onOptionsActionDescription={onOptions ? strings().hints.options : undefined}>
    {children}
  </Focusable>;
}
