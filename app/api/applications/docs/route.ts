import { NextResponse } from "next/server";
import { getApplication, listDocs, readDoc } from "@/lib/apply";

export const dynamic = "force-dynamic";

/** できあがった書類の一覧（name なし）と、文章 1 つの中身（name あり）。見るだけなので会員でなくても使える */
export async function GET(req: Request) {
  const q = new URL(req.url).searchParams;
  const st = getApplication(q.get("id") || "");
  if (!st) return NextResponse.json({ error: "書類が見つかりません" }, { status: 404 });
  const name = q.get("name");
  if (!name) return NextResponse.json({ docs: listDocs(st.folder) });
  const text = readDoc(st.folder, name);
  if (text == null) return NextResponse.json({ error: "この書類は画面では開けません" }, { status: 404 });
  return NextResponse.json({ text });
}
