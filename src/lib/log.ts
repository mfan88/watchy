// Structured logs: one JSON object per line on stdout/stderr, so they read the
// same in `vercel logs` and `docker logs`. Every line passes through redact():
// the source secret and full stream/source URLs never reach the logs.

export type Level = "info" | "warn" | "error";
export type Fields = Record<string, unknown>;

export function redact(line: string): string {
  const secret = process.env.HTV_SECRET;
  if (secret && secret.length >= 4) line = line.split(secret).join("[redacted]");
  return line
    .replace(/https?:\/\/[^\s"'\\]*?\/(ch_[0-9a-f]+)[^\s"'\\]*/gi, "$1")
    .replace(/https?:\/\/[^\s"'\\]*?\/(playlist\.m3u|guide\.xml|channels\.json)\b/gi, "$1");
}

function replacer(_k: string, v: unknown) {
  return v instanceof Error ? { name: v.name, message: v.message } : v;
}

export function log(level: Level, event: string, fields: Fields = {}) {
  const line = redact(JSON.stringify({ ts: new Date().toISOString(), level, event, ...fields }, replacer));
  if (level === "info") console.log(line);
  else console.error(line);
}
