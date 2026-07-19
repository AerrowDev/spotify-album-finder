import type { Metadata } from "next";
import Link from "next/link";
import "./globals.css";
import { getUserSession } from "@/lib/auth";
import { LoginButton } from "@/components/LoginButton";

const siteUrl = process.env.APP_BASE_URL || "http://127.0.0.1:3000";
const siteDescription =
  "Search Spotify albums, view full tracklists, and browse your own saved library.";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    default: "Spotify Album Finder",
    template: "%s | Spotify Album Finder",
  },
  description: siteDescription,
  keywords: ["Spotify", "album finder", "music search", "Spotify albums", "tracklist"],
  openGraph: {
    title: "Spotify Album Finder",
    description: siteDescription,
    siteName: "Spotify Album Finder",
    type: "website",
    locale: "en_US",
  },
  twitter: {
    card: "summary_large_image",
    title: "Spotify Album Finder",
    description: siteDescription,
  },
  robots: {
    index: true,
    follow: true,
  },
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
