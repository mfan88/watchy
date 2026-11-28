import "server-only";

// All access to the secret path segment goes through this file.
export function htvConfig() {
  const secret = process.env.HTV_SECRET;
  if (!secret) throw new Error("HTV_SECRET is not set");
  const base = (process.env.HTV_BASE_URL || "https://tv.zuxi.me").replace(/\/+$/, "");
  return { base, secret };
}

// Where the server itself fetches the playlist, guide and channels.json. When the site runs next to
// the home server (Docker), HTV_INTERNAL_URL points at it directly so these fetches stay on the local
// network. Stream URLs handed to browsers always use HTV_BASE_URL.
export function sourceUrl(file: "playlist.m3u" | "guide.xml" | "channels.json") {
  const { base, secret } = htvConfig();
  const internal = (process.env.HTV_INTERNAL_URL || "").replace(/\/+$/, "");
  return `${internal || base}/${secret}/${file}`;
}
