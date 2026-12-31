"use client";

import { useCallback, useEffect, useState } from "react";
import type { ProposalDay, Proposal, ApplicationView, DocFile, Settings, ResearchJob } from "@/lib/types";
import { ProgramsTab } from "./programs-tab";
import { MemberBanner } from "./member-banner";
import { Icon, Spinner } from "./icons";
import { mdToHtml } from "./md";

type Tab = "proposals" | "applications" | "programs" | "profile" | "settings";
type Toast = { text: string; undo?: () => void };

function yen(n: number | null) {
  if (n == null) return "記載なし";
  if (n >= 1_0000_0000) return `${(n / 1_0000_0000).toFixed(1)}億円`;
  if (n >= 1_0000) return `${Math.round(n / 1_0000).toLocaleString()}万円`;
  return `${n.toLocaleString()}円`;
}

function deadlineOf(iso: string | null): { date: string; rest: string; near: boolean } {
  if (!iso) return { date: "記載なし", rest: "", near: false };
  const d = new Date(iso);
  if (isNaN(d.getTime())) return { date: iso, rest: "", near: false };
  const days = Math.ceil((d.getTime() - Date.now()) / 86_400_000);
  const date = d.toLocaleDateString("ja-JP", { timeZone: "Asia/Tokyo", month: "numeric", day: "numeric" });
  if (days < 0) return { date, rest: "締切済み", near: true };
  if (days === 0) return { date, rest: "きょうまで", near: true };
  return { date, rest: `あと${days}日`, near: days <= 14 };
}

/** 地域は短く（「秋田県秋田市」→「秋田市」、いくつもあれば 2 つまで） */
function areaOf(area: string | null) {
  if (!area) return "記載なし";
  return area
    .split(/[\/／,、\s]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((a) => a.replace(/^(?:北海道|.{2,3}[都府県])(?=.+[市区町村]$)/, ""))
    .join("・");
}

function dayLabel(date: string) {
  const m = date.match(/^\d{4}-(\d{2})-(\d{2})$/);
  return m ? `${Number(m[1])}月${Number(m[2])}日` : date;
}

function minutesSince(iso: string | null, now: number) {
  if (!iso) return 0;
  return Math.max(0, Math.floor((now - new Date(iso).getTime()) / 60_000));
}

/** 英語まじりの原因の行は出さず、次にどうすればよいかだけを日本語で返す */
function friendly(err: string | null | undefined, fallback: string) {
  const e = err || "";
  if (/会員/.test(e)) return e;
  if (/先にプロフィール/.test(e)) return "先に「事業のこと」を入れてください。";
  if (/すでに実行中/.test(e)) return "いま調べている途中です。終わるまでお待ちください。";
  if (/起動できません|ENOENT|not found/i.test(e)) return "AI（Codex）を呼び出せませんでした。Codex が使える状態か確かめてから、もう一度お試しください。";
  if (/タイムアウト/.test(e)) return "時間がかかりすぎて止まりました。少し待ってから、もう一度お試しください。";
  return fallback;
}

const PREFS = "北海道 青森県 岩手県 宮城県 秋田県 山形県 福島県 茨城県 栃木県 群馬県 埼玉県 千葉県 東京都 神奈川県 新潟県 富山県 石川県 福井県 山梨県 長野県 岐阜県 静岡県 愛知県 三重県 滋賀県 京都府 大阪府 兵庫県 奈良県 和歌山県 鳥取県 島根県 岡山県 広島県 山口県 徳島県 香川県 愛媛県 高知県 福岡県 佐賀県 長崎県 熊本県 大分県 宮崎県 鹿児島県 沖縄県".split(" ");
const ENTITIES = ["法人", "個人事業主", "会社員・その他"];

// 入力フォーム: 答えるとプロフィール（文章）を組み立てる。main は最初から出す欄、ほかは「くわしく書く」の中
type Field = { key: string; label: string; hint: string; section: "事業" | "生活" | "希望"; rows?: number; required?: boolean; main?: boolean };
const FORM_FIELDS: Field[] = [
  { key: "name", label: "お店・会社の名前", hint: "例: まるやまベーカリー", section: "事業", required: true, main: true },
  { key: "entity", label: "法人 / 個人事業主 / 会社員・その他", hint: "", section: "事業", required: true, main: true },
  { key: "pref", label: "都道府県", hint: "", section: "事業", required: true, main: true },
  { key: "city", label: "市区町村", hint: "例: 〇〇市", section: "事業", main: true },
  { key: "industry", label: "業種・主なサービス", hint: "例: パン屋、美容室、農業", section: "事業", required: true, main: true },
  { key: "employees", label: "従業員数（役員含む）", hint: "例: 3人", section: "事業", main: true },
  { key: "plans", label: "今後1〜2年でやりたいこと", hint: "例: 新しい機械を入れたい。ホームページを作りたい。人を雇いたい。", section: "事業", rows: 3, required: true, main: true },
  { key: "founded", label: "創業年", hint: "例: 2019年", section: "事業" },
  { key: "sales", label: "直近年度の売上規模", hint: "例: 約800万円", section: "事業" },
  { key: "cash", label: "使える自己資金の目安", hint: "例: 50万円くらい", section: "事業" },
  { key: "past", label: "過去に採択された補助金・受給中の助成金", hint: "例: なし", section: "事業" },
  { key: "family", label: "家族構成", hint: "例: 夫婦と子ども2人", section: "生活" },
  { key: "home", label: "住まい", hint: "例: 持ち家、築20年", section: "生活" },
  { key: "life", label: "その他の生活の予定", hint: "車の買いかえ、進学、介護、引っ越し、資格など", section: "生活", rows: 2 },
  { key: "prefer", label: "優先したいテーマ", hint: "例: ネット販売を最優先", section: "希望" },
  { key: "avoid", label: "避けたいもの", hint: "例: 手続きが重いもの", section: "希望" },
  { key: "time", label: "申請にかけられる時間の目安", hint: "例: 月に数時間", section: "希望" },
];
// 画面に出す短い呼び名（保存する文章の項目名は上の label のまま）
const SHORT: Record<string, string> = {
  entity: "形態",
  industry: "業種・している仕事",
  employees: "働いている人数",
  plans: "これからやりたいこと",
  founded: "始めた年",
  sales: "1年の売上",
  cash: "使える自己資金",
  past: "これまでに受けた補助金",
  family: "家族",
  life: "くらしの予定",
  prefer: "優先したいこと",
  time: "申請にかけられる時間",
};

function buildProfileMarkdown(v: Record<string, string>): string {
  const line = (label: string, key: string) => `- ${label}: ${(v[key] || "").trim() || "（未記入）"}`;
  const sections: Record<string, string[]> = { 事業: [], 生活: [], 希望: [] };
  for (const f of FORM_FIELDS) {
    if (f.key === "pref" || f.key === "city") continue;
    sections[f.section].push(line(f.label, f.key));
  }
  sections["事業"].splice(2, 0, `- 所在地: ${[v.pref, v.city].filter(Boolean).join(" ")}`);
  return [
    "申請者のこと（ここに書いた内容をもとに、合う補助金を探します。自由に書き足せます）",
    "",
    "■ 事業",
    ...sections["事業"],
    "",
    "■ くらし・家族",
    ...sections["生活"],
    "",
    "■ 補助金への希望",
    ...sections["希望"],
    "",
  ].join("\n");
}

/** 保存してある文章から、フォームの欄を埋め直す（読み取れた分だけ） */
function parseProfile(text: string): Record<string, string> {
  const v: Record<string, string> = {};
  const get = (label: string) => {
    const hit = text.split("\n").find((l) => l.startsWith(`- ${label}:`));
    const val = hit ? hit.slice(label.length + 3).trim() : "";
    return val === "（未記入）" ? "" : val;
  };
  for (const f of FORM_FIELDS) {
    if (f.key === "pref" || f.key === "city") continue;
    const val = get(f.label);
    if (val) v[f.key] = val;
  }
  const loc = get("所在地");
  const pref = PREFS.find((p) => loc.startsWith(p));
  if (pref) {
    v.pref = pref;
    const city = loc.slice(pref.length).trim();
    if (city) v.city = city;
  }
  return v;
}

function ProfileForm({ initial, first, onDone, onCancel }: { initial: Record<string, string>; first: boolean; onDone: () => void; onCancel?: () => void }) {
  const [v, setV] = useState<Record<string, string>>(initial);
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState("");
  const missing = FORM_FIELDS.filter((f) => f.required && !(v[f.key] || "").trim());
  const set = (k: string, val: string) => setV((prev) => ({ ...prev, [k]: val }));
  const label = (f: Field) => SHORT[f.key] ?? f.label;

  async function submit() {
    if (missing.length) return;
    setSaving(true);
    setErr("");
    const post = (url: string, body: unknown) => fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
    const r1 = await post("/api/profile", { profile: buildProfileMarkdown(v) });
    const r2 = r1.ok ? await post("/api/settings", { prefectures: [v.pref.trim()], keywords: [], onboarded: true }) : r1;
    setSaving(false);
    if (!r2.ok) {
      const j = await r2.json().catch(() => ({}));
      setErr(friendly(j.error, "保存できませんでした。もう一度お試しください。"));
      return;
    }
    onDone();
  }

  const input = (f: Field) => (
    <label key={f.key} className="block">
      <div className="field-label">
        {label(f)}
        {f.required && <span className="must">必須</span>}
      </div>
      {f.rows ? (
        <textarea rows={f.rows} value={v[f.key] || ""} placeholder={f.hint} onChange={(e) => set(f.key, e.target.value)} />
      ) : (
        <input value={v[f.key] || ""} placeholder={f.hint} onChange={(e) => set(f.key, e.target.value)} />
      )}
    </label>
  );
  const by = (k: string) => FORM_FIELDS.find((f) => f.key === k)!;

  return (
    <section className="space-y-5">
      <div className="flex items-center gap-3">
        <span className="grid place-items-center rounded-xl" style={{ width: 52, height: 52, background: "var(--accent-soft)", color: "var(--accent)", flex: "none" }}>
          <Icon name="shop" size={30} />
        </span>
        <div>
          <h2 className="text-xl font-bold">{first ? "事業のことを教えてください" : "事業のことを入れ直す"}</h2>
          <p className="muted text-sm">これをもとに、合う補助金を探します</p>
        </div>
      </div>

      <div className="card px-4 py-5 sm:px-6 space-y-5">
        {input(by("name"))}
        <div>
          <div className="field-label">
            {label(by("entity"))}
            <span className="must">必須</span>
          </div>
          <div className="choices">
            {ENTITIES.map((e) => (
              <button key={e} type="button" className={`choice ${v.entity === e ? "on" : ""}`} onClick={() => set("entity", e)}>
                {e}
              </button>
            ))}
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <label className="block">
            <div className="field-label">
              都道府県<span className="must">必須</span>
            </div>
            <select value={v.pref || ""} onChange={(e) => set("pref", e.target.value)}>
              <option value="">えらぶ</option>
              {PREFS.map((p) => (
                <option key={p} value={p}>{p}</option>
              ))}
            </select>
          </label>
          {input(by("city"))}
        </div>
        {input(by("industry"))}
        {input(by("employees"))}
        {input(by("plans"))}

        <details className="more">
          <summary>
            <Icon name="down" size={18} />
            くわしく書く
          </summary>
          <div className="space-y-5">
            <p className="muted text-sm">書くほど、合うものが見つかりやすくなります。空のままでも使えます。</p>
            {FORM_FIELDS.filter((f) => !f.main).map(input)}
          </div>
        </details>
      </div>

      <div className="note plain">
        <Icon name="info" size={20} />
        <span>入れた内容は、このパソコンに保存されます。AI（Codex）に読ませるときだけ送られます。</span>
      </div>
      {err && (
        <div className="note">
          <Icon name="alert" size={20} />
          <span>{err}</span>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-3">
        <button className="btn btn-primary btn-big" style={{ flex: "1 1 16rem" }} disabled={saving || missing.length > 0} onClick={submit}>
          {saving ? <Spinner /> : <Icon name="search" />}
          {first ? "保存して 補助金を調べる" : "保存する"}
        </button>
        {onCancel && (
          <button className="btn" onClick={onCancel}>
            やめる
          </button>
        )}
      </div>
      {missing.length > 0 && <p className="muted text-sm">あと {missing.map((m) => label(m)).join("・")} を入れると進めます</p>}
    </section>
  );
}

function Ring({ score }: { score: number }) {
  const r = 34;
  const c = 2 * Math.PI * r;
  const color = score >= 75 ? "var(--ok)" : score >= 60 ? "var(--accent)" : "var(--warn)";
  return (
    <div className="gauge" role="img" aria-label={`合う度 ${score}点`}>
      <svg viewBox="0 0 84 84">
        <circle cx="42" cy="42" r={r} fill="none" stroke="var(--soft)" strokeWidth="9" />
        <circle cx="42" cy="42" r={r} fill="none" stroke={color} strokeWidth="9" strokeLinecap="round" strokeDasharray={`${(c * score) / 100} ${c}`} />
      </svg>
      <div className="txt">
        <div>
          <div className="l">合う度</div>
          <div className="n">{score}</div>
        </div>
      </div>
    </div>
  );
}

const PHASES: [string, string][] = [
  ["キーワード", "調べる言葉を決める"],
  ["Jグランツ検索", "国の補助金サイトを調べる"],
  ["Web調査", "Web でも探す"],
  ["採点", "合うかどうか点をつける"],
];

function ResearchPanel({ job, web, now }: { job: ResearchJob; web: boolean; now: number }) {
  const phases = PHASES.filter(([k]) => web || k !== "Web調査");
  const idx = phases.findIndex(([k]) => k === job.phase);
  const last = [...job.log].reverse().find((l) => !/失敗|エラー|error|exit/i.test(l));
  return (
    <div className="card px-4 py-5 sm:px-6 space-y-4">
      <div className="flex items-center gap-3">
        <span style={{ color: "var(--accent)" }}>
          <Spinner size={30} />
        </span>
        <div>
          <div className="text-lg font-bold">補助金を調べています</div>
          <div className="muted text-sm">{minutesSince(job.startedAt, now)}分たちました（ふつう 5〜10分）</div>
        </div>
      </div>
      <div className="phases">
        {phases.map(([k, label], i) => (
          <div key={k} className={`phase ${i < idx ? "done" : i === idx ? "now" : ""}`}>
            <span className="ph-dot">{i < idx ? <Icon name="check" size={20} /> : i === idx ? <Spinner size={18} /> : <i />}</span>
            {label}
          </div>
        ))}
      </div>
      {last && <div className="muted text-sm">{last.replace(/^\[[^\]]*\]\s*/, "")}</div>}
      <p className="muted text-sm">この画面を開いたまま、お待ちください。</p>
      <details className="more">
        <summary>
          <Icon name="down" size={18} />
          くわしい記録
        </summary>
        <pre className="log">{job.log.slice(-40).join("\n")}</pre>
      </details>
    </div>
  );
}

function DocViewer({ app, onOpenFolder }: { app: ApplicationView; onOpenFolder: () => void }) {
  const [docs, setDocs] = useState<DocFile[] | null>(null);
  const [cur, setCur] = useState<string | null>(null);
  const [html, setHtml] = useState<string>("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    let alive = true;
    fetch(`/api/applications/docs?id=${encodeURIComponent(app.id)}`)
      .then((r) => r.json())
      .then((r) => {
        if (!alive) return;
        const list: DocFile[] = r.docs ?? [];
        setDocs(list);
        setCur(list.find((d) => d.readable)?.name ?? null);
      })
      .catch(() => alive && setDocs([]));
    return () => {
      alive = false;
    };
  }, [app.id]);

  useEffect(() => {
    if (!cur) return;
    let alive = true;
    setLoading(true);
    fetch(`/api/applications/docs?id=${encodeURIComponent(app.id)}&name=${encodeURIComponent(cur)}`)
      .then((r) => r.json())
      .then((r) => {
        if (!alive) return;
        setHtml(r.text ? mdToHtml(r.text) : "<p>この書類は、フォルダから開いてください。</p>");
        setLoading(false);
      })
      .catch(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, [app.id, cur]);

  if (!docs) return <div className="muted mt-4"><Spinner size={18} /> 読みこんでいます</div>;
  const readable = docs.filter((d) => d.readable);
  const others = docs.filter((d) => !d.readable);
  return (
    <div className="mt-4 space-y-3">
      {readable.length > 0 && (
        <>
          <div className="doctabs">
            {readable.map((d) => (
              <button key={d.name} className={`doctab ${cur === d.name ? "on" : ""}`} onClick={() => setCur(d.name)}>
                <Icon name="doc" size={18} />
                {d.label}
              </button>
            ))}
          </div>
          <div className="paper" style={{ opacity: loading ? 0.5 : 1 }} dangerouslySetInnerHTML={{ __html: html }} />
        </>
      )}
      {others.length > 0 && (
        <div className="card px-4 py-3">
          <div className="font-bold mb-1">Word・Excel などの書類</div>
          {others.map((d) => (
            <div key={d.name} className="filerow">
              <span className="chip">{d.kind}</span>
              <span className="nm">{d.name}</span>
            </div>
          ))}
          <button className="btn btn-sm mt-3" onClick={onOpenFolder}>
            <Icon name="folder" size={18} />
            フォルダを開く
          </button>
        </div>
      )}
      {docs.length === 0 && <div className="muted">書類が見つかりませんでした。</div>}
    </div>
  );
}

export default function Page() {
  const [tab, setTab] = useState<Tab>("proposals");
  const [day, setDay] = useState<ProposalDay | null>(null);
  const [job, setJob] = useState<ResearchJob | null>(null);
  const [apps, setApps] = useState<ApplicationView[]>([]);
  const [appsLabel, setAppsLabel] = useState("");
  const [settings, setSettings] = useState<Settings | null>(null);
  const [profile, setProfile] = useState("");
  const [profileDirty, setProfileDirty] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [openDocs, setOpenDocs] = useState<string | null>(null);
  const [toast, setToast] = useState<Toast | null>(null);
  const [forceForm, setForceForm] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  // 会員でないとき（mode が full 以外）は、作る・変える操作が断られる。上に「会員専用」の案内を出す
  const [license, setLicense] = useState<{ mode: string; message: string; joinUrl?: string } | null>(null);
  const locked = !!license && license.mode !== "full";
  const first = !!settings && !settings.onboarded;
  const showForm = !!settings && !locked && (first || forceForm);

  const load = useCallback(async () => {
    const [p, j, a, s, pr] = await Promise.all([
      fetch("/api/proposals").then((r) => r.json()),
      fetch("/api/research").then((r) => r.json()),
      fetch("/api/applications").then((r) => r.json()),
      fetch("/api/settings").then((r) => r.json()),
      fetch("/api/profile").then((r) => r.json()),
    ]);
    setDay(p.day);
    setJob(j);
    setApps(a.applications);
    setAppsLabel(a.rootLabel || "");
    setSettings(s);
    if (!profileDirty) setProfile(pr.profile);
    fetch("/api/license")
      .then((r) => r.json())
      .then(setLicense)
      .catch(() => {});
  }, [profileDirty]);

  useEffect(() => {
    load();
  }, [load]);

  // 動いている間は 3 秒ごとに更新し、たった時間も進める
  const working = !!job?.running || apps.some((a) => a.state === "preparing" || a.state === "drafting");
  useEffect(() => {
    if (!working) return;
    const t = setInterval(() => {
      setNow(Date.now());
      load();
    }, 3000);
    return () => clearInterval(t);
  }, [working, load]);

  const say = useCallback((text: string, undo?: () => void) => {
    setToast({ text, undo });
    setTimeout(() => setToast((t) => (t && t.text === text ? null : t)), undo ? 8000 : 4000);
  }, []);

  async function runResearch() {
    setBusy("research");
    setNow(Date.now());
    const r = await fetch("/api/research", { method: "POST" });
    const j = await r.json().catch(() => ({}));
    if (j.error) say(friendly(j.error, "調べ始められませんでした。もう一度お試しください。"));
    setBusy(null);
    load();
  }

  async function decide(p: Proposal, decision: "apply" | "skip" | "undo") {
    setBusy(p.id);
    const r = await fetch("/api/decide", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ proposal: p, decision }),
    });
    const j = await r.json().catch(() => ({}));
    if (j.error) say(friendly(j.error, j.error));
    else if (decision === "apply") {
      setNow(Date.now());
      setTab("applications");
      window.scrollTo(0, 0);
    } else if (decision === "skip") say("見送りました", () => decide(p, "undo"));
    else setToast(null);
    setBusy(null);
    load();
  }

  async function retry(id: string) {
    setBusy(id);
    const r = await fetch("/api/applications", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ id }) });
    const j = await r.json().catch(() => ({}));
    if (j.error) say(friendly(j.error, j.error));
    setNow(Date.now());
    setBusy(null);
    load();
  }

  async function saveProfile() {
    setBusy("profile");
    const r = await fetch("/api/profile", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ profile }) });
    setBusy(null);
    if (!r.ok) {
      const j = await r.json().catch(() => ({}));
      say(friendly(j.error, "保存できませんでした"));
      load();
      return;
    }
    setProfileDirty(false);
    say("保存しました。次に調べるときから使います");
  }

  async function saveSettings(patch: Partial<Settings>) {
    const r = await fetch("/api/settings", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(patch) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) {
      say(friendly(j.error, "保存できませんでした"));
      load();
      return;
    }
    setSettings(j);
  }

  async function openFolder(id?: string) {
    const r = await fetch("/api/open", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ id }) });
    if (!r.ok) say("フォルダを開けませんでした");
  }

  const go = (t: Tab) => {
    setForceForm(false);
    setTab(t);
  };
  const appsWorking = apps.some((a) => a.state === "drafting" || a.state === "preparing");
  const steps: [Tab, string, string][] = [
    ["profile", "shop", "事業のこと"],
    ["proposals", "search", "補助金"],
    ["applications", "doc", "書類"],
  ];
  const activeStep: Tab = showForm ? "profile" : tab;

  return (
    <main className="mx-auto w-full max-w-3xl px-4 py-6 flex-1">
      <header className="mb-5 flex items-center gap-3">
        <span className="grid place-items-center rounded-xl" style={{ width: 48, height: 48, background: "var(--accent)", color: "var(--on-accent)", flex: "none" }}>
          <Icon name="coin" size={30} />
        </span>
        <div>
          <h1 className="text-2xl font-bold" style={{ lineHeight: 1.3 }}>Grant Hunter</h1>
          <p className="muted text-sm">補助金を探して、申請書類の下書きまで</p>
        </div>
      </header>

      {locked && <MemberBanner joinUrl={license?.joinUrl} onActivated={load} />}

      <nav className="mb-6">
        <div className="nav">
          {steps.map(([k, icon, label], i) => (
            <button key={k} className={`tab ${activeStep === k ? "active" : ""}`} disabled={first && k !== "profile"} onClick={() => go(k)}>
              <span className="num">{i + 1}</span>
              {k === "applications" && appsWorking && activeStep !== k && (
                <span className="dot">
                  <Spinner size={16} />
                </span>
              )}
              <Icon name={icon} size={24} />
              {label}
            </button>
          ))}
        </div>
        <div className="nav-sub">
          <button className={`tab tab-sub ${activeStep === "programs" ? "active" : ""}`} disabled={first} onClick={() => go("programs")}>
            <Icon name="flag" size={18} />
            プログラム応募
          </button>
          <button className={`tab tab-sub ${activeStep === "settings" ? "active" : ""}`} disabled={first} onClick={() => go("settings")}>
            <Icon name="gear" size={18} />
            設定
          </button>
        </div>
      </nav>

      {toast && (
        <div className="toast" role="status">
          <span>{toast.text}</span>
          {toast.undo && (
            <button className="btn btn-sm" onClick={toast.undo}>
              元に戻す
            </button>
          )}
        </div>
      )}

      {showForm ? (
        <ProfileForm
          key={first ? "first" : "again"}
          initial={first ? {} : parseProfile(profile)}
          first={first}
          onCancel={first ? undefined : () => setForceForm(false)}
          onDone={async () => {
            const wasFirst = first;
            setForceForm(false);
            setProfileDirty(false);
            window.scrollTo(0, 0);
            if (wasFirst) {
              // 最初は、ボタンを押し直さなくても、そのまま調べ始める
              setTab("proposals");
              await load();
              runResearch();
            } else {
              say("保存しました。次に調べるときから使います");
              load();
            }
          }}
        />
      ) : null}

      {!showForm && tab === "proposals" && (
        <section className="space-y-5">
          {job?.running ? (
            <ResearchPanel job={job} web={!!settings?.webResearch} now={now} />
          ) : day ? (
            <div className="card px-4 py-4 sm:px-6 flex flex-wrap items-center gap-3 justify-between">
              <div className="flex items-center gap-3">
                <span className="text-lg font-bold">{dayLabel(day.date)}に調べました</span>
                <span className="chip green">{day.proposals.length}件</span>
              </div>
              <button className="btn" onClick={runResearch} disabled={busy === "research" || locked}>
                <Icon name="redo" size={20} />
                もう一度調べる
              </button>
            </div>
          ) : (
            <div className="card px-5 py-8 text-center space-y-4">
              <span className="inline-grid place-items-center rounded-full" style={{ width: 84, height: 84, background: "var(--accent-soft)", color: "var(--accent)" }}>
                <Icon name="search" size={44} />
              </span>
              <h2 className="text-xl font-bold">合いそうな補助金を、AI が探します</h2>
              <div>
                <button className="btn btn-primary btn-big" onClick={runResearch} disabled={busy === "research" || locked}>
                  <Icon name="search" />
                  補助金を調べる
                </button>
              </div>
              <p className="muted text-sm">5〜10分ほどかかります</p>
            </div>
          )}

          {job?.error && !job.running && (
            <div className="note">
              <Icon name="alert" size={20} />
              <span>{friendly(job.error, "うまく調べられませんでした。少し待ってから、もう一度お試しください。")}</span>
            </div>
          )}

          {day?.stats.jgrantsDown && !job?.running && (
            <div className="note plain">
              <Icon name="info" size={20} />
              <span>国の補助金サイトにつながらなかったので、Web で見つけた分だけを出しています。時間をおいて、もう一度調べてみてください。</span>
            </div>
          )}

          {day && day.proposals.length > 0 && !job?.running && (
            <div className="note">
              <Icon name="alert" size={20} />
              <span>金額・締切・条件は変わります。申請の前に、最新の公募要領で必ず確かめてください。</span>
            </div>
          )}

          {!job?.running &&
            day?.proposals.map((p) => {
              const dl = deadlineOf(p.deadline);
              return (
                <article key={p.id} className="card px-4 py-5 sm:px-6">
                  <div className="flex items-center gap-4">
                    <Ring score={p.score} />
                    <div className="flex-1 min-w-0">
                      <h2 className="text-lg font-bold">{p.title}</h2>
                      <div className="flex flex-wrap gap-2 mt-2">
                        <span className="chip green">{p.category === "生活" ? "くらし向け" : p.category === "両方" ? "事業・くらし" : "事業向け"}</span>
                        <span className={`chip ${p.hurdle === "高" ? "warn" : ""}`}>手間 {p.hurdle === "低" ? "少なめ" : p.hurdle === "高" ? "多め" : "ふつう"}</span>
                        <span className="chip">{p.source === "jgrants" ? "国の補助金サイト" : "Web で見つけた"}</span>
                      </div>
                    </div>
                  </div>
                  <div className="facts mt-4">
                    <div className="fact">
                      <div className="k"><Icon name="coin" size={15} />上限</div>
                      <div className="v">{yen(p.maxLimit)}</div>
                    </div>
                    <div className={`fact ${dl.near ? "warn" : ""}`}>
                      <div className="k"><Icon name="clock" size={15} />締切</div>
                      <div className="v">{dl.date}</div>
                      {dl.rest && <div className="s">{dl.rest}</div>}
                    </div>
                    <div className="fact">
                      <div className="k"><Icon name="pin" size={15} />地域</div>
                      <div className="v" style={{ fontSize: areaOf(p.area).length > 5 ? "0.8rem" : "0.95rem", lineHeight: 1.9 }}>{areaOf(p.area)}</div>
                    </div>
                  </div>
                  <p className="mt-3">{p.reason}</p>
                  {p.suggestedUse && (
                    <div className="usebox mt-3">
                      <div className="k"><Icon name="spark" size={16} />使い道の例</div>
                      {p.suggestedUse}
                    </div>
                  )}
                  {p.institution && <div className="muted text-sm mt-2">{p.institution}</div>}
                  <div className="flex flex-wrap gap-2 mt-4">
                    <button className="btn btn-primary" style={{ flex: "1 1 100%" }} disabled={busy === p.id || locked} onClick={() => decide(p, "apply")}>
                      <Icon name="pen" size={20} />
                      下書きを作る
                    </button>
                    <a className="btn btn-sm" style={{ flex: "1 1 8rem" }} href={p.url} target="_blank" rel="noreferrer">
                      <Icon name="out" size={18} />
                      公式ページ
                    </a>
                    <button className="btn btn-sm btn-ghost" style={{ flex: "1 1 8rem" }} disabled={busy === p.id || locked} onClick={() => decide(p, "skip")}>
                      <Icon name="skip" size={18} />
                      見送る
                    </button>
                  </div>
                </article>
              );
            })}
          {day && day.proposals.length === 0 && !job?.running && (
            <div className="card px-6 py-8 text-center muted">いま出せる、合いそうな補助金は見つかりませんでした。「事業のこと」をくわしく書くと、見つかりやすくなります。</div>
          )}
        </section>
      )}

      {!showForm && tab === "applications" && (
        <section className="space-y-4">
          {apps.length === 0 && (
            <div className="card px-5 py-8 text-center space-y-3">
              <span className="inline-grid place-items-center rounded-full" style={{ width: 84, height: 84, background: "var(--accent-soft)", color: "var(--accent)" }}>
                <Icon name="doc" size={44} />
              </span>
              <h2 className="text-xl font-bold">まだ書類はありません</h2>
              <p className="muted">「補助金」で「下書きを作る」を押すと、ここに並びます</p>
              <div>
                <button className="btn btn-primary" onClick={() => go("proposals")}>
                  <Icon name="search" size={20} />
                  補助金を見る
                </button>
              </div>
            </div>
          )}
          {apps.map((a) => {
            const dl = deadlineOf(a.deadline);
            const run = a.state === "preparing" || a.state === "drafting";
            const mins = minutesSince(a.createdAt, now);
            return (
              <article key={a.folder} className="card px-4 py-5 sm:px-6">
                <div className="flex flex-wrap gap-2 mb-2">
                  {a.state === "done" ? (
                    <span className="chip green"><Icon name="check" size={16} />できあがり</span>
                  ) : a.state === "error" ? (
                    <span className="chip warn"><Icon name="alert" size={16} />作れませんでした</span>
                  ) : (
                    <span className="chip green"><Spinner size={15} />作っています</span>
                  )}
                  {a.deadline && <span className={`chip ${dl.near ? "warn" : ""}`}><Icon name="clock" size={15} />締切 {dl.date}{dl.rest ? `（${dl.rest}）` : ""}</span>}
                </div>
                <h2 className="text-lg font-bold">{a.title}</h2>

                {run && (
                  <div className="mt-3 space-y-3">
                    <div className="phases">
                      <div className={`phase ${a.state === "preparing" ? "now" : "done"}`}>
                        <span className="ph-dot">{a.state === "preparing" ? <Spinner size={18} /> : <Icon name="check" size={20} />}</span>
                        募集の資料を集める
                      </div>
                      <div className={`phase ${a.state === "drafting" ? "now" : ""}`}>
                        <span className="ph-dot">{a.state === "drafting" ? <Spinner size={18} /> : <i />}</span>
                        AI が下書きを書く
                      </div>
                    </div>
                    <p className="muted text-sm">{mins}分たちました（ふつう 10〜20分）。ほかの画面を見ていても進みます。</p>
                  </div>
                )}

                {a.state === "done" && (
                  <>
                    <div className="sumrow mt-3">
                      <div className="sum">
                        <span className="n">{a.docCount}</span>
                        <span className="l">書類が<br />できました</span>
                      </div>
                      <div className={`sum ${a.todoCount > 0 ? "warn" : ""}`}>
                        <span className="n">{a.todoCount}</span>
                        <span className="l">自分で確かめる<br />ところ</span>
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-2 mt-4">
                      <button className="btn btn-primary" style={{ flex: "1 1 100%" }} onClick={() => setOpenDocs(openDocs === a.id ? null : a.id)}>
                        <Icon name={openDocs === a.id ? "x" : "eye"} size={20} />
                        {openDocs === a.id ? "書類を閉じる" : "書類を見る"}
                      </button>
                      <button className="btn btn-sm" style={{ flex: "1 1 8rem" }} onClick={() => openFolder(a.id)}>
                        <Icon name="folder" size={18} />
                        フォルダを開く
                      </button>
                      <a className="btn btn-sm" style={{ flex: "1 1 8rem" }} href={a.url} target="_blank" rel="noreferrer">
                        <Icon name="out" size={18} />
                        公式ページ
                      </a>
                    </div>
                  </>
                )}

                {a.state === "error" && (
                  <div className="mt-3 space-y-3">
                    <div className="note">
                      <Icon name="alert" size={20} />
                      <span>うまく作れませんでした。少し待ってから、もう一度お試しください。</span>
                    </div>
                    {!a.id.startsWith("entry:") && (
                      <button className="btn btn-primary" disabled={busy === a.id || locked} onClick={() => retry(a.id)}>
                        <Icon name="redo" size={20} />
                        もう一度作る
                      </button>
                    )}
                  </div>
                )}

                {openDocs === a.id && a.state === "done" && <DocViewer app={a} onOpenFolder={() => openFolder(a.id)} />}

                <div className="muted text-sm mt-3 flex items-start gap-2">
                  <Icon name="folder" size={16} />
                  <span style={{ wordBreak: "break-all" }}>{a.folderLabel}</span>
                </div>
                {a.log.length > 0 && (
                  <details className="more mt-2">
                    <summary>
                      <Icon name="down" size={18} />
                      くわしい記録
                    </summary>
                    <pre className="log">{a.log.slice(-80).join("\n")}</pre>
                  </details>
                )}
              </article>
            );
          })}
          {apps.length > 0 && (
            <div className="note plain">
              <Icon name="folder" size={20} />
              <span>書類は「{appsLabel}」に、補助金ごとのフォルダで入ります。提出は、ご自身で行います。</span>
            </div>
          )}
        </section>
      )}

      {!showForm && tab === "programs" && <ProgramsTab say={say} onExported={load} />}

      {!showForm && tab === "profile" && (
        <section className="space-y-4">
          <div className="flex items-center gap-3">
            <span className="grid place-items-center rounded-xl" style={{ width: 52, height: 52, background: "var(--accent-soft)", color: "var(--accent)", flex: "none" }}>
              <Icon name="shop" size={30} />
            </span>
            <div>
              <h2 className="text-xl font-bold">事業のこと</h2>
              <p className="muted text-sm">これをもとに、合う補助金を探します。自由に書き足せます</p>
            </div>
          </div>
          <textarea
            value={profile}
            onChange={(e) => {
              setProfile(e.target.value);
              setProfileDirty(true);
            }}
            rows={18}
          />
          <div className="flex flex-wrap gap-3 items-center">
            <button className="btn btn-primary" onClick={saveProfile} disabled={!profileDirty || busy === "profile" || locked}>
              <Icon name="save" size={20} />
              保存する
            </button>
            <button className="btn" onClick={() => setForceForm(true)} disabled={locked}>
              <Icon name="list" size={20} />
              質問で入れ直す
            </button>
            {profileDirty && <span className="chip warn">まだ保存していません</span>}
          </div>
        </section>
      )}

      {!showForm && tab === "settings" && settings && (
        <section className="space-y-4">
          <div className="card px-4 py-5 sm:px-6 space-y-5">
            <label className="flex items-center gap-3">
              <input type="checkbox" checked={settings.dailyEnabled} onChange={(e) => saveSettings({ dailyEnabled: e.target.checked })} />
              <span className="font-bold">毎日、自動で調べる</span>
            </label>
            <p className="muted text-sm" style={{ marginTop: "0.2rem" }}>このアプリを開いている間、決めた時刻に調べます</p>
            <div className="grid sm:grid-cols-2 gap-5">
              <label>
                <div className="field-label">調べる時刻</div>
                <input type="time" value={settings.dailyTime} onChange={(e) => saveSettings({ dailyTime: e.target.value })} />
              </label>
              <label>
                <div className="field-label">調べる都道府県</div>
                <input
                  value={settings.prefectures.join("、")}
                  placeholder="例: 〇〇県"
                  onChange={(e) => saveSettings({ prefectures: e.target.value.split(/[、,]/).map((s) => s.trim()).filter(Boolean) })}
                />
              </label>
            </div>
            <label className="flex items-center gap-3">
              <input type="checkbox" checked={settings.webResearch} onChange={(e) => saveSettings({ webResearch: e.target.checked })} />
              <span>Web でも探す（市や町、財団のもの。数分のびます）</span>
            </label>
            <label className="flex items-center gap-3">
              <input type="checkbox" checked={settings.notifyMac} onChange={(e) => saveSettings({ notifyMac: e.target.checked })} />
              <span>できたら、お知らせを出す（Mac）</span>
            </label>
            <div className="muted text-sm">さいごに調べた日時: {settings.lastRunAt ? new Date(settings.lastRunAt).toLocaleString("ja-JP") : "まだ"}</div>
            <details className="more">
              <summary>
                <Icon name="down" size={18} />
                くわしい設定
              </summary>
              <div className="space-y-5">
                <label className="block">
                  <div className="field-label">合う度が何点から出すか（{settings.minScore}点）</div>
                  <input type="range" min={30} max={90} value={settings.minScore} onChange={(e) => saveSettings({ minScore: Number(e.target.value) })} />
                </label>
                <label className="block">
                  <div className="field-label">1回に出す件数（多くて）</div>
                  <input type="number" min={3} max={30} value={settings.maxProposals} onChange={(e) => saveSettings({ maxProposals: Number(e.target.value) })} />
                </label>
                <label className="block">
                  <div className="field-label">調べる言葉</div>
                  <textarea
                    rows={3}
                    value={settings.keywords.join("、")}
                    placeholder="空のままなら自動で決めます"
                    onChange={(e) => saveSettings({ keywords: e.target.value.split(/[、,]/).map((s) => s.trim()).filter(Boolean) })}
                  />
                </label>
                <label className="block">
                  <div className="field-label">AI のモデル</div>
                  <input value={settings.model} placeholder="空のままなら自動" onChange={(e) => saveSettings({ model: e.target.value })} />
                </label>
              </div>
            </details>
          </div>
        </section>
      )}
    </main>
  );
}
