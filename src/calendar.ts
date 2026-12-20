export type Kind = "task" | "event" | "memo";
export type Entry = {
  id: string;
  kind: Kind;
  day: string;
  at_time: string | null;
  end_time: string | null;
  title: string;
  detail: string;
  assignee: number | null;
  creator: number;
  done: boolean;
  weekly_until: string | null;
};
export const weekdays = "일월화수목금토";
export const today = () =>
  new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Seoul" }).format(
    new Date(),
  );
export const dateOf = (key: string) => new Date(key + "T12:00:00Z");
export function shift(key: string, n: number) {
  const d = dateOf(key);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
export function dateLabel(key: string) {
  const d = dateOf(key);
  return (
    d.getUTCMonth() +
    1 +
    "월 " +
    d.getUTCDate() +
    "일 (" +
    weekdays[d.getUTCDay()] +
    ")"
  );
}
export function eventTime(e: Entry) {
  if (!e.at_time) return "종일";
  const start = e.at_time.slice(0, 5);
  return e.end_time ? start + "–" + e.end_time.slice(0, 5) : start;
}
export function onDay(e: Entry, key: string) {
  return (
    e.day === key ||
    !!(
      e.weekly_until &&
      e.day < key &&
      e.weekly_until >= key &&
      dateOf(e.day).getUTCDay() === dateOf(key).getUTCDay()
    )
  );
}

function minutes(time: string) {
  const [h, m] = time.split(":").map(Number);
  return h * 60 + m;
}

type Block = {
  entry: Entry;
  start: number;
  end: number | null;
  lane: number;
  count: number;
};

// Lay out connected overlaps together. A start-only marker needs room for one line.
export function layoutDay(entries: Entry[]) {
  const timed = entries
    .filter((e) => e.at_time)
    .map((entry) => ({
      entry,
      start: minutes(entry.at_time!),
      end: entry.end_time ? minutes(entry.end_time) : null,
    }))
    .sort((a, b) => a.start - b.start);
  const blocks: Block[] = [];
  const lanes: number[] = [];
  let group = 0;
  function finish() {
    for (let i = group; i < blocks.length; i++) blocks[i].count = lanes.length;
    group = blocks.length;
    lanes.length = 0;
  }
  for (const item of timed) {
    if (lanes.every((end) => end <= item.start)) finish();
    let lane = lanes.findIndex((end) => end <= item.start);
    if (lane < 0) lane = lanes.length;
    lanes[lane] = Math.max(item.end ?? item.start, item.start + 20);
    blocks.push({ ...item, lane, count: 1 });
  }
  finish();
  return blocks;
}

export function weekGrid(first: string, events: Entry[]) {
  const days = Array.from({ length: 7 }, (_, index) => {
    const date = shift(first, index);
    const items = events.filter((e) => onDay(e, date));
    return {
      date,
      allDay: items.filter((e) => !e.at_time),
      blocks: layoutDay(items),
    };
  });
  const blocks = days.flatMap((day) => day.blocks);
  const earliest = Math.min(...blocks.map((b) => b.start));
  const from = Math.min(8, Math.floor(earliest / 60));
  const until = Math.min(
    24,
    Math.max(21, ...blocks.map((b) => Math.ceil((b.end ?? b.start + 20) / 60))),
  );
  return { days, from, until, earliest };
}
