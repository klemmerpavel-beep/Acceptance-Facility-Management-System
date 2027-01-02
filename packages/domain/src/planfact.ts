/**
 * План–факт по этапам графика.
 *
 * Плановая готовность этапа на день — доля прошедших дней его срока: этап
 * на двадцать дней к десятому дню плановый на половину. Линейность — не
 * утверждение, что работа идёт ровно, а единственный план, который график
 * содержит: у этапа есть две даты и ничего между ними. Лучшего плана
 * система выдумывать не должна.
 *
 * Фактическая готовность — доля принятого в итоге раздела (`actualProgress`
 * этапа, сотые доли процента). Заявленный прогресс (`progress`) сюда не
 * входит: это слово прораба, а факт — принятые позиции.
 *
 * Доли с плавающей точкой не применяются: проценты считаются целыми.
 */
import { divideRoundHalfUp } from "./money.js";
import { daysBetween } from "./portfolio.js";

export type PlanFactState =
  | "не начат"
  | "по плану"
  | "отстаёт"
  | "опережает"
  | "закончен"
  | "нет факта";

export interface PlanFactInput {
  /** ГГГГ-ММ-ДД. */
  readonly startsOn: string;
  /** ГГГГ-ММ-ДД, включительно. */
  readonly endsOn: string;
  /** Сотые доли процента; `null` — считать не из чего (раздела нет или сметы нет). */
  readonly actualProgress: number | null;
}

export interface PlanFactRow {
  /** Плановая готовность на день, сотые доли процента (0…10 000). */
  readonly planned: number;
  readonly actual: number | null;
  /** Факт минус план, сотые доли процента; `null`, когда факта нет. Минус — отставание. */
  readonly gap: number | null;
  readonly state: PlanFactState;
}

/** Допуск «по плану»: до десяти процентных пунктов в любую сторону. */
export const PLAN_FACT_TOLERANCE = 1_000;

const FULL = 10_000;

/** Плановая готовность этапа на день `today`, сотые доли процента. */
export function plannedProgress(stage: Pick<PlanFactInput, "startsOn" | "endsOn">, today: string): number {
  if (today < stage.startsOn) return 0;
  if (today > stage.endsOn) return FULL;
  const total = Math.max(1, daysBetween(stage.startsOn, stage.endsOn) + 1);
  const passed = Math.min(total, daysBetween(stage.startsOn, today) + 1);
  return Number(divideRoundHalfUp(BigInt(passed) * BigInt(FULL), BigInt(total)));
}

/**
 * Состояние этапа на день.
 *
 * Порядок проверок значим: этап, закрытый на 100 %, закончен, даже если его
 * срок вышел; этап, которого срок ещё не начался, не отстаёт, даже когда
 * на нём уже что-то принято. Отставание наступает только у идущего или
 * просроченного этапа.
 */
export function planFact(
  stage: PlanFactInput,
  today: string,
  tolerance: number = PLAN_FACT_TOLERANCE,
): PlanFactRow {
  const planned = plannedProgress(stage, today);
  const { actualProgress: actual } = stage;
  if (actual === null) {
    return { planned, actual: null, gap: null, state: today < stage.startsOn ? "не начат" : "нет факта" };
  }
  const gap = actual - planned;
  if (actual >= FULL) return { planned, actual, gap, state: "закончен" };
  if (today < stage.startsOn) return { planned, actual, gap, state: "не начат" };
  const state: PlanFactState = gap < -tolerance ? "отстаёт" : gap > tolerance ? "опережает" : "по плану";
  return { planned, actual, gap, state };
}
