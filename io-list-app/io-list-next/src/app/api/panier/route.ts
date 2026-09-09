import { NextResponse } from "next/server";
import { readJson, writeJson, log } from "@/lib/storage";
import type { PanierItem } from "@/lib/domain";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const FILE = "panier.json";

export async function GET() {
  return NextResponse.json(readJson<{ items: PanierItem[] }>(FILE, { items: [] }).items);
}

export async function PUT(req: Request) {
  const { items } = await req.json();
  writeJson(FILE, { items: (items || []) as PanierItem[] });
  log(`Panier enregistré : ${(items || []).length} ligne(s)`, "INFO", "panier");
  return NextResponse.json({ success: true, count: (items || []).length });
}
