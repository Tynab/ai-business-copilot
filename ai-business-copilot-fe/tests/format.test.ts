import { describe, expect, it } from "vitest";

import { firstName, formatDate, greeting, initials, localISODate, money, parseLocalDate, priorityText } from "@/lib/format";

describe("format helpers", () => {
  it("parses ISO dates as local calendar days", () => {
    const date = parseLocalDate("2026-03-05");
    expect([date.getFullYear(), date.getMonth(), date.getDate()]).toEqual([2026, 2, 5]);
    expect(formatDate("2026-03-05")).toBe(new Date(2026, 2, 5).toLocaleDateString("vi-VN"));
  });

  it("falls back to Date parsing for timestamps", () => {
    expect(parseLocalDate("2026-03-05T10:00:00Z").toISOString()).toBe("2026-03-05T10:00:00.000Z");
  });

  it("builds today's date in local time", () => {
    expect(localISODate(new Date(2026, 0, 9, 23, 30))).toBe("2026-01-09");
  });

  it("derives initials and first names", () => {
    expect(initials("Nguyễn Văn An")).toBe("VA");
    expect(initials("  Mai  ")).toBe("M");
    expect(firstName("Trần Thị Bình")).toBe("Trần");
  });

  it("greets by time of day", () => {
    expect(greeting(new Date(2026, 0, 1, 8))).toBe("Chào buổi sáng");
    expect(greeting(new Date(2026, 0, 1, 12))).toBe("Chào buổi trưa");
    expect(greeting(new Date(2026, 0, 1, 15))).toBe("Chào buổi chiều");
    expect(greeting(new Date(2026, 0, 1, 21))).toBe("Chào buổi tối");
  });

  it("labels priorities and keeps unknown values", () => {
    expect(priorityText("urgent")).toBe("Khẩn cấp");
    expect(priorityText("custom")).toBe("custom");
  });

  it("formats money with a currency suffix", () => {
    expect(money(1_500_000)).toMatch(/₫$/);
  });
});
