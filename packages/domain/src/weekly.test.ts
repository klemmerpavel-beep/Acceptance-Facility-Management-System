import { describe, expect, it } from "vitest";
import { kopecks, milliunits } from "./money.js";
import { weekRange, weeklyOutput, type WeeklyBatch } from "./weekly.js";

const price = (section: string, position: string) =>
  section === "Электрика" && position === "Розетка" ? kopecks(1_000_00n) : position === "Лоток" ? kopecks(50_00n) : null;

const batch = (at: string, sectionName: string, lines: WeeklyBatch["lines"]): WeeklyBatch => ({ at, sectionName, lines });
const line = (positionName: string, qty: bigint, reversed = false) => ({
  positionName, qty: milliunits(qty), reversed,
});
const PERIOD = { from: "2026-12-05", to: "2026-12-11" };

describe("weekRange", () => {
  it("семь дней, сегодня включительно", () => {
    expect(weekRange("2026-12-11")).toEqual({ from: "2026-12-05", to: "2026-12-11" });
  });
  it("переходит через границу месяца и года", () => {
    expect(weekRange("2027-01-03")).toEqual({ from: "2026-12-28", to: "2027-01-03" });
  });
});

describe("weeklyOutput", () => {
  it("считает позиции и сумму по цене заказчика", () => {
    const out = weeklyOutput([
      batch("2026-12-10T09:00:00Z", "Электрика", [line("Розетка", 2_000n), line("Лоток", 10_000n)]),
    ], PERIOD, price);
    expect(out.positions).toBe(2);
    expect(out.total).toBe(2_000_00n + 500_00n);
  });
  it("границы периода включительно, вне периода не считается", () => {
    const out = weeklyOutput([
      batch("2026-12-04T23:00:00Z", "Электрика", [line("Розетка", 1_000n)]),
      batch("2026-12-05T00:10:00Z", "Электрика", [line("Розетка", 1_000n)]),
      batch("2026-12-11T20:00:00Z", "Электрика", [line("Розетка", 1_000n)]),
      batch("2026-12-12T00:10:00Z", "Электрика", [line("Розетка", 1_000n)]),
    ], PERIOD, price);
    expect(out.positions).toBe(2);
  });
  it("сторнированная строка не входит", () => {
    const out = weeklyOutput([
      batch("2026-12-10T09:00:00Z", "Электрика", [line("Розетка", 1_000n, true), line("Розетка", 1_000n)]),
    ], PERIOD, price);
    expect(out.positions).toBe(1);
    expect(out.total).toBe(1_000_00n);
  });
  it("позиция без цены считается в числе, но не в сумме", () => {
    const out = weeklyOutput([batch("2026-12-10T09:00:00Z", "Электрика", [line("Неизвестно", 1_000n)])], PERIOD, price);
    expect(out.positions).toBe(1);
    expect(out.total).toBe(0n);
  });
  it("разделы по убыванию суммы, затем по имени", () => {
    const out = weeklyOutput([
      batch("2026-12-10T09:00:00Z", "Б", [line("Лоток", 1_000n)]),
      batch("2026-12-10T09:00:00Z", "А", [line("Лоток", 1_000n)]),
      batch("2026-12-10T09:00:00Z", "Электрика", [line("Розетка", 1_000n)]),
    ], PERIOD, price);
    expect(out.sections.map((row) => row.sectionName)).toEqual(["Электрика", "А", "Б"]);
  });
  it("пустая неделя — нули, а не отсутствие", () => {
    const out = weeklyOutput([], PERIOD, price);
    expect(out.positions).toBe(0);
    expect(out.total).toBe(0n);
    expect(out.sections).toEqual([]);
  });
});
