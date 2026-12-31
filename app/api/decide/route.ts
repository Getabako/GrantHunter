import { NextResponse } from "next/server";
import { setDecision, clearDecision } from "@/lib/settings";
import { startApplication } from "@/lib/apply";
import type { Proposal } from "@/lib/types";
import { requireMember } from "@/lib/ashura/guard";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const locked = await requireMember();
  if (locked) return locked;
  const body = (await req.json()) as { proposal: Proposal; decision: "apply" | "skip" | "undo" };
  const p = body.proposal;
  if (!p?.id || !p.title) return NextResponse.json({ error: "うまく受け取れませんでした。もう一度お試しください" }, { status: 400 });
  if (body.decision === "undo") {
    // 「見送る」の取り消し
    clearDecision(p.id);
    return NextResponse.json({ ok: true });
  }
  if (body.decision === "skip") {
    setDecision({ id: p.id, decision: "skip", decidedAt: new Date().toISOString() });
    return NextResponse.json({ ok: true });
  }
  try {
    const st = startApplication(p, p);
    return NextResponse.json({ ok: true, application: { id: st.id } });
  } catch {
    return NextResponse.json({ error: "書類を作り始められませんでした。もう一度お試しください" }, { status: 500 });
  }
}
