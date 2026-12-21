import { useState } from "react";
import { Search, Pencil, ChevronRight, BookOpen } from "lucide-react";
import { db } from "./db";

export type BookDetails = {
  title: string;
  publisher: string;
  cover: string | null;
};
type SearchResponse = { source: string; results: BookDetails[] };
const empty: BookDetails = { title: "", publisher: "", cover: null };

export function Cover({ title, publisher, cover }: BookDetails) {
  const [broken, setBroken] = useState<string>();
  const tone =
    Array.from(title).reduce((sum, c) => sum + c.charCodeAt(0), 0) % 4;
  return (
    <span className={"jacket tone-" + tone} aria-hidden="true">
      {cover && broken !== cover ? (
        <img
          loading="lazy"
          src={cover}
          referrerPolicy="no-referrer"
          alt=""
          onError={() => setBroken(cover)}
        />
      ) : (
        <span className="printed">
          <BookOpen size={18} />
          <b>{title || "나의 책"}</b>
          <span>{publisher}</span>
        </span>
      )}
    </span>
  );
}

export default function BookForm({
  slot,
  child,
  names,
  busy,
  onSave,
  clearError,
}: {
  slot: number;
  child: number;
  names: string[];
  busy: boolean;
  onSave: (book: BookDetails, children: number[]) => void;
  clearError: () => void;
}) {
  const parent = slot < 2;
  const [manual, setManual] = useState(false);
  const [title, setTitle] = useState("");
  const [publisher, setPublisher] = useState("");
  const [selection, setSelection] = useState<BookDetails>();
  const [hint, setHint] = useState("");
  const [working, setWorking] = useState(false);
  const [matches, setMatches] = useState<SearchResponse>();
  const disabled = working || busy;
  const registering = manual || !!selection;
  const book = selection ?? {
    title: title.trim(),
    publisher: publisher.trim(),
    cover: null,
  };

  function clearResults() {
    setMatches(undefined);
    setHint("");
    clearError();
  }
  function switchMode(next: boolean) {
    if (manual === next) return;
    if (selection) {
      setTitle(selection.title);
      setPublisher(selection.publisher);
      setSelection(undefined);
    }
    setManual(next);
    clearResults();
  }
  async function search() {
    clearResults();
    setWorking(true);
    setHint("책을 찾고 있어요…");
    try {
      const { data, error } = await db!.functions.invoke<SearchResponse>(
        "book-search",
        {
          body: { title: title.trim(), publisher: publisher.trim() },
          timeout: 15000,
        },
      );
      if (error || !data) throw Error();
      setMatches(data);
      setHint(
        data.results.length
          ? data.source + "에서 찾은 책을 선택해 주세요."
          : "찾는 책이 없어요. 검색어를 바꾸거나 직접 입력해 주세요.",
      );
    } catch {
      setHint("검색에 연결할 수 없어요. 직접 입력으로도 등록할 수 있어요.");
    } finally {
      setWorking(false);
    }
  }
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (disabled || !book.title) return;
        if (!registering) return void search();
        if (manual && !book.publisher) return;
        const readers = parent
          ? new FormData(e.currentTarget).getAll("child").map(Number)
          : [slot];
        if (!readers.length) {
          setHint("책을 읽을 자녀를 한 명 이상 선택해 주세요.");
          return;
        }
        onSave(
          {
            ...book,
            title: book.title.trim(),
            publisher: book.publisher.trim(),
          },
          readers,
        );
      }}
    >
      <div className="filters book-modes">
        <button
          type="button"
          disabled={disabled}
          aria-pressed={!manual}
          className={!manual ? "selected" : ""}
          onClick={() => switchMode(false)}
        >
          <Search size={17} />
          도서 검색
        </button>
        <button
          type="button"
          disabled={disabled}
          aria-pressed={manual}
          className={manual ? "selected" : ""}
          onClick={() => switchMode(true)}
        >
          <Pencil size={17} />
          직접 입력
        </button>
      </div>
      {selection ? (
        <>
          <div className="line book-detail">
            <Cover {...selection} />
            <div>
              <h3 className="booktitle">{selection.title}</h3>
              {selection.publisher && <small>{selection.publisher}</small>}
            </div>
          </div>
          <button
            type="button"
            className="sub"
            disabled={busy}
            onClick={() => {
              setSelection(undefined);
              setHint("다른 책을 선택해 주세요.");
              clearError();
            }}
          >
            검색 결과로 돌아가기
          </button>
        </>
      ) : (
        <div className={manual ? "book-fields" : ""}>
          {manual && <Cover {...book} />}
          <div>
            <label>
              책 제목
              <input
                required
                maxLength={120}
                disabled={disabled}
                value={title}
                placeholder={
                  manual
                    ? "책 제목을 입력하세요"
                    : "찾고 싶은 책 제목을 입력하세요"
                }
                onChange={(e) => {
                  setTitle(e.target.value);
                  clearResults();
                }}
              />
            </label>
            <label>
              출판사 {!manual && <small>(선택)</small>}
              <input
                required={manual}
                maxLength={100}
                disabled={disabled}
                value={publisher}
                placeholder={
                  manual
                    ? "출판사를 입력하세요"
                    : "출판사로 검색 범위를 좁힐 수 있어요"
                }
                onChange={(e) => {
                  setPublisher(e.target.value);
                  clearResults();
                }}
              />
            </label>
          </div>
        </div>
      )}
      {!registering && (
        <button className="primary wide" disabled={disabled || !title.trim()}>
          <Search size={17} />
          {working ? "검색 중…" : "검색하기"}
        </button>
      )}
      {hint && (
        <p className="tip" role="status">
          {hint}
        </p>
      )}
      {!registering && matches && matches.results.length > 0 && (
        <div className="book-results">
          {matches.results.map((result, i) => (
            <button
              type="button"
              key={i}
              className="book"
              disabled={disabled}
              onClick={() => {
                setSelection(result);
                setHint("");
                clearError();
              }}
            >
              <Cover {...result} />
              <span className="grow">
                <strong>{result.title}</strong>
                <small>{result.publisher || "출판사 미상"}</small>
              </span>
              <ChevronRight size={18} />
            </button>
          ))}
        </div>
      )}
      {manual && <p className="tip">제목과 출판사로 표지를 만들어요.</p>}
      {parent && (
        <fieldset
          hidden={!registering}
          className="book-readers"
          disabled={busy}
          onChange={() => {
            clearError();
            if (!working) setHint("");
          }}
        >
          <legend>
            책을 읽을 자녀 <small>여러 명 선택 가능</small>
          </legend>
          <div>
            {names.slice(2).map((name, i) => (
              <label key={i} className={"line t" + (i + 2)}>
                <input
                  type="checkbox"
                  name="child"
                  value={i + 2}
                  defaultChecked={child === i + 2}
                />
                {name}
              </label>
            ))}
          </div>
        </fieldset>
      )}
      {registering && (
        <button
          className="primary wide"
          disabled={disabled || !book.title || (manual && !book.publisher)}
        >
          {busy ? "등록 중…" : "책장에 등록"}
        </button>
      )}
    </form>
  );
}
