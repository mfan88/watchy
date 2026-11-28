import { NextResponse, type NextRequest } from "next/server";
import { COOKIE, verifySession } from "@/lib/session";
import { USER_HEADER } from "@/lib/request";

const PUBLIC = ["/login", "/api/login"];

export async function proxy(req: NextRequest) {
  const { pathname, search } = req.nextUrl;
  // The signed-in username is passed to routes (for logs) in a header the
  // client can never set itself.
  const headers = new Headers(req.headers);
  headers.delete(USER_HEADER);
  if (PUBLIC.includes(pathname)) return NextResponse.next({ request: { headers } });

  const user = await verifySession(req.cookies.get(COOKIE)?.value);
  if (user) {
    headers.set(USER_HEADER, user);
    return NextResponse.next({ request: { headers } });
  }

  if (pathname.startsWith("/api/")) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const url = new URL("/login", req.url);
  if (pathname !== "/") url.searchParams.set("next", pathname + search);
  return NextResponse.redirect(url);
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|icon.svg).*)"],
};
