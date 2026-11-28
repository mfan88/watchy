// Browser → /api/log. Fire-and-forget; never throws, survives page unload.
export type Report = {
  event: "player.error" | "player.failover" | "player.gaveup" | "player.stall" | "player.recovered";
  channel?: string;
  provider?: string;
  kind?: string;
  engine?: "hls.js" | "native";
  type?: string;
  details?: string;
  fatal?: boolean;
  httpStatus?: number;
  attempt?: number;
  retries?: number;
  switchedTo?: string;
  switchedToProvider?: string;
  message?: string;
  playedSec?: number;
};

export function report(r: Report) {
  try {
    void fetch("/api/log", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(r), keepalive: true }).catch(() => {});
  } catch {}
}
