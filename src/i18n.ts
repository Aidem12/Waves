// User-facing text. The language follows Steam; without a translation, English is used.
import type { Repeat } from "./api";

export type SortKey = "recent" | "title" | "artist";

const en = {
  library: "Library",
  settings: "Settings",
  nowPlaying: "Now Playing",
  notPlaying: "Not Playing",
  refresh: "Refresh",
  scanning: "Looking for music…",
  emptyHint: (root: string) => `Put album folders in ${root}, then choose Refresh.`,
  missing: (root: string) => `The folder ${root} does not exist yet. Create it and put album folders in it.`,
  truncated: "The library is very large: only the first 20,000 songs are shown.",
  failed: "Could not read the music library.",
  albums: "Albums",
  songs: "Songs",
  sort: { label: "Sort", recent: "Recently Added", title: "Title", artist: "Artist" } as Record<SortKey | "label", string>,
  albumCount: (count: number) => count === 1 ? "1 album" : `${count} albums`,
  loose: "Loose Songs",
  various: "Various Artists",
  unknownArtist: "Unknown Artist",
  untitled: "Untitled",
  play: "Play",
  shuffle: "Shuffle",
  playNext: "Play Next",
  addToQueue: "Add to Queue",
  goToAlbum: "Go to Album",
  summary: (songs: number, minutes: number) =>
    `${songs === 1 ? "1 song" : `${songs} songs`}, ${minutes === 1 ? "1 minute" : `${minutes} minutes`}`,
  lyrics: "Lyrics",
  queue: "Queue",
  upNext: "Up Next",
  playingFrom: (album: string) => `Playing from ${album}`,
  noLyrics: "No lyrics",
  findingLyrics: "Looking for the lyrics…",
  instrumental: "Instrumental",
  lyricsOffline: "LRCLIB could not be reached. Check the internet connection.",
  lyricsFrom: "Lyrics from LRCLIB",
  onlineLyrics: "Find lyrics online",
  volumeToast: "Show the song when changing the volume",
  volumeToastHint: "With the volume buttons, a notice shows the song that is playing.",
  onlineLyricsHint: "LRCLIB, for songs without lyrics. Only the title, artist, album and length are sent.",
  lyricsHint: "Nothing found online either. An .lrc file with the same name as the song, next to it, also works.",
  queueEmpty: "Nothing else in the queue.",
  remove: "Remove from Queue",
  repeat: { off: "Repeat off", all: "Repeat all", one: "Repeat one" } as Record<Repeat, string>,
  volume: "Volume",
  seek: "Seek",
  cannotPlay: (title: string) => `Could not play ${title}`,
  cannotPlayBody: "The format or the file is not supported. Skipping to the next song.",
  hints: { playPause: "Play / Pause", back: "Back", options: "Options", open: "Open" },
  controlsHelp: "X play/pause · L1/R1 previous/next song.",
  playlists: "Playlists",
  playlist: "Playlist",
  favorites: "Favorites",
  favorite: "Add to Favorites",
  unfavorite: "Remove from Favorites",
  addToPlaylist: "Add to Playlist…",
  newPlaylist: "New Playlist",
  newPlaylistDots: "New Playlist…",
  playlistName: "Name",
  defaultPlaylist: (count: number) => `Playlist ${count}`,
  create: "Create",
  save: "Save",
  cancel: "Cancel",
  rename: "Rename",
  deletePlaylist: "Delete Playlist",
  deleteTitle: (name: string) => `Delete “${name}”?`,
  deleteBody: "The songs stay in your library.",
  removeFromPlaylist: "Remove from Playlist",
  addedTo: (name: string) => `Added to ${name}`,
  favoritesEmpty: "Songs you mark with ♥ show up here.",
  playlistEmpty: "Add songs with Y → Add to Playlist.",
  songCount: (count: number) => count === 1 ? "1 song" : `${count} songs`,
  played: "Played",
};

export type Strings = typeof en;

const es: Strings = {
  library: "Biblioteca",
  settings: "Ajustes",
  nowPlaying: "Reproduciendo",
  notPlaying: "Nada sonando",
  refresh: "Actualizar",
  scanning: "Buscando música…",
  emptyHint: (root) => `Pon carpetas de álbumes en ${root} y elige Actualizar.`,
  missing: (root) => `La carpeta ${root} aún no existe. Créala y pon carpetas de álbumes dentro.`,
  truncated: "La biblioteca es muy grande: solo se muestran las primeras 20 000 canciones.",
  failed: "No se pudo leer la biblioteca de música.",
  albums: "Álbumes",
  songs: "Canciones",
  sort: { label: "Ordenar", recent: "Añadidos recientemente", title: "Título", artist: "Artista" },
  albumCount: (count) => count === 1 ? "1 álbum" : `${count} álbumes`,
  loose: "Canciones sueltas",
  various: "Varios artistas",
  unknownArtist: "Artista desconocido",
  untitled: "Sin título",
  play: "Reproducir",
  shuffle: "Aleatorio",
  playNext: "Reproducir a continuación",
  addToQueue: "Añadir a la cola",
  goToAlbum: "Ir al álbum",
  summary: (songs, minutes) =>
    `${songs === 1 ? "1 canción" : `${songs} canciones`}, ${minutes === 1 ? "1 minuto" : `${minutes} minutos`}`,
  lyrics: "Letra",
  queue: "Cola",
  upNext: "A continuación",
  playingFrom: (album) => `Reproduciendo de ${album}`,
  noLyrics: "Sin letra",
  findingLyrics: "Buscando la letra…",
  instrumental: "Instrumental",
  lyricsOffline: "No se pudo conectar con LRCLIB. Revisa la conexión a internet.",
  lyricsFrom: "Letra de LRCLIB",
  onlineLyrics: "Buscar letras en internet",
  volumeToast: "Mostrar la canción al cambiar el volumen",
  volumeToastHint: "Con los botones de volumen aparece un aviso con la canción que suena.",
  onlineLyricsHint: "LRCLIB, para canciones sin letra. Solo se envía el título, artista, álbum y duración.",
  lyricsHint: "Tampoco se encontró en internet. También sirve un archivo .lrc con el mismo nombre junto a la canción.",
  queueEmpty: "No hay más canciones en la cola.",
  remove: "Quitar de la cola",
  repeat: { off: "Repetir: no", all: "Repetir todo", one: "Repetir una" },
  volume: "Volumen",
  seek: "Avanzar / retroceder",
  cannotPlay: (title) => `No se pudo reproducir ${title}`,
  cannotPlayBody: "El formato o el archivo no es compatible. Pasando a la siguiente canción.",
  hints: { playPause: "Reproducir / Pausa", back: "Atrás", options: "Opciones", open: "Abrir" },
  controlsHelp: "X reproducir/pausa · L1/R1 canción anterior/siguiente.",
  playlists: "Playlists",
  playlist: "Playlist",
  favorites: "Favoritos",
  favorite: "Añadir a favoritos",
  unfavorite: "Quitar de favoritos",
  addToPlaylist: "Añadir a una playlist…",
  newPlaylist: "Nueva playlist",
  newPlaylistDots: "Nueva playlist…",
  playlistName: "Nombre",
  defaultPlaylist: (count) => `Playlist ${count}`,
  create: "Crear",
  save: "Guardar",
  cancel: "Cancelar",
  rename: "Cambiar nombre",
  deletePlaylist: "Eliminar playlist",
  deleteTitle: (name) => `¿Eliminar “${name}”?`,
  deleteBody: "Las canciones siguen en tu biblioteca.",
  removeFromPlaylist: "Quitar de la playlist",
  addedTo: (name) => `Añadido a ${name}`,
  favoritesEmpty: "Las canciones que marques con ♥ aparecen aquí.",
  playlistEmpty: "Añade canciones con Y → Añadir a una playlist.",
  songCount: (count) => count === 1 ? "1 canción" : `${count} canciones`,
  played: "Reproducidas",
};

const translations = { en, es };
export type Locale = keyof typeof translations;

// Steam language names (the console's) → translation.
const steamLanguages: Record<string, Locale> = { english: "en", spanish: "es", latam: "es" };

const has = (object: object, key: string) => Object.prototype.hasOwnProperty.call(object, key);

// Accepts Steam names ("spanish", "latam") and BCP 47 codes ("es-419").
export function localeFrom(value: unknown): Locale | null {
  if (typeof value !== "string" || !value) return null;
  const name = value.toLowerCase();
  if (has(steamLanguages, name)) return steamLanguages[name];
  const base = name.split(/[-_]/)[0];
  return has(translations, base) ? base as Locale : null;
}

let steamLanguage: string | null = null;

// SteamClient.Settings.GetCurrentLanguage() confirms the Steam language
// asynchronously; until then LocalizationManager, already loaded, is used.
export async function loadSteamLanguage() {
  const client = (globalThis as {
    SteamClient?: { Settings?: { GetCurrentLanguage?: () => Promise<string> } };
  }).SteamClient;
  try {
    const language = await client?.Settings?.GetCurrentLanguage?.();
    if (typeof language === "string") steamLanguage = language;
  } catch {
    // Without the Steam API the synchronous detection stays in use.
  }
}

export function currentLocale(): Locale {
  const steamUi = (globalThis as {
    window?: { LocalizationManager?: { m_rgLocalesToUse?: string[] } };
  }).window?.LocalizationManager?.m_rgLocalesToUse?.[0];
  const system = (globalThis as { navigator?: { language?: string } }).navigator?.language;
  return localeFrom(steamLanguage) ?? localeFrom(steamUi) ?? localeFrom(system) ?? "en";
}

export function strings(): Strings {
  return translations[currentLocale()];
}

// 3:07 / 1:02:03; "-" before a remaining time.
export function formatTime(seconds: number | null | undefined, remaining = false): string {
  if (seconds == null || !Number.isFinite(seconds) || seconds < 0) return remaining ? "-–:––" : "–:––";
  const total = Math.floor(seconds);
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor(total / 60) % 60;
  const secs = String(total % 60).padStart(2, "0");
  const text = hours ? `${hours}:${String(minutes).padStart(2, "0")}:${secs}` : `${minutes}:${secs}`;
  return remaining ? `-${text}` : text;
}
