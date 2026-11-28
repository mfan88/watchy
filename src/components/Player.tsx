"use client";
import { useEffect, useRef, useState } from "react";
import type { Status } from "@/lib/m3u";
import { report } from "@/lib/report";
import { IconPlay, IconRefresh, IconStop } from "./icons";
import { SplitPoster } from "./TeamPair";

type PlayStatus = "idle" | "starting" | "playing" | "error";

/** Why a stream failed, in words the viewer can act on. */
export type FailKind = "gone" | "auth" | "not_ready" | "network" | "media" | "stall" | "unsupported" | "other";
export type Failure = { kind: FailKind; httpStatus?: number; attempt?: number; retries?: number; type?: string; details?: string; engine?: "hls.js" | "native"; playedSec?: number };

const BACKOFF = [1500, 3000, 5000, 8000, 10000, 10000]; // up to 6 tries
const STALL_MS = 20000; // buffering this long mid-play counts as a stall
const sleep = (ms: number, signal: AbortSignal) =>
  new Promise<void>((res, rej) => {
    const t = setTimeout(res, ms);
    signal.addEventListener("abort", () => { clearTimeout(t); rej(new DOMException("aborted", "AbortError")); }, { once: true });
  });

class StreamError extends Error {
  constructor(public f: Failure) { super(f.kind); }
}

// The server may need ~30 s to start a channel and sometimes 500s on the first
// hit. Poll the playlist until it answers 200 before handing it to the player.
async function waitUntilReady(url: string, signal: AbortSignal, onAttempt: (n: number) => void) {
  let httpStatus: number | undefined;
  for (let i = 0; i < BACKOFF.length; i++) {
    onAttempt(i + 1);
    try {
      const res = await fetch(url, { signal: AbortSignal.any([signal, AbortSignal.timeout(40000)]), cache: "no-store" });
      if (res.ok) return;
      httpStatus = res.status;
    } catch (e) {
      if (signal.aborted) throw e;
    }
    if (i < BACKOFF.length - 1) await sleep(BACKOFF[i], signal);
  }
  throw new StreamError({ kind: "not_ready", httpStatus, attempt: BACKOFF.length });
}

export function message(provider: string, f: Failure, hasOthers: boolean): string {
  const others = hasOthers ? "Pick another stream below" : "No other stream for this game is working right now";
  switch (f.kind) {
    case "gone": return `${provider} isn't in the channel list any more; the broadcast may have ended. ${hasOthers ? "Pick another stream below or go back to all games." : "Go back to all games."}`;
    case "auth": return "Your sign-in has expired. Reload the page and sign in again.";
    case "not_ready": return `${provider} didn't start: the server tried for about 40 seconds without getting video. ${others}, or try this one again in a minute.`;
    case "network": return `${provider} stopped sending video. ${others}, or press Try again.`;
    case "stall": return `${provider} froze and didn't recover. ${others}, or press Try again.`;
    case "media": return `Your browser couldn't decode ${provider}. ${others}, or try a different browser.`;
    case "unsupported": return "This browser can't play live video. Use a recent Chrome, Edge, Firefox or Safari.";
    default: return `${provider} couldn't be played. ${others}, or press Try again.`;
  }
}

export function Player({ channelId, provider, status: health, title, poster, teams, onActiveChange, startSignal = 0, onFail, hasOthers = false }: {
  channelId: string;
  provider: string;
  status?: Status;
  title: string;
  poster?: string;
  teams?: { away?: string; home?: string };
  onActiveChange?: (active: boolean) => void;
  startSignal?: number;
  /** Called when the stream fails for good. Return true if the app switched to another stream. */
  onFail?: (f: Failure) => boolean;
  hasOthers?: boolean;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [want, setWant] = useState(false);
  const [nonce, setNonce] = useState(0);
  const [status, setStatus] = useState<PlayStatus>("idle");
  const [attempt, setAttempt] = useState(1);
  const [error, setError] = useState("");
  // Latest values for the effect without restarting it.
  const live = useRef({ provider, onFail, hasOthers });
  live.current = { provider, onFail, hasOthers };

  // A Watch press elsewhere (home screen) starts playback right away.
  useEffect(() => {
    if (startSignal) { setNonce((n) => n + 1); setWant(true); }
  }, [startSignal]);

  useEffect(() => {
    onActiveChange?.(status === "playing");
  }, [status, onActiveChange]);

  useEffect(() => {
    const video = videoRef.current;
    if (!want || !video) { setStatus("idle"); return; }
    const ctl = new AbortController();
    let hls: import("hls.js").default | undefined;
    let stallTimer: ReturnType<typeof setTimeout> | undefined;
    let startedAt = 0;
    let tries = 1;

    const fail = (f: Failure) => {
      if (ctl.signal.aborted) return;
      ctl.abort(); // stop retrying this channel
      const { provider: p, onFail: cb, hasOthers: others } = live.current;
      const full = { ...f, attempt: f.attempt ?? tries, playedSec: startedAt ? Math.round((Date.now() - startedAt) / 1000) : undefined };
      report({ event: f.kind === "stall" ? "player.stall" : "player.error", channel: channelId, provider: p, ...full, message: message(p, full, others) });
      if (cb?.(full)) return; // the app switched to an alternate stream
      setError(message(p, full, others));
      setStatus("error");
      hls?.destroy(); hls = undefined;
      video.pause();
    };

    (async () => {
      setStatus("starting"); setAttempt(1); setError("");
      const r = await fetch(`/api/stream?id=${encodeURIComponent(channelId)}`, { signal: ctl.signal, cache: "no-store" });
      if (r.status === 401) return fail({ kind: "auth", httpStatus: 401 });
      if (!r.ok) return fail({ kind: r.status === 404 ? "gone" : "other", httpStatus: r.status });
      const { url } = (await r.json()) as { url: string };
      await waitUntilReady(url, ctl.signal, (n) => { tries = n; setAttempt(n); });
      if (ctl.signal.aborted) return;

      const onPlaying = () => {
        clearTimeout(stallTimer);
        if (!startedAt) startedAt = Date.now();
        setStatus("playing");
      };
      // Buffering that never ends mid-play = a stall. A paused video isn't stalled: pausing stops the
      // timer, and buffering while paused doesn't start it (the next `waiting` after play does).
      const onWaiting = () => {
        if (!startedAt || video.paused) return;
        clearTimeout(stallTimer);
        stallTimer = setTimeout(() => { if (!video.paused) fail({ kind: "stall", engine: hls ? "hls.js" : "native" }); }, STALL_MS);
      };
      const onPause = () => clearTimeout(stallTimer);
      video.addEventListener("playing", onPlaying);
      video.addEventListener("waiting", onWaiting);
      video.addEventListener("pause", onPause);
      ctl.signal.addEventListener("abort", () => {
        video.removeEventListener("playing", onPlaying);
        video.removeEventListener("waiting", onWaiting);
        video.removeEventListener("pause", onPause);
        clearTimeout(stallTimer);
      });
      const tryPlay = () => video.play().catch(() => { if (!ctl.signal.aborted) setWant(false); }); // autoplay blocked: wait for a tap

      const startHlsJs = async () => {
        const { default: Hls } = await import("hls.js");
        if (ctl.signal.aborted) return;
        if (!Hls.isSupported()) return fail({ kind: "unsupported", engine: "hls.js" });
        hls = new Hls({ maxBufferLength: 20, liveSyncDurationCount: 3 });
        let netRetries = 0, mediaRetries = 0;
        hls.on(Hls.Events.MANIFEST_PARSED, tryPlay);
        hls.on(Hls.Events.ERROR, (_e, d) => {
          if (!d.fatal) return;
          if (d.type === Hls.ErrorTypes.NETWORK_ERROR && netRetries++ < 4) setTimeout(() => hls?.startLoad(), 2000 * netRetries);
          else if (d.type === Hls.ErrorTypes.MEDIA_ERROR && mediaRetries++ < 3) hls?.recoverMediaError();
          else fail({
            kind: d.type === Hls.ErrorTypes.MEDIA_ERROR ? "media" : "network",
            engine: "hls.js", type: d.type, details: d.details, httpStatus: d.response?.code || undefined, retries: netRetries + mediaRetries,
          });
        });
        hls.loadSource(url);
        hls.attachMedia(video);
      };

      if (video.canPlayType("application/vnd.apple.mpegurl")) { // Safari / iOS, and some newer Chromes
        video.addEventListener("error", () => {
          if (ctl.signal.aborted) return;
          const code = video.error?.code;
          const details = code ? `MEDIA_ERR_${code}` : undefined;
          // Native HLS that fails right at the start gets one go with hls.js
          // (newer Chrome claims native HLS but can't play every stream).
          if ((!startedAt || Date.now() - startedAt < 5000) && "MediaSource" in window) {
            startedAt = 0;
            report({ event: "player.error", channel: channelId, provider: live.current.provider, kind: "media", engine: "native", details, fatal: false, message: "native HLS failed; retrying with hls.js" });
            video.removeAttribute("src");
            video.load();
            void startHlsJs().catch(() => fail({ kind: "other", engine: "hls.js" }));
            return;
          }
          fail({ kind: code === MediaError.MEDIA_ERR_DECODE || code === MediaError.MEDIA_ERR_SRC_NOT_SUPPORTED ? "media" : "network", engine: "native", details });
        }, { once: true });
        video.src = url;
        tryPlay();
        return;
      }
      await startHlsJs();
    })().catch((e) => {
      if (ctl.signal.aborted) return;
      fail(e instanceof StreamError ? e.f : { kind: "other", details: e instanceof Error ? e.name : undefined });
    });

    return () => {
      ctl.abort();
      hls?.destroy();
      video.pause();
      video.removeAttribute("src");
      video.load();
    };
  }, [want, channelId, nonce]);

  const active = want && status !== "error";
  return (
    <>
      <div className="player">
        <video ref={videoRef} playsInline controls={status === "playing"} aria-label={title} />
        {status !== "playing" && poster && <img className="poster" src={poster} alt="" width={640} height={360} decoding="async" />}
        {status !== "playing" && !poster && teams?.away && teams?.home && <SplitPoster away={teams.away} home={teams.home} />}
        {status !== "playing" && (
          <div className={poster ? "overlay scrim" : "overlay"}>
            {status === "starting" ? (
              <div className="status" role="status">
                <div className="spinner" />
                <div>Starting {provider}…</div>
                <small>
                  {attempt > 1
                    ? `Still waiting for the server (try ${attempt}/${BACKOFF.length})`
                    : health === "unchecked" ? "This stream hasn't been checked yet, so it may take up to 30 seconds to start." : "This can take up to 30 seconds."}
                </small>
              </div>
            ) : status === "error" ? (
              <div className="status" role="alert">
                <div>{error}</div>
                <button className="btn btn-ghost" onClick={() => { setNonce((n) => n + 1); setWant(true); }}>Try again</button>
              </div>
            ) : (
              <button className="big-play" onClick={() => setWant(true)} aria-label="Play"><IconPlay size={38} /></button>
            )}
          </div>
        )}
      </div>
      <div className="controls">
        {active ? (
          <button className="btn btn-primary stop" onClick={() => setWant(false)}><IconStop /> Stop</button>
        ) : (
          <button className="btn btn-primary" onClick={() => { setNonce((n) => n + 1); setWant(true); }}><IconPlay size={16} /> Play</button>
        )}
        <button className="btn btn-ghost" onClick={() => { setNonce((n) => n + 1); setWant(true); }} aria-label="Refresh stream"><IconRefresh /> Refresh</button>
      </div>
    </>
  );
}
