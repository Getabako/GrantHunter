"use client";

import { useState } from "react";

const JOIN_URL = "https://service.if-juku.net/Ashura";

/** 会員でないときに画面の上へ出す案内（作ったものを見る・フォルダを開く・消すはできる） */
export function MemberBanner({ joinUrl, onActivated }: { joinUrl?: string; onActivated: () => void }) {
  const [email, setEmail] = useState("");
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);

  async function activate() {
    setBusy(true);
    setMsg("確かめています");
    try {
      const r = await fetch("/api/activate", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email }) }).then((x) => x.json());
      setMsg(r.message || "");
      if (r.activated) onActivated();
    } catch {
      setMsg("つながりませんでした。もう一度お試しください");
    }
    setBusy(false);
  }

  const raised = { boxShadow: "0 3px 0 rgba(0,0,0,0.25)", minHeight: "48px" };
  return (
    <section className="card px-5 py-4 mb-6" style={{ borderWidth: 2, borderColor: "var(--accent)", background: "var(--accent-soft)" }}>
      <div className="flex items-center gap-3 text-lg font-bold">
        <svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ flex: "none" }}>
          <rect x="4" y="11" width="16" height="10" rx="2" />
          <path d="M8 11V7a4 4 0 0 1 8 0v4" />
        </svg>
        <span>会員専用です。作ったものは、そのまま残っています</span>
      </div>
      <div className="flex flex-wrap items-center gap-3 mt-3">
        <input
          type="email"
          autoComplete="email"
          placeholder="会員のメールアドレス"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !busy) activate();
          }}
          style={{ flex: "1 1 14rem", width: "auto", background: "#fff", color: "#1d1b16", boxShadow: "inset 0 2px 4px rgba(0,0,0,0.12)" }}
        />
        <button className="btn btn-primary" style={raised} disabled={busy} onClick={activate}>
          認証
        </button>
        <a className="btn" style={raised} href={joinUrl || JOIN_URL} target="_blank" rel="noopener noreferrer">
          会員に戻る
        </a>
      </div>
      {msg && <p className="mt-2">{msg}</p>}
    </section>
  );
}
