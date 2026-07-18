import { describe, it, expect, vi, beforeEach } from "vitest";
import { getAppToken, __resetAppTokenCacheForTests, search, getAlbum } from "./spotify";

describe("getAppToken", () => {
  beforeEach(() => {
    __resetAppTokenCacheForTests();
    process.env.SPOTIFY_CLIENT_ID = "test-client-id";
    process.env.SPOTIFY_CLIENT_SECRET = "test-client-secret";
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({ access_token: "app-token-1", expires_in: 3600 }),
      })
    );
  });

  it("fetches and returns a token using client_credentials", async () => {
    const token = await getAppToken();
    expect(token).toBe("app-token-1");
    expect(fetch).toHaveBeenCalledWith(
      "https://accounts.spotify.com/api/token",
      expect.objectContaining({ method: "POST" })
    );
  });

  it("does not refetch when the cached token is still valid", async () => {
    await getAppToken();
    await getAppToken();
    expect(fetch).toHaveBeenCalledTimes(1);
  });
});

describe("search", () => {
  beforeEach(() => {
    __resetAppTokenCacheForTests();
    process.env.SPOTIFY_CLIENT_ID = "test-client-id";
    process.env.SPOTIFY_CLIENT_SECRET = "test-client-secret";
  });

  it("maps Spotify's album search response to Album[]", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockImplementation((url: string) => {
        if (url.includes("accounts.spotify.com")) {
          return Promise.resolve({
            ok: true,
            json: async () => ({ access_token: "app-token-1", expires_in: 3600 }),
          });
        }
        return Promise.resolve({
          ok: true,
          json: async () => ({
            albums: {
              items: [
                {
                  id: "album-1",
                  name: "Test Album",
                  artists: [{ id: "artist-1", name: "Test Artist" }],
                  images: [{ url: "https://img/1.jpg", width: 640, height: 640 }],
                  release_date: "2020-01-01",
                  total_tracks: 10,
                  external_urls: { spotify: "https://open.spotify.com/album/album-1" },
                },
              ],
            },
          }),
        });
      })
    );

    const results = await search("test query");

    expect(results).toEqual([
      {
        id: "album-1",
        name: "Test Album",
        artists: [{ id: "artist-1", name: "Test Artist" }],
        images: [{ url: "https://img/1.jpg", width: 640, height: 640 }],
        releaseDate: "2020-01-01",
        totalTracks: 10,
        externalUrl: "https://open.spotify.com/album/album-1",
      },
    ]);
  });

  it("retries once after a 429 response, honoring Retry-After", async () => {
    const fetchMock = vi
      .fn()
      .mockImplementationOnce(() =>
        Promise.resolve({
          ok: true,
          json: async () => ({ access_token: "app-token-1", expires_in: 3600 }),
        })
      )
      .mockImplementationOnce(() =>
        Promise.resolve({
          ok: false,
          status: 429,
          headers: { get: (name: string) => (name === "Retry-After" ? "0" : null) },
        })
      )
      .mockImplementationOnce(() =>
        Promise.resolve({
          ok: true,
          json: async () => ({ albums: { items: [] } }),
        })
      );
    vi.stubGlobal("fetch", fetchMock);

    const results = await search("test query");

    expect(results).toEqual([]);
    expect(fetchMock).toHaveBeenCalledTimes(3); // token + 429 + retry
  });
});

describe("getAlbum", () => {
  beforeEach(() => {
    __resetAppTokenCacheForTests();
    process.env.SPOTIFY_CLIENT_ID = "test-client-id";
    process.env.SPOTIFY_CLIENT_SECRET = "test-client-secret";
  });

  it("maps Spotify's album response to AlbumDetail", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockImplementation((url: string) => {
        if (url.includes("accounts.spotify.com")) {
          return Promise.resolve({
            ok: true,
            json: async () => ({ access_token: "app-token-1", expires_in: 3600 }),
          });
        }
        return Promise.resolve({
          ok: true,
          json: async () => ({
            id: "album-1",
            name: "Test Album",
            artists: [{ id: "artist-1", name: "Test Artist" }],
            images: [{ url: "https://img/1.jpg", width: 640, height: 640 }],
            release_date: "2020-01-01",
            total_tracks: 1,
            external_urls: { spotify: "https://open.spotify.com/album/album-1" },
            label: "Test Label",
            popularity: 42,
            tracks: {
              items: [
                {
                  id: "track-1",
                  name: "Test Track",
                  track_number: 1,
                  duration_ms: 200000,
                  preview_url: "https://preview/1.mp3",
                },
              ],
            },
          }),
        });
      })
    );

    const album = await getAlbum("album-1");

    expect(album).toEqual({
      id: "album-1",
      name: "Test Album",
      artists: [{ id: "artist-1", name: "Test Artist" }],
      images: [{ url: "https://img/1.jpg", width: 640, height: 640 }],
      releaseDate: "2020-01-01",
      totalTracks: 1,
      externalUrl: "https://open.spotify.com/album/album-1",
      label: "Test Label",
      popularity: 42,
      tracks: [
        {
          id: "track-1",
          name: "Test Track",
          trackNumber: 1,
          durationMs: 200000,
          previewUrl: "https://preview/1.mp3",
        },
      ],
    });
  });
});
