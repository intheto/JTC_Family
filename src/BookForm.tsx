import { useState, type KeyboardEvent } from "react";
import { Camera, ImagePlus, Search, Check, BookOpen } from "lucide-react";
import { db } from "./db";
import { thumbnail } from "./cover";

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

function ImageInput({
  onFile,
  disabled,
  camera,
  children,
}: {
  onFile: (file: File) => void;
  disabled: boolean;
  camera?: boolean;
  children: string;
}) {
  return (
    <label className="photo">
      {camera ? <Camera size={20} /> : <ImagePlus size={19} />}
      {children}
      <input
        type="file"
        accept="image/*"
        capture={camera ? "environment" : undefined}
        disabled={disabled}
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (file) onFile(file);
        }}
      />
    </label>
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
  const [photo, setPhoto] = useState(true);
  const [book, setBook] = useState(empty);
  const [hint, setHint] = useState("");
  const [working, setWorking] = useState(false);
  const [matches, setMatches] = useState<SearchResponse>();
  const disabled = working || busy;
  function reset(next: boolean) {
    if (photo === next) return;
    setPhoto(next);
    setBook(empty);
    setMatches(undefined);
    setHint("");
    clearError();
  }
  async function pick(file: File) {
    setWorking(true);
    setHint("표지를 준비하고 있어요…");
    clearError();
    try {
      const cover = await thumbnail(file);
      setMatches(undefined);
      if (!photo) {
        setBook({ ...book, cover });
        setHint("");
        return;
      }
      setBook({ ...empty, cover });
      setHint("표지에서 제목을 읽고 있어요. 처음에는 시간이 조금 걸려요.");
      try {
        const { recognizeCover } = await import("./ocr");
        const info = await recognizeCover(file);
        setBook({ ...info, cover });
        setHint(
          info.title
            ? "제목이 맞는지 확인하고, 틀린 글자는 고쳐 주세요."
            : "제목을 읽지 못했어요. 직접 적거나 다시 찍어 주세요.",
        );
      } catch {
        setHint("표지는 준비됐어요. 제목을 직접 적거나 다시 찍어 주세요.");
      }
    } catch {
      setHint("사진을 열지 못했어요. 다른 사진을 골라 주세요.");
    } finally {
      setWorking(false);
    }
  }
  async function search() {
    if (disabled || !book.title.trim() || !parent) return;
    setMatches(undefined);
    clearError();
    setWorking(true);
    setHint("책을 찾고 있어요…");
    try {
      const { data, error } = await db!.functions.invoke<SearchResponse>(
        "book-search",
        {
          body: { title: book.title.trim(), publisher: book.publisher.trim() },
          timeout: 15000,
        },
      );
      if (error || !data) throw Error();
      setMatches(data);
      setHint(
        data.results.length
          ? data.source + "에서 찾은 책을 선택해 주세요."
          : data.source +
              "에서 찾지 못했어요. 제목과 출판사를 직접 입력해 등록할 수 있어요.",
      );
    } catch {
      setHint(
        "책 검색에 연결할 수 없어요. 제목과 출판사를 직접 입력해 등록할 수 있어요.",
      );
    } finally {
      setWorking(false);
    }
  }
  function searchOnEnter(e: KeyboardEvent<HTMLInputElement>) {
    if (!photo && e.key === "Enter" && !e.nativeEvent.isComposing) {
      e.preventDefault();
      void search();
    }
  }
  function change(key: "title" | "publisher", value: string) {
    setBook({ ...book, [key]: value });
    setMatches(undefined);
    setHint("");
    clearError();
  }
  const showFields = !photo || !!book.cover;
  const ready =
    book.title.trim() && (photo ? book.cover : book.publisher.trim());
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (disabled) return;
        if (!photo && !ready) {
          void search();
          return;
        }
        if (!ready) return;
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
      {parent && (
        <div className="filters book-modes">
          <button
            type="button"
            disabled={disabled}
            aria-pressed={photo}
            className={photo ? "selected" : ""}
            onClick={() => reset(true)}
          >
            <Camera size={17} />
            표지 촬영
          </button>
          <button
            type="button"
            disabled={disabled}
            aria-pressed={!photo}
            className={!photo ? "selected" : ""}
            onClick={() => reset(false)}
          >
            <Search size={17} />
            검색 · 직접 입력
          </button>
        </div>
      )}
      {photo && (
        <>
          <p className="tip">
            앞표지만 화면에 가득 담아 주세요. 책장에는 작게 줄인 표지 사진이
            저장돼요.
          </p>
          <div className="cover-inputs">
            <ImageInput camera disabled={disabled} onFile={pick}>
              {book.cover ? "다시 찍기" : "표지 찍기"}
            </ImageInput>
            <ImageInput disabled={disabled} onFile={pick}>
              사진 선택
            </ImageInput>
          </div>
        </>
      )}
      {showFields && (
        <div className="book-fields">
          <Cover {...book} />
          <div>
            <label>
              책 제목
              <input
                required
                maxLength={120}
                disabled={disabled}
                value={book.title}
                placeholder={
                  photo ? "책 제목을 적어 주세요" : "제목으로 검색하세요"
                }
                onKeyDown={searchOnEnter}
                onChange={(e) => change("title", e.target.value)}
              />
            </label>
            <label>
              출판사 {photo && <small>(선택)</small>}
              <input
                maxLength={100}
                disabled={disabled}
                value={book.publisher}
                placeholder={
                  photo ? "알고 있다면 적어 주세요" : "검색할 때는 생략 가능"
                }
                onKeyDown={searchOnEnter}
                onChange={(e) => change("publisher", e.target.value)}
              />
            </label>
          </div>
        </div>
      )}
      {!photo && (
        <div className="cover-inputs">
          <button
            className="action"
            type="button"
            disabled={disabled || !book.title.trim()}
            onClick={search}
          >
            <Search size={17} />
            도서 검색
          </button>
          <ImageInput disabled={disabled} onFile={pick}>
            {book.cover ? "표지 변경" : "표지 선택"}
          </ImageInput>
        </div>
      )}
      {hint && (
        <p className="tip" role="status">
          {hint}
        </p>
      )}
      {matches && matches.results.length > 0 && (
        <div className="book-results">
          {matches.results.map((result, i) => (
            <button
              type="button"
              key={i}
              className="book"
              disabled={disabled}
              onClick={() => {
                setBook(result);
                setMatches(undefined);
                setHint(
                  result.publisher
                    ? "선택한 책의 정보를 확인해 주세요."
                    : "이 책의 출판사를 입력해 주세요.",
                );
              }}
            >
              <Cover {...result} />
              <span className="grow">
                <strong>{result.title}</strong>
                <small>{result.publisher || "출판사 미상"}</small>
              </span>
              <Check size={18} />
            </button>
          ))}
        </div>
      )}
      {!photo && !book.cover && !matches?.results.length && (
        <p className="tip">표지가 없으면 제목과 출판사로 표지를 만들어요.</p>
      )}
      {parent && (
        <fieldset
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
      <button className="primary wide" disabled={disabled || !ready}>
        {busy ? "등록 중…" : "책장에 등록"}
      </button>
    </form>
  );
}
