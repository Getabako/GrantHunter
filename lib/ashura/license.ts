// アシュラ会員ライセンス判定（GrantHunter版）
//
// 方針（フェイルオープン設計）:
//   - 2026-12-27: フリー版は廃止。会員（30 日無料中を含む）だけが作れる。
//     会員でないとき（mode: "free"）は、作る・変える操作をすべて断り、これまでに作ったものを
//     見る・保存する・消すことと、会員認証だけを通す（全奥義共通の決まり）
//   - サーバが明確に「invalid」と答えたときだけ会員でない扱いにする
//   - サーバに繋がらない/エラー/タイムアウト時は、30日以内の認証キャッシュが
//     あればフル版で動かす（会員に絶対に迷惑をかけない）
//   - キー未設定・一度も認証成功していない場合のみ会員でない扱い
//
// 会員キーの置き場所（優先順）:
//   1. 環境変数 ASHURA_MEMBER_KEY
//   2. リポジトリ直下の ashura-key.txt（会員はここに貼るだけ）
//   3. ~/.ashura/member.json の {"key": "..."}

import fs from "node:fs";
import os from "node:os";
import path from "node:path";

export const TOOL_NAME = "GrantHunter";
const CACHE_FILE = "granthunter-license-cache.json";
export const JOIN_URL = "https://service.if-juku.net/Ashura";
// 会員でないときに出す文（全奥義共通）
export const LOCK_MESSAGE =
  "アシュラ会員専用です。これまでに作ったものは、そのまま手元に残っています。続きを作るには会員に戻ってください。 " + JOIN_URL;
export const FREE_MESSAGE = LOCK_MESSAGE;
// 以前のフリー版のクレジット（廃止。古い呼び出しのために空で残す）
export const FREE_CREDIT = "";

const DEFAULT_LICENSE_URL =
  "https://script.google.com/macros/s/AKfycbw3cuKZaSqCgqFTK3C-uVjCKaea3MKNQD_1zl0nZiaJ2AMV6xQzmmKrXNHZjaoIeXsE/exec";

// GAS の転送だけで 3〜5 秒かかることがあるため 15 秒待つ（2026-11-11）
const VERIFY_TIMEOUT_MS = 15000;
const CACHE_TTL_DAYS = 30;

export type LicenseResult = {
  mode: "full" | "free";
  message: string;
  premiumPrompt?: string;
};

function ashuraHome(): string {
  return process.env.ASHURA_HOME || path.join(os.homedir(), ".ashura");
}

function cachePath(): string {
  return path.join(ashuraHome(), CACHE_FILE);
}

function licenseUrl(): string {
  return process.env.ASHURA_LICENSE_URL || DEFAULT_LICENSE_URL;
}

export function readMemberKey(): string {
  const envKey = (process.env.ASHURA_MEMBER_KEY || "").trim();
  if (envKey) return envKey;
  const candidates = [
    path.join(process.cwd(), "ashura-key.txt"),
    path.join(ashuraHome(), "member.json"),
  ];
  for (const p of candidates) {
    try {
      if (!fs.existsSync(p)) continue;
      const raw = fs.readFileSync(p, "utf8");
      if (p.endsWith(".json")) {
        const key = String(JSON.parse(raw).key || "").trim();
        if (key) return key;
      } else {
        const key = raw.trim().split(/\s+/)[0] || "";
        if (key) return key;
      }
    } catch {}
  }
  return "";
}

type Cache = { verifiedAt: number; premiumPrompt: string };

function readCache(): Cache | null {
  try {
    const c = JSON.parse(fs.readFileSync(cachePath(), "utf8")) as Cache;
    if (!c.verifiedAt) return null;
    const ageDays = (Date.now() - c.verifiedAt) / 86_400_000;
    return ageDays <= CACHE_TTL_DAYS ? c : null;
  } catch {
    return null;
  }
}

function writeCache(premiumPrompt: string) {
  try {
    fs.mkdirSync(ashuraHome(), { recursive: true });
    fs.writeFileSync(
      cachePath(),
      JSON.stringify({ verifiedAt: Date.now(), premiumPrompt } satisfies Cache),
    );
  } catch {}
}

function clearCache() {
  try { fs.rmSync(cachePath(), { force: true }); } catch {}
}

// メールアドレスで会員認証し、成功したらキーを ~/.ashura/member.json に保存する。
// 一度成功すれば全奥義が共通でこのキーを使う（以後は resolveLicense が full を返す）。
export async function activateByEmail(email: string): Promise<{ activated: boolean; message: string }> {
  const trimmed = String(email || "").trim();
  if (!trimmed || !trimmed.includes("@")) {
    return { activated: false, message: "メールアドレスの形式が正しくありません。" };
  }
  const url = licenseUrl();
  if (!url) return { activated: false, message: "認証サーバが未設定です。" };
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), VERIFY_TIMEOUT_MS);
    const res = await fetch(
      `${url}?action=activate&email=${encodeURIComponent(trimmed)}`,
      { signal: controller.signal, redirect: "follow" },
    );
    clearTimeout(timer);
    const data = (await res.json()) as {
      ok: boolean;
      status?: "active" | "invalid";
      reason?: string;
      key?: string;
    };
    if (data.ok && data.status === "active" && data.key) {
      fs.mkdirSync(ashuraHome(), { recursive: true });
      fs.writeFileSync(
        path.join(ashuraHome(), "member.json"),
        JSON.stringify({ key: data.key, email: trimmed }),
      );
      // サーバーが「会員」と答えたので、認証キャッシュも書く（直後の確認が遅れても会員でない扱いにしない）
      const prev = readCache();
      writeCache(prev?.premiumPrompt || "");
      forgetLicenseMemo();
      return {
        activated: true,
        message: "会員認証が完了しました。すべての奥義がフル機能で使えます。",
      };
    }
    if (data.ok && data.status === "invalid") {
      const why =
        data.reason === "membership_inactive"
          ? "会員契約が確認できませんでした（会費のお支払い状況をご確認ください）。"
          : "このメールアドレスは会員登録が見つかりませんでした。";
      return {
        activated: false,
        message: why + " 入会・再入会: https://service.if-juku.net/Ashura",
      };
    }
    throw new Error("server error");
  } catch {
    return {
      activated: false,
      message: "認証サーバに接続できませんでした。時間をおいて再度お試しください。",
    };
  }
}

async function verifyLicenseNow(state: { definitive?: boolean } = {}): Promise<LicenseResult> {
  const key = readMemberKey();
  if (!key) {
    return { mode: "free", message: LOCK_MESSAGE };
  }
  const url = licenseUrl();
  if (!url) {
    return { mode: "full", message: "ライセンスサーバ未設定（フル版で動作）" };
  }

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), VERIFY_TIMEOUT_MS);
    const res = await fetch(
      `${url}?action=verify&key=${encodeURIComponent(key)}`,
      { signal: controller.signal, redirect: "follow" },
    );
    clearTimeout(timer);
    const data = (await res.json()) as {
      ok: boolean;
      status?: "active" | "invalid";
      reason?: string;
      payload?: { premiumPrompt?: string };
    };

    if (data.ok && data.status === "active") {
      const premiumPrompt = data.payload?.premiumPrompt || "";
      writeCache(premiumPrompt);
      state.definitive = true;
      return { mode: "full", message: "会員認証OK（フル版で使えます）", premiumPrompt };
    }
    if (data.ok && data.status === "invalid") {
      clearCache();
      state.definitive = true;
      const why =
        data.reason === "membership_inactive"
          ? "会員期間が終了しています。"
          : "会員の登録が確認できませんでした。";
      return { mode: "free", message: why + " " + LOCK_MESSAGE };
    }
    throw new Error("license server error");
  } catch {
    const cache = readCache();
    if (cache) {
      return {
        mode: "full",
        message: "認証サーバに接続できないため、認証キャッシュでフル版動作中",
        premiumPrompt: cache.premiumPrompt,
      };
    }
    return { mode: "free", message: "認証サーバに接続できませんでした。会員の方は、つながる場所でもう一度お試しください。 " + LOCK_MESSAGE };
  }
}

// ---- 判定を覚える（2026-11-11）----
// サーバーが明確に答えた判定（会員・会員でない）だけを、会員キーごとに 5 分覚える。
// 5 分を過ぎたら、前の判定をすぐ返しつつ裏で確かめ直す（画面や生成を待たせない）。
// つながらなかった判定は覚えない（次の呼び出しで確かめ直す）。キーが変わったら使わない。
const LICENSE_MEMO_MS = 5 * 60 * 1000;
// 覚えた判定を使ってよいのは、最後にサーバーが答えてから 30 日まで（つながらないときのキャッシュの決まりと同じ）
const LICENSE_MEMO_MAX_MS = CACHE_TTL_DAYS * 86_400_000;
let licenseMemo: { key: string; at: number; result: LicenseResult } | null = null;
let licenseInflight: { key: string; promise: Promise<LicenseResult> } | null = null;
let licenseGen = 0;

function forgetLicenseMemo() {
  licenseMemo = null;
  licenseInflight = null;
  licenseGen++;
}

function refreshLicense(key: string): Promise<LicenseResult> {
  if (licenseInflight && licenseInflight.key === key) return licenseInflight.promise;
  const gen = licenseGen;
  const state = { definitive: false };
  const promise = verifyLicenseNow(state)
    .then((result) => {
      if (gen !== licenseGen) return result;
      if (state.definitive) licenseMemo = { key, at: Date.now(), result };
      // つながらなかったときの判定（キャッシュでフル版など）は、覚えた時刻は変えずに中身だけ新しくする
      else if (licenseMemo && licenseMemo.key === key) licenseMemo = { key, at: licenseMemo.at, result };
      return result;
    })
    .finally(() => {
      if (licenseInflight && licenseInflight.promise === promise) licenseInflight = null;
    });
  licenseInflight = { key, promise };
  return promise;
}

export async function resolveLicense(): Promise<LicenseResult> {
  const key = readMemberKey();
  if (licenseMemo && licenseMemo.key === key && Date.now() - licenseMemo.at < LICENSE_MEMO_MAX_MS) {
    if (Date.now() - licenseMemo.at < LICENSE_MEMO_MS) return licenseMemo.result;
    refreshLicense(key).catch(() => {});
    return licenseMemo.result;
  }
  return refreshLicense(key);
}
