export interface SpotifyImage {
  url: string;
  width: number | null;
  height: number | null;
}

export interface Artist {
  id: string;
  name: string;
}

export interface Album {
  id: string;
  name: string;
  artists: Artist[];
  images: SpotifyImage[];
  releaseDate: string;
  totalTracks: number;
  externalUrl: string;
}

export interface Track {
  id: string;
  name: string;
  trackNumber: number;
  durationMs: number;
  previewUrl: string | null;
}

export interface AlbumDetail extends Album {
  label: string;
  popularity: number;
  tracks: Track[];
}

export interface SpotifyUser {
  id: string;
  displayName: string;
  images: SpotifyImage[];
}
