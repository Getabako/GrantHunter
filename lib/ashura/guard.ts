// 会員専用の受付口（全奥義共通の決まり・2026-12-27）
// 作る・生成する・変える・書き出す route の先頭で呼ぶ。
// 会員でなければ 403 を返す（見る・保存する・消す・会員認証の route では呼ばない）。
import { resolveLicense, LOCK_MESSAGE, type LicenseResult } from "./license";

export async function memberLicense(): Promise<LicenseResult> {
  try {
    return await resolveLicense();
  } catch {
    return { mode: "free", message: LOCK_MESSAGE };
  }
}

export function lockedResponse(): Response {
  return Response.json(
    { error: LOCK_MESSAGE, message: LOCK_MESSAGE, needMember: true, locked: true },
    { status: 403, headers: { "Cache-Control": "no-store" } },
  );
}

// 会員なら null、会員でなければ 403 の Response を返す
export async function requireMember(): Promise<Response | null> {
  const license = await memberLicense();
  return license.mode === "full" ? null : lockedResponse();
}
