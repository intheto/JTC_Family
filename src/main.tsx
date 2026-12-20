import { useState, useEffect, type FormEvent } from "react";
import { createRoot } from "react-dom/client";
import {
  ArrowRight,
  ChevronDown,
  UserRound,
  Eye,
  EyeOff,
  LockKeyhole,
  ShieldCheck,
} from "lucide-react";
import "pretendard/dist/web/variable/pretendardvariable-dynamic-subset.css";
import "./style.css";
import { db, roles, type Profile } from "./db";
import Board from "./Board";

function Login({ failure }: { failure: string }) {
  const [slot, select] = useState("");
  const [pin, setPin] = useState("");
  const [visible, show] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function login(e: FormEvent) {
    e.preventDefault();
    if (!db || busy) return;
    setBusy(true);
    setError("");
    try {
      const { data, error } = await db.functions.invoke("family-login", {
        body: { slot: Number(slot), pin },
      });
      if (error) throw error;
      const session = await db.auth.setSession(data);
      if (session.error) throw session.error;
    } catch (err) {
      const status = (err as { context?: Response }).context?.status;
      setError(
        status === 429
          ? "시도가 너무 많아요. 30분 후 다시 시도해 주세요."
          : status === 401
            ? "가족 구성원과 비밀번호를 다시 확인해 주세요."
            : "연결할 수 없어요. 잠시 후 다시 시도해 주세요.",
      );
      setPin("");
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className="login-page">
      <div className="login-card">
        <section className="scene">
          <div className="brand">
            <img src="/home.svg" alt="" />
            우리집 오늘
          </div>
          <p>다섯 식구의 하루가 모이는 곳</p>
        </section>
        <form className="login" onSubmit={login}>
          <h1>가족 로그인</h1>
          <p>내 계정을 선택하고 비밀번호를 입력해 주세요.</p>
          <label htmlFor="role">가족 구성원</label>
          <div className="field">
            <UserRound />
            <select
              id="role"
              value={slot}
              onChange={(e) => {
                select(e.target.value);
                setPin("");
                setError("");
              }}
              required
            >
              <option value="" disabled>
                누구인가요?
              </option>
              {roles.map((r, i) => (
                <option key={r} value={i}>
                  {r}
                </option>
              ))}
            </select>
            <ChevronDown />
          </div>
          <label htmlFor="pin">비밀번호</label>
          <div className="field">
            <LockKeyhole />
            <input
              id="pin"
              type={visible ? "text" : "password"}
              inputMode="numeric"
              autoComplete="current-password"
              placeholder="숫자 4자리"
              pattern="[0-9]{4}"
              value={pin}
              required
              maxLength={4}
              onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))}
            />
            <button
              type="button"
              aria-label={visible ? "비밀번호 숨기기" : "비밀번호 보기"}
              onClick={() => show(!visible)}
            >
              {visible ? <EyeOff /> : <Eye />}
            </button>
          </div>
          <button className="primary enter" disabled={busy || !db}>
            {busy ? "확인 중…" : "로그인"} <ArrowRight size={19} />
          </button>
          <div className="status" role="status">
            {error ||
              failure ||
              (!db ? (
                "연결 설정이 필요합니다."
              ) : (
                <>
                  <ShieldCheck size={16} />
                  우리 가족만 이용할 수 있어요
                </>
              ))}
          </div>
        </form>
      </div>
    </main>
  );
}
function App() {
  const [me, setMe] = useState<Profile | null>(null);
  const [failure, setFailure] = useState("");
  const [loading, setLoading] = useState(!!db);
  useEffect(() => {
    if (!db) return;
    const client = db;
    let version = 0;
    let currentUser = "";
    const { data } = client.auth.onAuthStateChange((event, session) => {
      const run = ++version;
      if (!session) {
        currentUser = "";
        setMe(null);
        setLoading(false);
        return;
      }
      if (currentUser === session.user.id) return;
      setLoading(true);
      setTimeout(async () => {
        const [{ data: user }, { data: people }] = await Promise.all([
          client.from("members").select("slot").single(),
          client.from("directory").select("*").order("slot"),
        ]);
        if (run !== version) return;
        if (!user || people?.length !== 5) {
          setFailure("프로필을 불러올 수 없어요. 다시 로그인해 주세요.");
          await client.auth.signOut({ scope: "local" });
        } else {
          currentUser = session.user.id;
          setFailure("");
          setMe({ slot: user.slot, names: people.map((p) => p.display_name) });
        }
        setLoading(false);
      }, 0);
    });
    return () => {
      version++;
      data.subscription.unsubscribe();
    };
  }, []);
  if (loading)
    return (
      <main className="login-page">
        <img width="50" src="/home.svg" alt="로그인 확인 중" />
      </main>
    );
  return me ? <Board key={me.slot} me={me} /> : <Login failure={failure} />;
}
createRoot(document.getElementById("root")!).render(<App />);
