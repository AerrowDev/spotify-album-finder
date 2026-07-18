# Spotify Album Finder — Design

## Purpose

A portfolio/experience project: a web app to search Spotify for albums, view
album detail (tracklist, release info), and let a logged-in user see their own
saved albums from their Spotify library. Built to demonstrate real-world
OAuth handling, typed API integration, and a polished Next.js app — not just
CRUD.

## Stack

- **Framework:** Next.js (App Router), TypeScript
- **Styling:** Tailwind CSS
- **Auth:** Spotify Authorization Code + PKCE (user login), plus Client
  Credentials (app-level token for public data)
- **Deployment target:** Vercel (single project, no separate backend to host)
- **No database.** No app-side persistence is needed — user's saved albums
  come directly from their Spotify library via the Spotify API.

## Architecture

Two Spotify token flows, used for different purposes:

1. **App-level token (Client Credentials grant)** — obtained and cached
   server-side (in-memory, refreshed on expiry). Powers search and album
   detail pages. Works for anonymous visitors — no login required to browse.
2. **User token (Authorization Code + PKCE)** — obtained when a user clicks
   "Log in with Spotify." Stored in httpOnly, secure cookies. Used only for
   `/library` (the user's saved albums). Refreshed via the refresh token when
   expired; if refresh fails, the user is redirected back to login.

This split matters: search/browsing must work without forcing a login, while
the personalized library view requires the user's own consent and scope
(`user-library-read`).

## Project structure

```
app/
  page.tsx                      search page: reads ?q= searchParam,
                                 server-renders results
  album/[id]/page.tsx           album detail: cover art, tracklist,
                                 release date, label, Spotify link
  library/page.tsx              logged-in user's saved albums;
                                 redirects to login if no valid session
  api/auth/login/route.ts       generates PKCE verifier/challenge,
                                 redirects to Spotify's /authorize
  api/auth/callback/route.ts    exchanges auth code for tokens,
                                 sets session cookies, redirects home
  api/auth/logout/route.ts      clears session cookies
lib/
  spotify.ts                    typed Spotify client: search(), getAlbum(),
                                 getSavedAlbums(), app-token cache/refresh
  auth.ts                       PKCE helpers, session cookie read/write,
                                 user-token refresh logic
  types.ts                      Album, Track, SpotifyUser types
components/
  SearchBar.tsx
  AlbumGrid.tsx
  AlbumCard.tsx
  TrackList.tsx
  LoginButton.tsx
middleware.ts                   protects /library, refreshes an
                                 expired user token before render
.env.local.example
```

## Data flow

- **Search:** `/?q=...` → Server Component reads the query param → calls
  `lib/spotify.ts#search()` using the cached app token → renders
  `AlbumGrid`/`AlbumCard`.
- **Album detail:** `/album/[id]` → server-side fetch of album + tracks
  using the app token → renders cover art, `TrackList`, metadata.
- **Library:** `/library` → middleware checks the user session cookie,
  refreshes it if expired, redirects to `/api/auth/login` if absent/invalid
  → page fetches the user's saved albums with their access token.

## Error handling

- **429 (rate limited):** respect the `Retry-After` header; show a
  "try again shortly" state instead of a raw error.
- **Expired user token:** attempt one silent refresh; on failure, redirect
  to `/api/auth/login`.
- **No results / API failure:** explicit empty-state and error-state UI,
  never a blank screen.

## Testing

MVP scope: TypeScript strict mode + ESLint as the correctness baseline.
`lib/spotify.ts` and `lib/auth.ts` (PKCE challenge generation, cookie
helpers) are pure/isolated enough to unit test with Vitest if time allows —
treated as a stretch goal, not a blocker for the first working version.

## Setup the user must do outside this codebase

Register an app at the Spotify Developer Dashboard to obtain a **Client ID**
and configure a **Redirect URI**. Spotify requires `127.0.0.1` (not
`localhost`) for local development redirect URIs. This cannot be automated;
the README and `.env.local.example` will document exactly what's needed.

## Out of scope (for this iteration)

- App-side "favorite" lists backed by a database (explicitly not chosen —
  the Spotify library itself is the source of truth for saved albums).
- Playlist creation/editing.
- Server-side rendering of album audio previews beyond linking the
  `preview_url`/embed provided by Spotify.
