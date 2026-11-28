"use client";
import { useEffect, useRef, useState } from "react";
import type { Channel } from "@/lib/m3u";
import { duration, type Game } from "@/lib/games";
import { matchupImage } from "@/lib/matchup";
import { teamColor, teamLogo } from "@/lib/teams";
import { IconPlay } from "./icons";
import { StreamButton } from "./StreamButton";
import { TeamPair } from "./TeamPair";

const fmtTime = new Intl.DateTimeFormat(undefined, { hour: "numeric", minute: "2-digit" });
function streams(g: Game) {
  const down = g.feeds.filter((c) => c.playable === false).length;
  return `${g.feeds.length} ${g.feeds.length === 1 ? "stream" : "streams"}${down ? ` · ${down} unavailable` : ""}`;
}

/**
 * Netflix-style home: one featured game up top (art, logos, progress, Watch
 * button and a chip per stream), with rows of game cards below. Picking a card
 * features it.
 */
export function Home({ games, hero, onHero, onWatch, playingId }: {
  games: Game[];
  hero: Game;
  onHero: (g: Game) => void;
  onWatch: (c: Channel) => void;
  playingId?: string;
}) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 30000); return () => clearInterval(t); }, []);
  const top = useRef<HTMLElement>(null);

  const art = matchupImage(hero);
  const tint = teamColor(hero.away) ?? "#ff4c00";
  const named = !!hero.desc?.trim();
  const timed = hero.start != null && hero.end != null && hero.end > hero.start;
  const pct = timed ? Math.min(1, Math.max(0, (now - hero.start!) / (hero.end! - hero.start!))) : 0;
  const resume = hero.feeds.find((c) => c.id === playingId);
  const best = hero.feeds.find((c) => c.playable !== false);
  const rows = [
    { name: "Live now", list: games.filter((g) => g.live) },
    { name: "Starting soon", list: games.filter((g) => !g.live) },
  ].filter((r) => r.list.length);

  function pick(g: Game) {
    onHero(g);
    top.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  return (
    <div className="home">
      <section ref={top} className="hero" style={{ "--tint": tint } as React.CSSProperties} aria-label="Featured game">
        {art ? (
          <img key={art} className="hero-art" src={art} alt="" width={1280} height={720} decoding="async" />
        ) : (
          <div className="hero-art hero-logos" aria-hidden>
            {[hero.away, hero.home].map((c, i) => (teamLogo(c) ? <img key={i} src={teamLogo(c)} alt="" width={200} height={200} /> : null))}
          </div>
        )}
        <div className="hero-glow" aria-hidden />
        <div className="hero-fade" aria-hidden />

        <div className="hero-body" key={hero.title}>
          <div className="hero-top">
            <span className={hero.live ? "tag live" : "tag soon"}>
              <span className="pip" />{hero.live ? "Live" : hero.start ? fmtTime.format(hero.start) : "Soon"}
            </span>
            <span className="eyebrow">{named ? hero.title : hero.live ? "Live now" : "Starting soon"}</span>
          </div>
          {teamLogo(hero.away) && teamLogo(hero.home) && (
            <div className="hero-teams" aria-hidden>
              <img src={teamLogo(hero.away)} alt="" width={56} height={56} />
              <span>at</span>
              <img src={teamLogo(hero.home)} alt="" width={56} height={56} />
            </div>
          )}
          <h1 className="hero-title">{named ? hero.desc : hero.title}</h1>
          <p className="hero-meta">
            {timed && <>{fmtTime.format(hero.start!)} – {fmtTime.format(hero.end!)}<span className="sep">·</span></>}
            {streams(hero)}
          </p>
          {timed && (
            <div className="hero-progress">
              <div className="track"><div className="fill" style={{ width: `${pct * 100}%` }} /></div>
              <span>{now < hero.start! ? `Starts in ${duration(hero.start! - now)}` : `${duration(hero.end! - now)} left`}</span>
            </div>
          )}
          <div className="hero-actions">
            <button className="btn btn-watch" disabled={!resume && !best} onClick={() => { const c = resume ?? best; if (c) onWatch(c); }}>
              <IconPlay size={18} />{resume ? "Back to stream" : !best ? "Currently unavailable" : hero.live ? "Watch live" : "Watch"}
            </button>
            {hero.feeds.map((c) => <StreamButton key={c.id} c={c} current={c.id === playingId} playing={c.id === playingId} onWatch={onWatch} />)}
          </div>
          {!best && <p className="hero-note" role="status">Every stream for this game is down right now. This page checks again every 30 seconds.</p>}
        </div>
      </section>

      {rows.map((r) => (
        <section key={r.name} className="row" aria-label={r.name}>
          <h2 className="row-title">{r.name}<span className="row-count">{r.list.length}</span></h2>
          <div className="row-track">
            {r.list.map((g) => {
              const img = matchupImage(g);
              return (
                <button key={g.title} className={g.available ? "game-card" : "game-card is-down"} aria-current={g.title === hero.title} onClick={() => pick(g)}>
                  <span className="game-thumb">
                    {img ? (
                      <img src={img} alt="" width={320} height={180} loading="lazy" decoding="async" />
                    ) : (
                      <span className="thumb-pair"><TeamPair away={g.away} home={g.home} fallback={g.title} /></span>
                    )}
                    {g.available ? (
                      <span className={g.live ? "tag live" : "tag soon"}><span className="pip" />{g.live ? "Live" : g.start ? fmtTime.format(g.start) : "Soon"}</span>
                    ) : (
                      <span className="tag down">Unavailable</span>
                    )}
                    {g.feeds.some((c) => c.id === playingId) && <span className="now-playing">Playing</span>}
                  </span>
                  <span className="game-name">{g.title}</span>
                  <span className="game-meta">
                    {g.start != null && g.end != null ? `${fmtTime.format(g.start)} – ${fmtTime.format(g.end)} · ` : ""}{streams(g)}
                  </span>
                </button>
              );
            })}
          </div>
        </section>
      ))}
    </div>
  );
}
