import { NextResponse } from "next/server";
import fs from "node:fs";
import { openFolder } from "@/lib/notify";
import { paths } from "@/lib/paths";
import { getApplication } from "@/lib/apply";

export const dynamic = "force-dynamic";

/** 申請フォルダ（id があればその補助金のフォルダ、無ければ親フォルダ）を Finder / エクスプローラーで開く */
export async function POST(req: Request) {
  const { id } = (await req.json().catch(() => ({}))) as { id?: string };
  const target = id ? getApplication(id)?.folder : paths.appsRoot;
  if (!target || !fs.existsSync(target)) return NextResponse.json({ error: "フォルダがありません" }, { status: 404 });
  openFolder(target);
  return NextResponse.json({ ok: true });
}
