import { NextResponse } from "next/server";
import { readJson, writeJson } from "@/lib/storage";
import type { LogEntry } from "@/lib/domain";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(req: Request) {
  const logs = readJson<LogEntry[]>("logs.json", []);
  const { searchParams } = new URL(req.url);
  const niveau = searchParams.get("niveau");
  const module = searchParams.get("module");
  const limit = parseInt(searchParams.get("limit") || "100") || 100;

  let filtered = logs;
  if (niveau && niveau !== "Tous") filtered = filtered.filter((l) => l.niveau === niveau);
  if (module && module !== "Tous") filtered = filtered.filter((l) => l.module === module);
  return NextResponse.json(filtered.slice(-limit).reverse());
}

export async function DELETE() {
  writeJson("logs.json", []);
  return NextResponse.json({ success: true });
}
