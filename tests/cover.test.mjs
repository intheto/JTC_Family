import assert from "node:assert/strict";
import test from "node:test";
import { readCover } from "../src/cover.ts";

function line(text, y, height, score = 0.95) {
  return {
    text,
    score,
    poly: [
      [20, y],
      [300, y],
      [300, y + height],
      [20, y + height],
    ],
  };
}

test("cover title keeps large lines in order and separates publisher and author", () => {
  assert.deepEqual(
    readCover([
      line("첫 번째 이야기", 190, 64),
      line("가족 출판사", 670, 22),
      line("어린이를 위한", 30, 22),
      line("하늘 여행", 100, 70),
      line("홍길동 지음", 280, 26),
    ]),
    { title: "하늘 여행 첫 번째 이야기", publisher: "가족 출판사" },
  );
});
test("cover recognition allows correction when OCR finds no title", () => {
  assert.deepEqual(readCover([]), { title: "", publisher: "" });
  assert.deepEqual(readCover([line("우리북스", 490, 32)]), {
    title: "",
    publisher: "우리북스",
  });
});
test("title respects the registration limit and retains volume numbers", () => {
  assert.equal(
    readCover([line("행복한 하루 2", 50, 90)]).title,
    "행복한 하루 2",
  );
  assert.equal(readCover([line("가".repeat(160), 50, 90)]).title.length, 120);
});
