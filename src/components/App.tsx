"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Channel } from "@/lib/m3u";
import type { Programme } from "@/lib/xmltv";
import { Guide } from "./Guide";
import { Home } from "./Home";
import { Player, type Failure } from "./Player";
import { StreamButton } from "./StreamButton";
import { Schedule } from "./Schedule";
import { Stats } from "./Stats";
import { buildGames } from "@/lib/games";
import { matchupImage } from "@/lib/matchup";
import { report } from "@/lib/report";
import { TeamPair } from "./TeamPair";
import { ThemeToggle } from "./ThemeToggle";
import { IconBack } from "./icons";

type View = "watch" | "schedule" | "guide" | "stats";
type GuideData = { now: number; programmes: Programme[] };

function ago(t: number) {
  const m = Math.round((Date.now() - t) / 60000);
  return m < 1 ? "just now" : `${m} min ago`;
}

type ListState = { stale: boolean; updatedAt?: number };

export function App({ initial, initialError, initialStale = false, initialUpdatedAt }: { initial: Channel[]; initialError: boolean; initialStale?: boolean; initialUpdatedAt?: number }) {
  const [channels, setChannels] = useState(initial);
  const [error, setError] = useState(initialError);
  const [listState, setListState] = useState<ListState>({ stale: initialStale, updatedAt: initialUpdatedAt });
  const [notice, setNotice] = useState("");
  const tried = useRef(new Set<string>()); // streams that failed since the viewer last picked one
  const [view, setView] = useState<View>("watch");
  const [gameName, setGameName] = useState(initial[0]?.game ?? "");
  const [channelId, setChannelId] = useState(initial[0]?.id ?? "");
  const [playing, setPlaying] = useState(false);
  const [guide, setGuide] = useState<GuideData | null | "error">(null);
  const [watching, setWatching] = useState(false); // false = home screen, true = player
  const [heroName, setHeroName] = useState("");
  const [start, setStart] = useState(0);

  // Keep the list fresh without a reload.
  useEffect(() => {
    const t = setInterval(async () => {
      try {
        const r = await fetch("/api/channels", { cache: "no-store" });
        if (r.ok) {
          const j = await r.json();
          setChannels(j.channels); setError(false); setListState({ stale: !!j.stale, updatedAt: j.updatedAt });
        }
      } catch {}
    }, 30000); // stream health changes quickly
    return () => clearInterval(t);
  }, []);

  // Guide loads after the list is on screen.
  useEffect(() => {
    let alive = true;
    fetch("/api/guide").then((r) => (r.ok ? r.json() : Promise.reject())).then((g) => alive && setGuide(g)).catch(() => alive && setGuide("error"));
    return () => { alive = false; };
  }, []);

  const games = useMemo(() => {
    const m = new Map<string, Channel[]>();
    for (const c of channels) m.set(c.game, [...(m.get(c.game) ?? []), c]);
    return m;
  }, [channels]);

  const programmes = guide && guide !== "error" ? guide.programmes : undefined;
  const list = useMemo(() => buildGames(channels, programmes, Date.now()), [channels, programmes]);
  const hero = list.find((g) => g.title === heroName) ?? list[0];

  const activeGame = games.has(gameName) ? gameName : [...games.keys()][0] ?? "";
  const gameFeeds = list.find((g) => g.title === activeGame)?.feeds ?? [];
  const current = gameFeeds.find((c) => c.id === channelId) ?? gameFeeds[0];
  const onActive = useCallback((a: boolean) => setPlaying(a), []);
  const onHome = view === "watch" && !watching;
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 40);
    on();
    window.addEventListener("scroll", on, { passive: true });
    return () => window.removeEventListener("scroll", on);
  }, []);
  function goHome() { setView("watch"); setWatching(false); window.scrollTo({ top: 0 }); }

  // The "switched to …" notice clears itself.
  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => setNotice(""), 12000);
    return () => clearTimeout(t);
  }, [notice]);

  const byId = useMemo(() => new Map(channels.map((c) => [c.id, c])), [channels]);
  const nextAlternate = (c: Channel) =>
    (c.alternates ?? []).map((id) => byId.get(id)).find((a): a is Channel => !!a && a.playable !== false && !tried.current.has(a.id));

  // The player gave up on a stream: switch to the best working alternate, if any.
  function onFail(f: Failure): boolean {
    const cur = current;
    if (!cur) return false;
    // These fail the same way on every stream, so switching would only hop through all of them.
    if (f.kind === "auth" || f.kind === "unsupported") return false;
    tried.current.add(cur.id);
    const next = nextAlternate(cur);
    if (!next) {
      report({ event: "player.gaveup", channel: cur.id, provider: cur.provider, kind: f.kind, attempt: f.attempt });
      return false;
    }
    report({ event: "player.failover", channel: cur.id, provider: cur.provider, kind: f.kind, switchedTo: next.id, switchedToProvider: next.provider });
    setNotice(`${cur.provider} ${f.kind === "stall" ? "froze" : f.kind === "not_ready" ? "didn't start" : "dropped"}, so we switched to ${next.provider}.`);
    setGameName(next.game); setChannelId(next.id);
    return true;
  }

  function watch(c: Channel) {
    tried.current = new Set();
    setNotice("");
    setGameName(c.game); setChannelId(c.id); setView("watch"); setWatching(true);
    window.scrollTo({ top: 0 });
    if (c.id !== current?.id || !playing) setStart((n) => n + 1);
  }

  const nav: { id: Exclude<View, "watch">; label: string }[] = [
    { id: "schedule", label: "Schedule" },
    { id: "guide", label: "Guide" },
    { id: "stats", label: "Stats" },
  ];

  async function logout() {
    await fetch("/api/logout", { method: "POST" });
    window.location.href = "/login";
  }

  return (
    <div className="app">
      <header className={onHome && !scrolled ? "topnav" : "topnav solid"}>
        <button className="logo" onClick={goHome} aria-label="watchy home"><span>watchy</span></button>
        <nav className="topnav-links" aria-label="Main">
          <button aria-current={onHome || (view === "watch" && watching)} onClick={goHome}>Home</button>
          {nav.map((n) => (
            <button key={n.id} aria-current={view === n.id} onClick={() => setView(n.id)}>{n.label}</button>
          ))}
        </nav>
        <div className="topnav-right">
          <ThemeToggle />
          <button className="signout" onClick={logout}>Log out</button>
        </div>
      </header>

        {listState.stale && channels.length > 0 && (
        <div className="stale-note" role="status" suppressHydrationWarning>
          Can&apos;t reach the stream server{listState.updatedAt ? `, showing the list from ${ago(listState.updatedAt)}` : ""}. Stream status may be out of date; this retries every 30 seconds.
        </div>
      )}
      <main className={onHome ? "content is-home" : "content"}>
            {/* Player stays mounted (hidden) so playback survives switching to Guide etc. */}
            <div hidden={view !== "watch"}>
              {error && channels.length === 0 ? (
                <div className="empty"><h2>Can&apos;t reach the channel source</h2><p>The channel list couldn&apos;t be loaded. It will retry automatically, or reload the page.</p></div>
              ) : channels.length === 0 ? (
                <div className="empty"><h2>No live channels right now</h2><p>Channels appear here when games start. This page checks again every 30 seconds.</p></div>
              ) : (
                <>
                  {!watching && hero && <Home games={list} hero={hero} onHero={(g) => setHeroName(g.title)} onWatch={watch} playingId={playing ? current?.id : undefined} />}
                  <div hidden={!watching}>
                    <div className="watch-head">
                      <button className="back" onClick={() => { setWatching(false); setHeroName(activeGame); }}><IconBack />All games</button>
                      {current && <span className="watch-title">{current.game}<span className="sep">·</span><span>{current.provider}</span></span>}
                    </div>
                    {notice && (
                      <div className="notice" role="status">
                        <span>{notice}</span>
                        <button onClick={() => setNotice("")} aria-label="Dismiss">×</button>
                      </div>
                    )}
                    {current && (
                      <Player
                        channelId={current.id} provider={current.provider} status={current.status}
                        title={`${current.game} · ${current.provider}`} poster={matchupImage(current)} teams={{ away: current.away, home: current.home }}
                        onActiveChange={onActive} startSignal={start} onFail={onFail} hasOthers={!!nextAlternate(current)}
                      />
                    )}
                    {gameFeeds.length > 1 && (
                      <div className="stream-switch" role="group" aria-label="Streams">
                        {gameFeeds.map((c) => <StreamButton key={c.id} c={c} current={c.id === current?.id} playing={c.id === current?.id && playing} onWatch={watch} />)}
                      </div>
                    )}
                  </div>
                </>
              )}
            </div>
            {view === "guide" && <Guide channels={channels} guide={guide} onWatch={watch} />}
            {view === "schedule" && <Schedule />}
            {view === "stats" && <Stats />}
        </main>
    </div>
  );
}
