import codes from "./teams.json" with { type: "json" };

// NHL team logos live in /public/teams/<CODE>.svg (dark-background variants).
const CODES = new Set<string>(codes);

export const isTeam = (code?: string): code is string => !!code && CODES.has(code);

export function teamLogo(code?: string): string | undefined {
  return isTeam(code) ? `/teams/${code}.svg` : undefined;
}

// Each team's primary colour, used for the home hero's ambient glow.
const COLORS: Record<string, string> = {
  ANA: "#F47A38", BOS: "#FFB81C", BUF: "#003087", CAR: "#CE1126", CBJ: "#002654", CGY: "#C8102E", CHI: "#CF0A2C", COL: "#6F263D",
  DAL: "#006847", DET: "#CE1126", EDM: "#FF4C00", FLA: "#C8102E", LAK: "#A2AAAD", MIN: "#154734", MTL: "#AF1E2D", NJD: "#CE1126",
  NSH: "#FFB81C", NYI: "#00539B", NYR: "#0038A8", OTT: "#DA1A32", PHI: "#F74902", PIT: "#FCB514", SEA: "#99D9D9", SJS: "#006D75",
  STL: "#002F87", TBL: "#002868", TOR: "#00205B", UTA: "#71AFE5", VAN: "#00205B", VGK: "#B4975A", WPG: "#041E42", WSH: "#C8102E",
};
export const teamColor = (code?: string): string | undefined => (code ? COLORS[code] : undefined);
