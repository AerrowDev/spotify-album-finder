import crypto from "crypto";
import { cookies } from "next/headers";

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
