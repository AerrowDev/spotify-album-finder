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

  try {
    const session = await exchangeCodeForTokens({ code, verifier: storedVerifier, redirectUri });
    await setUserSession(session);
  } catch {
    return NextResponse.redirect(`${process.env.APP_BASE_URL}/?error=auth_failed`);
  }

  const response = NextResponse.redirect(`${process.env.APP_BASE_URL}/library`);
  response.cookies.delete(PKCE_VERIFIER_COOKIE);
  response.cookies.delete(STATE_COOKIE);
  return response;
}
