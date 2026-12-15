// Presentation-only labels for tokens already stored in the release calendar.
// Keep free-form editorial descriptions and localized labels unchanged.
const releaseTypeLabels = new Map<string, readonly [string, string]>([
  ["launch", ["发售", "Launch"]],
  ["port", ["移植版", "Port"]],
  ["platform launch", ["平台版发售", "Platform launch"]],
  ["game_launch", ["游戏发售", "Game launch"]],
  ["early_access_launch", ["抢先体验上线", "Early Access launch"]],
  ["season_update", ["赛季更新", "Season update"]],
]);

export function calendarReleaseType(value: string, english = false): string {
  return releaseTypeLabels.get(value)?.[english ? 1 : 0] ?? value;
}

// The reader prints the platform immediately before this label. Shorten only
// exact repetitions there. A release for one of several platforms is material.
export function calendarPlanType(value: string, platforms: string[], english: boolean): string {
  const label = calendarReleaseType(value, english);
  if (platforms.length !== 1 || !platforms[0]) return label;
  const platform = platforms[0] === "PC (Windows)" ? "PC" : platforms[0];
  if (english) {
    if (label === platform + " release") return "Release";
    if (label === platform + " Early Access" || label === platform + " early access") return "Early Access";
  } else {
    if (label === platform + "版发售") return "发售";
    if (label === platform + "抢先体验") return "抢先体验";
  }
  return label;
}
