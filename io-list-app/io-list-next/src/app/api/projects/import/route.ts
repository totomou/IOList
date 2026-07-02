import { NextResponse } from "next/server";
import { importBundle } from "@/lib/projectStore";
import { log } from "@/lib/storage";
import type { ProjectBundle } from "@/lib/domain";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST(req: Request) {
  const { bundle } = await req.json();
  if (!bundle || bundle.format !== "io-list-project") {
    return NextResponse.json({ error: "Fichier de projet invalide" }, { status: 400 });
  }
  const { index, project } = importBundle(bundle as ProjectBundle, true);
  log(`Projet importé : ${project.name}`, "SUCCESS", "projet");
  return NextResponse.json({ index, project });
}
