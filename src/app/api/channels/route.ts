import { NextResponse, type NextRequest } from "next/server";
import { getChannels } from "@/lib/data";
import { log } from "@/lib/log";
import { userOf } from "@/lib/request";

export async function GET(req: NextRequest) {
  try {
    const { channels, error, stale, updatedAt } = await getChannels();
    return NextResponse.json({ channels, error, stale, updatedAt }, { status: error ? 502 : 200 });
  } catch (e) {
    log("error", "api.error", { route: "/api/channels", user: userOf(req), error: e });
    return NextResponse.json({ channels: [], error: true }, { status: 500 });
  }
}
