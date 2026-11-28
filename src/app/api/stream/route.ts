import { NextResponse, type NextRequest } from "next/server";
import { getChannels } from "@/lib/data";
import { log } from "@/lib/log";
import { userOf } from "@/lib/request";
import { getStreamUrl } from "@/lib/stream";

// Returns the playable URL for one channel. Only channels currently in the
// list are served. This is the seam for signed URLs later.
export async function GET(req: NextRequest) {
  const user = userOf(req);
  const id = (req.nextUrl.searchParams.get("id") ?? "").slice(0, 40);
  try {
    const { channels, stale } = await getChannels();
    const ch = channels.find((c) => c.id === id);
    if (!ch) {
      log("warn", "stream.open", { user, channel: id, ok: false, reason: "unknown_channel" });
      return NextResponse.json({ error: "unknown channel" }, { status: 404 });
    }
    log("info", "stream.open", { user, channel: ch.id, provider: ch.provider, game: ch.game, status: ch.status, stale });
    return NextResponse.json({ url: getStreamUrl(ch.slug) });
  } catch (e) {
    log("error", "api.error", { route: "/api/stream", user, channel: id, error: e });
    return NextResponse.json({ error: "stream lookup failed" }, { status: 500 });
  }
}
