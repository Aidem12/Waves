import { callable } from "@decky/api";

export type Track = {
  id: string; album: string; title: string; artist: string | null; track: number | null; disc: number | null;
  duration: number | null; lyrics: boolean; file: string; added: number;
};
export type Album = {
  id: string; title: string | null; artist: string | null; various: boolean; loose: boolean; year: string | null;
  /** "<album id>?v=<version>" for the media server, or null without a cover. */
  cover: string | null; folder: string; added: number; duration: number; tracks: Track[];
};
export type Library = { base: string; root: string; missing: boolean; truncated: boolean; albums: Album[] };
export type LyricLine = { time: number | null; text: string };
export type Lyrics = { synced: boolean; lines: LyricLine[]; missing?: boolean };
export type Repeat = "off" | "all" | "one";
export type SavedState = {
  queue: string[]; original: string[]; index: number; position: number; shuffle: boolean; repeat: Repeat;
  volume: number;
};

export const getLibrary = callable<[boolean], Library>("get_library");
export const getLyrics = callable<[string], Lyrics>("get_lyrics");
export const getState = callable<[], SavedState>("get_state");
export const saveState = callable<[SavedState], boolean>("save_state");
