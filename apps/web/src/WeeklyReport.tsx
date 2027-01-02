import { useCallback, useEffect, useState } from "react";
import type { AcceptanceView, PhotoReport, WorkStage } from "@priyomka/contracts";
import {
  kopecks, milliunits, planFact, weekRange, weeklyOutput,
  type PlanFactState,
} from "@priyomka/domain";
import { formatKopecks, formatPercent } from "@priyomka/ui";
import {
  acceptancePhotoUrl, errorMessage, fetchAcceptance, fetchReport, fetchStages,
} from "./api.js";
import { formatDate, plural } from "./status.js";
import { имяЛиста, печать } from "./print.js";

/**
 * Недельный отчёт по объекту: одна страница, которую руководитель отдаёт
 * заказчику или показывает на планёрке.
 *
 * Вопрос экрана: что сделано за неделю и где объект отстаёт от графика.
 * Новых данных отчёт не заводит и своего запроса к серверу не имеет: он
 * собран из трёх уже существующих — этапов, приёмки и фотоотчёта, — каждый
 * из которых сервер отдаёт роли в её составе. Поэтому отчёт не может показать
 * роли больше, чем она уже видит: у заказчика нет приёмки, и сумма выработки
 * ему не показывается вовсе, а не прячется.
 *
 * Файл собирает браузер печатью (`print.ts`, решение от 18.09.2026): система
 * его не хранит. В имени файла — объект и период.
 */

const ПИЛЮЛЯ: Record<PlanFactState, string> = {
  "отстаёт": "pill pill--danger",
  "опережает": "pill pill--ok",
  "по плану": "pill pill--ok",
  "закончен": "pill pill--ok",
  "не начат": "pill",
  "нет факта": "pill",
};

/** Отклонение факта от плана со знаком: минус — отставание. */
const отклонение = (gap: number | null): string => {
  if (gap === null) return "—";
  if (gap === 0) return "0 %";
  return `${gap < 0 ? "−" : "+"}${formatPercent(BigInt(Math.abs(gap)))}`;
};

const ФОТО_НА_ЛИСТЕ = 8;

function Metric({ label, value, note, tone }: {
  label: string; value: string; note: string; tone?: "danger";
}): React.JSX.Element {
  return (
    <div className="statcard">
      <span className="statcard__label">{label}</span>
      <span className={tone === "danger" ? "statcard__value statcard__value--danger" : "statcard__value"}>{value}</span>
      <span className="statcard__note">{note}</span>
    </div>
  );
}

export function WeeklyReport({ code, address, today, role, trancheRemainder }: {
  code: string;
  address: string;
  today: string;
  role: string;
  /** Остаток текущего транша в том виде, в каком его отдал сервер этой роли. */
  trancheRemainder?: string | null | undefined;
}): React.JSX.Element {
  const [data, setData] = useState<{
    stages: WorkStage[]; report: PhotoReport; acceptance: AcceptanceView | null;
  } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => {
    /* Приёмка закрыта заказчику ролью: без неё отчёт считает работы, но не
       деньги. Её отказ не роняет отчёт — иначе заказчик не открыл бы его. */
    const приёмка: Promise<AcceptanceView | null> = role === "CLIENT"
      ? Promise.resolve(null)
      : fetchAcceptance(code);
    Promise.all([fetchStages(code), fetchReport(code), приёмка])
      .then(([stages, report, acceptance]) => { setData({ stages, report, acceptance }); setError(null); })
      .catch((cause: unknown) => { setError(errorMessage(cause)); });
  }, [code, role]);
  useEffect(load, [load]);

  if (error !== null) {
    return (
      <div className="empty">
        <p className="empty__title">Отчёт недоступен</p>
        <p className="empty__text">{error}</p>
        <button type="button" className="btn btn--secondary" onClick={load}>Повторить</button>
      </div>
    );
  }
  if (data === null) {
    return <div className="stack" aria-busy="true"><span className="skeleton skeleton--row" /></div>;
  }

  const период = weekRange(today);
  const подпись = `${formatDate(период.from)} — ${formatDate(период.to)}`;

  const цены = new Map<string, string>();
  for (const section of data.acceptance?.sections ?? []) {
    for (const position of section.positions) цены.set(`${section.name}\u0000${position.name}`, position.unitPrice);
  }
  const выработка = weeklyOutput(
    data.report.days.flatMap((day) => day.batches).map((batch) => ({
      at: batch.at,
      sectionName: batch.sectionName,
      lines: batch.lines.map((line) => ({
        positionName: line.positionName, qty: milliunits(BigInt(line.qty)), reversed: line.reversed,
      })),
    })),
    период,
    (section, position) => {
      const цена = цены.get(`${section}\u0000${position}`);
      return цена === undefined ? null : kopecks(BigInt(цена));
    },
  );
  const сДенегами = data.acceptance !== null;

  const этапы = [...data.stages]
    .sort((left, right) => left.order - right.order)
    .map((stage) => ({ stage, row: planFact(stage, today) }));
  const отстают = этапы.filter(({ row }) => row.state === "отстаёт");

  const снимки = data.report.days
    .filter((day) => day.day >= период.from && day.day <= период.to)
    .flatMap((day) => day.batches.flatMap((batch) => batch.photos.map((id) => ({ id, подпись: batch.sectionName }))));

  const напечатать = (): void => {
    печать(имяЛиста("Отчёт за неделю", code, `${period(период.from)}–${period(период.to)}`));
  };

  return (
    <div className="weekly stack stack--loose">
      <div className="weekly__head">
        <div>
          <h2 className="t-h2">Отчёт за неделю · {code}</h2>
          <p className="t-sm t-muted">{address} · {подпись}</p>
        </div>
        <button type="button" className="btn btn--secondary weekly-screen" onClick={напечатать}>
          Печать / сохранить в PDF
        </button>
      </div>

      <section className="statrow">
        <Metric
          label="Принято за неделю"
          value={`${String(выработка.positions)} ${plural(выработка.positions, "позиция", "позиции", "позиций")}`}
          note={сДенегами ? `на ${formatKopecks(выработка.total)} по цене заказчика` : "суммы этой роли не показываются"}
        />
        <Metric
          label="Отстают от графика"
          value={String(отстают.length)}
          note={отстают.length === 0 ? "все идущие этапы в допуске" : отстают.map(({ stage }) => stage.name).join(", ")}
          {...(отстают.length > 0 ? { tone: "danger" as const } : {})}
        />
        <Metric
          label="Снимков за неделю"
          value={String(снимки.length)}
          note={снимки.length === 0 ? "приёмок со снимками не было" : "из фотоотчёта объекта"}
        />
        {trancheRemainder !== undefined && trancheRemainder !== null && (
          <Metric label="Остаток транша" value={formatKopecks(BigInt(trancheRemainder))} note="текущего, на сегодня" />
        )}
      </section>

      <section className="stack">
        <h3 className="t-h3">План и факт по этапам</h3>
        {этапы.length === 0 ? (
          <p className="t-sm t-muted">График не заведён: сравнивать не с чем. Этапы заводятся на вкладке «Работа».</p>
        ) : (
          <div className="table-scroll">
            <table className="estimate weekly__table">
              <caption className="visually-hidden">План и факт по этапам на {formatDate(today)}</caption>
              <thead>
                <tr>
                  <th scope="col">Этап</th>
                  <th scope="col">Срок</th>
                  <th scope="col" className="num">План</th>
                  <th scope="col" className="num">Факт</th>
                  <th scope="col" className="num">Отклонение</th>
                  <th scope="col">Состояние</th>
                </tr>
              </thead>
              <tbody>
                {этапы.map(({ stage, row }) => (
                  <tr key={stage.id}>
                    <td>{stage.name}</td>
                    <td className="t-sm">{formatDate(stage.startsOn)} — {formatDate(stage.endsOn)}</td>
                    <td className="num">{formatPercent(BigInt(row.planned))}</td>
                    <td className="num">{row.actual === null ? "—" : formatPercent(BigInt(row.actual))}</td>
                    <td className="num">{отклонение(row.gap)}</td>
                    <td><span className={ПИЛЮЛЯ[row.state]}>{row.state}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <p className="t-sm t-muted">
          План — доля прошедших дней срока этапа, факт — доля принятого в итоге раздела сметы.
          Отставанием считается разрыв больше десяти процентных пунктов.
        </p>
      </section>

      <section className="stack">
        <h3 className="t-h3">Принято по разделам</h3>
        {выработка.sections.length === 0 ? (
          <p className="t-sm t-muted">За эту неделю приёмок не было.</p>
        ) : (
          <div className="table-scroll">
            <table className="estimate weekly__table">
              <caption className="visually-hidden">Принятое за неделю по разделам сметы</caption>
              <thead>
                <tr>
                  <th scope="col">Раздел</th>
                  <th scope="col" className="num">Позиций</th>
                  {сДенегами && <th scope="col" className="num">Сумма</th>}
                </tr>
              </thead>
              <tbody>
                {выработка.sections.map((section) => (
                  <tr key={section.sectionName}>
                    <td>{section.sectionName}</td>
                    <td className="num">{section.positions}</td>
                    {сДенегами && <td className="num">{formatKopecks(section.total)}</td>}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {снимки.length > 0 && (
        <section className="stack">
          <h3 className="t-h3">Фотоотчёт недели</h3>
          <ul className="weekly__photos">
            {снимки.slice(0, ФОТО_НА_ЛИСТЕ).map((снимок) => (
              <li key={снимок.id}>
                <img src={acceptancePhotoUrl(code, снимок.id)} alt={`Снимок: ${снимок.подпись}`} loading="lazy" />
              </li>
            ))}
          </ul>
          {снимки.length > ФОТО_НА_ЛИСТЕ && (
            <p className="t-sm t-muted">
              Показано {ФОТО_НА_ЛИСТЕ} из {снимки.length}. Остальные — на вкладке «Отчёт».
            </p>
          )}
        </section>
      )}
    </div>
  );
}

/** День в имени файла: ДД.ММ — короткая запись без года, год идёт в заголовке листа. */
function period(day: string): string {
  return `${day.slice(8, 10)}.${day.slice(5, 7)}`;
}
