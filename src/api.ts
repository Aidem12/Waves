import { callable } from "@decky/api";

export type Track = {
  id: string; album: string; title: string; artist: string | null; track: number | null; disc: number | null;
  duration: number | null; lyrics: boolean; file: string; added: number;
  /** The song's own picture (loose songs, mixes) or its album's cover, for the media server. */
  cover: string | null;
};
export type Album = {
  id: string; title: string | null; artist: string | null; various: boolean; loose: boolean; year: string | null;
  /** "<album id>?v=<version>" for the media server, or null without a cover. */
  cover: string | null; folder: string; added: number; duration: number; tracks: Track[];
};
export type Library = { base: string; root: string; missing: boolean; truncated: boolean; albums: Album[] };
export type LyricLine = { time: number | null; text: string };
export type Lyrics = {
  synced: boolean; lines: LyricLine[]; missing?: boolean; source?: "file" | "tags" | "lrclib" | null;
  error?: "offline"; instrumental?: boolean;
};
export type Options = { online_lyrics: boolean; volume_toast: boolean };
export type Repeat = "off" | "all" | "one";
export type Playlist = { id: string; name: string; tracks: string[] };
/** Favourite songs (newest first) and playlists, as track ids. */
export type Collections = { favorites: string[]; playlists: Playlist[] };
export type SavedState = {
  queue: string[]; original: string[]; index: number; position: number; shuffle: boolean; repeat: Repeat;
  volume: number;
};

export const getLibrary = callable<[boolean], Library>("get_library");
export const getLyrics = callable<[string], Lyrics>("get_lyrics");
export const getOptions = callable<[], Options>("get_options");
export const setOnlineLyrics = callable<[boolean], Options>("set_online_lyrics");
export const setVolumeToast = callable<[boolean], Options>("set_volume_toast");
export const getCollections = callable<[], Collections>("get_collections");
export const setFavorite = callable<[string, boolean], Collections | null>("set_favorite");
export const createPlaylist = callable<[string, string[]], { id: string; collections: Collections } | null>("create_playlist");
export const renamePlaylist = callable<[string, string], Collections | null>("rename_playlist");
export const deletePlaylist = callable<[string], Collections | null>("delete_playlist");
export const addToPlaylist = callable<[string, string[]], Collections | null>("add_to_playlist");
export const removeFromPlaylist = callable<[string, string], Collections | null>("remove_from_playlist");
export const getState = callable<[], SavedState>("get_state");
export const saveState = callable<[SavedState], boolean>("save_state");
