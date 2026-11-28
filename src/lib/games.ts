import type { Channel } from "./m3u";
import type { Programme } from "./xmltv";

/** One matchup with all of its feeds (same rules as the Android TV home). */
export type Game = {
  title: string;
  feeds: Channel[];
  away?: string;
  home?: string;
  start?: number;
  end?: number;
  live: boolean;
  desc?: string;
};

type Role = 0 | 1 | 2; // home, away, other

export function feedRole(c: Channel): Role {
  const p = c.provider.toLowerCase();
  if (/\bhome\b/.test(p) || (c.home && p.includes(c.home.toLowerCase()))) return 0;
  if (/\baway\b/.test(p) || (c.away && p.includes(c.away.toLowerCase()))) return 1;
  return 2;
}

export function buildGames(channels: Channel[], programmes: Programme[] | undefined, now: number): Game[] {
  const byGame = new Map<string, Channel[]>();
  for (const c of channels) byGame.set(c.game, [...(byGame.get(c.game) ?? []), c]);
  const ids = new Map(channels.map((c) => [c.id, c]));
  // Real (non-placeholder) programme per game, current or next.
  const prog = new Map<string, Programme>();
  for (const p of programmes ?? []) {
    if (p.e < now || p.soon) continue;
    const g = ids.get(p.c)?.game;
    if (!g) continue;
    const cur = prog.get(g);
    if (!cur || p.s < cur.s) prog.set(g, p);
  }
  return [...byGame.entries()]
    .map(([title, feeds]) => {
      const p = prog.get(title);
      const sorted = [...feeds].sort((a, b) => feedRole(a) - feedRole(b));
      return { title, feeds: sorted, away: sorted[0].away, home: sorted[0].home, start: p?.s, end: p?.e, live: !p || now >= p.s, desc: p?.d };
    })
    .sort((a, b) => Number(!a.live) - Number(!b.live) || (a.start ?? 0) - (b.start ?? 0));
}

/** "1h 05m", "12m", "<1m". */
export function duration(ms: number): string {
  const m = Math.max(0, Math.round(ms / 60000));
  if (m < 1) return "<1m";
  const h = Math.floor(m / 60);
  return h ? `${h}h ${String(m % 60).padStart(2, "0")}m` : `${m}m`;
}
