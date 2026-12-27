import { NextResponse } from "next/server";
import { JOIN_URL } from "@/lib/ashura/license";
import { memberLicense } from "@/lib/ashura/guard";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// 現在の会員の状態（会員 full / 会員でない free）を返す
export async function GET() {
  const license = await memberLicense();
  return NextResponse.json({ mode: license.mode, message: license.message, joinUrl: JOIN_URL });
}
