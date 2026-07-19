import type { Metadata } from "next";
import { getUserSession } from "@/lib/auth";
import { getSavedAlbums } from "@/lib/spotify";
import { AlbumGrid } from "@/components/AlbumGrid";

export const metadata: Metadata = {
  title: "My Library",
  robots: { index: false, follow: false },
};

export default async function LibraryPage() {
  const session = await getUserSession();

  // Middleware guarantees a session exists for this route; this check
  // only guards against the edge case of the cookie being cleared
  // between the middleware pass and the page render.
  if (!session) {
    return <p className="text-sm text-neutral-500">You need to log in to see your library.</p>;
  }

  const albums = await getSavedAlbums(session.accessToken);

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-xl font-semibold">My Saved Albums</h1>
      <AlbumGrid albums={albums} />
    </div>
  );
}
