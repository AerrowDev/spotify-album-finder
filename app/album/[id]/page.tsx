import Image from "next/image";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { getAlbum } from "@/lib/spotify";
import { TrackList } from "@/components/TrackList";
import type { AlbumDetail } from "@/lib/types";

type AlbumPageProps = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: AlbumPageProps): Promise<Metadata> {
  const { id } = await params;
  try {
    const album = await getAlbum(id);
    const artistNames = album.artists.map((artist) => artist.name).join(", ");
    const cover = album.images[0];
    return {
      title: `${album.name} by ${artistNames}`,
      description: `${album.name} by ${artistNames} — released ${album.releaseDate}, ${album.totalTracks} tracks. Listen on Spotify.`,
      openGraph: cover
        ? {
            title: album.name,
            description: `by ${artistNames}`,
            images: [
              {
                url: cover.url,
                width: cover.width ?? undefined,
                height: cover.height ?? undefined,
              },
            ],
          }
        : undefined,
    };
  } catch {
    return { title: "Album" };
  }
}

async function loadAlbum(id: string): Promise<AlbumDetail> {
  try {
    return await getAlbum(id);
  } catch (error) {
    // getAlbum throws a generic Error whose message embeds the upstream
    // HTTP status (e.g. "Spotify getAlbum failed: 404"). Route the
    // not-found case to Next's notFound() so it renders not-found.tsx
    // instead of falling through to the generic error boundary.
    if (error instanceof Error && /\b404\b/.test(error.message)) {
      notFound();
    }
    throw error;
  }
}

export default async function AlbumPage({ params }: AlbumPageProps) {
  const { id } = await params;
  const album = await loadAlbum(id);
  const cover = album.images[0];

  return (
    <div className="flex flex-col gap-6 sm:flex-row">
      <div className="w-full max-w-xs shrink-0">
        {cover ? (
          <Image
            src={cover.url}
            alt={album.name}
            width={400}
            height={400}
            className="rounded-lg"
          />
        ) : null}
      </div>
      <div className="flex-1">
        <h1 className="text-2xl font-semibold">{album.name}</h1>
        <p className="text-neutral-600">{album.artists.map((artist) => artist.name).join(", ")}</p>
        <p className="mt-1 text-sm text-neutral-500">
          {album.releaseDate} · {album.label} · {album.totalTracks} tracks
        </p>
        <a
          href={album.externalUrl}
          target="_blank"
          rel="noreferrer"
          className="mt-2 inline-block text-sm font-medium text-green-700 hover:underline"
        >
          Open in Spotify
        </a>
        <div className="mt-6">
          <TrackList tracks={album.tracks} />
        </div>
      </div>
    </div>
  );
}
