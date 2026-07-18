import type { UserSession } from "@/lib/auth";

export function LoginButton({ session }: { session: UserSession | null }) {
  if (session) {
    return (
      <a href="/api/auth/logout" className="text-sm font-medium text-neutral-600 hover:text-black">
        Log out
      </a>
    );
  }

  return (
    <a
      href="/api/auth/login"
      className="rounded-full bg-green-600 px-4 py-2 text-sm font-medium text-white hover:bg-green-700"
    >
      Log in with Spotify
    </a>
  );
}
