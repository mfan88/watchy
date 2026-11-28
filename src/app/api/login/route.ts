import { NextResponse, type NextRequest } from "next/server";
import { checkLogin } from "@/lib/users";
import { clearFailures, recordFailure, tooMany } from "@/lib/ratelimit";
import { COOKIE, cookieOptions, signSession } from "@/lib/session";
import { log } from "@/lib/log";
import { ipOf } from "@/lib/request";

export async function POST(req: NextRequest) {
  const ip = ipOf(req);
  if (tooMany(ip)) {
    log("warn", "login.fail", { ip, reason: "rate_limited" });
    return NextResponse.json({ error: "Too many attempts. Try again later." }, { status: 429 });
  }
  let body: { username?: unknown; password?: unknown } = {};
  try {
    body = await req.json();
  } catch {}
  const username = typeof body.username === "string" ? body.username.slice(0, 64) : "";
  const password = typeof body.password === "string" ? body.password.slice(0, 200) : "";

  const user = username && password ? await checkLogin(username, password) : null;
  if (!user) {
    recordFailure(ip);
    // The typed username is logged (lower-cased, trimmed) so a person can be found; never the password.
    log("warn", "login.fail", { user: username.trim().toLowerCase() || undefined, ip, reason: username && password ? "bad_credentials" : "missing_fields" });
    return NextResponse.json({ error: "Invalid username or password." }, { status: 401 });
  }
  clearFailures(ip);
  log("info", "login.ok", { user, ip, ua: req.headers.get("user-agent")?.slice(0, 160) });
  const res = NextResponse.json({ ok: true });
  res.cookies.set(COOKIE, await signSession(user), cookieOptions);
  return res;
}
