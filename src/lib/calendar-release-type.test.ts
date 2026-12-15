import { describe, expect, it } from "vitest";
import { calendarPlanType, calendarReleaseType } from "./calendar-release-type";

describe("calendar release type presentation", () => {
  it.each([
    ["launch", "发售", "Launch"],
    ["port", "移植版", "Port"],
    ["platform launch", "平台版发售", "Platform launch"],
    ["game_launch", "游戏发售", "Game launch"],
    ["early_access_launch", "抢先体验上线", "Early Access launch"],
    ["season_update", "赛季更新", "Season update"],
  ])("labels the known %s token in both languages", (value, chinese, english) => {
    expect(calendarReleaseType(value)).toBe(chinese);
    expect(calendarReleaseType(value, true)).toBe(english);
  });

  it.each(["正式发售", "PC版发售", "Early Access", "Season update", "Custom platform release", "unknown_type", "GAME_LAUNCH", " game_launch ", "constructor", ""])("preserves non-token label %j exactly", value => {
    expect(calendarReleaseType(value)).toBe(value);
    expect(calendarReleaseType(value, true)).toBe(value);
  });

  it("only elides an exact platform already named next to the label", () => {
    expect(calendarPlanType("PC版发售", ["PC (Windows)"], false)).toBe("发售");
    expect(calendarPlanType("PC抢先体验", ["PC"], false)).toBe("抢先体验");
    expect(calendarPlanType("Nintendo Switch 2 release", ["Nintendo Switch 2"], true)).toBe("Release");
    expect(calendarPlanType("PC Early Access", ["PC (Windows)"], true)).toBe("Early Access");
    expect(calendarPlanType("PC版发售", ["Xbox", "PC"], false)).toBe("PC版发售");
    expect(calendarPlanType("Xbox 360 release", ["Xbox"], true)).toBe("Xbox 360 release");
    expect(calendarPlanType("PC版发售日期待核", ["PC"], false)).toBe("PC版发售日期待核");
    expect(calendarPlanType("season_update", ["PC"], true)).toBe("Season update");
  });
});
