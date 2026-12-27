import { NextRequest, NextResponse } from "next/server";
import { activateByEmail } from "@/lib/ashura/license";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// メールアドレスによるアシュラ会員認証
export async function POST(req: NextRequest) {
  let email = "";
  try {
    const body = (await req.json()) as { email?: string };
    email = String(body?.email ?? "");
  } catch {}
  const result = await activateByEmail(email);
  return NextResponse.json(result);
}
