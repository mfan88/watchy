import type { Channel, Status } from "@/lib/m3u";
import { providerLogo } from "@/lib/providers";
import { Avatar } from "./Avatar";
import { IconWifi } from "./icons";

export const STATUS_TEXT: Record<Status, string> = {
  ok: "Working",
  unstable: "Unstable, may buffer",
  unchecked: "May take a moment to start",
  down: "Currently unavailable",
};

/** A stream to pick: logo, name and its health. Down streams are shown but can't be picked. */
export function StreamButton({ c, current, playing, onWatch }: { c: Channel; current?: boolean; playing?: boolean; onWatch: (c: Channel) => void }) {
  const status = c.status;
  const down = c.playable === false;
  return (
    <button
      className={`stream-chip${down ? " is-down" : ""}`}
      aria-current={current || undefined}
      disabled={down}
      onClick={() => onWatch(c)}
      aria-label={`Watch on ${c.provider}${status ? `, ${STATUS_TEXT[status]}` : ""}`}
    >
      <Avatar label={c.provider} src={providerLogo(c.provider)} />
      <span className="chip-text">
        <span className="chip-name">{c.provider}</span>
        {status && <span className={`chip-status ${status}`}><span className="sdot" aria-hidden />{current && playing ? "Playing" : STATUS_TEXT[status]}</span>}
      </span>
      {current && playing && <span className="on-air" aria-hidden><IconWifi /></span>}
    </button>
  );
}
