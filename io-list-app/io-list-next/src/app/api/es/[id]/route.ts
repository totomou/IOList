import { NextResponse } from "next/server";
import { readJson, writeJson, log } from "@/lib/storage";
import type { Signal } from "@/lib/domain";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const FILE = "es_list.json";
const getSignaux = () => readJson<{ signaux: Signal[] }>(FILE, { signaux: [] }).signaux;
const saveSignaux = (signaux: Signal[]) => writeJson(FILE, { signaux });

export async function PUT(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const body = await req.json();
  const signaux = getSignaux();
  const s = signaux.find((x) => x.id === id);
  if (!s) return NextResponse.json({ error: "Non trouvé" }, { status: 404 });
  Object.assign(s, body);
  saveSignaux(signaux);
  return NextResponse.json(s);
}

export async function DELETE(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const signaux = getSignaux().filter((s) => s.id !== id);
  saveSignaux(signaux);
  log(`Signal supprimé : ${id}`, "WARNING", "es_list");
  return NextResponse.json({ success: true });
}
