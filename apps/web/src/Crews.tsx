import { useCallback, useEffect, useState } from "react";
import type { CrewControlView, CrewRowView, CrewStateValue } from "@priyomka/contracts";
import { formatKopecks } from "@priyomka/ui";
import { errorMessage, fetchCrewControl } from "./api.js";
import { DataTable, type Column } from "./DataTable.js";
import { formatDate, plural } from "./status.js";

/**
 * Раздел «Бригады»: контроль работ по бригадам.
 *
 * Вопрос экрана: кто из бригад, которым сегодня по графику работать,
 * ничего не сдаёт. Приёмка — единственный факт работы, который продукт знает
 * достоверно, поэтому молчание считается по ней, а правило живёт в домене
 * (`crewControl`), а не здесь.
 *
 * Экран ничего не распоряжается: отметок присутствия, табелей и звонков в
 * продукте нет. Он показывает, с кого спросить, и ведёт на объект.
 */

const ПИЛЮЛЯ: Record<CrewStateValue, string> = {
  "молчит": "pill pill--danger",
  "в графике": "pill pill--ok",
  "свободна": "pill",
};

const ПОДСКАЗКА: Record<CrewStateValue, string> = {
  "молчит": "Этап идёт, а приёмки нет дольше порога",
  "в графике": "Этап идёт, приёмка свежая",
  "свободна": "Сегодня ни один этап бригады не идёт",
};

/** Сколько назад была последняя приёмка — словами, а не датой: по дате читатель считает в уме. */
function последняяПриёмка(row: CrewRowView): string {
  if (row.lastAcceptedOn === null) return "приёмок не было";
  if (row.idleDays === 0) return "сегодня";
  const дней = row.idleDays ?? 0;
  return `${String(дней)} ${plural(дней, "день", "дня", "дней")} назад`;
}

function StatCard({ label, value, note, tone }: {
  label: string; value: number; note: string; tone?: "warn" | "danger";
}): React.JSX.Element {
  const класс = tone === undefined
    ? "statcard__value"
    : tone === "warn" ? "statcard__value statcard__value--warn" : "statcard__value statcard__value--danger";
  return (
    <div className="statcard">
      <span className="statcard__label">{label}</span>
      <span className={класс}>{value}</span>
      <span className="statcard__note">{note}</span>
    </div>
  );
}

export function Crews({ onOpenProject }: { onOpenProject: (code: string) => void }): React.JSX.Element {
  const [view, setView] = useState<CrewControlView | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => {
    fetchCrewControl()
      .then((next) => { setView(next); setError(null); })
      .catch((cause: unknown) => { setError(errorMessage(cause)); });
  }, []);
  useEffect(load, [load]);

  if (error !== null) {
    return (
      <main className="container stack">
        <div className="empty">
          <p className="empty__title">Контроль бригад недоступен</p>
          <p className="empty__text">{error}</p>
          <button type="button" className="btn btn--secondary" onClick={load}>Повторить</button>
        </div>
      </main>
    );
  }
  if (view === null) {
    return <main className="container stack" aria-busy="true"><span className="skeleton skeleton--row" /></main>;
  }
  if (view.rows.length === 0) {
    return (
      <main className="container stack">
        <div className="panel">
          <div className="empty">
            <p className="empty__title">Бригад в работе пока нет</p>
            <p className="empty__text">
              Здесь появятся бригады, закреплённые за этапами графика или получившие начисление
              за приёмку. Бригаду закрепляют за этапом на вкладке «Работа» объекта.
            </p>
          </div>
        </div>
      </main>
    );
  }

  const молчат = view.rows.filter((row) => row.state === "молчит").length;
  const вГрафике = view.rows.filter((row) => row.state === "в графике").length;
  const свободны = view.rows.filter((row) => row.state === "свободна").length;

  const columns: readonly Column<CrewRowView>[] = [
    {
      key: "name", label: "Бригада", value: (row) => row.brigadeName,
      render: (row) => <span className="t-strong">{row.brigadeName}</span>,
    },
    {
      key: "state", label: "Сегодня", value: (row) => row.state, unsearchable: true,
      render: (row) => <span className={ПИЛЮЛЯ[row.state]} title={ПОДСКАЗКА[row.state]}>{row.state}</span>,
    },
    {
      key: "stages", label: "Идущие этапы",
      value: (row) => row.runningStages.map((stage) => `${stage.projectCode} ${stage.stageName}`).join(", "),
      render: (row) => row.runningStages.length === 0 ? "—" : (
        <span className="crews__stages">
          {row.runningStages.map((stage) => (
            <button
              key={`${stage.projectCode}:${stage.stageName}`}
              type="button"
              className="link-button"
              onClick={() => { onOpenProject(stage.projectCode); }}
            >
              <span className="code-badge">{stage.projectCode}</span> {stage.stageName}
            </button>
          ))}
        </span>
      ),
    },
    {
      key: "last", label: "Последняя приёмка", value: (row) => row.idleDays, unsearchable: true,
      render: последняяПриёмка,
    },
    {
      key: "accepted", label: "Принято за 7 дней", numeric: true, unsearchable: true,
      value: (row) => row.acceptedInWindow,
      render: (row) => <span className="num">{row.acceptedInWindow}</span>,
    },
    {
      key: "week", label: "Начислено за 7 дней", numeric: true, unsearchable: true,
      value: (row) => BigInt(row.accruedWeek),
      render: (row) => <span className="num">{formatKopecks(BigInt(row.accruedWeek))}</span>,
    },
    {
      key: "total", label: "Начислено всего", numeric: true, unsearchable: true,
      value: (row) => BigInt(row.accruedTotal),
      render: (row) => <span className="num">{formatKopecks(BigInt(row.accruedTotal))}</span>,
    },
  ];

  return (
    <main className="container stack stack--loose">
      <section className="statrow">
        <StatCard
          label="Молчат"
          value={молчат}
          note={`этап идёт, приёмки нет дольше ${String(view.idleThresholdDays)} ${plural(view.idleThresholdDays, "дня", "дней", "дней")}`}
          {...(молчат > 0 ? { tone: "danger" as const } : {})}
        />
        <StatCard label="В графике" value={вГрафике} note="этап идёт, приёмка свежая" />
        <StatCard label="Свободны" value={свободны} note="сегодня ни один этап не идёт" />
      </section>

      <DataTable
        rows={view.rows}
        columns={columns}
        rowKey={(row) => row.brigadeId}
        подпись="Бригады: состояние на сегодня, приёмки и начисления"
        title={`Бригады на ${formatDate(view.today)}`}
        searchLabel="Поиск по бригаде и объекту"
        emptyTitle="Ничего не найдено"
        emptyText="По такому запросу бригад нет."
      />
    </main>
  );
}
