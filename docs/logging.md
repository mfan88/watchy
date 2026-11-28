# Logs

The site writes one JSON object per line to stdout (info) and stderr (warn/error). The same lines show up in Vercel runtime logs and in `docker logs`.

```json
{"ts":"2026-11-28T02:03:08.361Z","level":"warn","event":"player.failover","user":"alice","source":"browser","channel":"htv-8ef5bd9f7e","provider":"ESPN+","kind":"not_ready","switchedTo":"htv-a375ba1610","switchedToProvider":"MSGSN","ua":"Mozilla/5.0 …"}
```

Every line has `ts` (UTC), `level` and `event`. Lines about a viewer have `user`.

**Never logged:** passwords, session cookies, the source secret, or full stream/source URLs. `src/lib/log.ts` scrubs every line. Streams appear as their channel id (`htv-…`). Source files appear as `channels.json`, `playlist.m3u` or `guide.xml`.

## Events

| event | level | when | useful fields |
|---|---|---|---|
| `source.fetch` | info / warn | each request to the home server | `file`, `ok`, `status`, `ms`, `error` (`timeout` / `unreachable`) |
| `channels.cache` | info / warn | the channel list is served | `cache`: `hit` / `stale` / `fallback_playlist`, `ageSec`, `reason` |
| `channels.unavailable` | error | no list at all (home server down, nothing cached) | `reason` |
| `source.scrape_error` | warn | the home server reports a scrape error | `server`, `version` |
| `guide.unavailable` | error | guide.xml could not be read | `reason` |
| `login.ok` / `login.fail` | info / warn | sign-in | `user`, `ip`, `reason` (`bad_credentials`, `rate_limited`, `missing_fields`), `ua` |
| `logout` | info | sign-out | `user` |
| `stream.open` | info / warn | a viewer starts a stream | `user`, `channel`, `provider`, `game`, `status`, `stale` |
| `api.error` | error | an API route threw | `route`, `user`, `error` |
| `player.error` | warn | the browser's player hit an error | `user`, `channel`, `kind`, `engine`, `type`, `details`, `httpStatus`, `attempt`, `retries`, `playedSec`, `fatal`, `ua` |
| `player.stall` | warn | video froze for 20 s mid-play | as above |
| `player.failover` | warn | switched to an alternate stream | `channel`, `switchedTo`, `switchedToProvider`, `kind` |
| `player.gaveup` | warn | failed with no working alternate left | `channel`, `kind` |

`kind` values:

| kind | meaning |
|---|---|
| `not_ready` | server never answered 200 after the retries |
| `gone` | channel left the list |
| `network` | stream stopped sending |
| `media` | decode error |
| `stall` | froze mid-play |
| `unsupported` | browser can't play HLS |
| `auth` | session expired |

`fatal: false` on a `media` / `native` line means native playback failed and the player retried with hls.js. That retry is expected, not a failure.

Browser reports go to `POST /api/log`. The route requires a session, accepts at most 30 reports per user per minute and bodies of at most 4 KB, and keeps only the fields above.

## Reading them

### Docker (home server)

The container is assumed to be named `watchy`.

One user's problems in the last hour:

```bash
docker logs --since 1h watchy 2>&1 | jq -cR 'fromjson? | select(.user == "alice" and .level != "info")'
```

Everything one user did in the last hour, including logins and streams opened:

```bash
docker logs --since 1h watchy 2>&1 | jq -cR 'fromjson? | select(.user == "alice")'
```

Player failures for everyone today, as a readable table:

```bash
docker logs --since 24h watchy 2>&1 | jq -rR 'fromjson? | select(.event | startswith("player.")) | [.ts, .user, .event, .provider, .kind, .details // "", .switchedToProvider // ""] | @tsv'
```

Is the home server reachable?

```bash
docker logs --since 30m watchy 2>&1 | jq -cR 'fromjson? | select(.event == "source.fetch" or .event == "channels.cache") | select(.level != "info")'
```

Follow live:

```bash
docker logs -f watchy 2>&1 | jq -cR 'fromjson?'
```

### Vercel

Needs Vercel CLI v64 or later, run from the linked project (`vercel link` once).

A bare word in `--query` searches the log message, which is the JSON line.

One user's problems in the last hour:

```bash
vercel logs --environment production --since 1h --query 'alice AND player' --json
```

All warnings and errors in the last hour:

```bash
vercel logs --environment production --since 1h --query 'level:warning OR level:error' --json
```

To filter with jq as on Docker, pipe the `--json` output through `jq -c 'select(.type == "log") | .data'`. Then parse the message text with `fromjson?` and use the same `select(...)` as above.

How far back you can search depends on the Vercel plan.
