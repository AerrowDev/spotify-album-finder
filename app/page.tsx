import { search } from "@/lib/spotify";
import { SearchBar } from "@/components/SearchBar";
import { AlbumGrid } from "@/components/AlbumGrid";

export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string }>;
}) {
  const { q } = await searchParams;
  const albums = q ? await search(q) : [];

  return (
    <div className="flex flex-col items-center gap-6">
      <SearchBar />
      {q ? <AlbumGrid albums={albums} /> : <p className="text-sm text-neutral-500">Search for an album to get started.</p>}
    </div>
  );
}
