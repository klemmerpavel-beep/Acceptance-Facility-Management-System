/**
 * Контроль бригад: кто сейчас на этапе и кто при этом молчит.
 *
 * Свод начислений (`accrualSummary`) отвечает на вопрос «сколько начислено».
 * Руководителю вечером нужен соседний вопрос: «кто из бригад, которым по
 * графику сегодня работать, ничего не сдаёт». Приёмка — единственный факт
 * работы, который продукт знает достоверно, поэтому молчание считается по
 * ней, а не по отметкам присутствия.
 *
 * Функция чистая: день приходит готовой датой, как в остальном домене, и
 * результат воспроизводится на придуманных датах.
 */
import { type Kopecks, kopecks } from "./money.js";

/** Начисление в разрезе объекта. Знак суммы следует за количеством: у сторно он отрицательный. */
export interface CrewAccrual {
  readonly brigadeId: string;
  readonly brigadeName: string;
  readonly projectCode: string;
  readonly amount: Kopecks;
  /** ГГГГ-ММ-ДД. */
  readonly at: string;
  /** Запись — сторно: она вычитает сумму, но не доказывает, что работа шла. */
  readonly reversal: boolean;
}

/** Этап графика, за которым закреплена бригада. */
export interface CrewStage {
  readonly brigadeId: string;
  readonly brigadeName: string;
  readonly projectCode: string;
  readonly stageName: string;
  /** ГГГГ-ММ-ДД, включительно. */
  readonly startsOn: string;
  readonly endsOn: string;
}

/**
 * Состояние бригады на сегодня.
 *
 * - `в графике` — есть идущий этап, и приёмка была не раньше порога назад;
 * - `молчит` — идущий этап есть, а приёмки нет дольше порога или не было вовсе;
 * - `свободна` — идущих этапов нет: молчать ей положено.
 */
export type CrewState = "в графике" | "молчит" | "свободна";

export interface CrewRow {
  readonly brigadeId: string;
  readonly brigadeName: string;
  readonly state: CrewState;
  /** Идущие сегодня этапы: объект и название. */
  readonly runningStages: readonly { readonly projectCode: string; readonly stageName: string }[];
  /** Принятых позиций за окно (сторно не считается). */
  readonly acceptedInWindow: number;
  readonly accruedWeek: Kopecks;
  readonly accruedTotal: Kopecks;
  /** День последней приёмки (не сторно) или `null`, если приёмок не было. */
  readonly lastAcceptedOn: string | null;
  /** Дней с последней приёмки до сегодня; `null`, если приёмок не было. */
  readonly idleDays: number | null;
}

export interface CrewControlOptions {
  /** Сколько дней подряд без приёмки считается молчанием. По умолчанию 3. */
  readonly idleThresholdDays?: number;
  /** Окно «за неделю», дней. По умолчанию 7. */
  readonly windowDays?: number;
}

export const CREW_IDLE_THRESHOLD_DAYS = 3;
export const CREW_WINDOW_DAYS = 7;

const MS_IN_DAY = 86_400_000;

/** Целое число дней между двумя датами `ГГГГ-ММ-ДД`: положительное, если `to` позже. */
function daysBetween(from: string, to: string): number {
  return Math.round(
    (Date.parse(`${to}T00:00:00.000Z`) - Date.parse(`${from}T00:00:00.000Z`)) / MS_IN_DAY,
  );
}

const ORDER: Readonly<Record<CrewState, number>> = { "молчит": 0, "в графике": 1, "свободна": 2 };

/**
 * Строки контроля бригад на `today`.
 *
 * Порядок: сначала молчащие (им нужно действие), внутри состояния — по
 * убыванию суммы за неделю, затем по имени. Бригада без этапов и без
 * начислений в строки не попадает: показывать нечего.
 */
export function crewControl(
  accruals: readonly CrewAccrual[],
  stages: readonly CrewStage[],
  today: string,
  options: CrewControlOptions = {},
): readonly CrewRow[] {
  const threshold = options.idleThresholdDays ?? CREW_IDLE_THRESHOLD_DAYS;
  const windowDays = options.windowDays ?? CREW_WINDOW_DAYS;

  /* Записи «из будущего» (часовой пояс, ручной ввод) в расчёт не входят и
     бригаду в строки не приводят: на сегодня их ещё нет. */
  const dated = accruals.filter((row) => row.at <= today);
  const names = new Map<string, string>();
  for (const row of dated) names.set(row.brigadeId, row.brigadeName);
  for (const row of stages) if (!names.has(row.brigadeId)) names.set(row.brigadeId, row.brigadeName);

  const rows: CrewRow[] = [];
  for (const [brigadeId, brigadeName] of names) {
    const own = dated.filter((row) => row.brigadeId === brigadeId);
    const running = stages
      .filter((stage) => stage.brigadeId === brigadeId && stage.startsOn <= today && today <= stage.endsOn)
      .map(({ projectCode, stageName }) => ({ projectCode, stageName }));

    let total = 0n;
    let week = 0n;
    let accepted = 0;
    let last: string | null = null;
    for (const row of own) {
      total += row.amount;
      const age = daysBetween(row.at, today);
      if (age < windowDays) {
        week += row.amount;
        if (!row.reversal) accepted += 1;
      }
      if (!row.reversal && (last === null || row.at > last)) last = row.at;
    }

    const idleDays = last === null ? null : daysBetween(last, today);
    const state: CrewState = running.length === 0
      ? "свободна"
      : idleDays !== null && idleDays <= threshold ? "в графике" : "молчит";

    rows.push({
      brigadeId, brigadeName, state, runningStages: running,
      acceptedInWindow: accepted,
      accruedWeek: kopecks(week), accruedTotal: kopecks(total),
      lastAcceptedOn: last, idleDays,
    });
  }

  return rows.sort((left, right) =>
    ORDER[left.state] - ORDER[right.state]
    || (right.accruedWeek === left.accruedWeek ? 0 : right.accruedWeek > left.accruedWeek ? 1 : -1)
    || left.brigadeName.localeCompare(right.brigadeName, "ru"));
}
