import type { Metadata } from "next";
import Link from "next/link";
import "./globals.css";
import { getUserSession } from "@/lib/auth";
import { LoginButton } from "@/components/LoginButton";

export const metadata: Metadata = {
  title: "Spotify Album Finder",
  description: "Search Spotify albums and browse your saved library.",
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const session = await getUserSession();

  return (
    <html lang="en">
      <body className="min-h-screen bg-white text-black antialiased">
        <header className="flex items-center justify-between border-b border-neutral-200 px-6 py-4">
          <nav className="flex gap-4 text-sm font-medium">
            <Link href="/">Search</Link>
            <Link href="/library">My Library</Link>
          </nav>
          <LoginButton session={session} />
        </header>
        <main className="p-6">{children}</main>
      </body>
    </html>
  );
}
