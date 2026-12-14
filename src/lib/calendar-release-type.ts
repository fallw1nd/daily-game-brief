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
