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
