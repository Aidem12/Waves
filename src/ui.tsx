import { Focusable, GamepadEvent } from "@decky/ui";
import { ReactNode, useEffect, useState } from "react";
import { IoMusicalNotes } from "react-icons/io5";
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

/** An album cover, or a note on a gradient without one (or while it cannot load). */
export function Art({ album, size, radius = 10, className = "" }: {
  album: Album | null | undefined; size: number; radius?: number; className?: string;
}) {
  const url = player.coverUrl(album);
  const [broken, setBroken] = useState(false);
  useEffect(() => setBroken(false), [url]);
  return <div className={`wv-art ${className}`} style={{ width: size, height: size, borderRadius: radius }}>
    {url && !broken
      ? <img src={url} alt="" draggable={false} loading="lazy" onError={() => setBroken(true)} />
      : <IoMusicalNotes size={Math.round(size * .42)} />}
  </div>;
}

export function Equalizer({ playing }: { playing: boolean }) {
  return <span className={`wv-eq ${playing ? "" : "wv-paused"}`}><i /><i /><i /><i /></span>;
}

/** A focusable item with the Apple look; A (or a tap) runs onActivate. */
export function Button({ className, onActivate, onOptions, children, label, preferred }: {
  className: string; onActivate: () => void; onOptions?: (event: GamepadEvent) => void; children: ReactNode;
  label?: string; preferred?: boolean;
}) {
  return <Focusable noFocusRing className={className} focusClassName="wv-focused" onActivate={onActivate}
    onOKActionDescription={label} preferredFocus={preferred} aria-label={label}
    onOptionsButton={onOptions} onMenuButton={onOptions}
    onOptionsActionDescription={onOptions ? strings().hints.options : undefined}>
    {children}
  </Focusable>;
}
