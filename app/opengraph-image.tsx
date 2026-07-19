import { ImageResponse } from "next/og";

export const alt = "Spotify Album Finder";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default async function OpengraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: "#000000",
          color: "#ffffff",
          fontFamily: "sans-serif",
        }}
      >
        <div style={{ fontSize: 72, fontWeight: 700 }}>Spotify Album Finder</div>
        <div style={{ fontSize: 32, color: "#1DB954", marginTop: 16 }}>
          Search albums. Browse your library.
        </div>
      </div>
    ),
    { ...size }
  );
}
