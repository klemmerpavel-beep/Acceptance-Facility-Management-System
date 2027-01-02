import { describe, expect, it } from "vitest";
import { planFact, plannedProgress } from "./planfact.js";

const STAGE = { startsOn: "2026-12-01", endsOn: "2026-12-20" };

describe("plannedProgress", () => {
  it("до начала — ноль, после конца — сто процентов", () => {
    expect(plannedProgress(STAGE, "2026-11-30")).toBe(0);
    expect(plannedProgress(STAGE, "2026-12-21")).toBe(10_000);
  });
  it("первый день двадцатидневного этапа — одна двадцатая, последний — всё", () => {
    expect(plannedProgress(STAGE, "2026-12-01")).toBe(500);
    expect(plannedProgress(STAGE, "2026-12-10")).toBe(5_000);
    expect(plannedProgress(STAGE, "2026-12-20")).toBe(10_000);
  });
  it("однодневный этап за день выполнен целиком", () => {
    expect(plannedProgress({ startsOn: "2026-12-05", endsOn: "2026-12-05" }, "2026-12-05")).toBe(10_000);
  });
  it("перевёрнутый отрезок не даёт деления на ноль", () => {
    expect(plannedProgress({ startsOn: "2026-12-05", endsOn: "2026-12-01" }, "2026-12-05")).toBe(10_000);
  });
});

describe("planFact", () => {
  const на = (actual: number | null, today: string) => planFact({ ...STAGE, actualProgress: actual }, today);

  it("отстаёт, когда факт ниже плана больше допуска", () => {
    const row = на(2_000, "2026-12-10");
    expect(row.state).toBe("отстаёт");
    expect(row.gap).toBe(-3_000);
  });
  it("по плану в пределах допуска, граница включительно", () => {
    expect(на(4_000, "2026-12-10").state).toBe("по плану");
    expect(на(6_000, "2026-12-10").state).toBe("по плану");
  });
  it("опережает, когда факт выше плана больше допуска", () => {
    expect(на(7_000, "2026-12-10").state).toBe("опережает");
  });
  it("закрытый этап закончен, даже когда срок вышел", () => {
    expect(на(10_000, "2026-12-25").state).toBe("закончен");
    expect(на(11_800, "2026-12-25").state).toBe("закончен");
  });
  it("просроченный и не закрытый этап отстаёт", () => {
    expect(на(9_000, "2026-12-25").state).toBe("по плану");
    expect(на(5_000, "2026-12-25").state).toBe("отстаёт");
  });
  it("не начатый этап не отстаёт, даже если на нём уже принято", () => {
    expect(на(0, "2026-11-20").state).toBe("не начат");
    expect(на(1_000, "2026-11-20").state).toBe("не начат");
  });
  it("без факта — честное «нет факта», а не ноль", () => {
    const row = на(null, "2026-12-10");
    expect(row.state).toBe("нет факта");
    expect(row.actual).toBeNull();
    expect(row.gap).toBeNull();
  });
  it("допуск настраивается", () => {
    expect(planFact({ ...STAGE, actualProgress: 4_500 }, "2026-12-10", 100).state).toBe("отстаёт");
  });
});
