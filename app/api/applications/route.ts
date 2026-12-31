import { NextResponse } from "next/server";
import { listApplicationViews, retryApplication } from "@/lib/apply";
import { requireMember } from "@/lib/ashura/guard";
import { paths, displayPath } from "@/lib/paths";

export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json({ applications: listApplicationViews(), rootLabel: displayPath(paths.appsRoot) });
}

/** うまく作れなかった書類を、もう一度作る */
export async function POST(req: Request) {
  const locked = await requireMember();
  if (locked) return locked;
  const { id } = (await req.json().catch(() => ({}))) as { id?: string };
  const st = id ? retryApplication(id) : null;
  if (!st) return NextResponse.json({ error: "作り直せませんでした" }, { status: 400 });
  return NextResponse.json({ ok: true });
}
