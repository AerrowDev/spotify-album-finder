import Link from "next/link";

export default function AlbumNotFound() {
  return (
    <div className="flex flex-col items-center gap-4 py-12 text-center">
      <p className="text-sm text-neutral-500">Album not found.</p>
      <Link href="/" className="text-sm font-medium text-green-700 hover:underline">
        Back to search
      </Link>
    </div>
  );
}
