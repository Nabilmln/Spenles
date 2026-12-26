import { describe, expect, it } from "vitest";
import { monthIntervalForKey } from "./periods";

describe("monthIntervalForKey", () => {
  it("builds exact Jakarta calendar month instants including leap years", () => {
    const aug = monthIntervalForKey("2026-08");
    expect(aug.startDate).toBe("2026-08-01");
    expect(aug.endDateExclusive).toBe("2026-09-01");
    expect(aug.start.toISOString()).toBe("2026-07-31T17:00:00.000Z");
    expect(aug.end.toISOString()).toBe("2026-08-31T17:00:00.000Z");

    const febLeap = monthIntervalForKey("2024-02");
    expect(febLeap.startDate).toBe("2024-02-01");
    expect(febLeap.endDateExclusive).toBe("2024-03-01");
  });
});
