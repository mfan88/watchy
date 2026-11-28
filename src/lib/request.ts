export const USER_HEADER = "x-watchy-user";

type HasHeaders = { headers: Headers };

/** Username set by the proxy after it verified the session cookie. */
export const userOf = (req: HasHeaders) => req.headers.get(USER_HEADER) ?? undefined;

export const ipOf = (req: HasHeaders) => req.headers.get("x-forwarded-for")?.split(",")[0].trim() || req.headers.get("x-real-ip") || "local";
