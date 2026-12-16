import { toaster } from "@decky/api";
import { useEffect, useState } from "react";
import { Album, Library, Repeat, SavedState, Track, getLibrary, getState, saveState } from "./api";
import { strings } from "./i18n";

// One player for the whole Steam session: it lives outside the page and the panel, so music keeps
// playing while a game runs or the menus are closed.

type Listener = () => void;
const PREVIOUS_RESTARTS = 3;      // seconds: "previous" restarts the song after this
const SAVE_EVERY = 15_000;
const MAX_ERROR_TOASTS = 3;

export function shuffled<T>(items: T[]): T[] {
  const copy = [...items];
  for (let index = copy.length - 1; index > 0; index--) {
    const other = Math.floor(Math.random() * (index + 1));
    [copy[index], copy[other]] = [copy[other], copy[index]];
  }
  return copy;
}

export class Player {
  library: Library | null = null;
  loading = false;
  failed = false;
  queue: Track[] = [];
  original: Track[] = [];
  index = -1;
  shuffle = false;
  repeat: Repeat = "off";
  volume = 1;
  playing = false;
  position = 0;
  duration = 0;

  private tracks = new Map<string, Track>();
  private albums = new Map<string, Album>();
  private audio: HTMLAudioElement | null = null;
  private loadedId: string | null = null;
  private pendingPosition = 0;
  private failures = 0;
  private listeners = new Map<Listener, boolean>();
  private saveTimer: ReturnType<typeof setTimeout> | null = null;
  private lastSaved = 0;
  private restored = false;

  /** time=true: also called on every position change (about four times a second while playing). */
  subscribe(listener: Listener, time = false): () => void {
    this.listeners.set(listener, time);
    return () => { this.listeners.delete(listener); };
  }

  private emit(timeOnly = false) {
    for (const [listener, time] of [...this.listeners]) {
      if (timeOnly && !time) continue;
      try { listener(); } catch { /* a closed view */ }
    }
  }

  get current(): Track | null { return this.queue[this.index] ?? null; }
  album(id: string | undefined): Album | null { return id ? this.albums.get(id) ?? null : null; }
  get albumList(): Album[] { return this.library?.albums ?? []; }

  /** URL of a cover from the media server ("<id>?v=<version>" of an album or a song). */
  coverUrl(cover: string | null | undefined): string | null {
    return cover && this.library?.base ? `${this.library.base}/cover/${cover}` : null;
  }

  async refresh(scan: boolean) {
    this.loading = true;
    this.emit();
    try {
      const library = await getLibrary(scan);
      if (library && Array.isArray(library.albums)) {
        this.setLibrary(library);
        this.failed = false;
      } else {
        this.failed = !this.library;
      }
    } catch {
      this.failed = true;
    }
    this.loading = false;
    this.emit();
    if (!this.restored && this.library) {
      this.restored = true;
      await this.restore();
    }
  }

  private setLibrary(library: Library) {
    const oldBase = this.library?.base;
    this.library = library;
    this.tracks = new Map();
    this.albums = new Map();
    for (const album of library.albums) {
      this.albums.set(album.id, album);
      for (const track of album.tracks) this.tracks.set(track.id, track);
    }
    const map = (list: Track[]) => list.map(track => this.tracks.get(track.id)).filter((track): track is Track => !!track);
    const current = this.current;
    const before = this.queue.slice(0, Math.max(0, this.index));
    this.queue = map(this.queue);
    this.original = map(this.original);
    if (current && this.tracks.has(current.id)) {
      this.index = map(before).length;
    } else if (current) {
      // The song playing was removed from the folder.
      this.stopAudio();
      this.index = this.queue.length ? Math.min(map(before).length, this.queue.length - 1) : -1;
    }
    if (oldBase && oldBase !== library.base && this.audio && this.loadedId) {
      // The backend started again with a new address: reload the song where it was.
      const time = this.audio.currentTime;
      const wasPlaying = this.playing;
      this.loadedId = null;
      this.pendingPosition = time;
      if (this.current) this.load(wasPlaying);
    }
  }

  private async restore() {
    try {
      const saved = await getState();
      if (!saved || this.queue.length) return;
      this.shuffle = saved.shuffle;
      this.repeat = saved.repeat;
      this.volume = saved.volume;
      const pick = (ids: string[]) => ids.map(id => this.tracks.get(id)).filter((track): track is Track => !!track);
      const queue = pick(saved.queue);
      if (queue.length) {
        const kept = this.tracks.has(saved.queue[saved.index] ?? "");
        this.queue = queue;
        this.original = pick(saved.original);
        if (!this.original.length) this.original = [...queue];
        this.index = Math.min(pick(saved.queue.slice(0, Math.max(0, saved.index))).length, queue.length - 1);
        this.pendingPosition = kept ? saved.position : 0;
        this.position = this.pendingPosition;
        this.duration = this.current?.duration ?? 0;
      }
      this.emit();
    } catch {
      // Nothing saved yet.
    }
  }

  private element(): HTMLAudioElement {
    if (this.audio) return this.audio;
    const audio = new Audio();
    audio.preload = "auto";
    audio.volume = this.volume;
    audio.addEventListener("play", () => { this.playing = true; this.emit(); });
    audio.addEventListener("playing", () => { this.failures = 0; });
    audio.addEventListener("pause", () => { this.playing = false; this.emit(); this.scheduleSave(); });
    audio.addEventListener("timeupdate", () => {
      this.position = audio.currentTime;
      this.emit(true);
      if (Date.now() - this.lastSaved > SAVE_EVERY) { this.lastSaved = Date.now(); this.scheduleSave(); }
    });
    const applyDuration = () => {
      if (Number.isFinite(audio.duration) && audio.duration > 0) this.duration = audio.duration;
      if (this.pendingPosition > 0) {
        audio.currentTime = Math.min(this.pendingPosition, Math.max(0, this.duration - 1));
        this.pendingPosition = 0;
      }
      this.emit(true);
    };
    audio.addEventListener("loadedmetadata", applyDuration);
    audio.addEventListener("durationchange", applyDuration);
    audio.addEventListener("ended", () => this.ended());
    audio.addEventListener("error", () => { if (audio.getAttribute("src")) this.trackFailed(); });
    this.audio = audio;
    return audio;
  }

  private load(autoplay: boolean) {
    const track = this.current;
    if (!track || !this.library) return;
    const audio = this.element();
    if (this.loadedId !== track.id) {
      this.loadedId = track.id;
      this.position = this.pendingPosition;
      this.duration = track.duration ?? 0;
      audio.src = `${this.library.base}/track/${track.id}`;
    }
    if (autoplay) void audio.play()?.catch?.(() => undefined);
    this.emit();
    this.scheduleSave();
  }

  private startAt(index: number) {
    if (index < 0 || index >= this.queue.length) return;
    this.index = index;
    this.pendingPosition = 0;
    this.loadedId = null;
    this.load(true);
  }

  private stopAudio() {
    this.audio?.pause();
    this.audio?.removeAttribute("src");
    this.audio?.load();
    this.loadedId = null;
    this.playing = false;
    this.position = 0;
  }

  /** Play a list (an album, the songs): from `start`; with shuffle, that song first and the rest mixed. */
  playList(tracks: Track[], start = 0, shuffle = false) {
    if (!tracks.length) return;
    start = Math.min(Math.max(0, start), tracks.length - 1);
    this.original = [...tracks];
    this.shuffle = shuffle;
    if (shuffle) {
      const first = tracks[start];
      this.queue = [first, ...shuffled(tracks.filter((_, index) => index !== start))];
      this.startAt(0);
    } else {
      this.queue = [...tracks];
      this.startAt(start);
    }
  }

  shuffleAll(tracks: Track[]) {
    this.playList(tracks, Math.floor(Math.random() * tracks.length), true);
  }

  jump(index: number) { this.startAt(index); }

  toggle() {
    const track = this.current;
    if (!track) return;
    const audio = this.element();
    if (this.loadedId !== track.id) { this.load(true); return; }
    if (audio.paused) {
      if (audio.ended) audio.currentTime = 0;
      void audio.play()?.catch?.(() => undefined);
    } else {
      audio.pause();
    }
  }

  next() {
    if (!this.queue.length) return;
    if (this.index < this.queue.length - 1) this.startAt(this.index + 1);
    else if (this.repeat !== "off") this.startAt(0);
    else { this.audio?.pause(); this.seek(0); }
  }

  previous() {
    if (!this.queue.length) return;
    if (this.position > PREVIOUS_RESTARTS) this.seek(0);
    else if (this.index > 0) this.startAt(this.index - 1);
    else if (this.repeat === "all") this.startAt(this.queue.length - 1);
    else this.seek(0);
  }

  seek(seconds: number) {
    const audio = this.audio;
    const length = audio && Number.isFinite(audio.duration) ? audio.duration : this.duration;
    const target = Math.max(0, length ? Math.min(seconds, Math.max(0, length - 0.25)) : seconds);
    if (!audio || !this.current || this.loadedId !== this.current.id) {
      this.pendingPosition = target;
      this.position = target;
    } else {
      audio.currentTime = target;
      this.position = target;
    }
    this.emit(true);
    this.scheduleSave();
  }

  seekBy(delta: number) { this.seek(this.position + delta); }

  setVolume(volume: number) {
    this.volume = Math.round(Math.min(1, Math.max(0, volume)) * 100) / 100;
    if (this.audio) this.audio.volume = this.volume;
    this.emit();
    this.scheduleSave();
  }

  toggleShuffle() {
    const current = this.current;
    this.shuffle = !this.shuffle;
    if (current) {
      if (this.shuffle) {
        const at = this.original.indexOf(current);
        this.queue = [current, ...shuffled(this.original.filter((_, index) => index !== at))];
        this.index = 0;
      } else {
        this.queue = [...this.original];
        this.index = Math.max(0, this.original.indexOf(current));
      }
    }
    this.emit();
    this.scheduleSave();
  }

  cycleRepeat() {
    this.repeat = this.repeat === "off" ? "all" : this.repeat === "all" ? "one" : "off";
    this.emit();
    this.scheduleSave();
  }

  playNext(tracks: Track[]) {
    const current = this.current;
    if (!current) { this.playList(tracks); return; }
    this.queue.splice(this.index + 1, 0, ...tracks);
    this.original.splice(Math.max(0, this.original.indexOf(current)) + 1, 0, ...tracks);
    this.emit();
    this.scheduleSave();
  }

  addToQueue(tracks: Track[]) {
    if (!this.current) { this.playList(tracks); return; }
    this.queue.push(...tracks);
    this.original.push(...tracks);
    this.emit();
    this.scheduleSave();
  }

  removeAt(index: number) {
    if (index === this.index || index < 0 || index >= this.queue.length) return;
    const [track] = this.queue.splice(index, 1);
    if (index < this.index) this.index--;
    const at = this.original.lastIndexOf(track);
    if (at >= 0) this.original.splice(at, 1);
    this.emit();
    this.scheduleSave();
  }

  private ended() {
    if (this.repeat === "one" && this.audio) {
      this.audio.currentTime = 0;
      void this.audio.play()?.catch?.(() => undefined);
    } else if (this.index < this.queue.length - 1 || this.repeat === "all") {
      this.next();
    } else {
      this.playing = false;
      this.position = 0;
      if (this.audio) this.audio.currentTime = 0;
      this.emit();
      this.scheduleSave();
    }
  }

  private trackFailed() {
    const track = this.current;
    if (!track) return;
    this.failures++;
    this.loadedId = null;
    this.playing = false;
    if (this.failures <= MAX_ERROR_TOASTS) {
      const t = strings();
      toaster.toast({ title: t.cannotPlay(track.title), body: t.cannotPlayBody });
    }
    const more = this.index < this.queue.length - 1 || this.repeat === "all";
    if (more && this.failures < this.queue.length) setTimeout(() => this.next(), 400);
    this.emit();
  }

  snapshot(): SavedState {
    const live = this.audio && this.current && this.loadedId === this.current.id;
    return {
      queue: this.queue.map(track => track.id), original: this.original.map(track => track.id), index: this.index,
      position: live ? this.audio!.currentTime : this.pendingPosition || this.position, shuffle: this.shuffle,
      repeat: this.repeat, volume: this.volume,
    };
  }

  private scheduleSave() {
    if (this.saveTimer) return;
    this.saveTimer = setTimeout(() => {
      this.saveTimer = null;
      void saveState(this.snapshot()).catch(() => undefined);
    }, 1500);
  }

  /** The plugin is unloaded: keep the place and stop the music. */
  destroy() {
    if (this.saveTimer) { clearTimeout(this.saveTimer); this.saveTimer = null; }
    if (this.current) void saveState(this.snapshot())?.catch?.(() => undefined);
    this.stopAudio();
    this.audio = null;
    this.listeners.clear();
  }
}

export const player = new Player();

/** Re-render on player changes; time=true also on every position change. */
export function usePlayer(time = false): Player {
  const [, setTick] = useState(0);
  useEffect(() => player.subscribe(() => setTick(tick => tick + 1), time), [time]);
  return player;
}
