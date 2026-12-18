import { describe, expect, it } from "vitest";
import { dayGroup, GROUP_LABEL } from "../src/history-groups";

// local-time dates so the test does not depend on the machine's timezone
const at = (d: number, h = 12) => new Date(2030, 5, d, h, 0).getTime();

describe("history date groups", () => {
  const now = at(20, 9);
  it("groups by calendar day, not by 24-hour windows", () => {
    expect(dayGroup(at(20, 0), now)).toBe("today");
    expect(dayGroup(at(20, 23), now)).toBe("today"); // later today / small clock skew
    expect(dayGroup(at(19, 23), now)).toBe("yesterday"); // 10 hours ago but yesterday
    expect(dayGroup(at(18), now)).toBe("week");
    expect(dayGroup(at(13), now)).toBe("week");
    expect(dayGroup(at(12), now)).toBe("month");
    expect(dayGroup(at(21), now)).toBe("today"); // future → today
    expect(dayGroup(new Date(2030, 4, 1).getTime(), now)).toBe("older");
  });
  it("has a Persian label for every group", () => {
    expect(Object.values(GROUP_LABEL).every((s) => /[\u0600-\u06FF]/.test(s))).toBe(true);
  });
});
