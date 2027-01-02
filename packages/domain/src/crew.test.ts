import { describe, expect, it } from "vitest";
import { crewControl, type CrewAccrual, type CrewStage } from "./crew.js";
import { kopecks } from "./money.js";

const TODAY = "2026-12-11";

const accrual = (brigadeId: string, at: string, amount: bigint, reversal = false, projectCode = "R-1"): CrewAccrual => ({
  brigadeId, brigadeName: brigadeId.toUpperCase(), projectCode, amount: kopecks(amount), at, reversal,
});
const stage = (brigadeId: string, startsOn: string, endsOn: string, projectCode = "R-1"): CrewStage => ({
  brigadeId, brigadeName: brigadeId.toUpperCase(), projectCode, stageName: "Черновые", startsOn, endsOn,
});

describe("crewControl", () => {
  it("бригада с идущим этапом и свежей приёмкой — в графике", () => {
    const [row] = crewControl([accrual("a", "2026-12-10", 100_00n)], [stage("a", "2026-12-01", "2026-12-20")], TODAY);
    expect(row?.state).toBe("в графике");
    expect(row?.idleDays).toBe(1);
    expect(row?.lastAcceptedOn).toBe("2026-12-10");
  });

  it("идущий этап без приёмки дольше порога — молчит", () => {
    const [row] = crewControl([accrual("a", "2026-12-05", 100_00n)], [stage("a", "2026-12-01", "2026-12-20")], TODAY);
    expect(row?.state).toBe("молчит");
    expect(row?.idleDays).toBe(6);
  });

  it("идущий этап и ни одной приёмки — молчит, а дней простоя нет", () => {
    const [row] = crewControl([], [stage("a", "2026-12-01", "2026-12-20")], TODAY);
    expect(row?.state).toBe("молчит");
    expect(row?.idleDays).toBeNull();
    expect(row?.lastAcceptedOn).toBeNull();
  });

  it("порог — включительно: ровно три дня ещё в графике", () => {
    const [row] = crewControl([accrual("a", "2026-12-08", 1n)], [stage("a", "2026-12-01", "2026-12-20")], TODAY);
    expect(row?.state).toBe("в графике");
  });

  it("порог настраивается", () => {
    const [row] = crewControl(
      [accrual("a", "2026-12-08", 1n)], [stage("a", "2026-12-01", "2026-12-20")], TODAY, { idleThresholdDays: 2 },
    );
    expect(row?.state).toBe("молчит");
  });

  it("без идущих этапов бригада свободна, даже если приёмок давно нет", () => {
    const [row] = crewControl([accrual("a", "2026-11-01", 1n)], [stage("a", "2026-12-12", "2026-12-20")], TODAY);
    expect(row?.state).toBe("свободна");
    expect(row?.runningStages).toEqual([]);
  });

  it("сторно вычитает сумму, но не доказывает, что работа шла", () => {
    const [row] = crewControl(
      [accrual("a", "2026-12-01", 500_00n), accrual("a", "2026-12-10", -500_00n, true)],
      [stage("a", "2026-12-01", "2026-12-20")], TODAY,
    );
    expect(row?.state).toBe("молчит");
    expect(row?.lastAcceptedOn).toBe("2026-12-01");
    expect(row?.accruedTotal).toBe(0n);
    expect(row?.acceptedInWindow).toBe(0);
  });

  it("неделя — семь дней включая сегодня; всё время — без границы", () => {
    const [row] = crewControl(
      [accrual("a", "2026-12-05", 10_00n), accrual("a", "2026-12-04", 20_00n), accrual("a", "2026-12-11", 5_00n)],
      [], TODAY,
    );
    expect(row?.accruedWeek).toBe(15_00n);
    expect(row?.accruedTotal).toBe(35_00n);
    expect(row?.acceptedInWindow).toBe(2);
  });

  it("записи из будущего не учитываются", () => {
    const [row] = crewControl([accrual("a", "2026-12-12", 99n)], [], TODAY);
    expect(row).toBeUndefined();
  });

  it("порядок: молчащие первыми, затем по сумме за неделю, затем по имени", () => {
    const rows = crewControl(
      [
        accrual("a", "2026-12-10", 100_00n), accrual("b", "2026-12-10", 900_00n),
        accrual("c", "2026-11-01", 1n), accrual("d", "2026-12-10", 900_00n),
      ],
      [
        stage("a", "2026-12-01", "2026-12-20"), stage("b", "2026-12-01", "2026-12-20"),
        stage("c", "2026-12-01", "2026-12-20"),
      ],
      TODAY,
    );
    expect(rows.map((row) => row.brigadeId)).toEqual(["c", "b", "a", "d"]);
  });

  it("несколько идущих этапов бригады перечисляются все", () => {
    const [row] = crewControl(
      [accrual("a", "2026-12-10", 1n)],
      [stage("a", "2026-12-01", "2026-12-20", "R-1"), stage("a", "2026-12-10", "2026-12-30", "R-2")],
      TODAY,
    );
    expect(row?.runningStages.map((item) => item.projectCode)).toEqual(["R-1", "R-2"]);
  });
});
