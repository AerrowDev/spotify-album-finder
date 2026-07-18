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
