import Image from "next/image";
import { getAlbum } from "@/lib/spotify";
import { TrackList } from "@/components/TrackList";

export default async function AlbumPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const album = await getAlbum(id);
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
