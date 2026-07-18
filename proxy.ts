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

export async function proxy(request: NextRequest): Promise<NextResponse> {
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

    // Mutate the request cookies too, not just the response cookies. The
    // response's Set-Cookie header only takes effect for *future* requests
    // in the browser -- it does not change what `cookies()` sees during the
    // render that this proxy pass is about to trigger. Without this, the
    // current request's page render still reads the stale, expired access
    // token and gets a 401 from Spotify, forcing the user to reload once.
    request.cookies.set(ACCESS_TOKEN_COOKIE, session.accessToken);
    request.cookies.set(REFRESH_TOKEN_COOKIE, session.refreshToken);
    request.cookies.set(EXPIRES_AT_COOKIE, String(session.expiresAt));

    const response = NextResponse.next({ request: { headers: request.headers } });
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
