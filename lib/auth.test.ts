import crypto from "crypto";
import { describe, it, expect, vi } from "vitest";
import { generateCodeVerifier, generateCodeChallenge, generateState, buildAuthorizeUrl } from "./auth";
import { exchangeCodeForTokens, refreshAccessToken } from "./auth";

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
