/**
 * Выработка за неделю для недельного отчёта по объекту.
 *
 * Считается по принятым позициям по цене заказчика: недельный отчёт
 * читает и заказчик, а ставки бригад и прибыль ему не принадлежат. Цену
 * подставляет вызывающий — тем же значением, которое сервер отдал этой роли,
 * поэтому отчёт не может показать роли больше, чем уже видит её экран приёмки.
 */
import { accrualAmount } from "./acceptance.js";
import { kopecks, type Kopecks, type Milliunits } from "./money.js";

export const WEEK_DAYS = 7;

/** Период недели: последние семь дней, сегодня включительно. */
export function weekRange(today: string): { readonly from: string; readonly to: string } {
  const [year, month, day] = today.split("-").map(Number);
  if (year === undefined || month === undefined || day === undefined) {
    throw new Error(`Дата ${today} не в формате ГГГГ-ММ-ДД`);
  }
  const from = new Date(Date.UTC(year, month - 1, day) - (WEEK_DAYS - 1) * 86_400_000)
    .toISOString().slice(0, 10);
  return { from, to: today };
}

export interface WeeklyBatch {
  /** Момент приёмки в ISO; день берётся из него. */
  readonly at: string;
  readonly sectionName: string;
  readonly lines: readonly {
    readonly positionName: string;
    readonly qty: Milliunits;
    /** Строка сторнирована: в выработку не входит. */
    readonly reversed: boolean;
  }[];
}

export interface WeeklySection {
  readonly sectionName: string;
  readonly positions: number;
  readonly total: Kopecks;
}

export interface WeeklyOutput {
  readonly positions: number;
  readonly total: Kopecks;
  readonly sections: readonly WeeklySection[];
}

/**
 * Принятое за период по цене заказчика.
 *
 * Позиция без цены в списке считается, но в сумму входит нулём: молча
 * выбросить её значило бы занизить число позиций.
 */
export function weeklyOutput(
  batches: readonly WeeklyBatch[],
  period: { readonly from: string; readonly to: string },
  priceOf: (sectionName: string, positionName: string) => Kopecks | null,
): WeeklyOutput {
  const bySection = new Map<string, { positions: number; total: bigint }>();
  for (const batch of batches) {
    const day = batch.at.slice(0, 10);
    if (day < period.from || day > period.to) continue;
    for (const line of batch.lines) {
      if (line.reversed) continue;
      const price = priceOf(batch.sectionName, line.positionName);
      const own = bySection.get(batch.sectionName) ?? { positions: 0, total: 0n };
      own.positions += 1;
      own.total += price === null ? 0n : accrualAmount(price, line.qty);
      bySection.set(batch.sectionName, own);
    }
  }
  const sections = [...bySection.entries()]
    .map(([sectionName, { positions, total }]) => ({ sectionName, positions, total: kopecks(total) }))
    .sort((left, right) => right.total === left.total
      ? left.sectionName.localeCompare(right.sectionName, "ru")
      : right.total > left.total ? 1 : -1);
  return {
    positions: sections.reduce((all, row) => all + row.positions, 0),
    total: kopecks(sections.reduce((all, row) => all + row.total, 0n)),
    sections,
  };
}
