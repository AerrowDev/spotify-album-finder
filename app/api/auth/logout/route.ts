import { NextResponse } from "next/server";
import { clearUserSession } from "@/lib/auth";

export async function GET(): Promise<NextResponse> {
  await clearUserSession();
  return NextResponse.redirect(`${process.env.APP_BASE_URL}/`);
}
