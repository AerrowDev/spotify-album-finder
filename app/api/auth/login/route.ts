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
