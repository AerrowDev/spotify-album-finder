import type { Album, AlbumDetail, Artist, SpotifyImage, Track } from "./types";

interface CachedToken {
  token: string;
  expiresAt: number; // epoch ms
}

let appTokenCache: CachedToken | null = null;

export function __resetAppTokenCacheForTests(): void {
  appTokenCache = null;
}

export async function getAppToken(): Promise<string> {
  const now = Date.now();
  if (appTokenCache && appTokenCache.expiresAt > now) {
    return appTokenCache.token;
  }

  const clientId = process.env.SPOTIFY_CLIENT_ID;
  const clientSecret = process.env.SPOTIFY_CLIENT_SECRET;
  if (!clientId || !clientSecret) {
    throw new Error("SPOTIFY_CLIENT_ID / SPOTIFY_CLIENT_SECRET are not set");
  }

  const basicAuth = Buffer.from(`${clientId}:${clientSecret}`).toString("base64");
  const response = await fetch("https://accounts.spotify.com/api/token", {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
      Authorization: `Basic ${basicAuth}`,
    },
    body: "grant_type=client_credentials",
  });

  if (!response.ok) {
    const body = await response.text().catch(() => "");
    throw new Error(`Failed to fetch app token: ${response.status}${body ? ` - ${body}` : ""}`);
  }

  const data = (await response.json()) as { access_token: string; expires_in: number };
  appTokenCache = {
    token: data.access_token,
    // refresh 60s early to avoid using a token that expires mid-request
    expiresAt: Date.now() + (data.expires_in - 60) * 1000,
  };
  return appTokenCache.token;
}

async function spotifyFetch(url: string, token: string): Promise<Response> {
  const response = await fetch(url, {
    headers: { Authorization: `Bearer ${token}` },
  });

  if (response.status === 429) {
    const retryAfterSeconds = Number(response.headers.get("Retry-After") ?? "1");
    await new Promise((resolve) => setTimeout(resolve, retryAfterSeconds * 1000));
    return fetch(url, { headers: { Authorization: `Bearer ${token}` } });
  }

  return response;
}

interface SpotifyAlbumObject {
  id: string;
  name: string;
  artists: Artist[];
  images: SpotifyImage[];
  release_date: string;
  total_tracks: number;
  external_urls: { spotify: string };
}

interface SpotifySavedAlbumObject {
  album: SpotifyAlbumObject;
}

function mapAlbum(raw: SpotifyAlbumObject): Album {
  return {
    id: raw.id,
    name: raw.name,
    artists: raw.artists,
    images: raw.images,
    releaseDate: raw.release_date,
    totalTracks: raw.total_tracks,
    externalUrl: raw.external_urls.spotify,
  };
}

export async function search(query: string): Promise<Album[]> {
  const token = await getAppToken();
  const url = new URL("https://api.spotify.com/v1/search");
  url.searchParams.set("type", "album");
  // Capped at 10: this app's Spotify account is on the default (non-extended)
  // access tier, which rejects `limit` above 10 with a 400 "Invalid limit"
  // even though Spotify's docs advertise a max of 50.
  url.searchParams.set("limit", "10");
  url.searchParams.set("q", query);
  const response = await spotifyFetch(url.toString(), token);

  if (!response.ok) {
    const body = await response.text().catch(() => "");
    throw new Error(`Spotify search failed: ${response.status}${body ? ` - ${body}` : ""}`);
  }

  const data = (await response.json()) as { albums: { items: SpotifyAlbumObject[] } };
  return data.albums.items.map(mapAlbum);
}

interface SpotifyTrackObject {
  id: string;
  name: string;
  track_number: number;
  duration_ms: number;
  preview_url: string | null;
}

interface SpotifyAlbumDetailObject extends SpotifyAlbumObject {
  label: string;
  popularity: number;
  tracks: { items: SpotifyTrackObject[] };
}

function mapTrack(raw: SpotifyTrackObject): Track {
  return {
    id: raw.id,
    name: raw.name,
    trackNumber: raw.track_number,
    durationMs: raw.duration_ms,
    previewUrl: raw.preview_url,
  };
}

export async function getAlbum(id: string): Promise<AlbumDetail> {
  const token = await getAppToken();
  const url = `https://api.spotify.com/v1/albums/${encodeURIComponent(id)}`;
  const response = await spotifyFetch(url, token);

  if (!response.ok) {
    const body = await response.text().catch(() => "");
    throw new Error(`Spotify getAlbum failed: ${response.status}${body ? ` - ${body}` : ""}`);
  }

  const raw = (await response.json()) as SpotifyAlbumDetailObject;
  return {
    ...mapAlbum(raw),
    label: raw.label,
    popularity: raw.popularity,
    tracks: raw.tracks.items.map(mapTrack),
  };
}

export async function getSavedAlbums(userAccessToken: string): Promise<Album[]> {
  const url = "https://api.spotify.com/v1/me/albums?limit=50";
  const response = await spotifyFetch(url, userAccessToken);

  if (!response.ok) {
    const body = await response.text().catch(() => "");
    throw new Error(`Spotify getSavedAlbums failed: ${response.status}${body ? ` - ${body}` : ""}`);
  }

  const data = (await response.json()) as { items: SpotifySavedAlbumObject[] };
  return data.items.map((item) => mapAlbum(item.album));
}
