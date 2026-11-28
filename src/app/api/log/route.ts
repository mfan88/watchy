import { NextResponse, type NextRequest } from "next/server";
import { log } from "@/lib/log";
import { userOf } from "@/lib/request";

// Player problems reported by the browser. Authenticated (the proxy rejects
// requests without a session), size-capped and rate-limited per user. Only
// known fields are kept; everything is truncated.
const EVENTS = new Set(["player.error", "player.failover", "player.gaveup", "player.stall", "player.recovered"]);
const PER_MIN = 30;
const hits = new Map<string, { n: number; reset: number }>();

function limited(key: string) {
  const now = Date.now();
  if (hits.size > 2000) for (const [k, v] of hits) if (v.reset < now) hits.delete(k);
  const h = hits.get(key);
  if (!h || h.reset < now) { hits.set(key, { n: 1, reset: now + 60_000 }); return false; }
  return ++h.n > PER_MIN;
}

const text = (v: unknown, max = 120) => (typeof v === "string" ? v.slice(0, max) : undefined);
const int = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? Math.round(v) : undefined);
const chan = (v: unknown) => (typeof v === "string" && /^htv-[0-9a-f]{1,32}$/i.test(v) ? v : undefined);

export async function POST(req: NextRequest) {
  const user = userOf(req);
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  if (Number(req.headers.get("content-length") ?? 0) > 4096) return new NextResponse(null, { status: 413 });
  if (limited(user)) return new NextResponse(null, { status: 429 });

  let b: Record<string, unknown>;
  try {
    const raw = await req.text();
    if (raw.length > 4096) return new NextResponse(null, { status: 413 });
    b = JSON.parse(raw);
  } catch {
    return NextResponse.json({ error: "bad json" }, { status: 400 });
  }
  const event = text(b.event, 40);
  if (!event || !EVENTS.has(event)) return NextResponse.json({ error: "unknown event" }, { status: 400 });

  log(event === "player.recovered" ? "info" : "warn", event, {
    user,
    source: "browser",
    channel: chan(b.channel),
    provider: text(b.provider, 60),
    kind: text(b.kind, 30), // not_ready | gone | network | media | stall | unsupported | auth | other
    engine: text(b.engine, 10), // hls.js | native
    type: text(b.type, 40), // hls.js error type
    details: text(b.details, 80), // hls.js error details
    fatal: typeof b.fatal === "boolean" ? b.fatal : undefined,
    httpStatus: int(b.httpStatus),
    attempt: int(b.attempt),
    retries: int(b.retries),
    switchedTo: chan(b.switchedTo),
    switchedToProvider: text(b.switchedToProvider, 60),
    message: text(b.message, 200),
    playedSec: int(b.playedSec),
    ua: req.headers.get("user-agent")?.slice(0, 200),
  });
  return new NextResponse(null, { status: 204 });
}
