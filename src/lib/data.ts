import "server-only";
import { sourceUrl } from "./config";
import { parseHealth } from "./health";
import { log } from "./log";
import { parseM3U, type Channel } from "./m3u";
import { parseXmltv, type Programme } from "./xmltv";

const REVALIDATE = 90; // seconds, playlist fallback and guide; the home server refreshes about every 5 min
const HEALTH_TTL = 20_000; // channels.json is re-read at most every 20 s
const RETRY_MS = 15_000; // after a failed refresh, serve that result this long before trying the home server again

async function fetchSource(file: "playlist.m3u" | "guide.xml" | "channels.json", init: RequestInit & { next?: { revalidate: number } }) {
  // Never include the URL in errors/logs: it contains the secret.
  const t0 = Date.now();
  let res: Response;
  try {
    res = await fetch(sourceUrl(file), { ...init, signal: AbortSignal.timeout(file === "channels.json" ? 8000 : 15000) });
  } catch (e) {
    const timeout = e instanceof Error && e.name === "TimeoutError";
    log("warn", "source.fetch", { file, ok: false, error: timeout ? "timeout" : "unreachable", ms: Date.now() - t0 });
    throw new Error(`${file}: ${timeout ? "timeout" : "upstream unreachable"}`);
  }
  log(res.ok ? "info" : "warn", "source.fetch", { file, ok: res.ok, status: res.status, ms: Date.now() - t0 });
  if (!res.ok) throw new Error(`${file}: upstream status ${res.status}`);
  return res;
}

export type ChannelsResult = {
  channels: Channel[];
  error: boolean; // nothing usable at all
  stale: boolean; // home server unreachable; this is the last good copy
  updatedAt?: number; // when this copy was fetched
  source?: "health" | "playlist";
};

let last: { at: number; channels: Channel[]; source: "health" | "playlist" } | null = null;
let inflight: Promise<ChannelsResult> | null = null;
// The result of the last failed refresh (stale copy, playlist fallback or nothing), reused until `until`
// so that an unreachable home server costs one timeout per RETRY_MS, not one per request.
let failed: { until: number; result: ChannelsResult } | null = null;

async function refresh(): Promise<ChannelsResult> {
  const result = await tryRefresh();
  failed = result.stale || result.error ? { until: Date.now() + RETRY_MS, result } : null;
  return result;
}

async function tryRefresh(): Promise<ChannelsResult> {
  try {
    const res = await fetchSource("channels.json", { cache: "no-store" });
    const { channels, server } = parseHealth(await res.json());
    last = { at: Date.now(), channels, source: "health" };
    if (server?.scrapeError) log("warn", "source.scrape_error", { server: server.status, version: server.version });
    return { channels, error: false, stale: false, updatedAt: last.at, source: "health" };
  } catch (e) {
    if (last) {
      log("warn", "channels.cache", { cache: "stale", ageSec: Math.round((Date.now() - last.at) / 1000), reason: (e as Error).message });
      return { channels: last.channels, error: false, stale: true, updatedAt: last.at, source: last.source };
    }
    // Nothing cached yet (cold start): fall back to the plain playlist.
    try {
      const res = await fetchSource("playlist.m3u", { next: { revalidate: REVALIDATE } });
      const channels = parseM3U(await res.text());
      log("warn", "channels.cache", { cache: "fallback_playlist", reason: (e as Error).message, count: channels.length });
      return { channels, error: false, stale: true, updatedAt: Date.now(), source: "playlist" };
    } catch (e2) {
      log("error", "channels.unavailable", { reason: (e as Error).message, fallback: (e2 as Error).message });
      return { channels: [], error: true, stale: false };
    }
  }
}

export async function getChannels(): Promise<ChannelsResult> {
  if (last && last.source === "health" && Date.now() - last.at < HEALTH_TTL) {
    log("info", "channels.cache", { cache: "hit", ageSec: Math.round((Date.now() - last.at) / 1000), count: last.channels.length });
    return { channels: last.channels, error: false, stale: false, updatedAt: last.at, source: "health" };
  }
  if (failed && Date.now() < failed.until) return failed.result;
  // One upstream request at a time, however many viewers ask.
  inflight ??= refresh().finally(() => { inflight = null; });
  return inflight;
}

export async function getGuide(): Promise<Programme[]> {
  try {
    const res = await fetchSource("guide.xml", { next: { revalidate: REVALIDATE } });
    return parseXmltv(await res.text());
  } catch (e) {
    log("error", "guide.unavailable", { reason: e instanceof Error ? e.message : "unknown" });
    return [];
  }
}
