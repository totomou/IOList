import { NextResponse } from "next/server";
import { readJson, writeJson, log } from "@/lib/storage";
import type { Equipement } from "@/lib/domain";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const FILE = "equipements.json";

export async function GET() {
  return NextResponse.json(readJson<{ equipements: Equipement[] }>(FILE, { equipements: [] }).equipements);
}

export async function PUT(req: Request) {
  const { equipements } = await req.json();
  const list: Equipement[] = Array.isArray(equipements) ? equipements : [];
  writeJson(FILE, { equipements: list });
  log(`Équipements autonomes enregistrés : ${list.length}`, "INFO", "equipements");
  return NextResponse.json({ success: true, count: list.length });
}
