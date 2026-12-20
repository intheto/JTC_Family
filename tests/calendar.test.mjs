import assert from "node:assert/strict";
import test from "node:test";
import { layoutDay, weekGrid, eventTime } from "../src/calendar.ts";

const event = (at_time, end_time, day = "2026-12-28") => ({
  day,
  at_time,
  end_time,
});
test("simultaneous and chained events share a group, adjacent events reset the width", () => {
  const blocks = layoutDay([
    event("09:30", "10:30"),
    event("09:00", "10:00"),
    event("10:00", "11:00"),
    event("11:00", "12:00"),
  ]);
  assert.deepEqual(
    blocks.map((b) => [b.lane, b.count]),
    [
      [0, 2],
      [1, 2],
      [0, 2],
      [0, 1],
    ],
  );
  assert.equal(blocks[1].start, 570);
  assert.equal(blocks[1].end, 630);
});
test("same start time gets three independent lanes", () => {
  const blocks = layoutDay([
    event("17:30", "18:50"),
    event("17:30", "19:00"),
    event("17:30", "18:00"),
  ]);
  assert.deepEqual(
    blocks.map((b) => b.lane),
    [0, 1, 2],
  );
  assert.ok(blocks.every((b) => b.count === 3));
});
test("weekly repeats across the year boundary stop on the inclusive end day", () => {
  const recurring = { ...event("06:30", "08:00"), weekly_until: "2027-01-04" };
  const grid = weekGrid("2027-01-03", [
    recurring,
    event("22:20", "23:10", "2027-01-09"),
  ]);
  assert.equal(grid.from, 6);
  assert.equal(grid.until, 24);
  assert.equal(grid.days[1].blocks[0].entry, recurring);
  assert.equal(grid.days[6].blocks.length, 1);
  assert.equal(weekGrid("2027-01-10", [recurring]).days[1].blocks.length, 0);
});
test("all-day and start-only entries never get an invented end time", () => {
  const day = weekGrid("2026-12-27", [event(null, null), event("12:45", null)])
    .days[1];
  assert.equal(day.allDay.length, 1);
  assert.equal(day.blocks.length, 1);
  assert.equal(day.blocks[0].end, null);
  assert.equal(eventTime(day.blocks[0].entry), "12:45");
});
