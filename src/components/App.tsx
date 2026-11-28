"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import type { Channel } from "@/lib/m3u";
import type { Programme } from "@/lib/xmltv";
import { Avatar } from "./Avatar";
import { Guide } from "./Guide";
import { Home } from "./Home";
import { Player } from "./Player";
import { Schedule } from "./Schedule";
import { Stats } from "./Stats";
import { buildGames } from "@/lib/games";
import { matchupImage } from "@/lib/matchup";
import { providerLogo } from "@/lib/providers";
import { TeamPair } from "./TeamPair";
import { ThemeToggle } from "./ThemeToggle";
import { IconBack, IconGuide, IconHome, IconSchedule, IconStats, IconWifi } from "./icons";

type View = "watch" | "schedule" | "guide" | "stats";
type GuideData = { now: number; programmes: Programme[] };

export function App({ initial, initialError }: { initial: Channel[]; initialError: boolean }) {
  const [channels, setChannels] = useState(initial);
  const [error, setError] = useState(initialError);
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
        if (r.ok) { setChannels((await r.json()).channels); setError(false); }
      } catch {}
    }, 120000);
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
  // On the home screen the sidebar lists the featured game's streams.
  const providers = onHome && hero ? hero.feeds : gameFeeds;

  function watch(c: Channel) {
    setGameName(c.game); setChannelId(c.id); setView("watch"); setWatching(true);
    if (c.id !== current?.id || !playing) setStart((n) => n + 1);
  }

  const nav: { id: Exclude<View, "watch">; label: string; icon: React.ReactNode }[] = [
    { id: "schedule", label: "Schedule", icon: <IconSchedule /> },
    { id: "guide", label: "Guide", icon: <IconGuide /> },
    { id: "stats", label: "Stats", icon: <IconStats /> },
  ];

  async function logout() {
    await fetch("/api/logout", { method: "POST" });
    window.location.href = "/login";
  }

  return (
    <div className="page">
      <div className="shell">
        <div className="logo"><span>watchy</span></div>
        <div className="bar">
          <div className="tab"><ThemeToggle /></div>
        </div>

        <aside className="side">
          <div className="label">Menu</div>
          <nav className="nav">
            <button className="nav-item" aria-current={onHome} onClick={() => { setView("watch"); setWatching(false); }}>
              <IconHome />Home
            </button>
            {nav.map((n) => (
              <button key={n.id} className="nav-item" aria-current={view === n.id} onClick={() => setView(view === n.id ? "watch" : n.id)}>
                {n.icon}{n.label}
              </button>
            ))}
          </nav>
          <div className="hr" />
          <div className="label">Stream providers</div>
          <div className="providers">
            {providers.length === 0 && <div className="label">None live right now</div>}
            {providers.map((c) => {
              const isCur = current?.id === c.id;
              return (
                <button key={c.id} className="provider" aria-current={isCur && view === "watch" && watching} onClick={() => watch(c)}>
                  <Avatar label={c.provider} src={providerLogo(c.provider)} />
                  <span className="name">{c.provider}</span>
                  {isCur && playing ? <span style={{ color: "var(--accent-text)" }} title="Playing"><IconWifi /></span> : <span className="dot" title="Live" />}
                </button>
              );
            })}
          </div>
          <div className="logout"><button onClick={logout}>Log out</button></div>
        </aside>

        <main className="main-wrap">
          <div className={onHome ? "main is-home" : "main"}>
            {/* Player stays mounted (hidden) so playback survives switching to Guide etc. */}
            <div hidden={view !== "watch"}>
              {error && channels.length === 0 ? (
                <div className="empty"><h2>Can&apos;t reach the channel source</h2><p>The channel list couldn&apos;t be loaded. It will retry automatically, or reload the page.</p></div>
              ) : channels.length === 0 ? (
                <div className="empty"><h2>No live channels right now</h2><p>Channels appear here when games start. This page checks again every couple of minutes.</p></div>
              ) : (
                <>
                  {!watching && hero && <Home games={list} hero={hero} onHero={(g) => setHeroName(g.title)} onWatch={watch} playingId={playing ? current?.id : undefined} />}
                  <div hidden={!watching}>
                    <div className="watch-head">
                      <button className="back" onClick={() => { setWatching(false); setHeroName(activeGame); }}><IconBack />All games</button>
                      {current && <span className="watch-title">{current.game}<span className="sep">·</span><span>{current.provider}</span></span>}
                    </div>
                    {current && <Player channelId={current.id} title={`${current.game} · ${current.provider}`} poster={matchupImage(current)} teams={{ away: current.away, home: current.home }} onActiveChange={onActive} startSignal={start} />}
                  </div>
                </>
              )}
            </div>
            {view === "guide" && <Guide channels={channels} guide={guide} onWatch={watch} />}
            {view === "schedule" && <Schedule />}
            {view === "stats" && <Stats />}
          </div>
        </main>
      </div>
    </div>
  );
}
