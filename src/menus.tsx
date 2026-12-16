import { toaster } from "@decky/api";
import { ConfirmModal, Menu, MenuItem, TextField, showContextMenu, showModal } from "@decky/ui";
import { useState } from "react";
import { Album, Track } from "./api";
import { strings } from "./i18n";
import { player } from "./player";
import { albumTitle } from "./ui";

// The Y menus of songs, albums and playlists, and the dialogs they open.

function NameModal({ closeModal, title, initial, okText, onSave }: {
  closeModal?: () => void; title: string; initial: string; okText: string; onSave: (name: string) => void;
}) {
  const t = strings();
  const [name, setName] = useState(initial);
  const valid = name.trim().length > 0;
  return <ConfirmModal strTitle={title} strOKButtonText={okText} strCancelButtonText={t.cancel} bOKDisabled={!valid}
    closeModal={closeModal} onOK={() => { if (valid) onSave(name.trim()); }}>
    <TextField label={t.playlistName} value={name} focusOnMount onChange={event => setName(event.target.value)} />
  </ConfirmModal>;
}

/** Asks for a name and makes a playlist (with these songs). */
export function newPlaylist(tracks: Track[] = [], opened?: (id: string) => void) {
  const t = strings();
  const initial = t.defaultPlaylist(player.collections.playlists.length + 1);
  showModal(<NameModal title={t.newPlaylist} initial={initial} okText={t.create} onSave={async name => {
    const id = await player.createPlaylist(name, tracks);
    if (id && tracks.length) toaster.toast({ title: t.addedTo(name), body: describe(tracks) });
    if (id) opened?.(id);
  }} />);
}

function describe(tracks: Track[]): string {
  const t = strings();
  return tracks.length === 1 ? tracks[0].title : t.songCount(tracks.length);
}

/** The playlists to add songs to, and a new one. */
export function choosePlaylist(tracks: Track[], target?: EventTarget) {
  const t = strings();
  showContextMenu(<Menu label={t.addToPlaylist}>
    <MenuItem onSelected={() => newPlaylist(tracks)}>{t.newPlaylistDots}</MenuItem>
    {player.collections.playlists.map(playlist => <MenuItem key={playlist.id} onSelected={() => {
      void player.addToPlaylist(playlist.id, tracks);
      toaster.toast({ title: t.addedTo(playlist.name), body: describe(tracks) });
    }}>{playlist.name}</MenuItem>)}
  </Menu>, target ?? window);
}

/** Y on a song. `playlistId` adds "Remove from Playlist"; `openAlbum` adds "Go to Album". */
export function trackMenu(track: Track, options: {
  openAlbum?: (id: string) => void; target?: EventTarget; playlistId?: string; removeFromQueue?: () => void;
} = {}) {
  const t = strings();
  const favorite = player.isFavorite(track.id);
  showContextMenu(<Menu label={track.title}>
    <MenuItem onSelected={() => { player.playNext([track]); toaster.toast({ title: t.playNext, body: track.title }); }}>
      {t.playNext}</MenuItem>
    <MenuItem onSelected={() => { player.addToQueue([track]); toaster.toast({ title: t.addToQueue, body: track.title }); }}>
      {t.addToQueue}</MenuItem>
    <MenuItem onSelected={() => void player.toggleFavorite(track)}>{favorite ? `♡ ${t.unfavorite}` : `♥ ${t.favorite}`}</MenuItem>
    <MenuItem onSelected={() => setTimeout(() => choosePlaylist([track]), 0)}>{t.addToPlaylist}</MenuItem>
    {options.playlistId && <MenuItem tone="destructive"
      onSelected={() => void player.removeFromPlaylist(options.playlistId!, track)}>{t.removeFromPlaylist}</MenuItem>}
    {options.removeFromQueue && <MenuItem onSelected={options.removeFromQueue}>{t.remove}</MenuItem>}
    {options.openAlbum && <MenuItem onSelected={() => options.openAlbum!(track.album)}>{t.goToAlbum}</MenuItem>}
  </Menu>, options.target ?? window);
}

export function albumMenu(album: Album, target?: EventTarget) {
  const t = strings();
  const name = albumTitle(album);
  showContextMenu(<Menu label={name}>
    <MenuItem onSelected={() => player.playList(album.tracks)}>{t.play}</MenuItem>
    <MenuItem onSelected={() => player.shuffleAll(album.tracks)}>{t.shuffle}</MenuItem>
    <MenuItem onSelected={() => { player.playNext(album.tracks); toaster.toast({ title: t.playNext, body: name }); }}>
      {t.playNext}</MenuItem>
    <MenuItem onSelected={() => { player.addToQueue(album.tracks); toaster.toast({ title: t.addToQueue, body: name }); }}>
      {t.addToQueue}</MenuItem>
    <MenuItem onSelected={() => setTimeout(() => choosePlaylist(album.tracks), 0)}>{t.addToPlaylist}</MenuItem>
  </Menu>, target ?? window);
}

/** Y on a playlist (not Favorites): rename or delete. `deleted` runs after deleting it. */
export function playlistMenu(id: string, target?: EventTarget, deleted?: () => void) {
  const t = strings();
  const playlist = player.playlist(id);
  if (!playlist) return;
  const tracks = player.tracksOf(playlist.tracks);
  showContextMenu(<Menu label={playlist.name}>
    <MenuItem disabled={!tracks.length} onSelected={() => player.playList(tracks)}>{t.play}</MenuItem>
    <MenuItem disabled={!tracks.length} onSelected={() => player.shuffleAll(tracks)}>{t.shuffle}</MenuItem>
    <MenuItem disabled={!tracks.length} onSelected={() => player.addToQueue(tracks)}>{t.addToQueue}</MenuItem>
    <MenuItem onSelected={() => showModal(<NameModal title={t.rename} initial={playlist.name} okText={t.save}
      onSave={name => void player.renamePlaylist(id, name)} />)}>{t.rename}</MenuItem>
    <MenuItem tone="destructive" onSelected={() => showModal(<ConfirmModal bDestructiveWarning
      strTitle={t.deleteTitle(playlist.name)} strDescription={t.deleteBody} strOKButtonText={t.deletePlaylist}
      strCancelButtonText={t.cancel} onOK={async () => { await player.deletePlaylist(id); deleted?.(); }} />)}>
      {t.deletePlaylist}</MenuItem>
  </Menu>, target ?? window);
}
