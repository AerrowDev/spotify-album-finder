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
