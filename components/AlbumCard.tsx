import Image from "next/image";
import Link from "next/link";
import type { Album } from "@/lib/types";

export function AlbumCard({ album }: { album: Album }) {
  const cover = album.images[0];

  return (
    <Link
      href={`/album/${album.id}`}
      className="group flex flex-col gap-2 rounded-lg p-2 transition hover:bg-neutral-100"
    >
      <div className="aspect-square w-full overflow-hidden rounded-md bg-neutral-200">
        {cover ? (
          <Image
            src={cover.url}
            alt={album.name}
            width={300}
            height={300}
            className="h-full w-full object-cover transition group-hover:scale-105"
          />
        ) : null}
      </div>
      <div>
        <p className="truncate text-sm font-medium">{album.name}</p>
        <p className="truncate text-xs text-neutral-500">
          {album.artists.map((artist) => artist.name).join(", ")}
        </p>
      </div>
    </Link>
  );
}
