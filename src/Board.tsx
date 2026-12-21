import {
  useCallback,
  useEffect,
  useState,
  useRef,
  type FormEvent,
  type ReactNode,
} from "react";
import {
  BookOpen,
  CalendarDays,
  ClipboardCheck,
  MessagesSquare,
  Wallet,
  LogOut,
  ChevronLeft,
  ChevronRight,
  Plus,
  Check,
  Camera,
  X,
  Settings2,
  Coins,
  Gamepad2,
  Banknote,
  CalendarRange,
  RefreshCw,
} from "lucide-react";
import { db, type Profile, roles } from "./db";
import "./board.css";
import {
  type Entry,
  type Kind,
  shift,
  today,
  dateOf,
  dateLabel,
  eventTime,
  onDay,
  weekdays,
} from "./calendar";
import BookForm, { Cover } from "./BookForm";
import Timetable from "./Timetable";
const views = ["시간표", "월간"] as const;
const client = db!;
type Book = {
  publisher: string;
  has_cover: boolean;
  id: string;
  title: string;
  child: number;
  finished: boolean;
  report: string;
  coins: number | null;
  approved_by: number | null;
  approved_at: string | null;
};
type Order = {
  id: string;
  child: number;
  cost: number;
  amount: number;
  item: "game" | "cash";
  state: "pending" | "paid" | "declined";
  created_at: string;
  decided_at: string | null;
};
type Rates = {
  earn: number;
  game_cost: number;
  cash_cost: number;
  minutes: number;
  won: number;
};
type DialogState =
  | { kind: Kind; entry?: Entry }
  | { kind: "book" | "rates" }
  | { kind: "read"; id: string };
const tabs = ["일정", "할 일", "독서", "가족 소식", "JTC 지갑"];
const icons = [CalendarDays, ClipboardCheck, BookOpen, MessagesSquare, Wallet];
const labels = { event: "일정", task: "할 일", memo: "가족 소식" };
function Empty({ children }: { children: ReactNode }) {
  return <div className="empty">{children}</div>;
}
function Modal({
  title,
  children,
  close,
}: {
  title: string;
  children: ReactNode;
  close: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    ref.current?.showModal();
  }, []);
  return (
    <dialog
      ref={ref}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
    >
      <header>
        <h2>{title}</h2>
        <button type="button" aria-label="닫기" onClick={close}>
          <X />
        </button>
      </header>
      {children}
    </dialog>
  );
}
function Report({
  submit,
  busy,
}: {
  submit: (s: string) => void;
  busy: boolean;
}) {
  const [text, setText] = useState(""),
    [working, setWorking] = useState(false),
    [hint, hintSet] = useState("");
  async function photo(file: File) {
    setWorking(true);
    hintSet(
      "이 기기에서 글자를 읽고 있어요. 처음에는 모델을 내려받아 시간이 걸릴 수 있어요.",
    );
    try {
      const { recognize } = await import("./ocr");
      const result = await recognize(file);
      if (!result) throw Error();
      setText((old) => [old, result].filter(Boolean).join("\n"));
      hintSet(
        "잘못 읽은 글자가 있다면 고쳐 주세요. 다음 사진을 추가할 수도 있어요.",
      );
    } catch {
      hintSet(
        "글자를 읽지 못했어요. 밝은 곳에서 글자만 크게 다시 찍거나 직접 입력해 주세요.",
      );
    } finally {
      setWorking(false);
    }
  }
  return (
    <>
      <p className="tip">공책 사진은 이 기기에서만 읽고 글만 저장해요.</p>
      <label className="photo">
        <Camera size={22} />
        {working ? "인식 중…" : "공책 사진 찍기 또는 선택"}
        <input
          disabled={working}
          type="file"
          accept="image/*"
          onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = "";
            if (f) void photo(f);
          }}
        />
      </label>
      <p className="tip" role="status">
        {hint}
      </p>
      <label>
        나의 감상문
        <textarea
          rows={7}
          value={text}
          disabled={working}
          onChange={(e) => setText(e.target.value)}
          maxLength={5000}
          placeholder="사진에서 읽은 글을 여기에 보여줄게요."
        />
      </label>
      <div className="row">
        <small>{text.length} / 5000</small>
        <button
          onClick={() => {
            setText("");
            hintSet("");
          }}
          disabled={working}
        >
          내용 비우기
        </button>
      </div>
      <button
        className="primary wide"
        disabled={working || busy || !text.trim() || text.length > 5000}
        onClick={() => submit(text.trim())}
      >
        부모님께 제출하기
      </button>
    </>
  );
}
export default function Board({ me: { slot, names } }: { me: Profile }) {
  const parent = slot < 2;
  const [tab, go] = useState(0),
    [child, choose] = useState(parent ? -1 : slot);
  const [day, setDay] = useState(today),
    [view, setView] = useState<(typeof views)[number]>(views[0]);
  const month = view === "월간";
  const [detailId, inspect] = useState<string>();
  const [entries, setEntries] = useState<Entry[]>([]),
    [books, setBooks] = useState<Book[]>([]),
    [orders, setOrders] = useState<Order[]>([]);
  const [rates, setRates] = useState<Rates>();
  const [modal, show] = useState<DialogState>();
  const [error, warn] = useState(""),
    [busy, lock] = useState(false);
  const [repeat, setRepeat] = useState(false);
  const version = useRef(0);
  // Covers are immutable. Avoid downloading the whole shelf on every realtime refresh.
  const [covers, setCovers] = useState<Record<string, string>>({});
  useEffect(() => {
    const missing = books
      .filter((b) => b.has_cover && !covers[b.id])
      .map((b) => b.id);
    if (!missing.length) return;
    let cancelled = false;
    async function fetchCovers() {
      const next: Record<string, string> = {};
      while (missing.length && !cancelled) {
        const { data } = await client
          .from("books")
          .select("id,cover")
          .in("id", missing.splice(0, 24));
        if (!data) break;
        for (const row of data) if (row.cover) next[row.id] = row.cover;
      }
      if (!cancelled && Object.keys(next).length)
        setCovers((old) => ({ ...old, ...next }));
    }
    void fetchCovers();
    return () => {
      cancelled = true;
    };
  }, [books, covers]);
  function jacket(b: Book) {
    return (
      <Cover
        title={b.title}
        publisher={b.publisher}
        cover={covers[b.id] ?? null}
      />
    );
  }
  const load = useCallback(async () => {
    const run = ++version.current;
    const [e, bookRows, o, r] = await Promise.all([
      client
        .from("entries")
        .select("*")
        .order("created_at", { ascending: false }),
      client
        .from("books")
        .select(
          "id,title,publisher,has_cover,child,finished,report,coins,approved_by,approved_at",
        )
        .order("created_at", { ascending: false }),
      client
        .from("exchanges")
        .select("*")
        .order("created_at", { ascending: false }),
      client.from("rates").select("*"),
    ]);
    // During a rolling upgrade, an older database can still serve the family board.
    const b =
      bookRows.error?.code === "42703"
        ? await client
            .from("books")
            .select("*")
            .order("created_at", { ascending: false })
        : bookRows;
    if (version.current !== run) return;
    if (!e.data || !b.data || !o.data || !r.data?.length) {
      warn("데이터를 불러오지 못했어요. 새로고침해 주세요.");
      return;
    }
    setEntries(e.data as Entry[]);
    setBooks(b.data as Book[]);
    setOrders(o.data as Order[]);
    setRates(r.data[0] as Rates);
  }, []);
  useEffect(() => {
    void load();
    const channel = client
      .channel("board")
      .on(
        "postgres_changes",
        { event: "*", schema: "public" },
        () => void load(),
      )
      .subscribe();
    const refresh = () => {
      if (!document.hidden) void load();
    };
    const timer = setInterval(refresh, 30000);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
      void client.removeChannel(channel);
    };
  }, [load]);
  async function save(
    query: PromiseLike<{ error: { message: string } | null; data: unknown }>,
  ) {
    if (busy) return;
    lock(true);
    warn("");
    try {
      const { error, data } = await query;
      if (error || !data || (Array.isArray(data) && !data.length))
        warn(
          error?.message.includes("Not enough")
            ? "사용 가능한 코인이 부족해요."
            : error?.message.includes("column") && modal?.kind === "book"
              ? "책장 업데이트가 필요해요. 관리자에게 알려 주세요."
              : "이미 변경됐거나 처리할 수 없어요. 최신 내용을 확인해 주세요.",
        );
      else show(undefined);
      await load();
    } catch {
      warn("연결을 확인하고 다시 시도해 주세요.");
    } finally {
      lock(false);
    }
  }
  function open(kind: Kind, entry?: Entry) {
    setRepeat(!!entry?.weekly_until);
    show({ kind, entry });
  }
  const editing = modal && "entry" in modal ? modal.entry : undefined;
  const read =
    modal?.kind === "read" ? books.find((b) => b.id === modal.id) : undefined;
  const active = child < 0 ? 2 : child;
  const filtered = entries.filter(
    (e) => child < 0 || e.assignee === null || e.assignee === child,
  );
  const tasks = filtered
    .filter((e) => e.kind === "task")
    .sort(
      (a, b) => Number(a.done) - Number(b.done) || a.day.localeCompare(b.day),
    );
  const events = filtered
    .filter((e) => e.kind === "event")
    .sort((a, b) => (a.at_time || "").localeCompare(b.at_time || ""));
  const selectedEvent = events.find((e) => e.id === detailId);
  const shelf = books.filter((b) => child < 0 || b.child === child);
  const pending = shelf.filter((b) => b.report && !b.coins);
  const dayStart = month ? day.slice(0, 8) + "01" : day;
  const first = shift(dayStart, -dateOf(dayStart).getUTCDay());
  const message = error && (
    <button
      className="alert"
      onClick={() => {
        warn("");
        void load();
      }}
    >
      {error} <RefreshCw size={15} />
    </button>
  );
  const childOptions = names.slice(2).map((name, i) => (
    <option key={i} value={i + 2}>
      {name}
    </option>
  ));
  const plus = (kind: Kind) =>
    (parent || kind === "memo") && (
      <button className="action" onClick={() => open(kind)}>
        <Plus size={17} />
        {labels[kind]} 추가
      </button>
    );
  const tag = (id: number | null) => (
    <span className={"tag t" + id}>
      {id === null ? "가족 모두" : names[id]}
    </span>
  );
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const value = (key: string) => String(form.get(key) || "").trim();
    if (!modal || modal.kind === "read" || modal.kind === "book") return;
    if (modal.kind === "rates") {
      const next = Object.fromEntries(
        Object.keys(rateNames).map((k) => [k, +value(k)]),
      );
      return save(client.from("rates").update(next).eq("id", 1).select());
    }
    const title = value("title");
    if (!title) {
      warn("제목을 입력해 주세요.");
      return;
    }
    const kind = modal.kind;
    const body = {
      title,
      day: value("day") || editing?.day || today(),
      detail: value("detail"),
      at_time: value("time") || null,
      end_time: value("end_time") || null,
      assignee: value("child") ? +value("child") : null,
      weekly_until: value("until") || null,
    };
    if (body.end_time && (!body.at_time || body.end_time <= body.at_time)) {
      const field = e.currentTarget.elements.namedItem(
        body.at_time ? "end_time" : "time",
      ) as HTMLInputElement;
      field.setCustomValidity(
        body.at_time
          ? "종료 시간은 시작 시간보다 늦어야 해요."
          : "시작 시간을 먼저 입력해 주세요.",
      );
      field.reportValidity();
      field.setCustomValidity("");
      return;
    }
    if (body.weekly_until && body.weekly_until < body.day) {
      warn("반복 종료일을 시작일 이후로 정해 주세요.");
      return;
    }
    return save(
      (editing
        ? client.from("entries").update(body).eq("id", editing.id)
        : client.from("entries").insert({ ...body, creator: slot, kind })
      ).select(),
    );
  }
  function entryCard(e: Entry) {
    const task = e.kind === "task",
      memo = e.kind === "memo",
      editable = parent || (memo && e.creator === slot);
    return (
      <article className={"entry " + (e.done ? "checked" : "")} key={e.id}>
        {task ? (
          <button
            className="tick"
            aria-label={e.title + " 완료"}
            aria-pressed={e.done}
            disabled={busy}
            onClick={() =>
              save(
                client
                  .from("entries")
                  .update({ done: !e.done })
                  .eq("id", e.id)
                  .select(),
              )
            }
          >
            {e.done && <Check size={17} />}
          </button>
        ) : (
          !memo && <strong className="hour">{eventTime(e)}</strong>
        )}
        <div className="grow">
          <div className="line">
            {tag(memo ? e.creator : e.assignee)}
            {(task || memo) && (
              <small
                className={task && !e.done && e.day < today() ? "late" : ""}
              >
                {dateLabel(e.day)} {task && (e.at_time?.slice(0, 5) || "")}{" "}
                {task && !e.done && e.day < today() ? "기한 지남" : ""}
              </small>
            )}
            {e.weekly_until && (
              <small>매주 {weekdays[dateOf(e.day).getUTCDay()]}요일</small>
            )}
          </div>
          <h3>{e.title}</h3>
          {e.detail && <p className="detail">{e.detail}</p>}
        </div>
        {editable && (
          <button className="sub" onClick={() => open(e.kind, e)}>
            편집
          </button>
        )}
      </article>
    );
  }
  function bookCard(b: Book) {
    const status = b.coins
      ? "완료"
      : b.report
        ? "확인 대기"
        : b.finished
          ? "감상문 쓰기"
          : "읽는 중";
    return (
      <button
        className={tab === 2 ? "shelf-book" : "book"}
        key={b.id}
        onClick={() => show({ kind: "read", id: b.id })}
      >
        {jacket(b)}
        <span className="grow">
          <strong>{b.title}</strong>
          {tab === 2 && b.publisher && <small>{b.publisher}</small>}
          <small>
            {parent ? names[b.child] + " · " : ""}
            {status}
          </small>
        </span>
        {b.coins ? (
          <strong className="gold">+{b.coins} JTC</strong>
        ) : (
          tab !== 2 && <ChevronRight size={19} />
        )}
      </button>
    );
  }
  const mine = orders.filter((o) => o.child === active);
  const credit = books.filter((b) => b.child === active && b.coins);
  const balance =
    credit.reduce((sum, b) => sum + b.coins!, 0) -
    mine.reduce((s, o) => s + (o.state === "paid" ? o.cost : 0), 0);
  const held = mine.reduce(
    (s, o) => s + (o.state === "pending" ? o.cost : 0),
    0,
  );
  const rateNames = {
    earn: "책 한 권 적립 (코인)",
    minutes: "게임 시간 (분)",
    game_cost: "게임 교환 비용 (코인)",
    won: "용돈 (원)",
    cash_cost: "용돈 교환 비용 (코인)",
  };
  const itemName = (o: Pick<Order, "item" | "amount">) =>
    o.item === "game"
      ? "게임 " + o.amount + "분"
      : "용돈 " + o.amount.toLocaleString() + "원";
  function orderCard(o: Order) {
    return (
      <article key={o.id} className="order">
        <div>
          <strong>
            {names[o.child]} · {itemName(o)}
          </strong>
          <p className="tip">
            {o.cost}코인 · {o.created_at.slice(0, 10)}
          </p>
        </div>
        {parent ? (
          <div className="line">
            {(["declined", "paid"] as const).map((s) => (
              <button
                key={s}
                className={s === "paid" ? "action" : "sub"}
                disabled={busy}
                onClick={() => {
                  if (
                    confirm(
                      s === "paid"
                        ? "실제로 지급했나요? 확인하면 코인이 차감돼요."
                        : "신청을 거절할까요?",
                    )
                  )
                    void save(
                      client
                        .from("exchanges")
                        .update({ state: s })
                        .eq("id", o.id)
                        .select(),
                    );
                }}
              >
                {s === "paid" ? "지급 완료" : "거절"}
              </button>
            ))}
          </div>
        ) : (
          <small>지급 대기</small>
        )}
      </article>
    );
  }
  const history = [
    ...credit.map((b) => ({
      when: b.approved_at!,
      title: b.title,
      coins: b.coins!,
    })),
    ...mine
      .filter((o) => o.state !== "pending")
      .map((o) => ({
        when: o.decided_at!,
        title: itemName(o) + (o.state === "declined" ? " · 거절" : ""),
        coins: o.state === "paid" ? -o.cost : 0,
      })),
  ].sort((a, b) => b.when.localeCompare(a.when));
  const reviewOrders = orders.filter(
    (o) => o.state === "pending" && (child < 0 || o.child === child),
  );
  const childPicker = parent && tab !== 3 && (
    <div className="filters">
      {tab !== 4 && (
        <button
          className={child < 0 ? "selected" : ""}
          onClick={() => choose(-1)}
        >
          전체
        </button>
      )}
      {names.slice(2).map((name, i) => (
        <button
          className={(tab === 4 ? active : child) === i + 2 ? "selected" : ""}
          key={i}
          onClick={() => choose(i + 2)}
        >
          {name}
          {tab === 4 &&
          orders.some((o) => o.state === "pending" && o.child === i + 2)
            ? " •"
            : ""}
        </button>
      ))}
    </div>
  );
  const readingState = (b: Book) => (
    <>
      <div className="line">
        {tag(b.child)}
        <small>
          {b.coins
            ? "독서 완료"
            : b.report
              ? "부모님 확인 대기"
              : b.finished
                ? "완독"
                : "읽는 중"}
        </small>
      </div>
      <div className="line book-detail">
        {jacket(b)}
        <div>
          <h3 className="booktitle">{b.title}</h3>
          {b.publisher && <small>{b.publisher}</small>}
        </div>
      </div>
      {b.report ? (
        <>
          <p className="report">{b.report}</p>
          {b.coins ? (
            <p className="action">
              {names[b.approved_by!]} 확인 · {b.coins} JTC 코인 적립 완료
            </p>
          ) : parent ? (
            <button
              className="primary wide"
              disabled={busy}
              onClick={() =>
                save(
                  client
                    .from("books")
                    .update({ approved_by: slot })
                    .eq("id", b.id)
                    .select(),
                )
              }
            >
              확인하고 {rates?.earn}코인 지급
            </button>
          ) : (
            <p className="tip">부모님이 글을 읽고 확인하면 코인이 쌓여요.</p>
          )}
        </>
      ) : parent ? (
        <>
          <p className="tip">아직 제출한 감상문이 없어요.</p>
          {!b.finished && (
            <button
              className="delete"
              onClick={() => {
                if (confirm("목록에서 책을 삭제할까요?"))
                  void save(
                    client.from("books").delete().eq("id", b.id).select(),
                  );
              }}
            >
              목록에서 삭제
            </button>
          )}
        </>
      ) : !b.finished ? (
        <button
          className="primary wide"
          disabled={busy}
          onClick={async () => {
            await save(
              client
                .from("books")
                .update({ finished: true })
                .eq("id", b.id)
                .select(),
            );
            show({ kind: "read", id: b.id });
          }}
        >
          <Check size={18} />다 읽었어요
        </button>
      ) : (
        <Report
          busy={busy}
          submit={(report) =>
            save(
              client.from("books").update({ report }).eq("id", b.id).select(),
            )
          }
        />
      )}
    </>
  );
  return (
    <div className="board">
      <div className="top">
        <header>
          <button className="brand" onClick={() => go(0)}>
            <img src="/home.svg" alt="" />
            우리집 오늘
          </button>
          <nav>
            {tabs.map((name, i) => {
              const Icon = icons[i];
              return (
                <button
                  key={name}
                  className={tab === i ? "active" : ""}
                  onClick={() => {
                    go(i);
                    if (i === 4 && child < 0)
                      choose(
                        orders.find((o) => o.state === "pending")?.child ?? 2,
                      );
                  }}
                >
                  <Icon size={19} />
                  {name}
                  {parent &&
                    ((i === 2 && books.some((b) => b.report && !b.coins)) ||
                      (i === 4 &&
                        orders.some((o) => o.state === "pending"))) && <i />}
                </button>
              );
            })}
          </nav>
          <div className="line">
            <strong>{names[slot]}</strong>
            <small>{roles[slot]}</small>
            <button
              aria-label="로그아웃"
              title="로그아웃"
              onClick={() => client.auth.signOut({ scope: "local" })}
            >
              <LogOut size={20} />
            </button>
          </div>
        </header>
      </div>
      <main className="wrap">
        <div className="heading">
          <div>
            <p>
              {parent ? "부모" : "어린이"} · {dateLabel(today())}
            </p>
            <h1>
              {
                [
                  parent ? "우리 가족 일정" : "나의 일정",
                  parent ? "할 일 관리" : "나의 할 일",
                  parent ? "가족 책장" : "나의 책장",
                  "가족 소식",
                  "JTC 지갑",
                ][tab]
              }
            </h1>
          </div>
          {childPicker}
        </div>
        {(!modal && message) || null}
        {!rates ? (
          <Empty>가족 정보를 불러오고 있어요…</Empty>
        ) : (
          <>
            {tab === 0 && (
              <>
                <section className="panel calendar">
                  <div className="row calendar-controls">
                    <div className="line">
                      <button
                        aria-label="이전"
                        onClick={() =>
                          setDay(month ? shift(dayStart, -1) : shift(day, -7))
                        }
                      >
                        <ChevronLeft />
                      </button>
                      <strong>
                        {day.slice(0, 4)}년 {Number(day.slice(5, 7))}월
                      </strong>
                      <button
                        aria-label="다음"
                        onClick={() =>
                          setDay(
                            month
                              ? shift(dayStart, 32).slice(0, 8) + "01"
                              : shift(day, 7),
                          )
                        }
                      >
                        <ChevronRight />
                      </button>
                    </div>
                    <div className="line">
                      <button className="sub" onClick={() => setDay(today())}>
                        오늘
                      </button>
                      <div
                        className="view-modes"
                        role="group"
                        aria-label="일정 보기 방식"
                      >
                        {views.map((mode) => (
                          <button
                            key={mode}
                            aria-pressed={mode === view}
                            onClick={() => setView(mode)}
                          >
                            {mode === "시간표" && <CalendarRange size={15} />}
                            {mode}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                  {view === "시간표" ? (
                    <Timetable
                      first={first}
                      selected={day}
                      events={events}
                      names={names}
                      childrenShown={child < 0 ? [2, 3, 4] : [child]}
                      onSelect={setDay}
                      onInspect={(date, id) => {
                        setDay(date);
                        inspect(id);
                      }}
                    />
                  ) : (
                    <div className="days">
                      {[...weekdays].map((w) => (
                        <small key={w}>{w}</small>
                      ))}
                      {Array.from({ length: 42 }, (_, i) => {
                        const key = shift(first, i),
                          items = events.filter((e) => onDay(e, key));
                        return (
                          <button
                            key={key}
                            aria-label={
                              dateLabel(key) + " 일정 " + items.length + "개"
                            }
                            className={
                              key === day
                                ? "picked"
                                : key === today()
                                  ? "now"
                                  : key.slice(5, 7) !== day.slice(5, 7)
                                    ? "outside"
                                    : ""
                            }
                            onClick={() => setDay(key)}
                          >
                            <b>{+key.slice(-2)}</b>
                            <span>
                              {items.slice(0, 4).map((e) => (
                                <i
                                  key={e.id}
                                  className={"dot t" + e.assignee}
                                />
                              ))}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </section>
                <div className="columns">
                  <section className="panel">
                    <header>
                      <h2>{dateLabel(day)} 일정</h2>
                      {plus("event")}
                    </header>
                    {events.filter((e) => onDay(e, day)).map(entryCard)}
                    {!events.some((e) => onDay(e, day)) && (
                      <Empty>
                        {parent
                          ? "이 날의 학교나 학원 일정을 추가해 보세요."
                          : "예정된 일정이 없어요."}
                      </Empty>
                    )}
                  </section>
                  <aside>
                    <section className="panel">
                      <header>
                        <h2>남은 할 일</h2>
                        <button className="sub" onClick={() => go(1)}>
                          전체 보기 <ChevronRight size={15} />
                        </button>
                      </header>
                      {tasks
                        .filter((e) => !e.done)
                        .slice(0, 3)
                        .map(entryCard)}
                      {!tasks.some((e) => !e.done) && (
                        <Empty>남은 할 일이 없어요.</Empty>
                      )}
                    </section>
                    <section className="panel">
                      <header>
                        <h2>{parent ? "확인할 감상문" : "읽을 책"}</h2>
                        <button className="sub" onClick={() => go(2)}>
                          책장 <ChevronRight size={15} />
                        </button>
                      </header>
                      {(parent ? pending : shelf.filter((b) => !b.report))
                        .slice(0, 3)
                        .map(bookCard)}
                      {!(parent
                        ? pending.length
                        : shelf.some((b) => !b.report)) && (
                        <Empty>
                          {parent
                            ? "확인을 기다리는 글이 없어요."
                            : "읽을 책이 없어요."}
                        </Empty>
                      )}
                    </section>
                  </aside>
                </div>
              </>
            )}
            {(tab === 1 || tab === 3) && (
              <section className="panel">
                <header>
                  <h2>
                    {tab === 1
                      ? "남은 할 일 " +
                        tasks.filter((t) => !t.done).length +
                        "개"
                      : "우리 가족 게시판"}
                  </h2>
                  {plus(tab === 1 ? "task" : "memo")}
                </header>
                {(tab === 1
                  ? tasks
                  : entries.filter((e) => e.kind === "memo")
                ).map(entryCard)}
                {!(tab === 1
                  ? tasks.length
                  : entries.some((e) => e.kind === "memo")) && (
                  <Empty>
                    {tab === 1
                      ? "등록된 할 일이 없어요."
                      : "가족에게 전할 첫 소식을 남겨 보세요."}
                  </Empty>
                )}
              </section>
            )}
            {tab === 2 && (
              <>
                <section className="panel">
                  <header>
                    <h2>
                      {parent ? "독서 목록" : "읽을 책"} ·{" "}
                      {shelf.filter((b) => !b.coins).length}
                    </h2>
                    <button
                      className="action"
                      onClick={() => show({ kind: "book" })}
                    >
                      <Plus size={17} />책 추가
                    </button>
                  </header>
                  <p className="tip">
                    감상문을 부모님이 확인하면 {rates.earn} JTC 코인이 쌓여요.
                  </p>
                  <div className="shelf">
                    {shelf
                      .filter((b) => !b.coins)
                      .sort((a, b) => Number(!!b.report) - Number(!!a.report))
                      .map(bookCard)}
                  </div>
                  {!shelf.some((b) => !b.coins) && (
                    <Empty>등록된 책이 없어요.</Empty>
                  )}
                </section>
                <section className="panel">
                  <h2>독서 기록 · {shelf.filter((b) => b.coins).length}</h2>
                  <div className="shelf">
                    {shelf.filter((b) => b.coins).map(bookCard)}
                  </div>
                  {!shelf.some((b) => b.coins) && (
                    <Empty>확인이 끝난 감상문이 여기에 모여요.</Empty>
                  )}
                </section>
              </>
            )}
            {tab === 4 && (
              <div className="columns">
                <div>
                  <section className="wallet">
                    <header>
                      <span>{names[active]}의 잔액</span>
                      <Coins />
                    </header>
                    <h1>{balance.toLocaleString()} JTC 코인</h1>
                    <p>
                      신청 중 {held} · 사용 가능 {balance - held}코인
                    </p>
                  </section>
                  <section className="panel">
                    <header>
                      <h2>코인 교환소</h2>
                      {parent && (
                        <button
                          className="sub"
                          onClick={() => show({ kind: "rates" })}
                        >
                          <Settings2 size={17} />
                          교환 조건 설정
                        </button>
                      )}
                    </header>
                    <p className="tip">
                      독서 한 권에 {rates.earn}코인 · 실제 지급 후 차감돼요.
                    </p>
                    {(["game", "cash"] as const).map((item) => {
                      const cost =
                          item === "game" ? rates.game_cost : rates.cash_cost,
                        amount = item === "game" ? rates.minutes : rates.won;
                      return (
                        <article className="order" key={item}>
                          <div className="line">
                            {item === "game" ? <Gamepad2 /> : <Banknote />}
                            <strong>{itemName({ item, amount })}</strong>
                          </div>
                          <button
                            className="action"
                            disabled={parent || busy || balance - held < cost}
                            onClick={() => {
                              if (
                                confirm(
                                  cost +
                                    "코인으로 " +
                                    itemName({ item, amount }) +
                                    " 교환을 신청할까요?",
                                )
                              )
                                void save(
                                  client
                                    .from("exchanges")
                                    .insert({
                                      child: active,
                                      item,
                                      cost,
                                      amount,
                                    })
                                    .select(),
                                );
                            }}
                          >
                            {cost}코인{!parent && " 신청"}
                          </button>
                        </article>
                      );
                    })}
                  </section>
                </div>
                <aside>
                  <section className="panel">
                    <h2>교환 신청 · {reviewOrders.length}</h2>
                    {reviewOrders.map(orderCard)}
                    {!reviewOrders.length && (
                      <Empty>대기 중인 신청이 없어요.</Empty>
                    )}
                  </section>
                  <section className="panel">
                    <h2>적립과 사용 내역</h2>
                    {history.map((e, i) => (
                      <article className="order" key={i}>
                        <div>
                          {e.title}
                          <small>
                            {new Date(e.when).toLocaleDateString("ko-KR", {
                              timeZone: "Asia/Seoul",
                            })}
                          </small>
                        </div>
                        <strong>
                          {e.coins > 0 ? "+" : ""}
                          {e.coins} 코인
                        </strong>
                      </article>
                    ))}
                    {!history.length && <Empty>아직 코인 내역이 없어요.</Empty>}
                  </section>
                </aside>
              </div>
            )}
          </>
        )}
      </main>
      {selectedEvent && (
        <Modal
          title={dateLabel(day) + " 일정"}
          close={() => inspect(undefined)}
        >
          <div className="line">
            {tag(selectedEvent.assignee)}
            <strong>{eventTime(selectedEvent)}</strong>
          </div>
          <h3 className="booktitle">{selectedEvent.title}</h3>
          {selectedEvent.detail && (
            <p className="detail">{selectedEvent.detail}</p>
          )}
          {selectedEvent.weekly_until && (
            <p className="tip">
              매주 {weekdays[dateOf(day).getUTCDay()]}요일 ·{" "}
              {selectedEvent.weekly_until}까지
            </p>
          )}
          {parent && (
            <button
              className="primary wide"
              onClick={() => {
                inspect(undefined);
                open("event", selectedEvent);
              }}
            >
              일정 편집
            </button>
          )}
        </Modal>
      )}
      {modal && (
        <Modal
          title={
            modal.kind === "rates"
              ? "JTC 코인 설정"
              : modal.kind === "read"
                ? "독서 기록"
                : modal.kind === "book"
                  ? "책 추가"
                  : labels[modal.kind] + (editing ? " 편집" : " 추가")
          }
          close={() => {
            if (!busy) {
              show(undefined);
              warn("");
            }
          }}
        >
          {message}
          {modal.kind === "read" ? (
            read && readingState(read)
          ) : modal.kind === "book" ? (
            <BookForm
              slot={slot}
              child={child}
              names={names}
              busy={busy}
              clearError={() => warn("")}
              onSave={(book, readers) =>
                void save(
                  client
                    .from("books")
                    .insert(readers.map((child) => ({ ...book, child })))
                    .select("id"),
                )
              }
            />
          ) : (
            <form onSubmit={submit}>
              {modal.kind === "rates" ? (
                <>
                  <p className="tip">
                    모든 아이에게 적용돼요. 이미 적립한 코인과 신청한 교환
                    조건은 그대로 유지돼요.
                  </p>
                  {Object.entries(rateNames).map(([k, v]) => (
                    <label key={k}>
                      {v}
                      <input
                        name={k}
                        type="number"
                        min={1}
                        max={1000000}
                        required
                        defaultValue={rates?.[k as keyof Rates]}
                      />
                    </label>
                  ))}
                </>
              ) : (
                <>
                  <label>
                    제목
                    <input
                      name="title"
                      required
                      maxLength={120}
                      defaultValue={editing?.title}
                    />
                  </label>
                  {(modal.kind === "event" || modal.kind === "task") && (
                    <label>
                      대상
                      <select
                        name="child"
                        defaultValue={
                          editing
                            ? (editing.assignee ?? "")
                            : modal.kind === "event" && child < 0
                              ? ""
                              : active
                        }
                      >
                        {modal.kind === "event" && (
                          <option value="">가족 모두</option>
                        )}
                        {childOptions}
                      </select>
                    </label>
                  )}
                  {(modal.kind === "event" || modal.kind === "task") && (
                    <>
                      <div
                        className={
                          modal.kind === "event" ? "pair event-times" : "pair"
                        }
                      >
                        <label>
                          {modal.kind === "event" ? "날짜" : "마감일"}
                          <input
                            name="day"
                            type="date"
                            defaultValue={editing?.day || day}
                            required
                          />
                        </label>
                        <label>
                          {modal.kind === "event" ? "시작 시간" : "마감 시간"}
                          <input
                            name="time"
                            type="time"
                            defaultValue={editing?.at_time?.slice(0, 5)}
                          />
                        </label>
                        {modal.kind === "event" && (
                          <label>
                            종료 시간
                            <input
                              name="end_time"
                              type="time"
                              defaultValue={editing?.end_time?.slice(0, 5)}
                            />
                          </label>
                        )}
                      </div>
                      {modal.kind === "event" && (
                        <>
                          <p className="tip">
                            종료 시간은 생략할 수 있어요. 두 시간 모두 비우면
                            종일 일정이 돼요.
                          </p>
                          <label className="line">
                            <input
                              type="checkbox"
                              checked={repeat}
                              onChange={(e) => setRepeat(e.target.checked)}
                            />
                            매주 반복
                          </label>
                          {repeat && (
                            <label>
                              반복 종료일
                              <input
                                name="until"
                                required
                                type="date"
                                defaultValue={
                                  editing?.weekly_until ||
                                  shift(editing?.day || day, 84)
                                }
                              />
                            </label>
                          )}
                          {editing?.weekly_until && (
                            <p className="tip">
                              수정과 삭제는 반복 일정 전체에 적용돼요.
                            </p>
                          )}
                        </>
                      )}
                    </>
                  )}
                  <label>
                    내용
                    <textarea
                      name="detail"
                      rows={4}
                      maxLength={2000}
                      defaultValue={editing?.detail}
                      placeholder="장소나 준비물, 공유할 내용을 적어 주세요."
                    />
                  </label>
                </>
              )}
              <div className="row actions">
                {editing && (
                  <button
                    type="button"
                    className="delete"
                    disabled={busy}
                    onClick={() => {
                      if (confirm("삭제할까요?"))
                        void save(
                          client
                            .from("entries")
                            .delete()
                            .eq("id", editing.id)
                            .select(),
                        );
                    }}
                  >
                    삭제
                  </button>
                )}
                <button className="primary" disabled={busy}>
                  저장하기
                </button>
              </div>
            </form>
          )}
        </Modal>
      )}
    </div>
  );
}
