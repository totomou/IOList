import { NextResponse } from "next/server";
import { archiveToFolder } from "@/lib/projectStore";
import { log } from "@/lib/storage";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const { folder } = await req.json();
  if (!folder || !String(folder).trim()) {
    return NextResponse.json({ error: "Dossier d'archivage non renseigné" }, { status: 400 });
  }
  try {
    const { path, index } = archiveToFolder(id, String(folder).trim());
    log(`Projet archivé : ${path}`, "SUCCESS", "projet");
    return NextResponse.json({ path, index });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}
