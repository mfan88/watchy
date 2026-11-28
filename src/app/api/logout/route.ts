import { NextResponse, type NextRequest } from "next/server";
import { log } from "@/lib/log";
import { userOf } from "@/lib/request";
import { COOKIE, cookieOptions } from "@/lib/session";

export async function POST(req: NextRequest) {
  log("info", "logout", { user: userOf(req) });
  const res = NextResponse.json({ ok: true });
  res.cookies.set(COOKIE, "", { ...cookieOptions, maxAge: 0 });
  return res;
}
