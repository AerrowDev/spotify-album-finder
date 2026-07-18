import type { Track } from "@/lib/types";

function formatDuration(ms: number): string {
  const totalSeconds = Math.floor(ms / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${seconds.toString().padStart(2, "0")}`;
}

export function TrackList({ tracks }: { tracks: Track[] }) {
  return (
    <ol className="flex flex-col divide-y divide-neutral-200">
      {tracks.map((track) => (
        <li key={track.id} className="flex items-center justify-between py-2 text-sm">
          <span>
            {track.trackNumber}. {track.name}
          </span>
          <span className="text-neutral-500">{formatDuration(track.durationMs)}</span>
        </li>
      ))}
    </ol>
  );
}
