"use client";

export default function Error({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  // Errors are not logged to an external service in this project; the
  // parameter is required by Next.js's error boundary contract even
  // though this UI doesn't need to display error details.
  void error;
  return (
    <div className="flex flex-col items-center gap-4 py-12 text-center">
      <p className="text-sm text-neutral-500">
        Something went wrong talking to Spotify. Please try again.
      </p>
      <button
        onClick={() => reset()}
        className="rounded-full bg-black px-4 py-2 text-sm font-medium text-white hover:bg-neutral-800"
      >
        Try again
      </button>
    </div>
  );
}
