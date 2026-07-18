# Spotify Album Finder Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a Next.js (App Router, TypeScript) app that lets anyone search Spotify albums and view album detail, and lets a user who logs in with Spotify see their own saved albums.

**Architecture:** Single Next.js project. An app-level Client Credentials token (cached server-side) powers public search/album-detail. A per-user Authorization Code + PKCE token (stored in httpOnly cookies, refreshed via middleware) powers the `/library` page. No database — Spotify is the only data store.

**Tech Stack:** Next.js (App Router) + TypeScript + Tailwind CSS + Vitest (unit tests for `lib/`)

## Global Constraints

- No database or ORM — the spec explicitly excludes app-side persistence.
- Local dev must use `127.0.0.1`, not `localhost`, because Spotify's redirect URI validation rejects `localhost`.
- Auth code exchange and refresh use PKCE (client_id + code_verifier only, no client secret) per Spotify's documented PKCE flow. The Client Credentials grant (search/album detail) is the only flow using `SPOTIFY_CLIENT_SECRET`.
- Deep unit tests are scoped to `lib/spotify.ts` and `lib/auth.ts` only (per spec's Testing section); UI tasks are verified manually via `npm run dev` + browser check plus `tsc --noEmit`/`eslint`.
- All cookies set for session/PKCE state must be `httpOnly`, `sameSite: "lax"`, and `secure` in production.

---

### Task 1: Project scaffold

**Files:**
- Create: entire Next.js project at repo root (`app/`, `package.json`, `tsconfig.json`, `next.config.ts`, `tailwind.config.ts`, `postcss.config.mjs`, `.eslintrc.json` or `eslint.config.mjs`)
- Create: `.gitignore` (from create-next-app default)
- Create: `vitest.config.ts`
- Modify: `package.json` (add `test` script and `vitest` devDependency)

**Interfaces:**
- Produces: a runnable Next.js TypeScript project with Tailwind configured, and `npm test` wired to Vitest, for every later task to build on.

- [ ] **Step 1: Scaffold with create-next-app**

Run:
```bash
npx create-next-app@latest . --typescript --tailwind --app --eslint --src-dir=false --import-alias "@/*" --yes
```

Expected: a working Next.js project is created in the current directory (`app/`, `package.json`, etc.), no interactive prompts (handled by `--yes` and explicit flags).

- [ ] **Step 2: Verify the default app runs**

Run:
```bash
npm run build
```

Expected: build completes with no errors (default Next.js starter page).

- [ ] **Step 3: Add Vitest**

Run:
```bash
npm install -D vitest
```

Create `vitest.config.ts`:
```ts
import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "node",
    include: ["lib/**/*.test.ts"],
  },
});
```

Edit `package.json` to add a `test` script inside `"scripts"`:
```json
"test": "vitest run"
```

- [ ] **Step 4: Verify Vitest runs with zero tests**

Run:
```bash
npm test
```

Expected: Vitest starts and reports "No test files found" (no `lib/` directory yet) — this confirms the config and script work.

- [ ] **Step 5: Commit**

```bash
git add -A
git commit -m "Scaffold Next.js project with TypeScript, Tailwind, Vitest"
```

---

### Task 2: Shared types, env example, README skeleton

**Files:**
- Create: `lib/types.ts`
- Create: `.env.local.example`
- Create: `README.md`
- Modify: `.gitignore` (ensure `.env.local` is ignored — create-next-app already does this by default; verify)

**Interfaces:**
- Produces: `Album`, `AlbumDetail`, `Track`, `Artist`, `SpotifyImage`, `SpotifyUser` types, imported by every later `lib/`, `app/`, and `components/` file.

- [ ] **Step 1: Write the shared types**

Create `lib/types.ts`:
```ts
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
```

- [ ] **Step 2: Verify it type-checks**

Run:
```bash
npx tsc --noEmit
```

Expected: no errors.

- [ ] **Step 3: Write env example and README skeleton**

Create `.env.local.example`:
```
SPOTIFY_CLIENT_ID=your-client-id-here
SPOTIFY_CLIENT_SECRET=your-client-secret-here
APP_BASE_URL=http://127.0.0.1:3000
```

Create `README.md`:
```markdown
# Spotify Album Finder

Search Spotify albums, view album detail, and (after logging in with
Spotify) see your own saved albums.

## Setup

Full setup instructions are added at the end of this plan, once auth and
the app routes exist.
```

- [ ] **Step 4: Confirm `.env.local` is gitignored**

Run:
```bash
grep -n "\.env" .gitignore
```

Expected: a line matching `.env*.local` or `.env.local` is present (create-next-app's default `.gitignore` includes this).

- [ ] **Step 5: Commit**

```bash
git add lib/types.ts .env.local.example README.md
git commit -m "Add shared types, env example, README skeleton"
```

---

### Task 3: App-level token cache (Client Credentials)

**Files:**
- Create: `lib/spotify.ts`
- Test: `lib/spotify.test.ts`

**Interfaces:**
- Consumes: `process.env.SPOTIFY_CLIENT_ID`, `process.env.SPOTIFY_CLIENT_SECRET`
- Produces: `getAppToken(): Promise<string>` — cached, refetched only when expired. Later tasks (`search`, `getAlbum`) call this to get a bearer token.

- [ ] **Step 1: Write the failing test**

Create `lib/spotify.test.ts`:
```ts
import { describe, it, expect, vi, beforeEach } from "vitest";
import { getAppToken, __resetAppTokenCacheForTests } from "./spotify";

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
```

- [ ] **Step 2: Run test to verify it fails**

Run:
```bash
npm test -- spotify.test.ts
```

Expected: FAIL — `lib/spotify.ts` does not exist / `getAppToken` is not exported.

- [ ] **Step 3: Write minimal implementation**

Create `lib/spotify.ts`:
```ts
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
    throw new Error(`Failed to fetch app token: ${response.status}`);
  }

  const data = (await response.json()) as { access_token: string; expires_in: number };
  appTokenCache = {
    token: data.access_token,
    // refresh 60s early to avoid using a token that expires mid-request
    expiresAt: Date.now() + (data.expires_in - 60) * 1000,
  };
  return appTokenCache.token;
}
```

- [ ] **Step 4: Run test to verify it passes**

Run:
```bash
npm test -- spotify.test.ts
```

Expected: PASS (2 tests).

- [ ] **Step 5: Commit**

```bash
git add lib/spotify.ts lib/spotify.test.ts
git commit -m "Add cached app-level Spotify token (Client Credentials)"
```

---

### Task 4: `spotifyFetch` wrapper (rate-limit handling) + `search()`

**Files:**
- Modify: `lib/spotify.ts`
- Modify: `lib/spotify.test.ts`

**Interfaces:**
- Consumes: `Album`, `Artist`, `SpotifyImage` from `lib/types.ts`; `getAppToken()` from Task 3.
- Produces: `search(query: string): Promise<Album[]>` — used by `app/page.tsx` (Task 12). Also produces an internal `spotifyFetch(url: string, token: string): Promise<Response>` used by Task 5 and Task 10 for consistent 429 handling.

- [ ] **Step 1: Write the failing test**

Append to `lib/spotify.test.ts`:
```ts
import { search } from "./spotify";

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
```

- [ ] **Step 2: Run test to verify it fails**

Run:
```bash
npm test -- spotify.test.ts
```

Expected: FAIL — `search` is not exported.

- [ ] **Step 3: Write minimal implementation**

Add to `lib/spotify.ts` (below the existing `getAppToken` code):
```ts
import type { Album, Artist, SpotifyImage } from "./types";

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
  const url = `https://api.spotify.com/v1/search?type=album&limit=20&q=${encodeURIComponent(query)}`;
  const response = await spotifyFetch(url, token);

  if (!response.ok) {
    throw new Error(`Spotify search failed: ${response.status}`);
  }

  const data = (await response.json()) as { albums: { items: SpotifyAlbumObject[] } };
  return data.albums.items.map(mapAlbum);
}
```

- [ ] **Step 4: Run test to verify it passes**

Run:
```bash
npm test -- spotify.test.ts
```

Expected: PASS (4 tests).

- [ ] **Step 5: Commit**

```bash
git add lib/spotify.ts lib/spotify.test.ts
git commit -m "Add search() with 429-aware spotifyFetch wrapper"
```

---

### Task 5: `getAlbum()` (album detail)

**Files:**
- Modify: `lib/spotify.ts`
- Modify: `lib/spotify.test.ts`

**Interfaces:**
- Consumes: `AlbumDetail`, `Track` from `lib/types.ts`; `getAppToken()`, `spotifyFetch()` (internal) from Task 3/4.
- Produces: `getAlbum(id: string): Promise<AlbumDetail>` — used by `app/album/[id]/page.tsx` (Task 13).

- [ ] **Step 1: Write the failing test**

Append to `lib/spotify.test.ts`:
```ts
import { getAlbum } from "./spotify";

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
```

- [ ] **Step 2: Run test to verify it fails**

Run:
```bash
npm test -- spotify.test.ts
```

Expected: FAIL — `getAlbum` is not exported.

- [ ] **Step 3: Write minimal implementation**

Add to `lib/spotify.ts`:
```ts
import type { AlbumDetail, Track } from "./types";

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
    throw new Error(`Spotify getAlbum failed: ${response.status}`);
  }

  const raw = (await response.json()) as SpotifyAlbumDetailObject;
  return {
    ...mapAlbum(raw),
    label: raw.label,
    popularity: raw.popularity,
    tracks: raw.tracks.items.map(mapTrack),
  };
}
```

- [ ] **Step 4: Run test to verify it passes**

Run:
```bash
npm test -- spotify.test.ts
```

Expected: PASS (5 tests).

- [ ] **Step 5: Commit**

```bash
git add lib/spotify.ts lib/spotify.test.ts
git commit -m "Add getAlbum() for album detail"
```

---

### Task 6: PKCE helpers

**Files:**
- Create: `lib/auth.ts`
- Test: `lib/auth.test.ts`

**Interfaces:**
- Produces: `generateCodeVerifier(): string`, `generateCodeChallenge(verifier: string): string`, `generateState(): string`, `buildAuthorizeUrl(params: { challenge: string; state: string; redirectUri: string }): string`. Used by the login route (Task 8).

- [ ] **Step 1: Write the failing test**

Create `lib/auth.test.ts`:
```ts
import crypto from "crypto";
import { describe, it, expect } from "vitest";
import { generateCodeVerifier, generateCodeChallenge, generateState, buildAuthorizeUrl } from "./auth";

describe("generateCodeVerifier", () => {
  it("returns a URL-safe string between 43 and 128 characters", () => {
    const verifier = generateCodeVerifier();
    expect(verifier.length).toBeGreaterThanOrEqual(43);
    expect(verifier.length).toBeLessThanOrEqual(128);
    expect(verifier).toMatch(/^[A-Za-z0-9\-_]+$/);
  });

  it("returns a different value each call", () => {
    expect(generateCodeVerifier()).not.toBe(generateCodeVerifier());
  });
});

describe("generateCodeChallenge", () => {
  it("returns the SHA-256 base64url digest of the verifier (RFC 7636 S256)", () => {
    const verifier = "test-verifier-123";
    const expected = crypto.createHash("sha256").update(verifier).digest("base64url");
    expect(generateCodeChallenge(verifier)).toBe(expected);
  });
});

describe("generateState", () => {
  it("returns a non-empty random string", () => {
    const state = generateState();
    expect(state.length).toBeGreaterThan(10);
    expect(state).not.toBe(generateState());
  });
});

describe("buildAuthorizeUrl", () => {
  it("includes required PKCE and scope params", () => {
    process.env.SPOTIFY_CLIENT_ID = "test-client-id";
    const url = new URL(
      buildAuthorizeUrl({
        challenge: "test-challenge",
        state: "test-state",
        redirectUri: "http://127.0.0.1:3000/api/auth/callback",
      })
    );

    expect(url.origin + url.pathname).toBe("https://accounts.spotify.com/authorize");
    expect(url.searchParams.get("response_type")).toBe("code");
    expect(url.searchParams.get("client_id")).toBe("test-client-id");
    expect(url.searchParams.get("code_challenge_method")).toBe("S256");
    expect(url.searchParams.get("code_challenge")).toBe("test-challenge");
    expect(url.searchParams.get("state")).toBe("test-state");
    expect(url.searchParams.get("scope")).toBe("user-library-read");
    expect(url.searchParams.get("redirect_uri")).toBe("http://127.0.0.1:3000/api/auth/callback");
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run:
```bash
npm test -- auth.test.ts
```

Expected: FAIL — `lib/auth.ts` does not exist.

- [ ] **Step 3: Write minimal implementation**

Create `lib/auth.ts`:
```ts
import crypto from "crypto";

export const SPOTIFY_SCOPES = "user-library-read";

export function generateCodeVerifier(): string {
  return crypto.randomBytes(32).toString("base64url");
}

export function generateCodeChallenge(verifier: string): string {
  return crypto.createHash("sha256").update(verifier).digest("base64url");
}

export function generateState(): string {
  return crypto.randomBytes(16).toString("hex");
}

export function buildAuthorizeUrl(params: {
  challenge: string;
  state: string;
  redirectUri: string;
}): string {
  const clientId = process.env.SPOTIFY_CLIENT_ID;
  if (!clientId) {
    throw new Error("SPOTIFY_CLIENT_ID is not set");
  }

  const url = new URL("https://accounts.spotify.com/authorize");
  url.searchParams.set("response_type", "code");
  url.searchParams.set("client_id", clientId);
  url.searchParams.set("scope", SPOTIFY_SCOPES);
  url.searchParams.set("redirect_uri", params.redirectUri);
  url.searchParams.set("code_challenge_method", "S256");
  url.searchParams.set("code_challenge", params.challenge);
  url.searchParams.set("state", params.state);
  return url.toString();
}
```

- [ ] **Step 4: Run test to verify it passes**

Run:
```bash
npm test -- auth.test.ts
```

Expected: PASS (5 tests).

- [ ] **Step 5: Commit**

```bash
git add lib/auth.ts lib/auth.test.ts
git commit -m "Add PKCE helpers (verifier, challenge, state, authorize URL)"
```

---

### Task 7: Token exchange, refresh, and session cookie helpers

**Files:**
- Modify: `lib/auth.ts`
- Modify: `lib/auth.test.ts`

**Interfaces:**
- Consumes: nothing new beyond Node's `crypto`/global `fetch` and `next/headers` `cookies()`.
- Produces:
  - `exchangeCodeForTokens(params: { code: string; verifier: string; redirectUri: string }): Promise<UserSession>`
  - `refreshAccessToken(refreshToken: string): Promise<UserSession>`
  - `getUserSession(): Promise<UserSession | null>`
  - `setUserSession(session: UserSession): Promise<void>`
  - `clearUserSession(): Promise<void>`
  - Exported cookie name constants: `ACCESS_TOKEN_COOKIE`, `REFRESH_TOKEN_COOKIE`, `EXPIRES_AT_COOKIE`, `PKCE_VERIFIER_COOKIE`, `STATE_COOKIE` — used directly by middleware (Task 9) and the auth routes (Task 8).
  - `interface UserSession { accessToken: string; refreshToken: string; expiresAt: number }`

- [ ] **Step 1: Write the failing test**

Append to `lib/auth.test.ts`:
```ts
import { vi } from "vitest";
import { exchangeCodeForTokens, refreshAccessToken } from "./auth";

describe("exchangeCodeForTokens", () => {
  it("posts the PKCE grant and returns a UserSession", async () => {
    process.env.SPOTIFY_CLIENT_ID = "test-client-id";
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        access_token: "user-access-1",
        refresh_token: "user-refresh-1",
        expires_in: 3600,
      }),
    });
    vi.stubGlobal("fetch", fetchMock);

    const session = await exchangeCodeForTokens({
      code: "auth-code-1",
      verifier: "verifier-1",
      redirectUri: "http://127.0.0.1:3000/api/auth/callback",
    });

    expect(session.accessToken).toBe("user-access-1");
    expect(session.refreshToken).toBe("user-refresh-1");
    expect(session.expiresAt).toBeGreaterThan(Date.now());

    const [, options] = fetchMock.mock.calls[0];
    const body = options.body as string;
    expect(body).toContain("grant_type=authorization_code");
    expect(body).toContain("code=auth-code-1");
    expect(body).toContain("code_verifier=verifier-1");
    expect(body).not.toContain("client_secret");
  });
});

describe("refreshAccessToken", () => {
  it("posts the refresh_token grant and returns a UserSession", async () => {
    process.env.SPOTIFY_CLIENT_ID = "test-client-id";
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        access_token: "user-access-2",
        refresh_token: "user-refresh-2",
        expires_in: 3600,
      }),
    });
    vi.stubGlobal("fetch", fetchMock);

    const session = await refreshAccessToken("old-refresh-token");

    expect(session.accessToken).toBe("user-access-2");
    expect(session.refreshToken).toBe("user-refresh-2");

    const [, options] = fetchMock.mock.calls[0];
    const body = options.body as string;
    expect(body).toContain("grant_type=refresh_token");
    expect(body).toContain("refresh_token=old-refresh-token");
  });

  it("keeps the old refresh token if Spotify doesn't return a new one", async () => {
    process.env.SPOTIFY_CLIENT_ID = "test-client-id";
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({ access_token: "user-access-3", expires_in: 3600 }),
      })
    );

    const session = await refreshAccessToken("old-refresh-token");

    expect(session.refreshToken).toBe("old-refresh-token");
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run:
```bash
npm test -- auth.test.ts
```

Expected: FAIL — `exchangeCodeForTokens` / `refreshAccessToken` are not exported.

- [ ] **Step 3: Write minimal implementation**

Add to `lib/auth.ts`:
```ts
import { cookies } from "next/headers";

export interface UserSession {
  accessToken: string;
  refreshToken: string;
  expiresAt: number; // epoch ms
}

export const ACCESS_TOKEN_COOKIE = "sp_access_token";
export const REFRESH_TOKEN_COOKIE = "sp_refresh_token";
export const EXPIRES_AT_COOKIE = "sp_expires_at";
export const PKCE_VERIFIER_COOKIE = "sp_pkce_verifier";
export const STATE_COOKIE = "sp_oauth_state";

interface SpotifyTokenResponse {
  access_token: string;
  refresh_token?: string;
  expires_in: number;
}

function toSession(data: SpotifyTokenResponse, fallbackRefreshToken?: string): UserSession {
  return {
    accessToken: data.access_token,
    refreshToken: data.refresh_token ?? fallbackRefreshToken ?? "",
    expiresAt: Date.now() + (data.expires_in - 60) * 1000,
  };
}

export async function exchangeCodeForTokens(params: {
  code: string;
  verifier: string;
  redirectUri: string;
}): Promise<UserSession> {
  const clientId = process.env.SPOTIFY_CLIENT_ID;
  if (!clientId) {
    throw new Error("SPOTIFY_CLIENT_ID is not set");
  }

  const body = new URLSearchParams({
    grant_type: "authorization_code",
    code: params.code,
    redirect_uri: params.redirectUri,
    client_id: clientId,
    code_verifier: params.verifier,
  });

  const response = await fetch("https://accounts.spotify.com/api/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: body.toString(),
  });

  if (!response.ok) {
    throw new Error(`Failed to exchange code for tokens: ${response.status}`);
  }

  const data = (await response.json()) as SpotifyTokenResponse;
  return toSession(data);
}

export async function refreshAccessToken(refreshToken: string): Promise<UserSession> {
  const clientId = process.env.SPOTIFY_CLIENT_ID;
  if (!clientId) {
    throw new Error("SPOTIFY_CLIENT_ID is not set");
  }

  const body = new URLSearchParams({
    grant_type: "refresh_token",
    refresh_token: refreshToken,
    client_id: clientId,
  });

  const response = await fetch("https://accounts.spotify.com/api/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: body.toString(),
  });

  if (!response.ok) {
    throw new Error(`Failed to refresh access token: ${response.status}`);
  }

  const data = (await response.json()) as SpotifyTokenResponse;
  return toSession(data, refreshToken);
}

const SESSION_COOKIE_OPTS = {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "lax" as const,
  path: "/",
};

export async function getUserSession(): Promise<UserSession | null> {
  const store = await cookies();
  const accessToken = store.get(ACCESS_TOKEN_COOKIE)?.value;
  const refreshToken = store.get(REFRESH_TOKEN_COOKIE)?.value;
  const expiresAt = store.get(EXPIRES_AT_COOKIE)?.value;
  if (!accessToken || !refreshToken || !expiresAt) return null;
  return { accessToken, refreshToken, expiresAt: Number(expiresAt) };
}

export async function setUserSession(session: UserSession): Promise<void> {
  const store = await cookies();
  store.set(ACCESS_TOKEN_COOKIE, session.accessToken, SESSION_COOKIE_OPTS);
  store.set(REFRESH_TOKEN_COOKIE, session.refreshToken, SESSION_COOKIE_OPTS);
  store.set(EXPIRES_AT_COOKIE, String(session.expiresAt), SESSION_COOKIE_OPTS);
}

export async function clearUserSession(): Promise<void> {
  const store = await cookies();
  store.delete(ACCESS_TOKEN_COOKIE);
  store.delete(REFRESH_TOKEN_COOKIE);
  store.delete(EXPIRES_AT_COOKIE);
}
```

- [ ] **Step 4: Run test to verify it passes**

Run:
```bash
npm test -- auth.test.ts
```

Expected: PASS (8 tests).

- [ ] **Step 5: Commit**

```bash
git add lib/auth.ts lib/auth.test.ts
git commit -m "Add token exchange, refresh, and session cookie helpers"
```

---

### Task 8: Auth route handlers (login, callback, logout)

**Files:**
- Create: `app/api/auth/login/route.ts`
- Create: `app/api/auth/callback/route.ts`
- Create: `app/api/auth/logout/route.ts`

**Interfaces:**
- Consumes: `generateCodeVerifier`, `generateCodeChallenge`, `generateState`, `buildAuthorizeUrl`, `exchangeCodeForTokens`, `setUserSession`, `clearUserSession`, `PKCE_VERIFIER_COOKIE`, `STATE_COOKIE` from `lib/auth.ts` (Tasks 6-7).
- Produces: three working HTTP routes used by `LoginButton` (Task 12) and browser navigation.

- [ ] **Step 1: Write the login route**

Create `app/api/auth/login/route.ts`:
```ts
import { NextResponse } from "next/server";
import {
  generateCodeVerifier,
  generateCodeChallenge,
  generateState,
  buildAuthorizeUrl,
  PKCE_VERIFIER_COOKIE,
  STATE_COOKIE,
} from "@/lib/auth";

export async function GET(): Promise<NextResponse> {
  const verifier = generateCodeVerifier();
  const challenge = generateCodeChallenge(verifier);
  const state = generateState();
  const redirectUri = `${process.env.APP_BASE_URL}/api/auth/callback`;

  const authorizeUrl = buildAuthorizeUrl({ challenge, state, redirectUri });

  const response = NextResponse.redirect(authorizeUrl);
  const pkceCookieOpts = {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax" as const,
    path: "/",
    maxAge: 600, // 10 minutes — just long enough for the redirect round trip
  };
  response.cookies.set(PKCE_VERIFIER_COOKIE, verifier, pkceCookieOpts);
  response.cookies.set(STATE_COOKIE, state, pkceCookieOpts);
  return response;
}
```

- [ ] **Step 2: Write the callback route**

Create `app/api/auth/callback/route.ts`:
```ts
import { NextRequest, NextResponse } from "next/server";
import {
  exchangeCodeForTokens,
  setUserSession,
  PKCE_VERIFIER_COOKIE,
  STATE_COOKIE,
} from "@/lib/auth";

export async function GET(request: NextRequest): Promise<NextResponse> {
  const code = request.nextUrl.searchParams.get("code");
  const state = request.nextUrl.searchParams.get("state");
  const storedVerifier = request.cookies.get(PKCE_VERIFIER_COOKIE)?.value;
  const storedState = request.cookies.get(STATE_COOKIE)?.value;

  if (!code || !state || !storedVerifier || !storedState || state !== storedState) {
    return NextResponse.redirect(`${process.env.APP_BASE_URL}/?error=auth_failed`);
  }

  const redirectUri = `${process.env.APP_BASE_URL}/api/auth/callback`;
  const session = await exchangeCodeForTokens({ code, verifier: storedVerifier, redirectUri });
  await setUserSession(session);

  const response = NextResponse.redirect(`${process.env.APP_BASE_URL}/library`);
  response.cookies.delete(PKCE_VERIFIER_COOKIE);
  response.cookies.delete(STATE_COOKIE);
  return response;
}
```

- [ ] **Step 3: Write the logout route**

Create `app/api/auth/logout/route.ts`:
```ts
import { NextResponse } from "next/server";
import { clearUserSession } from "@/lib/auth";

export async function GET(): Promise<NextResponse> {
  await clearUserSession();
  return NextResponse.redirect(`${process.env.APP_BASE_URL}/`);
}
```

- [ ] **Step 4: Verify it type-checks and lints**

Run:
```bash
npx tsc --noEmit && npx eslint app/api/auth
```

Expected: no errors. (Full manual browser verification of the login round trip happens in Task 12 once `LoginButton` exists and `.env.local` is filled in with real Spotify credentials.)

- [ ] **Step 5: Commit**

```bash
git add app/api/auth
git commit -m "Add login, callback, and logout route handlers"
```

---

### Task 9: Middleware — protect `/library`, refresh expired user token

**Files:**
- Create: `middleware.ts`

**Interfaces:**
- Consumes: `refreshAccessToken`, `ACCESS_TOKEN_COOKIE`, `REFRESH_TOKEN_COOKIE`, `EXPIRES_AT_COOKIE` from `lib/auth.ts` (Task 7).
- Produces: requests to `/library` always arrive at the page with either a valid, fresh `sp_access_token` cookie or a redirect to `/api/auth/login`.

- [ ] **Step 1: Write the middleware**

Create `middleware.ts`:
```ts
import { NextRequest, NextResponse } from "next/server";
import {
  refreshAccessToken,
  ACCESS_TOKEN_COOKIE,
  REFRESH_TOKEN_COOKIE,
  EXPIRES_AT_COOKIE,
} from "@/lib/auth";

export const config = {
  matcher: ["/library"],
};

export async function middleware(request: NextRequest): Promise<NextResponse> {
  const accessToken = request.cookies.get(ACCESS_TOKEN_COOKIE)?.value;
  const refreshToken = request.cookies.get(REFRESH_TOKEN_COOKIE)?.value;
  const expiresAt = Number(request.cookies.get(EXPIRES_AT_COOKIE)?.value ?? "0");

  if (!refreshToken) {
    return NextResponse.redirect(new URL("/api/auth/login", request.url));
  }

  if (accessToken && expiresAt > Date.now()) {
    return NextResponse.next();
  }

  try {
    const session = await refreshAccessToken(refreshToken);
    const response = NextResponse.next();
    const cookieOpts = {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax" as const,
      path: "/",
    };
    response.cookies.set(ACCESS_TOKEN_COOKIE, session.accessToken, cookieOpts);
    response.cookies.set(REFRESH_TOKEN_COOKIE, session.refreshToken, cookieOpts);
    response.cookies.set(EXPIRES_AT_COOKIE, String(session.expiresAt), cookieOpts);
    return response;
  } catch {
    return NextResponse.redirect(new URL("/api/auth/login", request.url));
  }
}
```

- [ ] **Step 2: Verify it type-checks and lints**

Run:
```bash
npx tsc --noEmit && npx eslint middleware.ts
```

Expected: no errors.

- [ ] **Step 3: Commit**

```bash
git add middleware.ts
git commit -m "Add middleware to protect /library and refresh expired user tokens"
```

---

### Task 10: `getSavedAlbums()`

**Files:**
- Modify: `lib/spotify.ts`
- Modify: `lib/spotify.test.ts`

**Interfaces:**
- Consumes: `Album` from `lib/types.ts`; internal `spotifyFetch` from Task 4. Takes the **user's** access token (not the app token) as a parameter.
- Produces: `getSavedAlbums(userAccessToken: string): Promise<Album[]>` — used by `app/library/page.tsx` (Task 14).

- [ ] **Step 1: Write the failing test**

Append to `lib/spotify.test.ts`:
```ts
import { getSavedAlbums } from "./spotify";

describe("getSavedAlbums", () => {
  it("maps the user's saved-albums response to Album[]", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          items: [
            {
              added_at: "2024-01-01T00:00:00Z",
              album: {
                id: "album-2",
                name: "Saved Album",
                artists: [{ id: "artist-2", name: "Saved Artist" }],
                images: [{ url: "https://img/2.jpg", width: 640, height: 640 }],
                release_date: "2019-05-05",
                total_tracks: 8,
                external_urls: { spotify: "https://open.spotify.com/album/album-2" },
              },
            },
          ],
        }),
      })
    );

    const albums = await getSavedAlbums("user-access-token");

    expect(albums).toEqual([
      {
        id: "album-2",
        name: "Saved Album",
        artists: [{ id: "artist-2", name: "Saved Artist" }],
        images: [{ url: "https://img/2.jpg", width: 640, height: 640 }],
        releaseDate: "2019-05-05",
        totalTracks: 8,
        externalUrl: "https://open.spotify.com/album/album-2",
      },
    ]);
    expect(fetch).toHaveBeenCalledWith(
      "https://api.spotify.com/v1/me/albums?limit=50",
      expect.objectContaining({ headers: { Authorization: "Bearer user-access-token" } })
    );
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run:
```bash
npm test -- spotify.test.ts
```

Expected: FAIL — `getSavedAlbums` is not exported.

- [ ] **Step 3: Write minimal implementation**

Add to `lib/spotify.ts`:
```ts
interface SpotifySavedAlbumObject {
  album: SpotifyAlbumObject;
}

export async function getSavedAlbums(userAccessToken: string): Promise<Album[]> {
  const url = "https://api.spotify.com/v1/me/albums?limit=50";
  const response = await spotifyFetch(url, userAccessToken);

  if (!response.ok) {
    throw new Error(`Spotify getSavedAlbums failed: ${response.status}`);
  }

  const data = (await response.json()) as { items: SpotifySavedAlbumObject[] };
  return data.items.map((item) => mapAlbum(item.album));
}
```

- [ ] **Step 4: Run test to verify it passes**

Run:
```bash
npm test -- spotify.test.ts
```

Expected: PASS (6 tests).

- [ ] **Step 5: Commit**

```bash
git add lib/spotify.ts lib/spotify.test.ts
git commit -m "Add getSavedAlbums() for the logged-in user's library"
```

---

### Task 11: UI components — SearchBar, AlbumCard, AlbumGrid

**Files:**
- Create: `components/SearchBar.tsx`
- Create: `components/AlbumCard.tsx`
- Create: `components/AlbumGrid.tsx`

**Interfaces:**
- Consumes: `Album` from `lib/types.ts`.
- Produces: `<SearchBar />` (a form that navigates to `/?q=...`), `<AlbumCard album={Album} />`, `<AlbumGrid albums={Album[]} />` — used by `app/page.tsx` (Task 12).

- [ ] **Step 1: Write SearchBar**

Create `components/SearchBar.tsx`:
```tsx
"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useState, FormEvent } from "react";

export function SearchBar() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [query, setQuery] = useState(searchParams.get("q") ?? "");

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (query.trim().length === 0) return;
    router.push(`/?q=${encodeURIComponent(query.trim())}`);
  }

  return (
    <form onSubmit={handleSubmit} className="flex w-full max-w-xl gap-2">
      <input
        type="text"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        placeholder="Search albums or artists..."
        className="flex-1 rounded-full border border-neutral-300 px-4 py-2 text-sm outline-none focus:border-neutral-500"
      />
      <button
        type="submit"
        className="rounded-full bg-black px-4 py-2 text-sm font-medium text-white hover:bg-neutral-800"
      >
        Search
      </button>
    </form>
  );
}
```

- [ ] **Step 2: Write AlbumCard**

Create `components/AlbumCard.tsx`:
```tsx
import Image from "next/image";
import Link from "next/link";
import type { Album } from "@/lib/types";

export function AlbumCard({ album }: { album: Album }) {
  const cover = album.images[0];

  return (
    <Link
      href={`/album/${album.id}`}
      className="group flex flex-col gap-2 rounded-lg p-2 transition hover:bg-neutral-100"
    >
      <div className="aspect-square w-full overflow-hidden rounded-md bg-neutral-200">
        {cover ? (
          <Image
            src={cover.url}
            alt={album.name}
            width={300}
            height={300}
            className="h-full w-full object-cover transition group-hover:scale-105"
          />
        ) : null}
      </div>
      <div>
        <p className="truncate text-sm font-medium">{album.name}</p>
        <p className="truncate text-xs text-neutral-500">
          {album.artists.map((artist) => artist.name).join(", ")}
        </p>
      </div>
    </Link>
  );
}
```

- [ ] **Step 3: Write AlbumGrid**

Create `components/AlbumGrid.tsx`:
```tsx
import type { Album } from "@/lib/types";
import { AlbumCard } from "./AlbumCard";

export function AlbumGrid({ albums }: { albums: Album[] }) {
  if (albums.length === 0) {
    return <p className="text-sm text-neutral-500">No albums found.</p>;
  }

  return (
    <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
      {albums.map((album) => (
        <AlbumCard key={album.id} album={album} />
      ))}
    </div>
  );
}
```

- [ ] **Step 4: Add the Spotify image host to Next.js config**

Modify `next.config.ts` to allow `next/image` to load Spotify's CDN images:
```ts
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  images: {
    remotePatterns: [{ protocol: "https", hostname: "i.scdn.co" }],
  },
};

export default nextConfig;
```

- [ ] **Step 5: Verify it type-checks and builds**

Run:
```bash
npx tsc --noEmit && npm run build
```

Expected: no errors (components aren't wired into a page yet, but they must compile standalone).

- [ ] **Step 6: Commit**

```bash
git add components/SearchBar.tsx components/AlbumCard.tsx components/AlbumGrid.tsx next.config.ts
git commit -m "Add SearchBar, AlbumCard, AlbumGrid components"
```

---

### Task 12: Search page, layout/nav, LoginButton

**Files:**
- Modify: `app/page.tsx`
- Modify: `app/layout.tsx`
- Create: `components/LoginButton.tsx`

**Interfaces:**
- Consumes: `search()` (Task 4), `getUserSession()` (Task 7), `SearchBar`/`AlbumGrid` (Task 11).
- Produces: the working home page; this is also the first point where the OAuth round trip becomes manually testable end-to-end.

- [ ] **Step 1: Write LoginButton**

Create `components/LoginButton.tsx`:
```tsx
import type { UserSession } from "@/lib/auth";

export function LoginButton({ session }: { session: UserSession | null }) {
  if (session) {
    return (
      <a href="/api/auth/logout" className="text-sm font-medium text-neutral-600 hover:text-black">
        Log out
      </a>
    );
  }

  return (
    <a
      href="/api/auth/login"
      className="rounded-full bg-green-600 px-4 py-2 text-sm font-medium text-white hover:bg-green-700"
    >
      Log in with Spotify
    </a>
  );
}
```

- [ ] **Step 2: Wire up the root layout with nav**

Modify `app/layout.tsx` to add a header with nav links and `<LoginButton />`:
```tsx
import type { Metadata } from "next";
import Link from "next/link";
import "./globals.css";
import { getUserSession } from "@/lib/auth";
import { LoginButton } from "@/components/LoginButton";

export const metadata: Metadata = {
  title: "Spotify Album Finder",
  description: "Search Spotify albums and browse your saved library.",
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const session = await getUserSession();

  return (
    <html lang="en">
      <body className="min-h-screen bg-white text-black antialiased">
        <header className="flex items-center justify-between border-b border-neutral-200 px-6 py-4">
          <nav className="flex gap-4 text-sm font-medium">
            <Link href="/">Search</Link>
            <Link href="/library">My Library</Link>
          </nav>
          <LoginButton session={session} />
        </header>
        <main className="p-6">{children}</main>
      </body>
    </html>
  );
}
```

- [ ] **Step 3: Wire up the search page**

Modify `app/page.tsx`:
```tsx
import { search } from "@/lib/spotify";
import { SearchBar } from "@/components/SearchBar";
import { AlbumGrid } from "@/components/AlbumGrid";

export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string }>;
}) {
  const { q } = await searchParams;
  const albums = q ? await search(q) : [];

  return (
    <div className="flex flex-col items-center gap-6">
      <SearchBar />
      {q ? <AlbumGrid albums={albums} /> : <p className="text-sm text-neutral-500">Search for an album to get started.</p>}
    </div>
  );
}
```

- [ ] **Step 4: Fill in real Spotify credentials for manual verification**

Copy `.env.local.example` to `.env.local` and fill in the real values obtained from the Spotify Developer Dashboard (see README section written in Task 15 for exact steps — at minimum, register an app, set the redirect URI to `http://127.0.0.1:3000/api/auth/callback`, and copy the Client ID/Secret into `.env.local`).

- [ ] **Step 5: Manually verify in the browser**

Run:
```bash
npm run dev -- -H 127.0.0.1
```

Open `http://127.0.0.1:3000`, search for an album (e.g. "Random Access Memories"), confirm results render with cover art. Click "Log in with Spotify," approve access, confirm you land back on `/library` (which will 404/error until Task 14 — that's expected at this point) and that a session cookie now exists (DevTools → Application → Cookies).

- [ ] **Step 6: Commit**

```bash
git add app/page.tsx app/layout.tsx components/LoginButton.tsx
git commit -m "Wire up search page, nav, and login button"
```

---

### Task 13: Album detail page + TrackList

**Files:**
- Create: `app/album/[id]/page.tsx`
- Create: `components/TrackList.tsx`

**Interfaces:**
- Consumes: `getAlbum()` (Task 5), `AlbumDetail`/`Track` from `lib/types.ts`.
- Produces: the working `/album/[id]` route, linked to from `AlbumCard` (Task 11).

- [ ] **Step 1: Write TrackList**

Create `components/TrackList.tsx`:
```tsx
import type { Track } from "@/lib/types";

function formatDuration(ms: number): string {
  const totalSeconds = Math.floor(ms / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${seconds.toString().padStart(2, "0")}`;
}

export function TrackList({ tracks }: { tracks: Track[] }) {
  return (
    <ol className="flex flex-col divide-y divide-neutral-200">
      {tracks.map((track) => (
        <li key={track.id} className="flex items-center justify-between py-2 text-sm">
          <span>
            {track.trackNumber}. {track.name}
          </span>
          <span className="text-neutral-500">{formatDuration(track.durationMs)}</span>
        </li>
      ))}
    </ol>
  );
}
```

- [ ] **Step 2: Write the album detail page**

Create `app/album/[id]/page.tsx`:
```tsx
import Image from "next/image";
import { getAlbum } from "@/lib/spotify";
import { TrackList } from "@/components/TrackList";

export default async function AlbumPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const album = await getAlbum(id);
  const cover = album.images[0];

  return (
    <div className="flex flex-col gap-6 sm:flex-row">
      <div className="w-full max-w-xs shrink-0">
        {cover ? (
          <Image
            src={cover.url}
            alt={album.name}
            width={400}
            height={400}
            className="rounded-lg"
          />
        ) : null}
      </div>
      <div className="flex-1">
        <h1 className="text-2xl font-semibold">{album.name}</h1>
        <p className="text-neutral-600">{album.artists.map((artist) => artist.name).join(", ")}</p>
        <p className="mt-1 text-sm text-neutral-500">
          {album.releaseDate} · {album.label} · {album.totalTracks} tracks
        </p>
        <a
          href={album.externalUrl}
          target="_blank"
          rel="noreferrer"
          className="mt-2 inline-block text-sm font-medium text-green-700 hover:underline"
        >
          Open in Spotify
        </a>
        <div className="mt-6">
          <TrackList tracks={album.tracks} />
        </div>
      </div>
    </div>
  );
}
```

- [ ] **Step 3: Manually verify in the browser**

With `npm run dev -- -H 127.0.0.1` still running, search for an album on the home page and click into it. Confirm cover art, artist, release info, and the full tracklist with durations render correctly, and the "Open in Spotify" link works.

- [ ] **Step 4: Commit**

```bash
git add app/album components/TrackList.tsx
git commit -m "Add album detail page and TrackList component"
```

---

### Task 14: Library page

**Files:**
- Create: `app/library/page.tsx`

**Interfaces:**
- Consumes: `getSavedAlbums()` (Task 10), `getUserSession()` (Task 7), `AlbumGrid` (Task 11).
- Produces: the working `/library` route. Middleware (Task 9) guarantees a valid session cookie exists by the time this page renders.

- [ ] **Step 1: Write the library page**

Create `app/library/page.tsx`:
```tsx
import { getUserSession } from "@/lib/auth";
import { getSavedAlbums } from "@/lib/spotify";
import { AlbumGrid } from "@/components/AlbumGrid";

export default async function LibraryPage() {
  const session = await getUserSession();

  // Middleware guarantees a session exists for this route; this check
  // only guards against the edge case of the cookie being cleared
  // between the middleware pass and the page render.
  if (!session) {
    return <p className="text-sm text-neutral-500">You need to log in to see your library.</p>;
  }

  const albums = await getSavedAlbums(session.accessToken);

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-xl font-semibold">My Saved Albums</h1>
      <AlbumGrid albums={albums} />
    </div>
  );
}
```

- [ ] **Step 2: Manually verify in the browser**

With the dev server running and logged in (from Task 12's login flow), navigate to `/library` (or click "My Library" in the nav). Confirm it shows your actual saved Spotify albums. Save an album to your Spotify library from the Spotify app if your account has none, then refresh to confirm it appears. Log out and confirm visiting `/library` redirects to the Spotify login page.

- [ ] **Step 3: Commit**

```bash
git add app/library
git commit -m "Add library page showing the user's saved albums"
```

---

### Task 15: Finish README

**Files:**
- Modify: `README.md`

**Interfaces:**
- Produces: complete setup instructions so anyone (including future-you) can run the project from a fresh clone.

- [ ] **Step 1: Write the full README**

Replace the contents of `README.md`:
```markdown
# Spotify Album Finder

Search Spotify albums, view album detail, and (after logging in with
Spotify) see your own saved albums. Built with Next.js (App Router),
TypeScript, and Tailwind CSS.

## Why two auth flows?

- **Client Credentials** (app-level, cached server-side) powers search and
  album detail — anyone can browse without logging in.
- **Authorization Code + PKCE** (per-user) powers `/library` — it uses the
  visitor's own Spotify login and `user-library-read` scope, with tokens
  stored in httpOnly cookies and refreshed automatically.

## Setup

1. Go to the [Spotify Developer Dashboard](https://developer.spotify.com/dashboard)
   and create an app.
2. In the app's settings, add this Redirect URI exactly:
   `http://127.0.0.1:3000/api/auth/callback`
   (Spotify requires `127.0.0.1`, not `localhost`, for local development.)
3. Copy `.env.local.example` to `.env.local` and fill in your Client ID and
   Client Secret from the dashboard:
   ```
   SPOTIFY_CLIENT_ID=...
   SPOTIFY_CLIENT_SECRET=...
   APP_BASE_URL=http://127.0.0.1:3000
   ```
4. Install dependencies and run the dev server bound to `127.0.0.1`:
   ```bash
   npm install
   npm run dev -- -H 127.0.0.1
   ```
5. Open `http://127.0.0.1:3000` (not `localhost`, so cookies and the
   redirect URI match).

## Testing

```bash
npm test
```

Unit tests cover `lib/spotify.ts` and `lib/auth.ts` — the token handling,
PKCE, and API-mapping logic. UI is verified manually in the browser.

## Deploying

Deploy to Vercel, then update the Spotify app's Redirect URI to your
production callback URL (e.g. `https://your-app.vercel.app/api/auth/callback`)
and set `SPOTIFY_CLIENT_ID`, `SPOTIFY_CLIENT_SECRET`, and `APP_BASE_URL`
(your production URL) as environment variables in the Vercel project.
```

- [ ] **Step 2: Commit**

```bash
git add README.md
git commit -m "Write full setup and deployment instructions in README"
```

---

## Self-Review Notes

- **Spec coverage:** app-token search/detail (Tasks 3-5), PKCE login/session (Tasks 6-9), saved library (Task 10, 14), search UI (Task 11-12), album detail UI (Task 13), 429/Retry-After handling (Task 4), no-database constraint respected throughout, README setup instructions (Task 15). All spec sections have a corresponding task.
- **Type consistency:** `UserSession` (Task 7) is used with identical shape (`accessToken`, `refreshToken`, `expiresAt`) in Task 8 (routes), Task 9 (middleware), and Task 14 (library page). `Album`/`AlbumDetail`/`Track` (Task 2) are used consistently by `lib/spotify.ts` (Tasks 3-5, 10), `components/` (Task 11, 13), and `app/` pages (Task 12-14).
- **No placeholders:** every step has complete, runnable code; no "TBD" or "add error handling here" left unresolved.
