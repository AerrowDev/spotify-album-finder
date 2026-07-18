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
