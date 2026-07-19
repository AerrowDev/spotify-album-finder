import type { Metadata } from "next";
import { search } from "@/lib/spotify";
import { SearchBar } from "@/components/SearchBar";
import { AlbumGrid } from "@/components/AlbumGrid";

type HomePageProps = {
  searchParams: Promise<{ q?: string }>;
};

export async function generateMetadata({ searchParams }: HomePageProps): Promise<Metadata> {
  const { q } = await searchParams;
  if (!q) {
    return {
      title: "Search",
      description: "Search Spotify's catalog for albums by title or artist.",
    };
  }
  return {
    title: `Search results for "${q}"`,
    description: `Albums matching "${q}" on Spotify.`,
  };
}

export default async function HomePage({ searchParams }: HomePageProps) {
  const { q } = await searchParams;
  const albums = q ? await search(q) : [];

  return (
    <div className="flex flex-col items-center gap-6">
      <SearchBar />
      {q ? <AlbumGrid albums={albums} /> : <p className="text-sm text-neutral-500">Search for an album to get started.</p>}
    </div>
  );
}
