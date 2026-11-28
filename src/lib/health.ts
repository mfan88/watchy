import type { Channel, Status } from "./m3u";

// channels.json from the home server: per-channel health, the main source
// for the channel list (the guide still supplies programme info).
type Raw = {
  id?: unknown; path?: unknown; tvgId?: unknown; name?: unknown; game?: unknown; broadcaster?: unknown;
  role?: unknown; group?: unknown; start?: unknown; status?: unknown; playable?: unknown; score?: unknown;
  alternates?: unknown;
};
export type ServerInfo = { status?: string; version?: string; lastScrape?: string; scrapeError?: string | null; liveGames?: number };

const STATUSES = new Set(["ok", "unstable", "unchecked", "down"]);
const str = (v: unknown) => (typeof v === "string" ? v : undefined);

export function parseHealth(json: unknown): { channels: Channel[]; server?: ServerInfo; generatedAt?: string } {
  if (!json || typeof json !== "object" || !Array.isArray((json as { channels?: unknown }).channels)) {
    throw new Error("channels.json: unexpected shape");
  }
  const { channels, server, generatedAt } = json as { channels: Raw[]; server?: ServerInfo; generatedAt?: string };
  const out: Channel[] = [];
  channels.forEach((r, i) => {
    const id = str(r.id);
    const slug = str(r.path)?.split("/")[0];
    if (!id || !/^[0-9a-f]+$/i.test(id) || !slug || !/^ch_[0-9a-f]+$/.test(slug)) return;
    if (r.group === "Finished") return;
    const game = str(r.game) ?? str(r.name) ?? id;
    const teams = game.match(/^(\S+)\s+@\s+(\S+)$/);
    const status = (STATUSES.has(r.status as string) ? r.status : "unchecked") as Status;
    const start = Date.parse(str(r.start) ?? "");
    out.push({
      id: str(r.tvgId) ?? `htv-${id}`,
      slug,
      no: i + 1,
      name: str(r.name) ?? game,
      game,
      provider: str(r.broadcaster) || "Main feed",
      away: teams?.[1],
      home: teams?.[2],
      status,
      playable: status !== "down" && r.playable !== false,
      score: typeof r.score === "number" ? r.score : undefined,
      role: str(r.role),
      group: str(r.group),
      start: Number.isFinite(start) ? start : undefined,
      alternates: Array.isArray(r.alternates) ? r.alternates.filter((a): a is string => typeof a === "string").map((a) => `htv-${a}`) : [],
    });
  });
  return { channels: out, server, generatedAt };
}
