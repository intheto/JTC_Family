import { useLayoutEffect, useRef } from "react";
import {
  type Entry,
  dateLabel,
  eventTime,
  today,
  weekdays,
  weekGrid,
} from "./calendar";
import "./Timetable.css";

type Props = {
  first: string;
  selected: string;
  events: Entry[];
  names: string[];
  childrenShown: number[];
  onSelect: (day: string) => void;
  onInspect: (day: string, id: string) => void;
};

export default function Timetable({
  first,
  selected,
  events,
  names,
  childrenShown,
  onSelect,
  onInspect,
}: Props) {
  const { days, from, until, earliest } = weekGrid(first, events);
  const scroller = useRef<HTMLDivElement>(null);
  const hasAllDay = days.some((day) => day.allDay.length);
  const hourCount = until - from;
  const owner = (e: Entry) =>
    e.assignee === null ? "가족 모두" : names[e.assignee];
  const label = (e: Entry, date: string) =>
    [dateLabel(date), eventTime(e), owner(e), e.title].join(" · ");
  const widths = days.map((day) =>
    Math.max(108, ...day.blocks.map((b) => b.count * 92)),
  );
  const gridTemplateColumns =
    "50px " + widths.map((w) => "minmax(" + w + "px,1fr)").join(" ");
  const gridStyle = {
    gridTemplateColumns,
    minWidth: widths.reduce((total, w) => total + w, 50),
  };
  useLayoutEffect(() => {
    const box = scroller.current!;
    const target = box.querySelector<HTMLElement>("[aria-pressed=true]");
    if (target)
      box.scrollLeft =
        target.offsetLeft + target.offsetWidth / 2 - box.clientWidth / 2 - 25;
  }, [first, selected, gridTemplateColumns]);
  useLayoutEffect(() => {
    const box = scroller.current!;
    box.scrollTop =
      !hasAllDay && Number.isFinite(earliest)
        ? Math.max(0, earliest - from * 60 - 60)
        : 0;
  }, [first, earliest, from, hasAllDay]);

  return (
    <>
      <div className="timetable-key">
        {childrenShown.map((slot) => (
          <span className={"t" + slot} key={slot}>
            {names[slot]}
          </span>
        ))}
        <span className="tnull">가족 모두</span>
      </div>
      <div
        ref={scroller}
        className="timetable"
        role="region"
        aria-label="주간 시간표"
        tabIndex={0}
      >
        <div className="tt-header" style={gridStyle}>
          <div className="tt-axis">시간</div>
          {days.map(({ date }, i) => (
            <button
              key={date}
              aria-label={dateLabel(date)}
              aria-current={date === today() ? "date" : undefined}
              aria-pressed={date === selected}
              onClick={() => onSelect(date)}
            >
              {weekdays[i]} <b>{Number(date.slice(8))}</b>
            </button>
          ))}
        </div>
        {hasAllDay && (
          <div className="tt-all" style={gridStyle}>
            <div className="tt-axis">종일</div>
            {days.map(({ date, allDay }) => (
              <div key={date}>
                {allDay.map((e) => (
                  <button
                    key={e.id}
                    className={"tt-event t" + e.assignee}
                    aria-label={label(e, date)}
                    title={label(e, date)}
                    onClick={() => onInspect(date, e.id)}
                  >
                    <strong>{e.title}</strong>
                    <span>{owner(e)}</span>
                  </button>
                ))}
              </div>
            ))}
          </div>
        )}
        <div
          className="tt-body"
          style={{ ...gridStyle, height: hourCount * 60 }}
        >
          <div className="tt-axis">
            {Array.from({ length: hourCount }, (_, i) => (
              <div key={i}>{String(from + i).padStart(2, "0")}:00</div>
            ))}
          </div>
          {days.map(({ date, blocks }) => (
            <div
              key={date}
              className={"tt-day" + (date === selected ? " chosen" : "")}
            >
              {blocks.map(({ entry: e, start, end, lane, count }) => {
                const duration = end === null ? 0 : end - start;
                return (
                  <button
                    key={e.id}
                    className={
                      "tt-event t" +
                      e.assignee +
                      (end === null ? " marker" : "") +
                      (duration < 43 ? " short" : "")
                    }
                    style={{
                      top: start - from * 60,
                      height: Math.max(20, duration),
                      left: "calc(" + (lane * 100) / count + "% + 2px)",
                      width: "calc(" + 100 / count + "% - 4px)",
                    }}
                    title={label(e, date)}
                    aria-label={label(e, date)}
                    onClick={() => onInspect(date, e.id)}
                  >
                    {duration < 20 && end !== null && (
                      <i style={{ height: duration }} />
                    )}
                    <strong>{e.title}</strong>
                    {duration >= 43 && <span>{eventTime(e)}</span>}
                    {duration >= 60 && <span>{owner(e)}</span>}
                  </button>
                );
              })}
            </div>
          ))}
        </div>
      </div>
      <p className="tt-note">
        일정을 누르면 자세히 볼 수 있어요.
        {days.some((d) => d.blocks.some((b) => b.end === null)) &&
          " 점선은 시작 시간만 정한 일정이에요."}
      </p>
    </>
  );
}
