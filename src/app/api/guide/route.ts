import { NextResponse, type NextRequest } from "next/server";
import { getChannels, getGuide } from "@/lib/data";
import { log } from "@/lib/log";
import { userOf } from "@/lib/request";

// Compact guide: only programmes for channels that are in the list.
export async function GET(req: NextRequest) {
  try {
    const [{ channels }, guide] = await Promise.all([getChannels(), getGuide()]);
    const ids = new Set(channels.map((c) => c.id));
    return NextResponse.json({ now: Date.now(), programmes: guide.filter((p) => ids.has(p.c)) });
  } catch (e) {
    log("error", "api.error", { route: "/api/guide", user: userOf(req), error: e });
    return NextResponse.json({ error: "guide failed" }, { status: 500 });
  }
}
