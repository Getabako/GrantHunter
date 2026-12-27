import { NextResponse } from "next/server";
import { getSettings, saveSettings } from "@/lib/settings";
import type { Settings } from "@/lib/types";
import { requireMember } from "@/lib/ashura/guard";

export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json(getSettings());
}

export async function POST(req: Request) {
  const locked = await requireMember();
  if (locked) return locked;
  const patch = (await req.json()) as Partial<Settings>;
  delete (patch as Record<string, unknown>).lastRunAt;
  return NextResponse.json(saveSettings(patch));
}
